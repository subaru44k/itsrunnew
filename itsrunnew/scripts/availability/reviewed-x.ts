import { createHash } from 'node:crypto';
import type { AvailabilityPeriod, TrackAvailability } from '../../src/model/availability';
import { makeRecord } from './collectors';
import { assertOfficialPageAvailable } from './source-availability';
import sources from './reviewed-x-posts.json';

type Facility = keyof typeof sources;
const { akirudai, toneri, kurume, urayasu } = sources;
const reviewedPosts = [
  { key: 'akirudai' as const, source: akirudai },
  ...toneri.map((source) => ({ key: 'toneri' as const, source })),
  // Keep each dated main-track notice independent of auxiliary evening hours.
  ...kurume.map((source) => ({ key: 'kurume' as const, source })),
  ...urayasu.map((source) => ({ key: 'urayasu' as const, source })),
];
function open(from: string, to: string, ...conditions: string[]): AvailabilityPeriod {
  return { from, to, conditions, status: 'available', scope: 'full_track', eligibility: 'public' };
}
function closed(reason: string): AvailabilityPeriod {
  return {
    from: null,
    to: null,
    conditions: [reason],
    status: 'unavailable',
    scope: 'full_track',
    eligibility: 'public',
  };
}
function periods(key: Facility, date: string): AvailabilityPeriod[] | undefined {
  if (key === 'urayasu' && date === '2026-12-19') return [closed('公式Xで終日個人使用なし')];
  if (key === 'urayasu' && date === '2026-12-22')
    return [open('09:00', '17:00', '陸上競技のみ。投てき不可。スパイクは全天候型の9mm以下')];
  if (key === 'urayasu' && (date === '2026-12-24' || date === '2026-12-25')) {
    const rule = '陸上競技のみ。砲丸投を除く投てき不可。スパイクは全天候型の9mm以下';
    const slots = [open('13:00', '17:00', rule)];
    if (date === '2026-12-25') slots.push(open('19:00', '21:00', rule));
    return slots;
  }
  if (key === 'akirudai') {
    if (
      ['2026-12-19', '2026-12-23', '2027-01-06', '2027-01-13', '2027-01-16', '2027-01-20', '2027-01-27'].includes(date)
    )
      return [open('09:00', '17:00', 'equipment_not_allowed', '公開日。昼も利用可。天候などによる変更は公園へ確認')];
    if (['2026-12-30', '2027-01-03'].includes(date)) return []; // Shaded, no explicit opening or closure.
    if (date === '2026-12-20') return [closed('終日貸切')];
  }
  if (key === 'toneri' && date >= '2026-12-20' && date <= '2026-12-28') {
    const note = ['track_only', '場内撮影禁止。急な開放中止あり'];
    if (date === '2026-12-23') return [open('09:00', '21:00', ...note, '12〜13時は走り幅跳び・器具貸出返却不可')];
    if (date === '2026-12-22') note.push('午前は停電のため利用不可');
    const slots = [];
    if (['21', '24', '25'].includes(date.slice(-2))) slots.push(open('09:00', '12:00', ...note));
    if (['21', '22', '24'].includes(date.slice(-2))) slots.push(open('13:00', '17:00', ...note));
    slots.push(open('18:00', '21:00', ...note));
    return slots;
  }
}

