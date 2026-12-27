import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { kohnodaiClosure } from './collectors';

const original = gunzipSync(readFileSync(new URL('./fixtures/kohnodai-closure-20261227.html.gz', import.meta.url))).toString();
const check = (date: string, html = original, status = 200) => kohnodaiClosure({
  now: new Date('2026-12-27T13:50:00Z'), date, fetchImpl: async () => new Response(html, { status }),
});

it('covers the 23 affected January dates and stops at the city notice boundaries', async () => {
  for (const date of ['2027-01-03', '2027-04-01']) expect(await check(date)).toBeNull();
  for (const date of [...Array.from({ length: 23 }, (_, i) => `2027-01-${String(i + 4).padStart(2, '0')}`), '2027-03-31']) {
    expect(await check(date)).toMatchObject({
      trackId: 'ichikawa-kohnodai-athletic-stadium', status: 'unavailable',
      source: { url: 'https://www.city.ichikawa.lg.jp/page/4184.html', publicationFormat: 'structured_html' },
      periods: [{ from: null, to: null, status: 'unavailable', conditions: ['facility_renovation'] }],
    });
  }
});

it('requires the original notice even if the monthly schedule is gone', async () => {
  for (const html of [original.replace('1月4日', '1月5日'), original + '<p>訂正：工事延期</p>']) {
    expect(await check('2027-01-04', html)).toMatchObject({ status: 'unknown', periods: [], unknownReason: 'source_changed' });
  }
  expect(await check('2027-01-04', '', 404)).toMatchObject({ status: 'unknown', periods: [], unknownReason: 'fetch_failed' });
});
