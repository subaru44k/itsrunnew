import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { courseAvailability } from '../../src/model/course-availability';
import { collectCourseAvailability, type CourseConfig } from './collector';
import sources from './sources.json';

const official = 'https://www.parks.or.jp/koshigaya/';
const course = sources.courses.find(item => item.id === 'koshigaya-park-jogging')!;
const now = new Date('2026-12-08T00:00:00Z');
const ids = ['009075', '009464', '009473', '009474'];
const noticeUrl = (id: string) => official + 'important/009/' + id + '.html';
const fixture = (name: string) => readFileSync(new URL('./fixtures/koshigaya-20261208-' + name, import.meta.url));
const surveyImage = official + 'important/files/9464/009464/att_0000001.jpg';
const surveyPdf = official + 'important/files/9464/009464/att_0000002.pdf';
const assets = new Map([
  [surveyImage, fixture('survey.jpg')],
  [surveyPdf, fixture('survey.pdf')],
  [official + 'important/files/9075/009075/att_0000005.jpg', fixture('works-5.jpg')],
  [official + 'important/files/9075/009075/att_0000006.jpg', fixture('works-6.jpg')],
]);
const pages = new Map([
  [official, '<main>越谷公園 お知らせ 公園部分は常時開放<script>emergency_gid = 10009</script></main>'],
  ['https://www.parks.or.jp/exis/c_jsdata/important.json', JSON.stringify({
    '10000': [{ url: noticeUrl('009473'), title: 'テスト表示' }],
    '10009': ids.filter(id => id !== '009473').map(id => ({ url: noticeUrl(id), title: '越谷公園のお知らせ' })),
  })],
  ...ids.map(id => [noticeUrl(id), gunzipSync(fixture(id + '.html.gz')).toString()] as const),
]);
const config: CourseConfig = {
  version: sources.version,
  reviewedAt: sources.reviewedAt,
  courses: [{ ...course, normal: [{ url: official, tokens: ['公園部分は常時開放'] }], feeds: [official] }],
};

it.each([null, surveyImage, surveyPdf, noticeUrl('009474')])('checks exact survey assets and test notices (%s changed)', async changed => {
  const document = await collectCourseAvailability(config, {
    now,
    fetchImpl: async url => {
      const href = String(url);
      const asset = assets.get(href);
      if (asset) {
        const bytes = new Uint8Array(asset);
        if (href === changed) bytes[bytes.length - 1] ^= 1;
        return new Response(bytes);
      }
      const page = pages.get(href);
      return new Response(href === changed ? page?.replace('<h1>', '<h1>新しい告知') : page, { status: page ? 200 : 404 });
    },
  });
  const record = document.courses[0];
  expect(record.restrictions).toEqual([]);
  expect(record.pending.map(item => item.url)).toEqual(changed ? [assets.has(changed) ? noticeUrl('009464') : changed] : []);
  expect(courseAvailability(course.id, '2026-12-08', document, now).status).toBe(changed ? 'unknown' : 'available');
});