async function verifyGuide(key: Facility, source: (typeof reviewedPosts)[number]['source'], request: typeof fetch) {
  const { guide, account, url } = source;
  const response = await request(guide, { signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw Error('Official guide unavailable');
  const html = (await response.text()).replace(/<!--[\s\S]*?-->/g, '');
  assertOfficialPageAvailable(html);
  const linked = [
    ...html.matchAll(/<a\b[^>]*\bhref=["']https:\/\/(?:twitter|x)\.com\/([\w]+)\/?(?:\?[^"']*)?["']/gi),
  ].some((m) => m[1] === account);
  const kurumeTrack = html.split('<caption>　陸上競技場 / 補助競技場</caption>')[1]?.split('</table>')[0];
  return (
    linked &&
    url.startsWith('https://x.com/' + account + '/status/') &&
    (key !== 'kurume' || ('closed' in source && source.closed
      ? Boolean(kurumeTrack?.includes('毎週火曜日') && kurumeTrack.includes('当日に空きがある場合'))
      : html.includes('当日の個人利用が可能かは毎日8:30') ||
        Boolean('date' in source && ['11', '12', '01', '02', '03'].includes(source.date.slice(5, 7)) &&
          kurumeTrack?.includes('【陸上競技場】') &&
          kurumeTrack.split('【補助競技場】')[0].includes('11月～3月　9:00～17:00') &&
          kurumeTrack.includes('当日に空きがある場合にご利用いただけます。') &&
          kurumeTrack.includes('href="https://twitter.com/kurumea7"') &&
          kurumeTrack.includes('個人利用は予約不可')))) &&
    (key !== 'toneri' || html.includes('翌週分の「個人利用日・一般開放日」'))
  );
}

// A public feed is a sample, never a complete list. Publish only reviewed, dated rows.
export async function reviewedX(dates: string[], now: Date, request: typeof fetch) {
  const records = new Map<string, TrackAvailability>();

  for (const { key, source } of reviewedPosts) {
    const { capturedAt } = source;
    if (!(Date.parse(source.postedAt) <= Date.parse(capturedAt) && Date.parse(capturedAt) <= now.getTime())) continue;
    const rows = dates.flatMap((date) => {
      if ('startDate' in source && (date < source.startDate || date > source.endDate)) return [];
      if ('date' in source && date !== source.date) return [];
      if (key === 'kurume' && 'fromHour' in source &&
          new Date(Date.parse(source.postedAt) + 9 * 3600000).toISOString().slice(0, 10) !== date) return [];
      const slots = 'closed' in source && source.closed
        ? [closed('公式Xと施設案内で確認した休館日')]
        : 'fromHour' in source && source.fromHour && source.toHour
        ? [open(source.fromHour, source.toHour, '当日8:30時点の陸上競技場。変更は電話で確認。補助競技場は別表')]
        : periods(key, date);
      return slots && Date.parse(date + 'T23:59:59.999+09:00') >= now.getTime() ? [{ date, slots }] : [];
    });
    if (!rows.length) continue;
    const verified = await verifyGuide(key, source, request).catch(() => null);
    for (const { date, slots } of rows) {
      const recheck = 'recheck' in source ? source.recheck : undefined;
      const checkedAt = recheck?.date === date && Date.parse(recheck.checkedAt) <= now.getTime()
        ? recheck.checkedAt : capturedAt;
      const status = !slots.length
        ? 'unknown'
        : slots[0].status === 'unavailable'
          ? 'unavailable'
          : key === 'kurume' || (key === 'toneri' && date !== '2026-12-23')
            ? 'partially_available'
            : 'available';
      const record = makeRecord({
        date,
        now,
        trackId: source.trackId,
        status: verified ? status : 'unknown',
        periods: verified ? slots : [],
        unknownReason: verified
          ? slots.length
            ? null
            : 'insufficient_information'
          : verified === null
            ? 'fetch_failed'
            : 'source_changed',
        url: verified ? source.url : source.guide,
        landingPageUrl: source.guide,
        publicationFormat: 'weekly_notice',
        publishedAt: source.postedAt,
        fetchedAt: verified ? checkedAt : null,
        collector: 'official-schedule-x-' + key,
        sourceHash: 'sha256:' + createHash('sha256').update(JSON.stringify(source)).digest('hex'),
        confidence: verified ? 'high' : 'low',
      });
      records.set(date + source.trackId, record);
    }
  }
  return records;
}
export function applyX(base: TrackAvailability, post?: TrackAvailability) {
  if (!post || post.trackId !== base.trackId || post.date !== base.date || base.status === 'unavailable') return base;
  if (
    base.status === 'unknown' &&
    !['insufficient_information', 'web_schedule_unavailable'].includes(base.unknownReason ?? '')
  )
    return base;
  if (
    base.status !== 'unknown' &&
    !['akirudai-fixed-general-opening', 'toneri-fixed-general-opening'].includes(base.evidence.collector)
  )
    return base;
  return post;
}
