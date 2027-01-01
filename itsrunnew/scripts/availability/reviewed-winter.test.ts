import { parseKomazawa } from './collectors';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { dateKeys } from './range';
import { applyWinter, winterRecords, reviewedDates } from './reviewed-winter';
import sources from './official-sources.json';

const now = new Date('2026-12-19T01:00Z');
const dates = dateKeys('2026-12-19', 31);
const bodies = new Map<string, Buffer>();
function read(name: string) {
  return readFileSync(new URL('./fixtures/official-20261219/' + name, import.meta.url));
}
for (const [key, source] of Object.entries(sources)) {
  if (!('url' in source)) continue;
  if (key === 'setagayaYearEnd' || key === 'kanaokaJan' || key === 'todorokiJan') {
    bodies.set(source.landing, gunzipSync(read('../official-20261225/' + key + '.html.gz')));
    bodies.set(source.url, read('../official-20261225/' + key + (key === 'setagayaYearEnd' ? '.png' : '.pdf')));
    continue;
  }
  if (key === 'odawaraWinter') {
    bodies.set(source.landing, gunzipSync(read('../official-20261230/odawara.html.gz')));
    bodies.set(source.url, read('../official-20261230/odawara.pdf'));
    continue;
  }
  if (key === 'kobeYearEnd') {
    bodies.set(source.url, gunzipSync(read('../official-20261230/kobeYearEnd.html.gz')));
    continue;
  }
  if (key === 'edogawaYearEnd' || key === 'yanagishimaYearEnd') {
    bodies.set(source.url, gunzipSync(read('../official-20261227/' + key + '.html.gz')));
    continue;
  }
  if (key === 'ryuhokuNotice') {
    bodies.set(source.url, gunzipSync(read('../official-20261226/ryuhokuNotice.html.gz')));
    continue;
  }
  if (key === 'koshigayaDec') {
    bodies.set(source.url, gunzipSync(read('../official-20261228/koshigayaDec.html.gz')));
    continue;
  }
  if (key === 'koshigayaJan' || key === 'mizuhoDec' || key === 'mizuhoJan') {
    bodies.set(source.landing, gunzipSync(read('../official-20261228/' + key + '.html.gz')));
    bodies.set(source.url, read(key === 'mizuhoJan' ? '../official-20261225/mizuhoJan.pdf' : '../official-20261228/' + key + '.pdf'));
    continue;
  }
  if (key === 'urayasuJan') {
    bodies.set(source.landing, gunzipSync(read('../official-20261224/urayasu.html.gz')));
    bodies.set(source.url, read('../official-20261224/urayasuJan.pdf'));
    continue;
  }
  if (key === 'hiroshimaJan' || key === 'hiroshimaDec') {
    bodies.set(sources.hiroshimaJan.landing, gunzipSync(read('../official-20261227/hiroshima.html.gz')));
    bodies.set(source.url, read('../official-20261227/' + key + '.pdf'));
    continue;
  }
  if (key === 'kashiwa') {
    bodies.set(source.url, read('../official-20261224/kashiwa.pdf'));
    continue;
  }
  if (key === 'suitaExtra') {
    bodies.set(source.url, gunzipSync(read('../suita-20261222.html.gz')));
    continue;
  }
  if (key === 'gionFeb') {
    bodies.set(source.url, read('../gion-202702.pdf'));
    continue;
  }
  if (key === 'gionDec' || key === 'gionJan' || key === 'heiwadaiDec') {
    const page = key === 'gionJan' ? 'gionDec' : key;
    bodies.set(source.landing, gunzipSync(read('../official-20261223/' + page + '.html.gz')));
    bodies.set(source.url, read('../official-20261223/' + key + '.pdf'));
    continue;
  }
  if (key === 'okudoDec') {
    bodies.set(source.landing, gunzipSync(read('../official-20261229/okudoDec.html.gz')));
    bodies.set(source.url, read('../official-20261229/okudoDec.pdf'));
    continue;
  }
  if (key === 'ryuhokuWinter') {
    bodies.set(source.landing, gunzipSync(read('../official-20261222/' + key + '.html.gz')));
    bodies.set(source.url, read('../official-20261222/' + key + '.jpg'));
    continue;
  }
  if (key === 'komazawaYearEnd' || key === 'mihamaJan') {
    bodies.set(source.landing, gunzipSync(read('../official-20261228/' + key + '.html.gz')));
    bodies.set(source.url, read('../official-20261228/' + key + '.pdf'));
    continue;
  }
  if (['mihamaDec', 'ryuhokuDec', 'mihamaClosure'].includes(key)) {
    const page = gunzipSync(read('../official-20261222/' + key + '.html.gz'));
    if ('landing' in source) bodies.set(source.landing, page);
    bodies.set(source.url, key === 'mihamaClosure' ? page
      : key === 'ryuhokuDec' ? read('ryuhokuDec.jpg') : read('../official-20261222/' + key + '.pdf'));
    continue;
  }
  if (key === 'mitsuzawaJan') {
    bodies.set(source.url, gunzipSync(read('../mitsuzawa-202701.html.gz')));
    bodies.set(source.landing, gunzipSync(read('../mitsuzawa-index-20261220.html.gz')));
    continue;
  }
  if (key === 'kasugai') {
    bodies.set(source.url, gunzipSync(read('../official-20261225/kasugai.html.gz')));
    continue;
  }
  if (key === 'hattoriYearEnd') {
    bodies.set(source.url, gunzipSync(read('../official-20261224/hattori.html.gz')));
    continue;
  }
  if ('landing' in source && !bodies.has(source.landing)) bodies.set(source.landing, gunzipSync(read(key + '.html.gz')));
  const ext = source.url.endsWith('.jpg')
    ? '.jpg'
    : source.url.endsWith('.pdf')
      ? '.pdf'
      : '.html.gz';
  const data = read(key + ext);
  bodies.set(source.url, ext.endsWith('gz') ? gunzipSync(data) : data);
}
bodies.set('https://toyokawa-sports.net/important/', gunzipSync(read('important.html.gz')));
bodies.set('https://kouen-kyougijyou.kosi-kanri.com/guide/facility01/',gunzipSync(read('koshigaya-policy.html.gz')));
const yanagishimaGuide = 'https://www.ys-park.jp/user-guide/athletics/';
bodies.set(yanagishimaGuide, gunzipSync(read('yanagishima-guide.html.gz')));
const fetchFixture: typeof fetch = async (url) => new Response(new Uint8Array(bodies.get(String(url))!));

