import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { evaluateHealth } from './health';
import { collectAvailability } from './collectors';
import { collectAvailabilityRange } from './range';
import { sourceUrls } from './config';
import { reviewedYoyogiCalendar, yoyogiClosureNoticeUrl, yoyogiPostSlots } from './reviewed-yoyogi-calendar';
import { reviewedYoyogiNotices, yoyogiNoticeDigest } from './yoyogi-official';

const fixture = (name: string) => gunzipSync(readFileSync(new URL(`./fixtures/yoyogi-20261201-${name}.html.gz`, import.meta.url))).toString();
const current = (kind: string) => gunzipSync(readFileSync(new URL(`./fixtures/yoyogi-20261219-${kind}.html.gz`, import.meta.url))).toString();
const facility = fixture('facility');
const notice = fixture('notice');
const now = new Date('2026-12-01T03:00:00Z');
const fetchSources = (facilityHtml = facility, noticeHtml: string | null = notice): typeof fetch => async input => {
  if (String(input) === sourceUrls.yoyogi) return new Response(facilityHtml);
  if (String(input) === yoyogiClosureNoticeUrl && noticeHtml !== null) return new Response(noticeHtml);
  return new Response(null, { status: 404 });
};
const trackId = 'yoyogi-park-athletic-track';
const pick = <T extends { trackId: string }>(records: T[]) => records.find(row => row.trackId === trackId)!;
const schedule = async (date: string, fetchImpl = fetchSources()) => pick(await collectAvailability(date, { now, fetchImpl }));
const hours = (record: Awaited<ReturnType<typeof schedule>>) => record.periods.map(p => [p.from, p.to]);

it('applies the reviewed photo for the December collection and preserves official closures and regular opening hours', async () => {
  const { datasets } = await collectAvailabilityRange('2026-12-01', 31, { now, fetchImpl: fetchSources() });
  const baseline = (await collectAvailabilityRange('2026-12-01', 31, { now, fetchImpl: fetchSources(facility, null) })).datasets;
  const supplemented = [1, 3, 5, 7, 8, 10, 20, 21, 22, 24, 25, 26, 27, 28];
  for (const [index, dataset] of datasets.entries()) {
    const day = index + 1;
    const record = pick(dataset.facilities);
    const official = pick(baseline[index].facilities);
    if (supplemented.includes(day)) {
      expect(record.source).toMatchObject({ url: sourceUrls.yoyogi, supplement: { url: 'https://www.instagram.com/p/Dfq0nw_xqxr/', publishedAt: '2026-11-13', imageHash: expect.stringMatching(/^sha256:[0-9a-f]{64}$/) } });
      expect(hours(record)).toEqual(day === 26
        ? [['13:00', '17:00'], ['18:00', '21:00']]
        : [['09:00', '12:00'], ['13:00', '17:00'], ['18:00', '21:00']]);
      expect(record.status).toBe(day === 26 ? 'partially_available' : 'available');
    } else {
      expect(record).toEqual(official);
    }
  }
});

it('falls back to official-only data when either source is unavailable or changes or the date is outside the review', async () => {
  const day = '2026-12-03';
  const officialOnly = await schedule(day, fetchSources(facility, null));
  expect(officialOnly.status).toBe('unknown');
  expect(await schedule(day, fetchSources(facility, notice.replace('利用を停止', '利用を休止')))).toMatchObject({status:'unknown',unknownReason:'source_changed'});
  expect(await schedule(day, fetchSources(facility + '<p>12月3日は臨時休場します。</p>'))).toMatchObject({
    status: 'unknown', periods: [], source: { url: sourceUrls.yoyogi },
  });
  expect((await schedule(day, async () => new Response(null, { status: 503 }))).source.supplement).toBeUndefined();
  expect((await schedule('2027-01-04')).source.supplement).toBeUndefined();
  expect((await schedule('2027-12-03')).source.supplement).toBeUndefined();
});

