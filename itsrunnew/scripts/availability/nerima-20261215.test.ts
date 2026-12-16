import { describe, expect, it } from 'vitest';
import { gunzipSync } from 'node:zlib';
import { readFile } from 'node:fs/promises';
import { createPdfCollector, pdfSourceConfigs } from './pdf';

import { nerimaGuideUrl, nerimaDecember15PdfHash, reviewedNerimaPdf } from './nerima-reviewed';

const config = pdfSourceConfigs.find(c => c.trackId === 'nerima-general-sports-park')!;
const currentUrl = 'https://www.city.nerima.tokyo.jp/shisetsu/koen/undo/nerima.files/20261215souun_kaihoujoukyou2.pdf';
const fixture = (name: string) => readFile(new URL(`./fixtures/${name}`, import.meta.url));
const fetchImpl = async (input: string | URL | Request) => {
  const url = String(input);
  if (url === config.landingPageUrl) return new Response(gunzipSync(await fixture('nerima-20261215.html.gz')));
  if (url !== nerimaGuideUrl && url !== currentUrl) throw new Error(`Unexpected official source: ${url}`);
  return new Response(await fixture(url === nerimaGuideUrl ? 'nerima-opening-guide.pdf' : 'nerima-20261215.pdf'), { headers: { 'content-type': 'application/pdf' } });
};

// Independent transcription of all seven dates / 21 cells from the PDF and legend.
const reviewed = [
  ['2026-12-15', 'partially_available', ['half', 'green', 'reserved']],
  ['2026-12-16', 'partially_available', ['half', 'half', 'reserved']],
  ['2026-12-17', 'partially_available', ['reserved', 'green', 'reserved']],
  ['2026-12-18', 'partially_available', ['track', 'reserved', 'track']],
  ['2026-12-19', 'unavailable', ['reserved', 'reserved', 'reserved']],
  ['2026-12-20', 'unavailable', ['reserved', 'reserved', 'reserved']],
  ['2026-12-21', 'partially_available', ['reserved', 'green', 'half']],
] as const;

describe('Nerima reviewed December 15–21 official weekly image', () => {
  it('discovers the current link and preserves every date, time and restriction', async () => {
    const collector = createPdfCollector(fetchImpl as typeof fetch);
    for (const [date, status, slots] of reviewed) {
      const result = await collector.collect(config, date, new Date('2026-12-16T01:30:00Z'));
      expect(result).toMatchObject({ pdfUrl: currentUrl, sourceHash: nerimaDecember15PdfHash, publishedAt: '2026-12-15', status, unknownReason: undefined });
      expect(result.periods.map(p => [p.from, p.to])).toEqual([['09:00', '12:00'], ['12:00', '15:00'], ['15:00', '17:00']]);
      expect(result.periods.map(p => p.status)).toEqual(slots.map(slot => slot === 'reserved' ? 'unavailable' : 'available'));
      expect(result.periods.map(p => p.scope)).toEqual(slots.map(slot => slot === 'green' || slot === 'half' ? 'lane_subset' : 'full_track'));
      expect(result.periods.every(p => p.eligibility === 'public')).toBe(true);
      for (let i = 0; i < 3; i++) {
        const conditions = result.periods[i].conditions.join();
        if (slots[i] === 'reserved') expect(conditions).toContain('団体貸切');
        else if (slots[i] === 'green') {
          expect(conditions).toContain('緑レーンのみ');
          expect(conditions).toContain('陸上競技の練習・幅跳びレーンは利用不可');
          expect(conditions).toContain('ジョギング・ウォーキング可');
        } else if (slots[i] === 'track') {
          expect(conditions).toContain('トラック優先');
          expect(conditions).toContain('ボール類の使用不可');
        } else {
          expect(conditions).toContain('半面のみ');
          expect(conditions).toContain('団体利用区画には入れません');
        }
      }
      expect(result.warnings.join()).toContain('団体で施設を占有しない');
    }
    for (const date of ['2026-12-14', '2026-12-22', '2027-12-15']) {
      expect(await collector.collect(config, date, new Date())).toMatchObject({ status: 'unknown', periods: [], unknownReason: 'outside_published_period' });
    }
  });
  it('rejects an unreviewed image or legend instead of inheriting the reviewed week', async () => {
    for (const changedUrl of [currentUrl, nerimaGuideUrl]) {
      const collector = createPdfCollector((async input => {
        const response = await fetchImpl(input);
        if (String(input) !== changedUrl) return response;
        return new Response(Buffer.concat([Buffer.from(await response.arrayBuffer()), Buffer.from('\n% changed\n')]), { headers: { 'content-type': 'application/pdf' } });
      }) as typeof fetch);
      await expect(collector.collect(config, '2026-12-15', new Date())).rejects.toMatchObject({ reason: 'source_changed' });
    }
    expect(reviewedNerimaPdf('sha256:unreviewed', '2026-12-15')).toBeNull();
  });
});