it('matches the reviewed publication window, dates, exceptions and venue boundaries', async () => {
  const records = await winterRecords(dates, now, fetchFixture);
  const at = (key: keyof typeof sources, date: string) =>
    records.find((r) => r.trackId === sources[key].trackId && r.date === date);
  expect(at('mizuhoDec', '2026-12-25')?.periods).toMatchObject([{from:'13:00',to:'21:00'}]);
  expect(at('mizuhoDec', '2026-12-26')?.status).toBe('unavailable');
  expect(at('mizuhoDec', '2026-12-27')?.periods).toMatchObject([{from:'09:30',to:'21:00'}]);
  expect(records.filter(r => r.unknownReason && r.unknownReason !== 'outside_published_period')).toEqual([]);
  expect(new Set(records.map((r) => r.trackId)).size).toBe(32);
  expect(at('kawagoe', '2027-01-05')?.status).toBe('unavailable');
  expect(at('kawagoe', '2027-01-06')).toBeUndefined();
  expect(at('ono', '2026-12-27')).toBeUndefined();
  expect(at('odawara', '2026-12-28')?.status).toBe('unavailable');
  expect(at('yachiyo', '2027-01-04')).toBeUndefined();
  expect(at('ayase', '2026-12-23')?.periods.map((p) => p.status)).toEqual([
    'available',
    'unavailable',
    'unavailable',
    'available',
    'available',
    'available',
    'available',
  ]);
  expect(at('ayase', '2026-12-26')?.status).toBe('unknown');
  expect(at('kasugai', '2026-12-23')).toBeUndefined();
  expect(at('kasugai', '2026-12-25')).toBeUndefined();
  expect(at('kasugai', '2027-01-07')?.periods[0]).toMatchObject({ from: '15:00', to: '21:00' });
  expect(at('mitsuzawa', '2026-12-27')).toBeUndefined();
  expect(at('mitsuzawaJan', '2027-01-05')?.periods[0]).toMatchObject({ from: '13:30', to: '16:30' });
  expect(at('mitsuzawaJan', '2027-01-17')?.periods[0].conditions.join()).toContain('当日第1レストハウス');
  expect(at('mitsuzawaJan', '2027-01-07')).toBeUndefined();
  expect(at('musashinoDec', '2026-12-23')).toBeUndefined();
  const monthly = at('musashinoDec', '2026-12-21')!;
  const daily = {
    ...monthly,
    status: 'unknown' as const,
    unknownReason: 'outside_published_period' as const,
    periods: [],
  };
  expect(applyWinter(daily, monthly, '2026-12-21')).toBe(daily);
  expect(applyWinter(daily, monthly, dates[0])).toBe(monthly);
  expect(applyWinter({ ...daily, unknownReason: 'fetch_failed' }, monthly, dates[0]).status).toBe('unknown');
  for (const date of dateKeys('2026-12-29', 6)) {
    const closure = at('musashinoDec', date)!;
    const missing = { ...daily, date };
    expect(applyWinter(missing, closure, date).status).toBe('unavailable');
    expect(applyWinter({ ...missing, unknownReason: 'fetch_failed' }, closure, date).status).toBe('unknown');
    expect(applyWinter({ ...missing, ...monthly, date }, closure, date).status).toBe('available');
  }
  // The homepage still carried Dec 28 while the holiday notice covered Dec 29–Jan 3.
  for (const date of dateKeys('2026-12-29', 6)) {
    const closure = at(date.startsWith('2026') ? 'koshigayaDec' : 'koshigayaJan', date)!;
    const missing = { ...daily, trackId: sources.koshigayaDec.trackId, date };
    expect(closure.status).toBe('unavailable');
    expect(applyWinter(missing, closure, date)).toBe(closure);
    const failed = { ...missing, unknownReason: 'fetch_failed' as const };
    expect(applyWinter(failed, closure, date)).toBe(failed);
    const explicit = { ...monthly, trackId: missing.trackId, date };
    expect(applyWinter(explicit, closure, date)).toBe(explicit);
  }
  const exclusive = at('koshigayaJan', '2027-01-06')!;
  const unlisted = { ...daily, trackId: exclusive.trackId, date: exclusive.date };
  expect(applyWinter(unlisted, exclusive, exclusive.date)).toBe(unlisted);
  expect(at('okudoDec', '2026-12-27')).toBeUndefined();
  expect(at('okudoDec', '2026-12-29')?.periods[1].conditions.join()).toContain('内側2レーン');
  expect(at('field', '2026-12-21')?.periods[0].to).toBe('12:30');
  expect(at('gionDec', '2026-12-21')?.periods[0].to).toBe('19:00');
  expect(at('suitaDec', '2026-12-23')?.periods[0].conditions.join()).toContain('ジョギング');
  expect(at('mihamaJan', '2027-01-14')?.periods[0].from).toBe('19:00');
  expect(at('urayasuDec', '2026-12-23')?.periods[0].conditions.join()).toContain('車いす優先');
  expect(at('kumagayaJan', '2027-01-04')?.periods[0].to).toBe('17:00');
  expect(at('heiwadaiDec', '2027-01-04')).toBeUndefined();
  expect(at('ryuhokuDec', '2026-12-19')?.status).toBe('unavailable');
  const north = (date: string) => reviewedDates().get(date)?.find(x => x.key === 'mizuhoDec')?.periods;
  expect(north('2026-12-23')?.map((p) => p.from)).toEqual(['09:30', '19:00']);
  expect(north('2026-12-28')).toMatchObject([{from:'09:30',to:'12:30',status:'available'}, {from:'17:00',to:'21:00',status:'available'}]);
  expect(north('2026-12-29')?.[0].status).toBe('unavailable');
  expect(sources.mizuhoDec.url).toMatch(/261228\.pdf$/);
  expect(at('takatsukiJan', '2027-01-16')?.periods[0].from).toBe('09:00');
  expect(at('kashiwa', '2026-12-21')?.periods[0].conditions.join()).toContain('16時');
  // Blank on 27th and afternoon maintenance on 28th are not full-day closures.
  for (const day of [27, 28]) expect(at('koshigayaDec', `2026-12-${day}`)).toBeUndefined();
  for (const day of [29, 30, 31]) {
    expect(at('koshigayaDec', `2026-12-${day}`)).toMatchObject({
      status: 'unavailable', source: { url: sources.koshigayaDec.url },
    });
  }
  expect(at('koshigayaDec', '2026-12-23')).toBeUndefined();
  expect(at('auxiliary', '2027-01-01')?.status).toBe('unavailable');
  expect(at('mizuhoJan', '2027-01-06')?.periods.map(p => [p.from,p.to])).toEqual([['09:30','14:30'],['19:00','21:00']]);
  expect(at('mizuhoJan', '2027-01-04')?.status).toBe('unavailable');
  expect(at('kanaokaJan', '2027-01-13')?.periods.map(p => p.from)).toEqual(['17:30','19:15']);
  expect(reviewedDates().get('2027-01-23')?.some(e => e.key === 'kanaokaJan')).toBe(false);
  expect(at('kanaoka', '2027-01-04')).toBeUndefined();
});

