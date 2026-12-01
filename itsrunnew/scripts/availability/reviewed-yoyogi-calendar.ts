import type { AvailabilityPeriod, TrackAvailability } from '../../src/model/availability';

export const yoyogiClosureNoticeUrl = 'https://www.tokyo-park.or.jp/park/yoyogi/news/2026/7_1_11_30.html';
const reviewedCalendars = new Map([['2026-12', {
  facilityHash: 'sha256:6eced7260dfda52eaa549b0acdb88b46b95f27390f043d4d07a4318936383e70',
  noticeUrl: yoyogiClosureNoticeUrl,
  noticeHash: 'sha256:13e03e5db0d1ecd8b0b52f7be91b2377f30890dd26f719dce85ef79b58e01d21',
  url: 'https://www.instagram.com/p/Dfq0nw_xqxr/',
  publishedAt: '2026-11-13',
  imageHash: 'sha256:ab45f1c4ebe07e4f6768e19cb38f167e3d25677b9a89a5e873e69be3e0123d5a',
  // A general opening, M maintenance, P priority use, C closed.
  rows: 'AAA AAA AAA MMA AAA AAA AAA AAA AAA AAA CCC CCC CCC CCC CCC CCC CCC MMA AAA AAA AAA AAA AAA AAA AAA PAA AAA AAA CCC CCC CCC'.split(' '),
}]]);
const windows = [['09:00', '12:00'], ['13:00', '17:00'], ['18:00', '21:00']] as const;

export async function reviewedYoyogiCalendar(record: TrackAvailability, getNoticeHash: (url: string) => Promise<string>): Promise<TrackAvailability> {
  if (record.trackId !== 'yoyogi-park-athletic-track' || record.status === 'unavailable' ||
      !/^\d{4}-\d{2}-(0[1-9]|[12]\d|3[01])$/.test(record.date)) return record;
  const review = reviewedCalendars.get(record.date.slice(0, 7));
  if (!review || record.evidence.sourceHash !== review.facilityHash) return record;

  const day = Number(record.date.slice(-2));
  const row = review.rows[day - 1];
  if (!row || !/^[AMPC]{3}$/.test(row)) return record;

  const friday = new Date(`${record.date}T12:00:00+09:00`).getUTCDay() === 5;
  const maintenance = friday && (day <= 7 || (day >= 15 && day <= 21));
  const additions: AvailabilityPeriod[] = [];
  for (const [index, [from, to]] of windows.entries()) {
    if (row[index] !== 'A' || (maintenance && index < 2)) continue;
    // An overlapping official period takes precedence, even when only part
    // of the photo's window is covered by the official period.
    if (record.periods.some(period =>
        (period.from === null || period.from < to) && (period.to === null || from < period.to))) continue;
    additions.push({ from, to, status: 'available', scope: 'full_track', eligibility: 'public', conditions: [] });
  }
  if (!additions.length) return record;

  return getNoticeHash(review.noticeUrl).then(hash => {
    if (hash !== review.noticeHash) return record;
    const periods = [...record.periods, ...additions].sort((a, b) => (a.from ?? '').localeCompare(b.from ?? ''));
    const fullDay = windows.every(([from, to]) => periods.some(period =>
      period.status === 'available' && period.from !== null && period.to !== null && period.from <= from && period.to >= to));
    return {
      ...record,
      status: fullDay ? 'available' : 'partially_available',
      periods,
      unknownReason: null,
      source: {
        ...record.source,
        supplement: { url: review.url, publishedAt: review.publishedAt, imageHash: review.imageHash },
      },
    };
  }, () => record);
}
