import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, it, vi } from 'vitest';
import { collectAdditionalAvailability } from './additional';
import { aiFacilities, buildAiPacket } from './ai-sources';
import { digest } from './ai-runtime';
import { readHiratsukaTable } from './hiratsuka-table';

const config = aiFacilities.find(source => source.key === 'hiratsuka')!;
const html = gunzipSync(readFileSync(new URL('./fixtures/hiratsuka-20261218.html.gz', import.meta.url))).toString('utf8');
const now = new Date('2026-12-18T01:35:00Z');
const dates = Array.from({ length: 70 }, (_, day) => new Date(Date.UTC(2026, 11, 13 + day)).toISOString().slice(0, 10));
const fetchImpl = (async (input: string | URL | Request) =>
  String(input) === config.landing ? new Response(html) : new Response('', { status: 404 })) as typeof fetch;
const packet = await buildAiPacket(config, dates, now, fetchImpl);

it('publishes the 68-day renovation closure from the new summary table without model inference', async () => {
  const apiFetchImpl = vi.fn<typeof fetch>();
  const records = (await collectAdditionalAvailability(dates, { now, fetchImpl, apiFetchImpl, apiKey: '' }))
    .filter(record => record.trackId === config.trackId);
  expect(records.map(record => record.date)).toEqual(dates);
  expect(records[0].date).toBe('2026-12-13');
  expect(records.at(-1)?.date).toBe('2027-02-20');
  const closure = records.slice(1, -1);
  expect(closure).toHaveLength(68);
  for (const record of closure) {
    expect(record).toMatchObject({
      status: 'unavailable', unknownReason: null,
      source: { url: config.landing, publishedAt: '2026-12-18' },
      evidence: { parserVersion: 'hiratsuka-table-v6', sourceHash: expect.stringMatching(/^sha256:/) },
    });
    expect(record.periods).toEqual([]);
    expect(record.warnings.join()).toContain('工事期間は予定');
  }
  for (const record of [records[0], records.at(-1)]) {
    expect(record).toMatchObject({ status: 'unknown', unknownReason: 'outside_published_period', periods: [] });
  }
  expect(apiFetchImpl).not.toHaveBeenCalled();
});

it('requires the reviewed notice, summary row, update date and operating rules', () => {
  const original = packet.sources[0].content;
  for (const [before, after] of [
    ['2月19日', '2月20日'],
    ['改修工事\n改修工事\n改修工事', '改修工事\n可\n改修工事'],
    ['2月中旬', '2月下旬'],
    ['2026年12月18日', '2026年12月32日'],
    ['2026年12月18日', '2027年2月20日'],
    ['ご利用できます。', 'ご利用できません。'],
  ]) {
    const content = original.replace(before, after);
    expect(content).not.toBe(original);
    expect(readHiratsukaTable({ ...packet, sources: [{ ...packet.sources[0], content, hash: digest(content) }] })).toBeNull();
  }
});

it('accepts the December 23 construction summary only with its matching notice and all three closed cells', async () => {
  const body = gunzipSync(readFileSync(new URL('./fixtures/hiratsuka-20261223.html.gz', import.meta.url)));
  const current = await buildAiPacket(config, dates, new Date('2026-12-23T08:00Z'), async () => new Response(new Uint8Array(body)));
  const result = readHiratsukaTable(current);
  expect(result?.publishedAt).toBe('2026-12-23');
  expect(dates.map(date => result?.rows.get(date)?.status)).toEqual(['unknown', ...Array(68).fill('unavailable'), 'unknown']);
  const source = current.sources[0];
  for (const token of ['2月19日', '2月中旬まで', '改修工事', '8時から12時', '次回更新']) {
    const content = source.content.replace(token, '変更');
    expect(content).not.toEqual(source.content);
    expect(readHiratsukaTable({ ...current, sources: [{ ...source, content, hash: digest(content) }] })).toBeNull();
  }
});