it('fails closed on document replacement, broken links, unknown symbols, outages and reopening notices', async () => {
  const rows = await winterRecords(dates, now, async (input) => {
    const url = String(input);
    if (url === sources.ayase.url) return new Response(bodies.get(url)!.toString().replace('✕', '？'));
    if (url === sources.kasugai.url) throw Error('offline');
    if (url.endsWith('/important/'))
      return new Response(bodies.get(url)!.toString() + '<p class="txt">陸上競技場再開</p>');
    if (url === sources.toyokawa.url || url === sources.okudoDec.url) return fetchFixture(input);
    return new Response('changed');
  });
  expect(rows.every((r) => r.status === 'unknown' && !r.periods.length)).toBe(true);
  expect(rows.find((r) => r.trackId === sources.kasugai.trackId)?.unknownReason).toBe('fetch_failed');
});

it('limits Hattori to the reviewed carousel and requires the official account and guidance', async () => {
  const rows = async (fetchImpl: typeof fetch, clock = now) =>
    (await winterRecords(dates, clock, fetchImpl)).filter((r) => r.trackId === sources.hattori.trackId);
  const all = await rows(fetchFixture);
  const week = all.filter(r => r.date < '2026-12-29');
  expect(week.map((r) => r.date)).toEqual(dateKeys('2026-12-21', 8));
  expect(week.map((r) => [r.periods[0].from, r.periods[0].to])).toEqual([
    ['13:00', '17:00'],
    ['13:00', '17:00'],
    ...Array(5).fill([null, null]),
    ['09:00', '12:00'],
  ]);
  expect(week[6].status).toBe('unavailable');
  const revised = (await rows(fetchFixture, new Date('2026-12-24T05:17:31Z'))).slice(0, 8);
  expect(revised[6]).toMatchObject({
    date: '2026-12-27',
    status: 'available',
    periods: [{ from: '13:00', to: '17:00', conditions: week[7].periods[0].conditions }],
    source: { supplement: sources.hattori.dec27Supplement },
  });
  for (const index of [0, 1, 2, 3, 4, 5, 7]) {
    expect(revised[index].periods).toEqual(week[index].periods);
    expect(revised[index].source.supplement).toEqual(sources.hattori.supplement);
  }
  expect(week[7].periods[0].conditions.join()).toContain('立入禁止');
  expect(week.every((r) => r.source.supplement?.imageHashes?.length === 2)).toBe(true);
  const holidays = all.filter(r => r.date >= '2026-12-29');
  expect(holidays.map(r => r.date)).toEqual(dateKeys('2026-12-29', 6));
  expect(holidays.every(r => r.status === 'unavailable' && r.source.url === sources.hattoriYearEnd.url && !r.source.supplement)).toBe(true);
  const updated = gunzipSync(read('../official-20261226/hattori.html.gz')).toString();
  const noticeRows = (html: string) => rows(async url =>
    url === sources.hattoriYearEnd.url ? new Response(html) : fetchFixture(url));
  const current = await noticeRows(updated);
  expect(current.slice(0, 8)).toEqual(week);
  expect(current.slice(8).map(r => [r.date, r.status, r.evidence.sourceHash])).toEqual(
    holidays.map(r => [r.date, 'unavailable', sources.hattoriYearEnd.dec26MainHash]));
  for (const edit of [
    updated.replace('【スポーツ施設】</strong><br>休業日：2026年12月29日', '【スポーツ施設】</strong><br>休業日：2026年12月30日'),
    updated.replace('939cef-2-scaled.jpg', '939cef-3-scaled.jpg'),
  ]) {
    expect((await noticeRows(edit)).slice(-6).every(r => r.unknownReason === 'source_changed')).toBe(true);
  }
  const shifted = await rows(async url =>
    url === sources.hattoriYearEnd.url
      ? new Response(bodies.get(url)!.toString().replace('【スポーツ施設】</strong><br>休業日：2026年12月29日', '【スポーツ施設】</strong><br>休業日：2026年12月30日'))
      : fetchFixture(url),
  );
  expect(shifted.slice(-6).every(r => r.unknownReason === 'source_changed')).toBe(true);
  const changedHoliday = await rows(async url =>
    url === sources.hattoriYearEnd.url
      ? new Response(bodies.get(url)!.toString().replace('【スポーツ施設】', '【売店】'))
      : fetchFixture(url),
  );
  expect(changedHoliday.slice(-6).every(r => r.unknownReason === 'source_changed' && !r.periods.length)).toBe(true);
  expect(changedHoliday.slice(0, 8)).toEqual(week);
  expect((await rows(fetchFixture, new Date('2026-12-17T04:15:54Z'))).filter(r => r.date < '2026-12-29')).toEqual([]);
  for (const old of ['160円', 'instagram.com/hattori.sports.ws']) {
    const changed = await rows(async (url) =>
      url === sources.hattori.url
        ? new Response(bodies.get(url)!.toString().replace(old, 'changed'))
        : fetchFixture(url),
    );
    expect(
      changed.slice(0, 8).every((r) => r.unknownReason === 'source_changed' && !r.source.supplement && !r.periods.length),
    ).toBe(true);
  }
});

it('accepts only the explicit January athletics day with the official time policy',async()=>{
  const select=async (fetchImpl:typeof fetch)=>(await winterRecords(dateKeys('2027-01-01',31),now,fetchImpl)).filter(r=>r.trackId===sources.koshigayaJan.trackId);
  const rows=await select(fetchFixture);
  expect(rows.map(r=>Number(r.date.slice(-2)))).toEqual([1,2,3,6,17,24,30]);
  expect(rows[5].periods[0]).toMatchObject({from:'09:00',to:'17:00',status:'available'});
  const changed=await select(async url=>String(url).includes('facility01') ? new Response('changed') : fetchFixture(url));
  expect(changed.every(r=>r.unknownReason==='source_changed')).toBe(true);
});

it('ignores Kawagoe image loading priority and footer traffic counts but rejects reopening date changes', async () => {
  const { url, trackId } = sources.kawagoe;
  const check = async (html: string) => (await winterRecords(['2027-01-05'], now, async input =>
    input === url ? new Response(html) : fetchFixture(input))).find(r => r.trackId === trackId);
  const updated = bodies.get(url)!.toString().replace(/閲覧数：\d+/, '閲覧数：9999999').replace(/訪問者数：\d+/, '訪問者数：8888888');
  const current = gunzipSync(read('../official-20261222/kawagoe.html.gz')).toString();
  expect(current).toContain('<img fetchpriority="high" decoding="async"');
  for (const html of [updated, current]) {
    expect((await check(html))?.status).toBe('unavailable');
    expect((await check(html.replace('令和9年1月5日', '令和9年1月4日')))?.unknownReason).toBe('source_changed');
    expect((await check(html.replace('sports202701.pdf', 'sports202701-new.pdf')))?.unknownReason).toBe('source_changed');
  }
});

