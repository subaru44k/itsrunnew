import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { collectAvailability } from './collectors';
import { sourceUrls } from './config';

const html = gunzipSync(readFileSync(new URL('./fixtures/yoyogi-20261201-reopened-facility.html.gz', import.meta.url))).toString();
const now = new Date('2026-12-01T05:00:00Z');
const yoyogi = async (date: string, body = html) => {
  const fetchImpl: typeof fetch = async input => String(input) === sourceUrls.yoyogi
    ? new Response(body) : new Response(null, { status: 404 });
  return (await collectAvailability(date, { now, fetchImpl })).find(record => record.trackId === 'yoyogi-park-athletic-track');
};

it('reads the official reopening wording while keeping the inspection and year-end closures', async () => {
  expect(await yoyogi('2026-12-02')).toMatchObject({ status: 'available', periods: [{ from: '09:00', to: '21:00' }] });
  expect(await yoyogi('2026-12-04')).toMatchObject({ status: 'partially_available', periods: [{ from: '18:00', to: '21:00' }] });
  expect(await yoyogi('2026-12-16')).toMatchObject({ status: 'unavailable', periods: [{ conditions: ['certification_renewal_construction'] }] });
  expect(await yoyogi('2026-12-29')).toMatchObject({ status: 'unavailable', periods: [{ conditions: ['year_end_closure'] }] });
  expect(await yoyogi('2026-12-02', html.replace('利用を再開いたします', '利用を停止いたします'))).toMatchObject({ status: 'unknown' });
});
