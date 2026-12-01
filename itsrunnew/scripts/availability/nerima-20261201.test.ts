import { describe, expect, it } from 'vitest';
import { gunzipSync } from 'node:zlib';
import { readFile } from 'node:fs/promises';
import { createPdfCollector, pdfSourceConfigs } from './pdf';
import { nerimaGuideUrl, nerimaDecember1PdfHash, reviewedNerimaPdf } from './nerima-reviewed';
const config = pdfSourceConfigs.find(c => c.trackId === 'nerima-general-sports-park')!;
const currentUrl = 'https://www.city.nerima.tokyo.jp/shisetsu/koen/undo/nerima.files/20261201souun_kaihoujoukyou2.pdf';
const fixture = (name: string) => readFile(new URL(`./fixtures/${name}`, import.meta.url));
const fetchImpl = async (input: string | URL | Request) => {
  const url = String(input);
  if (url === config.landingPageUrl) return new Response(gunzipSync(await fixture('nerima-20261201.html.gz')));
  if (url !== nerimaGuideUrl && url !== currentUrl) throw new Error(`Unexpected official source: ${url}`);
  return new Response(await fixture(url === nerimaGuideUrl ? 'nerima-opening-guide.pdf' : 'nerima-20261201.pdf'), { headers: { 'content-type': 'application/pdf' } });
};
// Independent transcription of all seven dates / 21 cells from the PDF and legend.
const reviewed = [
 ['2026-12-01', 'partially_available', ['unavailable','available','unavailable'], ['full_track','lane_subset','full_track']],
 ['2026-12-02', 'partially_available', ['available','available','unavailable'], ['full_track','lane_subset','full_track']],
 ['2026-12-03', 'unavailable', ['unavailable','unavailable','unavailable'], ['full_track','full_track','full_track']],
 ['2026-12-04', 'partially_available', ['available','available','available'], ['lane_subset','lane_subset','lane_subset']],
 ['2026-12-05', 'unavailable', ['unavailable','unavailable','unavailable'], ['full_track','full_track','full_track']],
 ['2026-12-06', 'unavailable', ['unavailable','unavailable','unavailable'], ['full_track','full_track','full_track']],
 ['2026-12-07', 'partially_available', ['unavailable','unavailable','available'], ['full_track','full_track','lane_subset']],
] as const;
describe('Nerima reviewed December 1–7 official weekly image', () => {
  it('discovers the current link and preserves every date, time and restriction', async () => {
    const collector = createPdfCollector(fetchImpl as typeof fetch);
    for (const [date, status, statuses, scopes] of reviewed) {
      const result = await collector.collect(config, date, new Date('2026-12-01T02:10:00Z'));
      expect(result).toMatchObject({ pdfUrl: currentUrl, sourceHash: nerimaDecember1PdfHash, publishedAt: '2026-12-01', status, unknownReason: undefined });
      expect(result.periods.map(p => [p.from, p.to])).toEqual([['09:00', '12:00'], ['12:00', '15:00'], ['15:00', '17:00']]);
      expect(result.periods.map(p => p.status)).toEqual(statuses);
      expect(result.periods.map(p => p.scope)).toEqual(scopes);
      expect(result.periods.every(p => p.eligibility === 'public')).toBe(true);
      for (let i = 0; i < 3; i++) {
        const conditions = result.periods[i].conditions.join();
        if (statuses[i] === 'unavailable') expect(conditions).toContain('団体貸切');
        else if (i === 1 && date !== '2026-12-04') {
          expect(conditions).toContain('緑レーンのみ');
          expect(conditions).toContain('陸上競技の練習・幅跳びレーンは利用不可');
          expect(conditions).toContain('ジョギング・ウォーキング可');
        } else if (scopes[i] === 'full_track') {
          expect(conditions).toContain('トラック優先');
          expect(conditions).toContain('ボール類の使用不可');
        } else {
          expect(conditions).toContain('半面のみ');
          expect(conditions).toContain('団体利用区画には入れません');
        }
      }
      expect(result.warnings.join()).not.toContain('18時');
    }
    for (const date of ['2026-11-30', '2026-12-08', '2027-12-01']) expect(await collector.collect(config, date, new Date())).toMatchObject({ status: 'unknown', periods: [], unknownReason: 'outside_published_period' });
  });
  it('rejects an unreviewed image or legend instead of inheriting the reviewed week', async () => {
    for (const changedUrl of [currentUrl, nerimaGuideUrl]) {
      const collector = createPdfCollector((async input => {
        const response = await fetchImpl(input);
        if (String(input) !== changedUrl) return response;
        return new Response(Buffer.concat([Buffer.from(await response.arrayBuffer()), Buffer.from('\n% changed\n')]), { headers: { 'content-type': 'application/pdf' } });
      }) as typeof fetch);
      await expect(collector.collect(config, '2026-12-01', new Date())).rejects.toMatchObject({ reason: 'source_changed' });
    }
    expect(reviewedNerimaPdf('sha256:unreviewed', '2026-11-05')).toBeNull();
  });
});