it('reviews explicit Yanagishima January rows and defers to the dedicated notice', async () => {
  const source = sources.yanagishimaJan;
  const select = async (fetchImpl: typeof fetch) =>
    (await winterRecords(dateKeys('2027-01-01', 31), now, fetchImpl)).filter(r => r.trackId === source.trackId);
  const rows = await select(fetchFixture);
  const expected = {
    'closed': [1, 2, 3, 12],
    '14:30–19:00': [4, 5, 18, 19, 25, 26],
    '19:00–22:00': [10, 17, 24, 31],
    '14:30–22:00': [8, 15, 22, 29],
  };
  expect(rows).toHaveLength(18);
  for (const [hours, days] of Object.entries(expected)) {
    for (const day of days) {
      const row = rows.find(r => r.date === '2027-01-' + String(day).padStart(2, '0'))!;
      expect(row.source).toMatchObject({ url: source.url, landingPageUrl: source.landing, publishedAt: '2026-12-14' });
      expect(row.evidence.sourceHash).toBe(source.sha256);
      if (hours === 'closed') expect(row.status).toBe('unavailable');
      else {
        expect(row.status).toBe('available');
        expect(row.periods.map(p => p.from + '–' + p.to)).toEqual([hours]);
        expect(row.periods[0].conditions.join()).toContain('投てき不可');
      }
    }
  }
  const replacement = rows.find(r => r.date === '2027-01-08')!;
  expect(replacement.periods[0].conditions.join()).toContain('ランニングスクールと共用');
  expect(rows.some(r => r.date === '2027-01-07')).toBe(false);
  const unknown = { ...replacement, status: 'unknown' as const, unknownReason: 'outside_published_period' as const, periods: [], source: { ...replacement.source, publishedAt: null } };
  expect(applyWinter(unknown, replacement, '2026-12-20')).toBe(replacement);
  const dedicated = { ...unknown, source: { ...unknown.source, publishedAt: '2027-01-01' } };
  expect(applyWinter(dedicated, replacement, '2026-12-20')).toBe(dedicated);
  const closed = { ...unknown, status: 'unavailable' as const };
  expect(applyWinter(closed, replacement, '2026-12-20')).toBe(closed);
  for (const changed of [source.url, source.landing, yanagishimaGuide]) {
    const result = await select(async (url, opts) => String(url) === changed ? new Response('changed') : fetchFixture(url, opts));
    expect(result).toHaveLength(18);
    expect(result.every(r => r.status === 'unknown' && r.unknownReason === 'source_changed' && r.periods.length === 0)).toBe(true);
  }
});

it('requires the replacement schedule before publishing the added Kasugai slot', async () => {
  const feb = await winterRecords(dateKeys('2027-02-01', 28), now, fetchFixture);
  const slots = feb.filter(r => r.trackId === sources.kasugai.trackId);
  expect(slots.map(r => r.date.slice(-2))).toEqual(['02','04','06','09','11','14','16','18','25']);
  for (const row of slots) {
    const morning = ['06','11','14'].includes(row.date.slice(-2));
    expect(row.periods).toMatchObject([{from: morning ? '09:00' : '15:00', to: morning ? '13:00' : '21:00'}]);
  }
  const records = await winterRecords(['2027-02-06'], now, async input =>
    String(input) === sources.kasugai.url
      ? new Response(new Uint8Array(gunzipSync(read('../kasugai-20261220.html.gz'))))
      : fetchFixture(input));
  expect(records.find(record => record.trackId === sources.kasugai.trackId)).toMatchObject({
    status: 'unknown', unknownReason: 'source_changed', periods: [],
  });
});

it('reads all 31 dates of the reviewed Todoroki main track January PDF', async () => {
  const days = dateKeys('2027-01-01', 31);
  const forTrack = (records: Awaited<ReturnType<typeof winterRecords>>) =>
    records.filter(record => record.trackId === sources.todorokiJan.trackId);
  const records = forTrack(await winterRecords(days, now, fetchFixture));
  const expected = 'X X X X X B B X X X X X X B B P P X B B B B A P X B B B B B B'.split(' ');
  expect(records.map(record => record.date)).toEqual(days);
  for (const [index, record] of records.entries()) {
    const mark = expected[index];
    expect(record.source.url).toBe(sources.todorokiJan.url);
    expect(record.periods.filter(period => period.status === 'available').map(period => [period.from, period.to])).toEqual(
      mark === 'X' ? [] : mark === 'B' ? [['09:00', '17:00']] : mark === 'A' ? [['09:00', '13:00']] : [['13:00', '17:00']],
    );
    expect(record.status, record.date).toBe(mark === 'X' ? 'unavailable' : mark === 'B' ? 'available' : 'partially_available');
    if (index === 7) expect(record.periods[0].conditions.join()).toContain('リーグワン前日準備');
    if ([15, 29].includes(index + 1)) expect(record.periods[0].conditions.join()).toContain('15:30頃から室内走路の一部');
  }
  const replaced = forTrack(await winterRecords(['2027-01-08'], now, async input =>
    String(input) === sources.todorokiJan.url ? new Response('%PDF-changed') : fetchFixture(input)));
  expect(replaced[0]).toMatchObject({ status: 'unknown', unknownReason: 'source_changed', periods: [] });
});

it('ignores Mitsuzawa stylesheet timestamps while still requiring the reviewed schedule', async () => {
  const source = sources.mitsuzawaJan;
  const rows = async (text: string) => (await winterRecords(['2027-01-05'], now, async (input, options) =>
    String(input) === source.url ? new Response(text) : fetchFixture(input, options)))
    .find(row => row.trackId === source.trackId);
  const html = bodies.get(source.url)!.toString();
  expect(await rows(html.replaceAll('20261220-1733', '20261220-1740'))).toMatchObject({status: 'available'});
  expect(await rows(html.replace('終了時間の1時間前まで', '終了時間の2時間前まで')))
    .toMatchObject({status: 'unknown', unknownReason: 'source_changed', periods: []});
});

it('reads the newly issued Ayase table when the canonical URL returns a cached not-found page', async () => {
  const source = sources.ayase;
  const dated = source.url + '?availability=20261220';
  const live = gunzipSync(read('../ayase-20261220.html.gz'));
  const notFound = '<html><title>404 - Not Found</title><h1>404 - Not Found</h1></html>';
  const selected = dateKeys('2026-12-20', 9);
  const records = (await winterRecords(selected, new Date('2026-12-20T09:00:00Z'), async (input, options) => {
    if (String(input) === source.url) return new Response(notFound);
    if (String(input) === dated) return new Response(new Uint8Array(live));
    return fetchFixture(input, options);
  })).filter(row => row.trackId === source.trackId);
  expect(records.map(row => row.periods.map(p => p.status === 'available' ? 'A' : 'X').join(''))).toEqual([
    '', 'AAAAAAA', 'AAAAAAA', 'AXXAAAA', 'XXXAAAA', 'AAAAAAA', 'AAAAAAA', 'AAXXXAA', '',
  ]);
  expect(records[7].source.url).toBe(dated);
  expect(records[8].unknownReason).toBe('outside_published_period');
});