it('rejects a photo opening that overlaps a blocked official period even on a reviewed photo opening day', async () => {
  const expected = reviewedYoyogiNotices(facility, '2026-12-03')!;
  const approved = async () => yoyogiNoticeDigest(notice);
  const official = await schedule('2026-12-03', fetchSources(facility, null));
  const blocked = { from: '11:00', to: '14:00', status: 'unavailable', scope: 'full_track', eligibility: 'public', conditions: ['official closure'] } as const;
  const periods = [{ ...blocked, conditions: [...blocked.conditions] }];
  const wholeDay = { ...official, status: 'unavailable' as const, periods };
  expect(await reviewedYoyogiCalendar(wholeDay, expected, approved)).toBe(wholeDay);
  const part = await reviewedYoyogiCalendar({ ...official, periods }, expected, approved);
  expect(part.periods).toEqual([periods[0], expect.objectContaining({ from: '18:00', to: '21:00', status: 'available' })]);
  expect(part.status).toBe('partially_available');
});

const fixtureHash = 'sha256:' + 'a'.repeat(64);
const junePosts = [
  { month: '2026-06', url: 'https://www.instagram.com/p/DZZQolCRBKn/', captionHash: fixtureHash,
    publishedAt: '2026-06-10', changes: { '11': 'AAP' } },
  { month: '2026-06', url: 'https://www.instagram.com/p/DZcCX_MRUXz/', captionHash: fixtureHash,
    publishedAt: '2026-06-11', changes: { '16': 'U--', '18': 'U--' } },
  { month: '2026-06', url: 'https://www.instagram.com/p/DZn-xs6zMj4/', imageHash: fixtureHash,
    publishedAt: '2026-06-16', changes: { '16': 'APA', '18': 'AAP', '25': 'UUP', '26': 'UUA' } },
  { month: '2026-06', url: 'https://www.instagram.com/p/DaAIeWjR-S8/', imageHash: fixtureHash,
    publishedAt: '2026-06-25', changes: { '25': 'AAP', '26': 'AAA' } },
];

it('replays the June photo revisions and distinguishes a caption opening from an unresolved cancellation', () => {
  const slots = (date: string, checked: string) =>
    yoyogiPostSlots(date, checked + 'T12:00:00+09:00', junePosts).map(entry => entry?.url ?? null);
  const [opened, , midJune, lateJune] = junePosts.map(post => post.url);
  expect(slots('2026-06-11', '2026-06-11')).toEqual([opened, opened, null]);
  expect(slots('2026-06-16', '2026-06-12')).toEqual([null, null, null]);
  expect(slots('2026-06-18', '2026-06-12')).toEqual([null, null, null]);
  expect(slots('2026-06-16', '2026-06-16')).toEqual([midJune, null, midJune]);
  expect(slots('2026-06-25', '2026-06-24')).toEqual([null, null, null]);
  expect(slots('2026-06-26', '2026-06-24')).toEqual([null, null, midJune]);
  expect(slots('2026-06-25', '2026-06-25')).toEqual([lateJune, lateJune, null]);
  expect(slots('2026-06-26', '2026-06-25')).toEqual([lateJune, lateJune, lateJune]);
});

it('withdraws a prior supplemental slot on a later cancellation and respects JST timestamps', () => {
  const prior = junePosts[2];
  const revision = { month: '2026-06', url: 'https://www.instagram.com/p/correction-test/', captionHash: fixtureHash,
    publishedAt: '2026-06-16T16:00:00Z', changes: { '18': 'U--' } };
  const before = yoyogiPostSlots('2026-06-18', '2026-06-17T00:59:59+09:00', [prior, revision]);
  const after = yoyogiPostSlots('2026-06-18', '2026-06-17T01:00:00+09:00', [prior, revision]);
  expect(before[0]?.url).toBe(prior.url);
  expect(after[0]).toBeUndefined();
  expect(after[1]?.url).toBe(prior.url);
});

