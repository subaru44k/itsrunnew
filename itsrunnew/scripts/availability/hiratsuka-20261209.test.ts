import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { buildAiPacket, aiFacilities } from './ai-sources';
import { digest } from './ai-runtime';
import { readHiratsukaTable } from './hiratsuka-table';

const config = aiFacilities.find(source => source.key === 'hiratsuka')!;
const raw = gunzipSync(readFileSync(new URL('./fixtures/hiratsuka-20261209.html.gz', import.meta.url)));
const closureDays = Array.from({ length: 68 }, (_, day) => new Date(Date.UTC(2026, 11, 14 + day)).toISOString().slice(0, 10));
const dates = ['2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', ...closureDays, '2027-02-20'];
const packet = await buildAiPacket(config, dates, new Date('2026-12-09T01:36:00Z'), async () => new Response(raw));

it('preserves all fifteen printed slots and the independently dated renovation notice', () => {
  const result = readHiratsukaTable(packet)!;
  expect(result.publishedAt).toBe('2026-12-09');
  for (const day of [9, 10, 11]) {
    const row = result.rows.get(`2026-12-${String(day).padStart(2, '0')}`)!;
    expect(row.status).toBe('available');
    expect(row.periods.map(period => [period.start, period.end])).toEqual([
      ['08:00', '12:00'], ['12:00', '13:00'], ['13:00', day === 11 ? '20:00' : '19:00'],
    ]);
    expect(row.conditions.join()).toContain('スパイク');
  }
  for (const date of ['2026-12-12', '2026-12-13']) {
    expect(result.rows.get(date)).toMatchObject({ status: 'unavailable', periods: [], evidence: [{ quote_or_symbol: '不可／不可／不可' }] });
  }
  expect(closureDays.at(-1)).toBe('2027-02-19');
  for (const date of closureDays) {
    expect(result.rows.get(date)).toMatchObject({ status: 'unavailable', periods: [], evidence: [{ location: '共用利用予定表 お知らせ' }] });
    expect(result.rows.get(date)?.conditions.join()).toContain('工事期間は予定');
  }
  for (const date of ['2026-12-08', '2027-02-20']) {
    expect(result.rows.get(date)).toMatchObject({ status: 'unknown', unknown_reason: 'outside_published_period' });
  }
});

it('fails closed on changed notices, footnotes or a schedule that contradicts the closure', () => {
  const original = packet.sources[0].content;
  for (const content of [
    original.replace('2月中旬', '2月下旬'),
    original.replace('2月19日', '2月20日'),
    original.replace('※次回更新は2月中旬を予定しています。', '14日(月曜日)\n可\n可\n可'),
  ]) {
    expect(content).not.toBe(original);
    expect(readHiratsukaTable({ ...packet, sources: [{ ...packet.sources[0], content, hash: digest(content) }] })).toBeNull();
  }
});
