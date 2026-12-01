import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { collectAvailability } from './collectors';
import { collectAvailabilityRange } from './range';
import { sourceUrls } from './config';
import { reviewedYoyogiCalendar, yoyogiClosureNoticeUrl } from './reviewed-yoyogi-calendar';

const fixture = (name: string) => gunzipSync(readFileSync(new URL(`./fixtures/yoyogi-20261201-${name}.html.gz`, import.meta.url))).toString();
const facility = fixture('facility');
const notice = fixture('notice');
const now = new Date('2026-12-01T03:00:00Z');
const fetchSources = (facilityHtml = facility, noticeHtml: string | null = notice): typeof fetch => async input => {
  if (String(input) === sourceUrls.yoyogi) return new Response(facilityHtml);
  if (String(input) === yoyogiClosureNoticeUrl && noticeHtml !== null) return new Response(noticeHtml);
  return new Response(null, { status: 404 });
};
const trackId = 'yoyogi-park-athletic-track';
const pick = <T extends { trackId: string }>(records: T[]) => records.find(row => row.trackId === trackId)!;
const schedule = async (date: string, fetchImpl = fetchSources()) => pick(await collectAvailability(date, { now, fetchImpl }));
const hours = (record: Awaited<ReturnType<typeof schedule>>) => record.periods.map(p => [p.from, p.to]);

it('applies the reviewed photo for the December collection and preserves official closures and regular opening hours', async () => {
  const { datasets } = await collectAvailabilityRange('2026-12-01', 31, { now, fetchImpl: fetchSources() });
  const baseline = (await collectAvailabilityRange('2026-12-01', 31, { now, fetchImpl: fetchSources(facility, null) })).datasets;
  const supplemented = [1, 3, 5, 7, 8, 10, 20, 21, 22, 24, 25, 26, 27, 28];
  for (const [index, dataset] of datasets.entries()) {
    const day = index + 1;
    const record = pick(dataset.facilities);
    const official = pick(baseline[index].facilities);
    if (supplemented.includes(day)) {
      expect(record.source).toMatchObject({ url: sourceUrls.yoyogi, supplement: { url: 'https://www.instagram.com/p/Dfq0nw_xqxr/', publishedAt: '2026-11-13', imageHash: expect.stringMatching(/^sha256:[0-9a-f]{64}$/) } });
      expect(hours(record)).toEqual(day === 26
        ? [['13:00', '17:00'], ['18:00', '21:00']]
        : [['09:00', '12:00'], ['13:00', '17:00'], ['18:00', '21:00']]);
      expect(record.status).toBe(day === 26 ? 'partially_available' : 'available');
    } else {
      expect(record).toEqual(official);
    }
  }
});

it('falls back to official-only data when either source is unavailable or changes or the date is outside the review', async () => {
  const day = '2026-12-03';
  const officialOnly = await schedule(day, fetchSources(facility, null));
  expect(officialOnly.status).toBe('unknown');
  expect(await schedule(day, fetchSources(facility, notice.replace('利用を停止', '利用を休止')))).toEqual(officialOnly);
  expect(await schedule(day, fetchSources(facility + '<p>12月3日は臨時休場します。</p>'))).toMatchObject({
    status: 'unknown', periods: [], source: { url: sourceUrls.yoyogi },
  });
  expect((await schedule(day, async () => new Response(null, { status: 503 }))).source.supplement).toBeUndefined();
  expect((await schedule('2027-01-04')).source.supplement).toBeUndefined();
  expect((await schedule('2027-12-03')).source.supplement).toBeUndefined();
});

it('rejects a photo opening that overlaps a blocked official period even on a reviewed photo opening day', async () => {
  const approved = async () => 'sha256:13e03e5db0d1ecd8b0b52f7be91b2377f30890dd26f719dce85ef79b58e01d21';
  const official = await schedule('2026-12-03', fetchSources(facility, null));
  const blocked = { from: '11:00', to: '14:00', status: 'unavailable', scope: 'full_track', eligibility: 'public', conditions: ['official closure'] } as const;
  const periods = [{ ...blocked, conditions: [...blocked.conditions] }];
  const wholeDay = { ...official, status: 'unavailable' as const, periods };
  expect(await reviewedYoyogiCalendar(wholeDay, approved)).toBe(wholeDay);
  const part = await reviewedYoyogiCalendar({ ...official, periods }, approved);
  expect(part.periods).toEqual([periods[0], expect.objectContaining({ from: '18:00', to: '21:00', status: 'available' })]);
  expect(part.status).toBe('partially_available');
});