it('uses the reviewed official revision pair and keeps the announced suspension', async () => {
  const reopenedFacility = fixture('reopened-facility');
  const reopenedNotice = fixture('reopened-notice');
  const revised = fetchSources(reopenedFacility, reopenedNotice);
  expect(await schedule('2026-12-03', revised)).toMatchObject({ status: 'available' });
  expect(await schedule('2026-12-11', revised)).toMatchObject({ status: 'unavailable' });
  expect(await schedule('2026-12-03', fetchSources(reopenedFacility, notice))).toMatchObject({ status: 'unknown' });
});

it('keeps the reviewed status across emphasis-only edits, while declining a changed closure date', async () => {
  const reopenedFacility = fixture('reopened-facility');
  const boldNotice = fixture('emphasized-notice');
  expect(yoyogiNoticeDigest(boldNotice)).toBe(yoyogiNoticeDigest(fixture('reopened-notice')));
  expect(await schedule('2026-12-03', fetchSources(reopenedFacility, boldNotice))).toMatchObject({ status: 'available' });
  const changed = boldNotice.replace('令和8年12月17日（木）','令和8年12月18日（金）');
  expect(changed).not.toBe(boldNotice);
  expect(await schedule('2026-12-03', fetchSources(reopenedFacility, changed))).toMatchObject({ status: 'unknown' });
});

it('preserves all December decisions after the official facility page updates only its fountain schedule link', async () => {
  const reopenedFacility = fixture('reopened-facility');
  const currentFacility = reopenedFacility.replace(
    'schedule_261110%EF%BC%881112%E4%BF%AE%E6%AD%A3%EF%BC%89.jpg"',
    'schedule_261205.pdf" target="_blank" rel="noopener"',
  );
  const currentNotice = fixture('emphasized-notice');
  const collectDecember = async (html: string) => {
    const { datasets } = await collectAvailabilityRange('2026-12-01', 31, { now, fetchImpl: fetchSources(html, currentNotice) });
    return datasets.map(({ facilities }) => {
      const { date, status, periods, source } = pick(facilities);
      return { date, status, periods, supplement: source.supplement };
    });
  };
  const expected = await collectDecember(reopenedFacility);
  expect(expected.filter(day => day.supplement)).toHaveLength(14);
  expect(currentFacility).not.toBe(reopenedFacility);
  expect(await collectDecember(currentFacility)).toEqual(expected);
  expect(await schedule('2026-12-03', fetchSources(currentFacility, currentNotice.replace('令和8年12月17日（木）', '令和8年12月18日（金）'))))
    .toMatchObject({ status: 'unknown' });
});

it('keeps the December 19 publication window after the expired suspension is removed from both pages', async () => {
  const page = current('facility');
  const update = current('notice');
  const collect = async (fetchImpl: typeof fetch) => {
    const { datasets } = await collectAvailabilityRange('2026-12-19', 31, { now: new Date('2026-12-19T01:41:35Z'), fetchImpl });
    return datasets.map(({ facilities }) => {
      const { date, status, periods, source, unknownReason } = pick(facilities);
      return { date, status, periods, source, unknownReason };
    });
  };
  const previous = await collect(fetchSources(fixture('reopened-facility'), fixture('emphasized-notice')));
  const result = await collect(fetchSources(page, update));
  expect(result.filter(day => day.source.supplement)).toHaveLength(8);
  expect(result.filter(day => day.status === 'unavailable')).toHaveLength(6);
  expect(result.filter(day => day.status === 'unknown')).toHaveLength(7);
  expect(result).toEqual(previous);
  expect((await schedule('2026-12-21', fetchSources(page, notice))).status).toBe('unknown');
  expect((await schedule('2026-12-21', fetchSources(page, update + '臨時休場'))).status).toBe('unknown');
  expect((await schedule('2026-12-19', fetchSources(page + '臨時休場', update))).status).toBe('unknown');
  expect((await schedule('2026-12-17', fetchSources(page, update))).status).toBe('unknown');
});