it('uses the Mihama weekly slots, annual closure and January circles,', async () => {
  const rows = await winterRecords(dateKeys('2026-12-22', 41), now, fetchFixture);
  const mihama = rows.filter(r => r.trackId === sources.mihamaDec.trackId);
  expect(mihama.map(r => r.date)).toEqual(dateKeys('2026-12-22', 41));
  const times = (r: typeof rows[number]) => r.periods.filter(p => p.status === 'available').map(p => [p.from, p.to]);
  expect(mihama.slice(0, 6).map(times)).toEqual([
    [['09:00', '21:00']], [['09:00', '21:00']], [['13:00', '21:00']],
    [['09:00', '13:00'], ['15:00', '21:00']], [['20:00', '21:00']], [['20:00', '21:00']],
  ]);
  for (const row of mihama.slice(0, 6)) {
    expect(row.periods.every(p => p.conditions.join().includes('やり投優先'))).toBe(true);
  }
  expect(mihama.slice(6, 10).every(r => r.status === 'unavailable' && r.source.url === sources.mihamaClosure.url)).toBe(true);
  for (const row of mihama.slice(10)) {
    const day = Number(row.date.slice(-2));
    const start = [14, 28].includes(day) ? '19:00'
      : [5, 6, 7, 8, 13, 15, 19, 20, 21, 22, 26, 27, 29].includes(day) ? '17:00' : null;
    expect(times(row), row.date).toEqual(start ? [[start, '21:00']] : []);
    expect(row.status, row.date).toBe(start ? 'available' : 'unavailable');
  }
});

it('keeps the latest Okudo, Gion and Ryuhoku boundaries tied to the reviewed originals', async () => {
  const rows = await winterRecords(dateKeys('2026-12-22', 16), now, fetchFixture);
  const at = (trackId: string, date: string) => rows.find(row => row.trackId === trackId && row.date === date);
  const periods = (trackId: string, date: string) => at(trackId, date)?.periods.map(
    ({ from, to, status, scope }) => [from, to, status, scope],
  );
  const okudo = sources.okudoDec.trackId;
  expect(periods(okudo, '2026-12-29')).toEqual([
    ['09:00', '18:00', 'available', 'full_track'], ['18:00', '21:00', 'available', 'lane_subset'],
  ]);
  expect(at(okudo, '2026-12-30')?.status).toBe('available');
  for (const date of dateKeys('2026-12-31', 4)) expect(at(okudo, date)?.status).toBe('unavailable');
  expect(at(okudo, '2027-01-04')).toBeUndefined();

  const stadium = sources.gionDec.trackId;
  expect(at(stadium, '2026-12-25')?.periods[0].to).toBe('21:00');
  expect(at(stadium, '2026-12-30')?.periods[0].to).toBe('19:00');
  expect(at(stadium, '2026-12-31')?.periods[0].to).toBe('12:30');
  expect(at(stadium, '2027-01-02')?.source.url).toBe(sources.gionJan.url);
  const field = sources.field.trackId;
  expect(periods(field, '2026-12-23')).toEqual([['12:30', '19:00', 'available', 'full_track']]);
  expect(at(field, '2026-12-29')).toBeUndefined();
  expect(at(field, '2026-12-31')?.periods[0].conditions.join()).toContain('日没後に閉場する場合あり');

  expect(periods(field, '2027-01-06')).toEqual([['12:30', '19:00', 'available', 'full_track']]);
  expect(at(field, '2027-01-06')?.source.url).toBe(sources.gionJan.url);
  expect(at(stadium, '2027-01-06')?.periods[0].to).toBe('21:00');
  for (const date of dateKeys('2026-12-29', 6)) {
    expect(at(sources.heiwadaiDec.trackId, date)?.status).toBe('unavailable');
  }
  expect(at(sources.heiwadaiDec.trackId, '2026-12-26')).toBeUndefined();

  const ryuhoku = sources.ryuhokuWinter.trackId;
  expect(at(ryuhoku, '2026-12-22')?.source.url).toBe(sources.ryuhokuWinter.url);
  for (const date of ['2026-12-26', '2026-12-27']) {
    expect(periods(ryuhoku, date)).toEqual([['09:00', '21:00', 'available', 'full_track']]);
    expect(at(ryuhoku, date)?.source.url).toBe(sources.ryuhokuNotice.url);
  }
  for (const date of dateKeys('2026-12-29', 6)) expect(at(ryuhoku, date)?.status).toBe('unavailable');
  expect(periods(ryuhoku, '2027-01-04')).toEqual([
    ['09:00', '18:00', 'available', 'full_track'], ['18:00', '21:00', 'unavailable', 'full_track'],
  ]);
  expect(at(ryuhoku, '2027-01-06')).toBeUndefined();
});

it('applies the two Suita additions only with both sources and keeps the Monday evening slot', async () => {
  const days = ['2026-12-27', '2026-12-28'];
  const readDays = async (request: typeof fetch) =>
    (await winterRecords(days, new Date('2026-12-23T01:00Z'), request))
      .filter(r => r.trackId === sources.suitaDec.trackId);
  const rows = await readDays(fetchFixture);
  expect(rows.map(r => r.periods.map(p => [p.from, p.to]))).toEqual([
    [['13:00', '15:00']], [['15:00', '17:00'], ['20:00', '21:00']],
  ]);
  for (const row of rows) {
    expect(row.source.url).toBe(sources.suitaExtra.url);
    expect(row.periods[0].conditions.join()).toContain('1レーンは走行不可');
  }
  const changed = await readDays(async url => String(url) === sources.suitaExtra.url
    ? new Response(bodies.get(String(url))!.toString().replaceAll('15：00～17：00', '16：00～17：00'))
    : fetchFixture(url));
  expect(changed.map(r => r.status)).toEqual(['unknown', 'unknown']);
});

it('keeps every other Suita December row intact across the notice publication', async () => {
  const days = dateKeys('2026-12-19', 13);
  const collect = async (time: string) =>
    (await winterRecords(days, new Date(time), fetchFixture))
      .filter(r => r.trackId === sources.suitaDec.trackId && !['2026-12-27', '2026-12-28'].includes(r.date))
      .map(({date, status, periods}) => ({date, status, periods}));
  const after = await collect('2026-12-23T01:00Z');
  expect(after).toEqual(await collect('2026-12-21T01:00Z'));
  for (const day of [25, 29, 30, 31]) {
    expect(after.find(r => r.date === '2026-12-' + day)).toMatchObject({
      status: 'unavailable', periods: [{from: null, to: null, status: 'unavailable'}],
    });
  }
});

it('keeps Ono closures through the class navigation update but rejects a changed end date', async () => {
  const page = gunzipSync(read('../official-20261223/ono.html.gz')).toString();
  const collect = async (html: string) =>
    (await winterRecords(dateKeys('2026-12-30', 4), now, async input =>
      String(input) === sources.ono.url ? new Response(html) : fetchFixture(input)))
      .filter(row => row.trackId === sources.ono.trackId);
  const rows = await collect(page);
  expect(rows.map(row => row.date)).toEqual(['2026-12-31', '2027-01-01']);
  expect(rows.map(row => row.status)).toEqual(['unavailable', 'unavailable']);
  expect((await collect(page.replace('12月31日～1月1日', '12月31日～1月2日'))).map(row => row.unknownReason))
    .toEqual(['source_changed', 'source_changed']);
});

