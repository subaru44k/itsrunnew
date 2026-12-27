import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { aiFacilities, buildAiPacket } from './ai-sources';
import { reviewedHiroshimaReading } from './reviewed-hiroshima';
import { digest } from './ai-runtime';

const facility = aiFacilities.find(item => item.key === 'hiroshima')!;
const host = 'https://www.sports-or.city.hiroshima.jp';
const landing = facility.landing;
const assets = `${host}/application/files`;
const notice = `${landing}/info/12yue-bu-zhu-jing-ji-chang-ge-ren-li-yong-ke-neng-ri-noozhi-rase`;
const schedule = `${assets}/6617/9523/0209/kouiki202612.pdf`;
const calendar = `${assets}/1517/9558/2432/2.png`;
const fixtures = new Map([
  [landing, 'home.html.gz'],
  [`${landing}/use/senyo-2`, 'policy.html.gz'],
  [notice, 'notice.html.gz'],
  [schedule, 'schedule.pdf'],
  [calendar, 'calendar.png'],
  [`${assets}/4217/9558/2382/4.png`, 'rules.png'],
]);
const now = new Date('2026-12-01T01:30:00Z');
const fetchFixture = (afterRollover: boolean, featuredOnly = false): typeof fetch => async input => {
  const url = String(input);
  if (featuredOnly && (url === landing || url === `${landing}/info`)) {
    const name = url === landing ? 'home' : 'index';
    const data = readFileSync(new URL(`./fixtures/hiroshima-20261216-${name}.html.gz`, import.meta.url));
    return new Response(Uint8Array.from(gunzipSync(data)));
  }
  const name = afterRollover && url === notice ? 'notice-no-november.html.gz' :
    afterRollover && url === `${landing}/use/senyo-2` ? 'policy-no-november.html.gz' : fixtures.get(url);
  if (!name) throw new Error(`Unexpected source: ${String(input)}`);
  const data = readFileSync(new URL(`./fixtures/hiroshima-20261201-${name}`, import.meta.url));
  return new Response(Uint8Array.from(name.endsWith('.gz') ? gunzipSync(data) : data));
};

it.each([
  ['original', false, false],
  ['after the schedule navigation rollover', true, false],
  ['with only an undated featured link on the homepage', true, true],
] as const)('reads all 31 days from the official packet %s', async (_, afterRollover, featuredOnly) => {
  const packet = await buildAiPacket(facility, ['2026-12-01', '2027-01-01'], now, fetchFixture(afterRollover, featuredOnly));
  expect(packet.sources.at(-1)).toMatchObject({
    name: 'hiroshima-notice-publication.txt',
    url: featuredOnly ? `${landing}/info` : landing,
    content: expect.stringContaining('2026年12月01日'),
  });
  const result = reviewedHiroshimaReading(packet);
  expect(result?.publishedAt).toBe('2026-12-01');
  expect(result?.rows.size).toBe(62);
  const expectedStarts = [
    '09', '09', null, '09', '17', '17', '09', '09', '12', null,
    '17', '17', '17', '17', '09', '09', null, '09', '17', '17',
    '09', '17', '17', null, '17', '09', '09', '09', null, null, null,
  ];
  for (const [index, hour] of expectedStarts.entries()) {
    const date = `2026-12-${String(index + 1).padStart(2, '0')}`;
    const row = result?.rows.get(date);
    expect(row?.status, date).toBe(hour === null ? 'unavailable' : hour === '09' ? 'available' : 'partially_available');
    expect(row?.periods.map(({ start, end }) => [start, end]), date).toEqual(hour === null ? [] : [[`${hour}:00`, '21:00']]);
    if (hour !== null) {
      expect(row?.conditions.join(' ')).toMatch(/事前予約不要.*大人220円.*高校生以下110円/);
      expect(row?.conditions.join(' ')).toMatch(/芝生帯は立入・利用不可/);
    }
  }
  expect(result?.rows.get('2027-01-01')).toMatchObject({ status: 'unknown', unknown_reason: 'outside_published_period' });
  expect(reviewedHiroshimaReading({ ...packet, dates: ['2027-12-26'] })?.rows.get('2027-12-26')?.status).toBe('unknown');

  for (const source of packet.sources) {
    const changed = { ...source, hash: 'changed', originalPdfHash: 'changed' };
    expect(reviewedHiroshimaReading({ ...packet, sources: packet.sources.map(item => item === source ? changed : item) })).toBeNull();
    expect(reviewedHiroshimaReading({ ...packet, sources: packet.sources.filter(item => item !== source) })).toBeNull();
  }
  const updatedPolicy = packet.sources[0].content.replace('陸上種目のみ', '団体利用のみ');
  expect(updatedPolicy).not.toBe(packet.sources[0].content);
  expect(reviewedHiroshimaReading({
    ...packet,
    sources: [{ ...packet.sources[0], content: updatedPolicy, hash: digest(updatedPolicy) }, ...packet.sources.slice(1)],
  })).toBeNull();
  expect(reviewedHiroshimaReading({ ...packet, trackId: 'different-track' })).toBeNull();
});

