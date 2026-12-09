import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { createPdfCollector, extractPdf, pdfSourceConfigs } from './pdf';

const config = pdfSourceConfigs.find(source => source.trackId === 'kanagawa-prefectural-sports-center-track')!;
const januaryUrl = 'https://www.pref.kanagawa.jp/documents/65520/1gatureiwa9.pdf';
const decemberUrl = 'https://www.pref.kanagawa.jp/documents/65520/reiwa812gatu.pdf';
const januaryHash = 'sha256:692d79040082b268c724c467e240c38f9267d639cef04cc5919b7fb27247b840';
const fixture = (name: string) => readFile(new URL(`./fixtures/${name}`, import.meta.url));
const headers = { 'content-type': 'application/pdf' };
const now = new Date('2026-12-09T01:30:00Z');
const fetchImpl: typeof fetch = async (input) => {
  const url = String(input);
  if (url === config.landingPageUrl) return new Response(gunzipSync(await fixture('kanagawa-20261208.html.gz')));
  if (url === januaryUrl) return new Response(await fixture('kanagawa-202701.pdf'), { headers });
  if (url === decemberUrl) return new Response(await fixture('kanagawa-202612.pdf'), { headers });
  throw new Error(`Unexpected official source: ${url}`);
};

describe('Kanagawa Sports Center primary track winter schedule', () => {
  it('reproduces the extraction failure and validates both slots of every reviewed January date', async () => {
    await expect(extractPdf(await fixture('kanagawa-202701.pdf'))).rejects.toMatchObject({ reason: 'extraction_failed' });
    const collector = createPdfCollector(fetchImpl);
    const blankDays = [1, 2, 3, 4, 12, 18, 25];
    const closedDays = [5, 6, 9, 10, 11, 16, 17, 23, 24, 30];
    const afternoonOnly = [7, 15];
    for (let day = 1; day <= 31; day++) {
      const date = `2027-01-${String(day).padStart(2, '0')}`;
      const status = blankDays.includes(day) ? 'unknown' : closedDays.includes(day) ? 'unavailable'
        : afternoonOnly.includes(day) ? 'partially_available' : 'available';
      const morning = status === 'partially_available' ? 'unavailable' : status;
      const afternoon = status === 'partially_available' ? 'available' : status;
      const result = await collector.collect(config, date, now);
      expect(result).toMatchObject({
        status, pdfUrl: januaryUrl, sourceHash: januaryHash, publishedAt: '2026-12-08',
        periods: [{ from: '09:00', to: '12:00', status: morning }, { from: '13:00', to: '17:00', status: afternoon }],
      });
      if (status === 'unknown') expect(result.unknownReason).toBe('insufficient_information');
      for (const slot of result.periods.filter(period => period.status === 'available')) {
        expect(slot.conditions).toContain('annual_pass_required_for_individual_use');
      }
    }
  });

  it('finds the real December columns and preserves each cell, including the auxiliary-track star and blank days', async () => {
    const collector = createPdfCollector(fetchImpl);
    const blankDays = [7, 14, 21, 28, 29, 30, 31];
    const closedDays = [5, 6, 12, 13, 19, 20];
    for (let day = 1; day <= 31; day++) {
      const date = `2026-12-${String(day).padStart(2, '0')}`;
      const first = blankDays.includes(day) ? 'unknown' : closedDays.includes(day) || day === 9 || day === 17 ? 'unavailable' : 'available';
      const second = day === 9 || day === 17 ? 'available' : first;
      const result = await collector.collect(config, date, now);
      expect(result.pdfUrl).toBe(decemberUrl);
      expect(result.periods.map(period => period.status), date).toEqual([first, second]);
    }
  });

  it('does not apply the reviewed raster table to a changed file, different URL, or other month', async () => {
    const changed = createPdfCollector(async input => {
      if (String(input) !== januaryUrl) return fetchImpl(input);
      return new Response(Buffer.concat([await fixture('kanagawa-202701.pdf'), Buffer.from('\n% changed\n')]), { headers });
    });
    await expect(changed.collect(config, '2027-01-07', now)).rejects.toMatchObject({ reason: 'extraction_failed' });

    const moved = createPdfCollector(async input => String(input) === config.landingPageUrl
      ? new Response('<a href="/different.pdf">予定表（令和9年1月分）</a>')
      : fetchImpl(januaryUrl));
    await expect(moved.collect(config, '2027-01-07', now)).rejects.toMatchObject({ reason: 'extraction_failed' });
    await expect(createPdfCollector(fetchImpl).collect(config, '2027-02-01', now)).rejects.toMatchObject({ reason: 'schedule_not_published' });
  });
});