it('ignores unrelated park edits and retirement of the reviewed historical announcements', async () => {
  const page = current('facility');
  const update = current('notice');
  const cleaned = page.replace(/<p>令和<span>8<\/span>年.*?貸切利用は1月から再開いたします。<\/p>/, '');
  expect(cleaned).not.toContain('貸切利用は1月から再開いたします。');
  const revised = cleaned.replace('サイクリングセンター', 'サイクリングセンター（更新）')
    .replace('毎週水曜日', '毎週<strong>水曜日</strong>');
  const fetchImpl = fetchSources(revised, update + '<footer>公園協会</footer>');
  const official = await schedule('2026-12-23', fetchImpl);
  expect(official.status).toBe('available');
  expect(official.source.supplement).toBeUndefined();
  expect(official.evidence.sourceHash).not.toBe((await schedule('2026-12-23', fetchSources(page, update))).evidence.sourceHash);
  expect((await schedule('2026-12-21', fetchImpl)).source.supplement).toBeDefined();
  expect((await schedule('2026-12-30', fetchImpl)).status).toBe('unavailable');
  expect((await schedule('2027-01-04', fetchImpl)).status).toBe('unknown');
});

it('allows the two official pages to retire the inspection independently after it ends', async () => {
  const before = fixture('reopened-facility');
  const withoutText = before.replace(/<p>下記の期間は.*?<\/p>/, '');
  expect(withoutText).not.toBe(before);
  for (const [page, news] of [[before, current('notice')], [withoutText, fixture('reopened-notice')], [current('facility'), fixture('reopened-notice')]]) {
    expect((await schedule('2026-12-21', fetchSources(page, news))).source.supplement).toBeDefined();
  }
  expect((await schedule('2026-12-16', fetchSources(withoutText, current('notice')))).status).toBe('unknown');
});

it('rejects new alerts, dates, restrictions, attachments and ambiguous track sections', async () => {
  const page = current('facility');
  for (const changed of [
    page.replace('９時～２１時', '９時～２０時').replace('夜間のみ（１８時～２１時）', '夜間のみ（１９時～２１時）'),
    page.replace('１２月２９日から翌年', '１２月２８日から翌年'),
    page.replace('【整備日】', '【整備日】12月23日も休場'),
    page.replace('【一般開放日】', '<img src="new.jpg">【一般開放日】'),
    page.replace('【一般開放日】', '<del>【一般開放日】</del>'),
    page + '<h3>陸上競技場</h3>',
    '<aside>12月23日は臨時休場</aside>' + page,
    page + '<img alt="織田フィールド利用停止" src="notice.jpg">',
    fixture('reopened-facility').replace('１２月１７日(木)', '１２月２４日(木)'),
  ]) {
    const result = await schedule('2026-12-23', fetchSources(changed, current('notice')));
    expect(result).toMatchObject({ status: 'unknown', unknownReason: 'source_changed', periods: [] });
    expect(result.source.supplement).toBeUndefined();
  }
});

it('keeps official evening hours without adding unverified Instagram periods when the notice fails', async () => {
  for (const news of [null, current('notice') + '<p>臨時休場</p>']) {
    const record = await schedule('2026-12-22', fetchSources(current('facility'), news));
    expect(hours(record)).toEqual(news ? [] : [['18:00', '21:00']]);
    expect(record.source.supplement).toBeUndefined();
  }
});

it('suppresses even an established Wednesday opening for a new official restriction', async () => {
  const changed = current('notice') + '<p>臨時休場</p>';
  expect(await schedule('2026-12-23', fetchSources(current('facility'), changed)))
    .toMatchObject({ status:'unknown', periods:[], unknownReason:'source_changed' });
  expect(await schedule('2026-12-30', fetchSources(current('facility'), changed)))
    .toMatchObject({status:'unavailable'});
});

it('reports a material facility change on the first monitor check', async () => {
  const changed = current('facility').replace('【一般開放日】', '【一般開放日】12月23日は検査中');
  const { datasets } = await collectAvailabilityRange('2026-12-19', 31, {
    now: new Date('2026-12-19T01:41:35Z'), fetchImpl: fetchSources(changed, current('notice')),
  });
  const { events } = evaluateHealth(datasets, [{ id: trackId, name: { ja: '織田フィールド' } }]);
  expect(events).toMatchObject([{ kind: 'opened', finding: { causes: ['source_changed'], severity: 'error' } }]);
});
