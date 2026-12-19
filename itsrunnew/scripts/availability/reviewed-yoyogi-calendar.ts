import { createHash } from 'node:crypto';
import { localDateKey, type AvailabilityPeriod, type ScheduleSupplement, type TrackAvailability } from '../../src/model/availability';
import reviewedPosts from './reviewed-yoyogi-posts.json';

export const yoyogiClosureNoticeUrl = 'https://www.tokyo-park.or.jp/park/yoyogi/news/2026/7_1_11_30.html';
// December 19 revision removes the expired inspection notice, retaining the reopening and regular hours.
export const yoyogiPostInspectionHash = 'sha256:efecce71c5b70a3efb6e72a955dc9c750e1b7621b2e51fdbec01c79d40cd051f';
const december2026OfficialVersions = new Map([
  [yoyogiPostInspectionHash, 'sha256:05e01a069f72e270c361ea7099a6b7eaf347e49ca4d51a38e4c13f082f423d97'],
  ['sha256:6eced7260dfda52eaa549b0acdb88b46b95f27390f043d4d07a4318936383e70',
    'sha256:2c3bc194cff17f3d0f2867b37cb4e4ff5d8c73d9b46ba3a981d12b6593849bc5'],
  ['sha256:704505b1d0444b7de4233f29d632af15397b64069cd32307bed001bb64a9b670',
    'sha256:79f8b53c37591a11e9ce5092bee09404b9873a5e65c797ecf4be5ad5d5766141'],
  ['sha256:ec85f1bf28dba1ceb7aef0c705cceb7e1660f54fef2d0ff62b736498ad88d555',
    'sha256:79f8b53c37591a11e9ce5092bee09404b9873a5e65c797ecf4be5ad5d5766141'],
]);
const reviewedCalendars = new Map([['2026-12', december2026OfficialVersions]]);
// The notice has used both bare spans and bold on the same reviewed closure dates.
export function yoyogiNoticeDigest(html: string) {
  return 'sha256:' + createHash('sha256').update(html.replace(/<\/?(?:span|strong)>/gi, '')).digest('hex');
}
const windows = [['09:00', '12:00'], ['13:00', '17:00'], ['18:00', '21:00']] as const;

interface ReviewedPost extends ScheduleSupplement {
  publishedAt: string; // JST date for a calendar, JST timestamp for ordered same-day updates
  month: string;
  rows?: string;
  changes?: Record<string, string>;
}

export function yoyogiPostSlots(date: string, checkedAt: string, posts: readonly ReviewedPost[]) {
  const [year, month, day] = date.split('-');
  const applicable = posts.flatMap(post => {
    const isPostUrl = /^https:\/\/www\.instagram\.com\/p\/[A-Za-z0-9_-]+\/$/.test(post.url);
    const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(post.publishedAt);
    const timestamp = Date.parse(dateOnly ? post.publishedAt + 'T00:00:00+09:00' : post.publishedAt);
    const hashes = [post.captionHash, post.imageHash, ...(post.imageHashes ?? [])];
    if (post.month !== year + '-' + month || !isPostUrl || !Number.isFinite(timestamp)
      || timestamp > Date.parse(checkedAt) || !hashes.some(hash => /^sha256:[a-f0-9]{64}$/.test(hash ?? ''))) return [];
    return [{ post, timestamp, day: dateOnly ? post.publishedAt : localDateKey(new Date(timestamp)), dateOnly }];
  });
  return windows.map((_, index) => {
    const relevant = applicable.flatMap(item => {
      const { post } = item;
      const row = post.changes?.[day] ?? post.rows?.split(' ')[Number(day) - 1];
      if (!row || !/^[AMPCU-]{3}$/.test(row) || row[index] === '-') return [];
      return [{ ...item, slot: row[index] }];
    }).sort((a, b) => b.timestamp - a.timestamp);
    const latest = relevant[0];
    if (latest?.slot !== 'A' || relevant.some(item => item.slot !== 'A' && item.day === latest.day
      && (item.timestamp === latest.timestamp || item.dateOnly || latest.dateOnly))) return undefined;
    const { url, imageHash, imageHashes, captionHash } = latest.post;
    return { url, publishedAt: latest.day, imageHash, imageHashes, captionHash };
  });
}

export async function reviewedYoyogiCalendar(record: TrackAvailability, getNoticeHash: (url: string) => Promise<string>): Promise<TrackAvailability> {
  if (record.trackId !== 'yoyogi-park-athletic-track' || record.status === 'unavailable' ||
      !/^\d{4}-\d{2}-(0[1-9]|[12]\d|3[01])$/.test(record.date)) return record;
  if (record.evidence.sourceHash === yoyogiPostInspectionHash && record.date < '2026-12-19') return record;
  const expectedNoticeHash = reviewedCalendars.get(record.date.slice(0, 7))?.get(record.evidence.sourceHash ?? '');
  if (!expectedNoticeHash) return record;

  const day = Number(record.date.slice(-2));
  const slots = yoyogiPostSlots(record.date, record.freshness.checkedAt, reviewedPosts);

  const friday = new Date(`${record.date}T12:00:00+09:00`).getUTCDay() === 5;
  const maintenance = friday && (day <= 7 || (day >= 15 && day <= 21));
  const additions: AvailabilityPeriod[] = [];
  const sources = new Map<string, NonNullable<(typeof slots)[number]>>();
  for (const [index, [from, to]] of windows.entries()) {
    const source = slots[index];
    if (!source || (maintenance && index < 2)) continue;
    // An overlapping official period takes precedence, even when only part
    // of the photo's window is covered by the official period.
    if (record.periods.some(period =>
        (period.from === null || period.from < to) && (period.to === null || from < period.to))) continue;
    sources.set(source.url, source);
    additions.push({ from, to, status: 'available', scope: 'full_track', eligibility: 'public', conditions: [] });
  }
  if (!additions.length) return record;

  return getNoticeHash(yoyogiClosureNoticeUrl).then(hash => {
    if (hash !== expectedNoticeHash) return record;
    const periods = [...record.periods, ...additions].sort((a, b) => (a.from ?? '').localeCompare(b.from ?? ''));
    const fullDay = windows.every(([from, to]) => periods.some(period =>
      period.status === 'available' && period.from !== null && period.to !== null && period.from <= from && period.to >= to));
    const [supplement, ...additionalSupplements] = sources.values();
    return {
      ...record,
      status: fullDay ? 'available' : 'partially_available',
      periods,
      unknownReason: null,
      source: {
        ...record.source,
        supplement,
        ...(additionalSupplements.length ? { additionalSupplements } : {}),
      },
    };
  }, () => record);
}