it('keeps Dec 25 evening only when January events join the December personal calendar', async () => {
  const january = `${assets}/3617/9783/1179/kouiki202701.pdf`;
  const pages = new Map([[landing, 0], [landing + '/use/senyo-2', 1], [notice, 4], [landing + '/info', 7]]);
  const packet = await buildAiPacket(facility, ['2026-12-25', '2027-01-01'], new Date('2026-12-25T01:00Z'), async input => {
    const url = String(input);
    const index = pages.get(url);
    if (index === undefined && url !== january) return fetchFixture(false)(input);
    const name = url === january ? 'kouiki202701.pdf' : `kouiki${index}.html.gz`;
    const data = readFileSync(new URL('./fixtures/official-20261225/' + name, import.meta.url));
    return new Response(Uint8Array.from(url === january ? data : gunzipSync(data)));
  });
  const rows = reviewedHiroshimaReading(packet)?.rows;
  expect(rows?.get('2026-12-25')?.periods).toMatchObject([{ start: '17:00', end: '21:00' }]);
  expect(rows?.get('2026-12-26')?.periods[0].start).toBe('09:00');
  expect(rows?.get('2027-01-04')?.status).toBe('unknown');
  expect([...rows!.values()].filter(r => r.date.startsWith('2027') && r.status === 'unavailable')
    .map(r => r.date.slice(-2))).toEqual(['01', '02', '03', '07', '14', '21', '28']);
  const pdf = packet.sources.find(s => s.url === january)!;
  expect(rows?.get('2027-01-01')?.evidence[0].source).toBe(pdf.name);
  expect(reviewedHiroshimaReading({ ...packet, sources: packet.sources.map(s =>
    s === pdf ? { ...s, originalPdfHash: digest('changed') } : s) })).toBeNull();
});

it('retains December when the January personal calendar arrives, including split sessions', async () => {
  const files = new Map([
    [landing, '27/home.html.gz'], [landing + '/use/senyo-2', '25/kouiki1.html.gz'],
    [notice, '25/kouiki4.html.gz'], [notice.replace('/12yue', '/1yue'), '27/january.html.gz'],
    [assets + '/3617/9783/1179/kouiki202701.pdf', '25/kouiki202701.pdf'],
    [assets + '/6417/9817/9261/2.png', '27/hiroshima.png'], [assets + '/4217/9817/9311/3.png', '27/rules.png'],
  ]);
  const packet = await buildAiPacket(facility, ['2026-12-27', '2027-01-26'], new Date('2026-12-27T04:00Z'), async input => {
    const file = files.get(String(input));
    if (!file) return fetchFixture(false)(input);
    const data = readFileSync(new URL('./fixtures/official-202612' + file, import.meta.url));
    return new Response(Uint8Array.from(file.endsWith('.gz') ? gunzipSync(data) : data));
  });
  const rows = reviewedHiroshimaReading(packet)?.rows;
  for (const day of ['2026-12-27', '2026-12-28', '2027-01-06'])
    expect(rows?.get(day)?.periods).toMatchObject([{ start: '09:00', end: '21:00' }]);
  expect(rows?.get('2027-01-04')?.periods[0].start).toBe('17:00');
  expect(rows?.get('2027-01-07')?.status).toBe('unavailable');
  for (const day of ['20', '27']) expect(rows?.get('2027-01-' + day)?.periods)
    .toMatchObject([{ start: '09:00', end: '13:00' }, { start: '17:00', end: '21:00' }]);
  expect(reviewedHiroshimaReading({ ...packet, sources: packet.sources.filter(s => !s.url.endsWith('/3.png')) })).toBeNull();
});