it('keeps the December 27 main and auxiliary grids distinct and excludes conditional reserve days', async () => {
  const rows = await winterRecords(dateKeys('2027-01-01', 31), new Date('2026-12-27T13:00Z'), fetchFixture);
  const at = (key: 'hiroshimaJan' | 'auxiliary' | 'kashiwa', day: number) =>
    rows.find(r => r.trackId === sources[key].trackId && r.date.endsWith('-' + String(day).padStart(2, '0')));
  for (const key of ['hiroshimaJan', 'auxiliary'] as const) {
    expect(rows.filter(r => r.trackId === sources[key].trackId && r.status !== 'unknown')).toHaveLength(31);
    for (const day of [1, 2]) expect(at(key, day)?.status).toBe('unavailable');
  }
  expect(at('hiroshimaJan', 12)?.periods.map(p => [p.from, p.to])).toEqual([['07:00', '10:00'], ['12:00', '18:00']]);
  expect(at('auxiliary', 14)?.periods).toMatchObject([{ to: '15:00', conditions: [expect.stringContaining('投てき')] }]);
  expect(at('hiroshimaJan', 14)?.periods[0].to).toBe('18:00');
  expect(at('kashiwa', 19)).toBeUndefined();
  for (const day of [6, 18, 20]) expect(at('kashiwa', day)?.periods).toMatchObject([{ from: '09:00', to: '17:00' }]);
});

it('keeps Urayasu blank cells undecided and limits wheelchair priority to daytime', async () => {
  const january = dateKeys('2027-01-01', 31);
  const rows = (await winterRecords(january, now, fetchFixture)).filter(r => r.trackId === sources.urayasuJan.trackId);
  const at = (day: number) => rows.find(r => r.date === january[day - 1]);
  expect(rows).toHaveLength(18);
  expect(rows.every(r => r.source.url === sources.urayasuJan.url)).toBe(true);
  expect(rows.filter(r => r.status === 'unavailable').map(r => r.date)).toEqual([1, 2, 3, 24, 31].map(d => january[d - 1]));
  expect(at(8)?.periods.map(p => [p.from, p.to])).toEqual([['09:00', '13:00'], ['17:00', '21:00']]);
  expect(at(10)).toBeUndefined();
  expect(at(13)?.periods[0].conditions.join()).toContain('車いす優先');
  expect(at(13)?.periods[1].conditions.join()).not.toContain('車いす優先');
  const changed = await winterRecords([january[7]], now, async url =>
    String(url) === sources.urayasuJan.url ? new Response('changed') : fetchFixture(url));
  expect(changed.find(r => r.trackId === sources.urayasuJan.trackId))
    .toMatchObject({ status: 'unknown', unknownReason: 'source_changed', periods: [] });
});

it('reads only the current Setagaya and Komazawa year-end track rows and exact date boundaries', async () => {
  const rows = await winterRecords(dateKeys('2026-12-27', 10), new Date('2026-12-25T01:00Z'), fetchFixture);
  const setagaya = rows.filter(r => r.trackId === sources.setagayaYearEnd.trackId);
  expect(setagaya.map(r => r.date)).toEqual(['2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02','2027-01-03']);
  expect(setagaya.every(r => r.status === 'unavailable' && r.source.url === sources.setagayaYearEnd.url &&
    r.source.landingPageUrl === sources.setagayaYearEnd.landing)).toBe(true);
  const koma = rows.filter(r => r.trackId === sources.komazawaYearEnd.trackId);
  expect(koma.map(r => [r.date, r.status, r.periods[0].conditions[0]])).toEqual([
    ['2026-12-28','unavailable','exclusive_use'],
    ['2026-12-29','unavailable','exclusive_use'],
    ['2026-12-30','unavailable','maintenance'],
    ['2026-12-31','unavailable','exclusive_use'],
    ['2027-01-01','unavailable','official_closure'],
    ['2027-01-02','unavailable','exclusive_use'],
    ['2027-01-03','available',undefined],
    ['2027-01-04','available',undefined],
  ]);
  const jan3 = koma.find(r => r.date === '2027-01-03')!;
  expect(jan3.periods).toEqual([{from:'09:00',to:'17:00',scope:'full_track',eligibility:'public',status:'available',conditions:[]}]);
  expect(jan3.source).toMatchObject({ url: sources.komazawaYearEnd.url, landingPageUrl: sources.komazawaYearEnd.landing, publicationFormat:'pdf' });
  const jan4 = koma.find(r => r.date === '2027-01-04')!;
  const unknown = { ...jan3, status:'unknown' as const, periods:[], unknownReason:'schedule_not_published' as const };
  const detailed = { ...jan3, status:'unavailable' as const, periods:koma[0].periods };
  expect(applyWinter(unknown, jan3, '2026-12-25')).toBe(jan3);
  expect(applyWinter(detailed, jan3, '2026-12-25')).toBe(detailed);
  expect(jan4.periods).toMatchObject([{from:'13:00',to:'17:00',status:'available'}]);
  const missing = {...unknown,date:jan4.date};
  expect(applyWinter(missing, jan4, '2026-12-28')).toBe(missing);
  const closure = parseKomazawa(gunzipSync(read('../official-20261228/komazawaJan4.html.gz')).toString(),
    {date:jan4.date, now:new Date('2026-12-28T01:00Z')});
  expect(closure.status).toBe('unavailable');
  expect(applyWinter(closure, jan4, '2026-12-28')).toBe(closure);
});

it('requires the current official links and byte-identical holiday documents', async () => {
  const day = ['2027-01-03','2027-01-04'];
  for (const key of ['setagayaYearEnd','komazawaYearEnd'] as const) {
    const source = sources[key];
    for (const failure of ['missing-link','changed-document','offline'] as const) {
      const rows = await winterRecords(day, now, async (url) => {
        if (String(url) === source.landing && failure === 'missing-link') return new Response('<html>年末年始のお知らせ</html>');
        if (String(url) === source.url && failure === 'changed-document') return new Response('new document');
        if (String(url) === source.url && failure === 'offline') throw Error('offline');
        return fetchFixture(url);
      });
      const relevant = rows.filter(r => r.trackId === source.trackId);
      expect(relevant.length).toBe(key === 'setagayaYearEnd' ? 1 : 2);
      expect(relevant.every(r => r.status === 'unknown' && !r.periods.length)).toBe(true);
      expect(relevant[0].unknownReason).toBe(failure === 'offline' ? 'fetch_failed' : 'source_changed');
      const known = {...relevant[0], status:'unavailable' as const, unknownReason:null, periods:[]};
      expect(applyWinter(known, relevant[0], '2026-12-25')).toBe(known);
    }
  }
});

