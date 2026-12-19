import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { expoClosure } from './collectors';

const article = gunzipSync(readFileSync(new URL('./fixtures/expo70-closure-20261219.html.gz', import.meta.url))).toString();
const check = (date: string, html = article) => expoClosure({
  now: new Date('2026-12-19T01:00:00Z'), date, fetchImpl: async () => new Response(html),
});

it('uses only the announced months and the confirmed Expo stadium notice', async () => {
  for (const date of ['2026-12-01', '2026-12-19', '2027-01-05', '2027-03-31']) {
    expect(await check(date)).toMatchObject({
      status: 'unavailable', trackId: 'expo70-commemorative-stadium',
      source: { url: 'https://www.expo70-park.jp/sports/facility/arena/', publicationFormat: 'structured_html' },
      periods: [{ from: null, to: null, conditions: ['facility_renovation'] }],
    });
  }
  for (const date of ['2026-11-30', '2027-04-01']) expect(await check(date)).toBeNull();
});

it('does not claim a closure from a withdrawn notice, revision, competing announcement or outage', async () => {
  for (const html of [article.replace('2027年3月', '2027年2月'), '<!--' + article + '-->',
    article.replace('</article>', '<p>工事完了・営業再開</p></article>'), article + article]) {
    expect(await check('2027-03-12', html)).toMatchObject({ status: 'unknown', periods: [], unknownReason: 'source_changed' });
  }
  expect(await check('2027-01-05', '<title>メンテナンスモード</title>')).toMatchObject({ status: 'unknown', unknownReason: 'fetch_failed' });
});
