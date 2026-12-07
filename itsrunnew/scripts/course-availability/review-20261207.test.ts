import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { courseAvailability } from '../../src/model/course-availability';
import { collectCourseAvailability, type CourseConfig } from './collector';
import sources from './sources.json';

it('accepts the reviewed Tokorozawa parking-only work and stops on a changed map', async () => {
  const now = new Date('2026-12-14T00:00:00Z');
  const official = 'https://www.parks.or.jp/tokorozawa-kokuu/';
  const notice = official + 'important/009/009462.html';
  const map = official + 'important/files/9462/009462/att_0000001.jpg';
  const guide = official + 'guide/009/009146.html';
  const course = sources.courses.find(item => item.id === 'tokorozawa-koku-jogging')!;
  const config: CourseConfig = {
    version: sources.version,
    reviewedAt: sources.reviewedAt,
    courses: [{
      id: course.id,
      identity: course.identity,
      normal: [{ url: guide, tokens: ['ジョギングコース'] }],
      feeds: [official],
      noticePattern: course.noticePattern,
      reviews: course.reviews,
    }],
  };
  const html = readFileSync(new URL('./fixtures/tokorozawa-20261207-parking.html', import.meta.url), 'utf8');
  const mapBytes = readFileSync(new URL('./fixtures/tokorozawa-20261207-parking.jpg', import.meta.url));
  const pages = {
    [guide]: '<main>所沢航空記念公園 ジョギングコース</main>',
    [official]: `<main>所沢航空記念公園 お知らせ <a href="${notice}">南駐車場舗装工事</a></main>`,
    [notice]: html,
  };
  const collect = (imageBytes: Uint8Array<ArrayBuffer>) => collectCourseAvailability(config, {
    now,
    fetchImpl: async url => {
      const href = String(url);
      if (href === map) return new Response(imageBytes);
      const body = pages[href];
      return new Response(body, { status: body ? 200 : 404 });
    },
  });
  const valid = await collect(new Uint8Array(mapBytes));
  expect(valid.courses[0]).toMatchObject({ normalUse: true, restrictions: [], pending: [] });
  expect(courseAvailability(course.id, '2026-12-14', valid, now).status).toBe('available');

  const replacement = new Uint8Array(mapBytes);
  replacement[replacement.length - 1] ^= 1;
  const changed = await collect(replacement);
  expect(changed.courses[0]).toMatchObject({ normalUse: false, unknownReason: 'notice_review_required' });
  expect(courseAvailability(course.id, '2026-12-14', changed, now).status).toBe('unknown');
});