it('does not reuse Ryuhoku winter hours when the cancellation notice changes', async () => {
  const notice = sources.ryuhokuNotice;
  const records = await winterRecords(dateKeys('2026-12-26', 3), new Date('2026-12-26T08:00Z'),
    async url => String(url) === notice.url
      ? new Response(bodies.get(notice.url)!.toString().replace('終日個人利用可能', '個人利用不可'))
      : fetchFixture(url));
  expect(records.filter(r => r.trackId === notice.trackId)).toMatchObject([
    { date: '2026-12-26', status: 'unknown', periods: [], unknownReason: 'source_changed' },
    { date: '2026-12-27', status: 'unknown', periods: [], unknownReason: 'source_changed' },
    { date: '2026-12-28', source: { url: sources.ryuhokuWinter.url } },
  ]);
});


it('supplements only explicitly closed Edogawa and Yanagishima stadium dates', async () => {
  const days = dateKeys('2026-12-27', 10);
  const current = new Date('2026-12-27T03:00Z');
  const rows = await winterRecords(days, current, fetchFixture);
  const edo = rows.filter(r => r.trackId === sources.edogawaYearEnd.trackId);
  const y = rows.filter(r => r.evidence.collector === 'official-schedule-yanagishimaYearEnd');
  expect(edo.map(r => r.date)).toEqual(days.slice(1, 9));
  expect(y.map(r => r.date)).toEqual(['2026-12-30', '2026-12-31']);
  for (const [records, source, publishedAt] of [
    [edo, sources.edogawaYearEnd, '2026-12-24'],
    [y, sources.yanagishimaYearEnd, '2026-12-04'],
  ] as const) {
    for (const row of records) {
      expect(row.status).toBe('unavailable');
      expect(row.periods).toEqual([{from:null,to:null,eligibility:'public',scope:'full_track',status:'unavailable',conditions:['年末年始休場']}]);
      expect(row.source).toMatchObject({url:source.url,publicationFormat:'structured_html',publishedAt});
      expect(row.evidence.sourceHash).toBe(source.sha256);
      const primary = {...row, status:'unknown' as const, unknownReason:'outside_published_period' as const, periods:[]};
      // A dated primary record (even an erroneously open one) cannot override a verified closure.
      const primaryOpen = {...row, status:'available' as const, periods:[{...row.periods[0], from:'09:00',to:'17:00',status:'available' as const}]};
      expect(applyWinter(primary, row, days[0])).toBe(row);
      expect(applyWinter(primaryOpen, row, days[0])).toBe(row);
    }
  }
  expect(rows.filter(r => r.trackId === sources.yanagishimaJan.trackId && r.date.startsWith('2027-01')).map(r => [r.date,r.status])).toEqual([
    ['2027-01-01','unavailable'],['2027-01-02','unavailable'],['2027-01-03','unavailable'],['2027-01-04','available'],['2027-01-05','available']
  ]);
});

it('does not reopen a potential closure when its holiday notice cannot be verified', async () => {
  const date = ['2026-12-30'];
  for (const [key, original, changed] of [
    ['kobeYearEnd','補助競技場、',''],
    ['kobeYearEnd','2027年1月3日','2027年1月2日'],
    ['edogawaYearEnd','12月28日','12月29日'],
    ['yanagishimaYearEnd','総合競技場・庭球場・クラブハウスのご利用は休止','庭球場・クラブハウスのご利用は休止'],
  ] as const) {
    const source = sources[key];
    const html = bodies.get(source.url)!.toString();
    expect(html).toContain(original);
    for (const failure of ['changed','offline','missing'] as const) {
      const rows = await winterRecords(date, now, async url => {
        if (String(url) !== source.url) return fetchFixture(url);
        if (failure === 'offline') throw Error('offline');
        return new Response(failure === 'changed' ? html.replaceAll(original, changed) : '<html><body>other page</body></html>');
      });
      const row = rows.find(r => r.trackId === source.trackId)!;
      expect(row).toMatchObject({status:'unknown',periods:[],unknownReason:failure === 'offline' ? 'fetch_failed' : 'source_changed'});
      const known = {...row, status:'available' as const, unknownReason:null, periods:[]};
      expect(applyWinter(known,row,date[0])).toBe(row);
      const closed={...known,status:'unavailable' as const};
      expect(applyWinter(closed,row,date[0])).toBe(closed);
    }
  }
});

it('checks Shiroyama annual closures independently of the rotating timetable title', async () => {
  const html = gunzipSync(read('../official-20261227/odawara.html.gz')).toString();
  const check = async (body: string) => (await winterRecords(dateKeys('2026-12-28', 8), now,
    async url => String(url) === sources.odawara.url ? new Response(body) : fetchFixture(url)))
    .filter(row => row.trackId === sources.odawara.trackId);
  expect((await check(html)).map(row => row.status)).toEqual(Array(7).fill('unavailable'));
  expect((await check(html.replace('12月28日', '12月29日')))[0].status).toBe('unknown');
});

it('limits Ayase holiday text beyond the weekly grid to the verified bulletin', async () => {
  const html = gunzipSync(read('../official-20261227/ayase.html.gz')).toString();
  const check = async (body: string) => (await winterRecords(dateKeys('2027-01-02', 5), new Date('2026-12-27T03:00Z'),
    async url => String(url) === sources.ayase.url ? new Response(body) : fetchFixture(url)))
    .filter(row => row.trackId === sources.ayase.trackId);
  const next = gunzipSync(read('../official-20261228/ayase.html.gz')).toString();
  const updated = await check(next);
  expect(updated.map(row => row.status)).toEqual(['unavailable', 'unavailable', 'unavailable', 'available', 'available']);
  for (const day of updated.slice(3)) expect(day.periods).toMatchObject([{ from: '07:00', to: '21:00' }]);
  expect((await check(next.replace('終日トラック利用可能', '利用不可'))).slice(2).every(r => r.status === 'unknown')).toBe(true);
  const rows = await check(html);
  expect(rows.map(row => row.status)).toEqual(['unavailable', 'unavailable', 'unavailable', 'available', 'unknown']);
  expect(rows[3].periods).toMatchObject([{ from: '07:00', to: '21:00' }]);
  expect((await check(html.replace('終日トラック利用可能', 'トラック利用不可')))[3].status).toBe('unknown');
});

it('checks both Hiroshima grids against the December 27 links and rejects the former landing page', async () => {
  const days = dateKeys('2026-12-30', 28);
  const checked = new Date('2026-12-27T13:00Z');
  const current = await winterRecords(days, checked, fetchFixture);
  const previous = await winterRecords(days, checked, async (url, init) =>
    String(url) === sources.hiroshimaJan.landing
      ? new Response(new Uint8Array(gunzipSync(read('../official-20261224/hiroshima.html.gz'))))
      : fetchFixture(url, init));
  for (const trackId of [sources.hiroshimaJan.trackId, sources.auxiliary.trackId]) {
    for (const date of days) {
      const source = date.startsWith('2026') ? sources.hiroshimaDec : sources.hiroshimaJan;
      const row = current.find(r => r.trackId === trackId && r.date === date);
      expect(row?.evidence.sourceHash).toBe(source.sha256);
      expect(row?.source.publishedAt).toBe('2026-12-27');
      if (date <= '2027-01-02') expect(row?.status).toBe('unavailable');
      expect(previous.find(r => r.trackId === trackId && r.date === date)?.unknownReason).toBe('source_changed');
    }
  }
});

