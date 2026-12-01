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
const fetchFixture = (afterRollover: boolean): typeof fetch => async input => {
  const url = String(input);
  const name = afterRollover && url === notice ? 'notice-no-november.html.gz' :
    afterRollover && url === `${landing}/use/senyo-2` ? 'policy-no-november.html.gz' : fixtures.get(url);
  if (!name) throw new Error(`Unexpected source: ${String(input)}`);
  const data = readFileSync(new URL(`./fixtures/hiroshima-20261201-${name}`, import.meta.url));
  return new Response(Uint8Array.from(name.endsWith('.gz') ? gunzipSync(data) : data));
};

it.each([false, true])('reads all 31 days from the official packet before and after the archive links roll over (%s)', async afterRollover => {
  const packet = await buildAiPacket(facility, ['2026-12-01', '2027-01-01'], now, fetchFixture(afterRollover));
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
