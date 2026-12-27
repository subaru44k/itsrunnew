import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { kohnodaiClosure } from './collectors';

const original = gunzipSync(readFileSync(new URL('./fixtures/kohnodai-closure-20261227.html.gz', import.meta.url))).toString();
const check = (date: string, html = original, status = 200) => kohnodaiClosure({
  now: new Date('2026-12-27T13:50:00Z'), date, fetchImpl: async () => new Response(html, { status }),
});

it('covers the 23 affected January dates and stops at the city notice boundaries', async () => {
  for (const date of ['2026-12-27', '2027-04-01']) expect(await check(date)).toBeNull();
  for (const date of [...Array.from({ length: 23 }, (_, i) => `2027-01-${String(i + 4).padStart(2, '0')}`), '2027-03-31']) {
    expect(await check(date)).toMatchObject({
      trackId: 'ichikawa-kohnodai-athletic-stadium', status: 'unavailable',
      source: { url: 'https://www.city.ichikawa.lg.jp/page/4184.html', publicationFormat: 'structured_html' },
      periods: [{ from: null, to: null, status: 'unavailable', conditions: ['facility_renovation'] }],
    });
  }
});

it('requires the original notice even if the monthly schedule is gone', async () => {
  for (const html of [original.replace('1月4日', '1月5日'), original.replace('市川市スポーツセンター内', '市川市スポーツセンター内（訂正：工事延期）'),
    original.replace('/page/4185.html', '/page/9999.html'), original + original, original.replace('<div id="main_header">', '<!--<div id="main_header">')]) {
    expect(await check('2027-01-04', html)).toMatchObject({ status: 'unknown', periods: [], unknownReason: 'source_changed' });
  }
  expect(await check('2027-01-04', '', 404)).toMatchObject({ status: 'unknown', periods: [], unknownReason: 'fetch_failed' });
});

it('requires both the stadium policy and the city holiday table for each year-end closure', async () => {
  const table = gunzipSync(readFileSync(new URL('./fixtures/kohnodai-holiday-20261219.html.gz', import.meta.url))).toString();
  const holiday = (date: string, stadium = original, bulletin = table) => kohnodaiClosure({
    now: new Date('2026-12-27T14:00:00Z'), date,
    fetchImpl: async input => new Response(String(input).endsWith('/page/4184.html') ? stadium : bulletin),
  });
  for (const day of ['12-28', '12-29', '12-30', '12-31', '01-01', '01-02', '01-03']) {
    expect(await holiday((day.startsWith('12') ? '2026-' : '2027-') + day)).toMatchObject({
      status: 'unavailable', periods: [{ from: null, to: null, conditions: ['year_end_closure'] }],
      source: { url: 'https://www.city.ichikawa.lg.jp/site/kohoichikawa/96858.html#m4' },
    });
  }
  expect(await holiday('2026-12-28', original.replace('年末年始', '変更'))).toMatchObject({ unknownReason: 'source_changed' });
  expect(await holiday('2027-01-03', original, table.replace('スポーツセンター', '別施設'))).toMatchObject({ unknownReason: 'source_changed' });
});

it('keeps the actual response hash while ignoring changes outside the city article', async () => {
  const changed = (html: string) => '<header>市のメニュー</header>' + html.replace('id="hyouka_area_box">', 'id="hyouka_area_box">評価');
  const before = await check('2027-01-04');
  const after = await check('2027-01-04', changed(original));
  expect(after?.status).toBe('unavailable');
  expect(after?.evidence.sourceHash).not.toBe(before?.evidence.sourceHash);
});