it('keeps the Hattori Dec 28 recheck separate from the January schedule', async () => {
  const h = sources.hattori;
  const rows = (await winterRecords(dateKeys('2026-12-27', 13), new Date(h.dec28CheckedAt), fetchFixture))
    .filter(r => r.trackId === h.trackId);
  expect(rows[0].source.supplement).toEqual(h.dec27Supplement);
  expect(rows[1].source.supplement).toEqual({ ...h.supplement, checkedAt: h.dec28CheckedAt });
  const week = rows.filter(r => r.date >= '2027-01-04');
  expect(week.map(r => [r.date, r.periods[0].from, r.periods[0].to])).toEqual([
    ['2027-01-04', '13:00', '17:00'], ['2027-01-05', '13:00', '17:00'],
    ['2027-01-06', '13:00', '17:00'], ['2027-01-08', '09:00', '17:00'],
  ]);
  expect(week.every(r => r.source.supplement?.url === h.jan4Supplement.url)).toBe(true);
});

it('keeps Suita monthly restrictions and scopes the replacement notice to January 4–6', async () => {
  const notice = gunzipSync(read('../official-20261228/suita.html.gz')).toString();
  const collect = async (html: string) => (await winterRecords(
    ['2026-12-28', ...dateKeys('2027-01-04', 4)], new Date('2026-12-28T08:00Z'),
    async url => String(url) === sources.suitaExtra.url ? new Response(html) : fetchFixture(url),
  )).filter(row => row.trackId === sources.suitaJan.trackId);
  const rows = await collect(notice);
  expect(rows.map(row => row.periods.map(p => [p.from, p.to]))).toEqual([
    [['20:00','21:00']], [['15:00','17:00'],['20:00','21:00']],
    [['09:00','11:00'],['19:00','21:00']], [['09:00','11:00'],['11:00','13:00'],['15:00','17:00']],
    [['09:00','11:00']],
  ]);
  expect(rows[3].periods[0].conditions.join()).toContain('ジョギング');
  expect(rows[3].periods[1].conditions.join()).toContain('1レーンは走行不可。雨天時');
  expect(rows[3].regular?.source.url).toBe(sources.suitaJan.url);
  expect(rows[3].regular?.periods).toEqual(rows[4].periods);
  expect((await collect(notice.replaceAll('19：00', '20：00')))[2].unknownReason).toBe('source_changed');
});

it('limits the Kobe auxiliary stadium closure to the six dates in the park bulletin', async () => {
  const days = dateKeys('2026-12-28', 8);
  const rows = (await winterRecords(days, now, fetchFixture))
    .filter(row => row.trackId === sources.kobeYearEnd.trackId);
  expect(rows.map(row => row.date)).toEqual(days.slice(1, 7));
  for (const row of rows) {
    expect(row).toMatchObject({
      status: 'unavailable',
      source: { url: sources.kobeYearEnd.url, publishedAt: '2026-12-18' },
      evidence: { sourceHash: sources.kobeYearEnd.sha256 },
    });
    expect(applyWinter({ ...row, status: 'unknown' }, row, days[0])).toBe(row);
  }
});

it('uses only explicit Shiroyama track openings from the linked January–February bulletin', async () => {
  const source = sources.odawaraWinter;
  const days = ['2027-01-04', '2027-01-06', '2027-01-11', '2027-02-11', '2027-02-15'];
  const rows = (await winterRecords(days, now, fetchFixture)).filter(r => r.trackId === source.trackId);
  expect(rows.map(r => r.date)).toEqual(days.slice(2));
  for (const row of rows) {
    expect(row.source).toMatchObject({url: source.url, landingPageUrl: source.landing, publishedAt: '2026-12-27'});
    expect(row.periods).toMatchObject([{from: '09:00', to: row.date === '2027-02-15' ? '12:00' : '21:00', status: 'available'}]);
  }
  expect(rows[2].periods[0].conditions.join()).toContain('電気設備点検');
  for (const changed of [source.landing, source.url]) {
    const records = await winterRecords([days[2]], now, async url =>
      String(url) === changed ? new Response('changed') : fetchFixture(url));
    expect(records.find(r => r.trackId === source.trackId)).toMatchObject({ status: 'unknown', periods: [] });
  }
});

it('checks the January Hattori guide separately from the reviewed week', async () => {
  const h = sources.hattori;
  const html = gunzipSync(read('../official-20270101/hattori.html.gz')).toString();
  const collect = async (guide: string) => (await winterRecords(
    dateKeys('2027-01-01', 8), new Date(h.jan4Recheck.checkedAt),
    async url => String(url) === h.url ? new Response(guide) : fetchFixture(url),
  )).filter(r => r.trackId === h.trackId);
  const rows = await collect(html);
  expect(rows.slice(0, 3).every(r => r.status === 'unavailable')).toBe(true);
  expect(rows.slice(3).map(r => r.date)).toEqual(['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-08']);
  for (const row of rows.slice(3)) {
    expect(row.evidence.sourceHash).toBe(h.janGuideHash);
    expect(row.source.supplement).toEqual(h.jan4Recheck);
  }
  expect((await collect(html.replace('160円', '変更'))).slice(3).every(r => r.unknownReason === 'source_changed')).toBe(true);
});

it('separates February Gion running hours from throwing, exclusive use and uncertain finishes', async () => {
  const landing = gunzipSync(read('../gion-20270101.html.gz'));
  const source = sources.gionFeb;
  const collect = (changed: boolean) => winterRecords(dateKeys('2027-02-01', 28), new Date('2027-01-02T00:00Z'),
    async (url) => String(url) === source.landing ? new Response(new Uint8Array(landing))
      : changed && String(url) === source.url ? new Response('%PDF-changed') : fetchFixture(url));
  const rows = await collect(false);
  const at = (day: string, id = source.trackId) => rows.find(r => r.trackId === id && r.date === '2027-02-' + day);
  const field = sources.field.trackId;
  expect(at('01')?.periods[0].to).toBe('19:00');
  expect(at('03')?.periods[0].to).toBe('21:00');
  expect(at('06')?.status).toBe('unavailable');
  expect(at('04')).toBeUndefined();
  expect(at('03', field)).toBeUndefined();
  expect(at('04', field)?.periods[0]).toMatchObject({ from: '08:30', to: '16:30' });
  expect(at('18', field)?.periods[0]).toMatchObject({ from: '12:30', to: '16:30' });
  expect(at('22', field)?.periods[0].to).toBe('12:30');
  expect(at('26', field)?.periods[0].to).toBe('19:00');
  const invalid = (await collect(true)).filter(r => r.trackId === field || r.trackId === source.trackId);
  expect(invalid).toHaveLength(39);
  expect(invalid.every(r => r.status === 'unknown')).toBe(true);
});
