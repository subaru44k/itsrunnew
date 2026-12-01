import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { collectAvailability } from './collectors';
import { collectAvailabilityRange } from './range';
import { sourceUrls } from './config';

const official = gunzipSync(readFileSync(new URL('./fixtures/yoyogi-20261201-facility.html.gz', import.meta.url))).toString();
const trackId = 'yoyogi-park-athletic-track';
const now = new Date('2026-12-01T01:30:00Z');
const sourceFetch = (html: string): typeof fetch => async input =>
  String(input) === sourceUrls.yoyogi ? new Response(html) : new Response(null, { status: 404 });

it('collects the official December reopening and prioritizes dated closures over recurring sessions', async () => {
  const { datasets } = await collectAvailabilityRange('2026-12-01', 31, { now, fetchImpl: sourceFetch(official) });
  const full = new Set([2, 6, 9, 19, 23]);
  const evening = new Set([1, 4, 5, 8, 18, 22, 25, 26]);
  for (const [i, dataset] of datasets.entries()) {
    const day = i + 1;
    const record = dataset.facilities.find(row => row.trackId === trackId);
    if (day >= 11 && day <= 17 || day >= 29) {
      expect(record, dataset.date).toMatchObject({ status: 'unavailable', periods: [{ status: 'unavailable' }] });
    } else if (full.has(day) || evening.has(day)) {
      expect(record, dataset.date).toMatchObject({
        status: full.has(day) ? 'available' : 'partially_available',
        periods: [{ status: 'available', from: full.has(day) ? '09:00' : '18:00', to: '21:00' }],
      });
    } else {
      expect(record, dataset.date).toMatchObject({ status: 'unknown', unknownReason: 'insufficient_information', periods: [] });
    }
  }
});

it('checks the January boundary and requires the current reopening and suspension text', async () => {
  const get = async (date: string, html = official) =>
    (await collectAvailability(date, { now, fetchImpl: sourceFetch(html) })).find(record => record.trackId === trackId);
  expect(await get('2027-01-03')).toMatchObject({ status: 'unavailable' });
  expect(await get('2027-01-05')).toMatchObject({ status: 'partially_available' });
  expect(await get('2026-12-01', official.replace('一般利用は12月から再開', '一般利用の再開日は未定'))).toMatchObject({ status: 'unknown' });
  expect(await get('2026-12-11', official.replace('１２月１７日(木)', '１２月１８日(金)'))).toMatchObject({ status: 'unknown' });
});
