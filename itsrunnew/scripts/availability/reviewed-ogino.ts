import type { TrackAvailability } from '../../src/model/availability';
import type { AiPacket } from './ai-runtime';
import { makeRecord } from './collectors';

const landing = 'https://ogino-park.jp/?p=1007';
const decemberSpecialDates = ['2026-12-29', '2026-12-30', '2026-12-31'];
const schedules = [
  {
    url: new URL('https://ogino-park.jp/db/wp-content/uploads/2026/11/競技場予定表（11月-12月）_20261120.pdf').href,
    hash: 'e2b55f38becdf7bcf6e8bfde9bf2ef0549714b128aa1b34aa515e21f15c0ce2f',
    publishedAt: '2026-11-20',
    parserVersion: 'reviewed-ogino-20261120',
    dates: decemberSpecialDates,
  },
  {
    url: new URL('https://ogino-park.jp/db/wp-content/uploads/2026/11/競技場予定表（12月-1月）_20261205.pdf').href,
    hash: '9be1199c1e4938c7291b875f6d17c09d5706e5509a7daec2f8a7125cfbe888bb',
    publishedAt: '2026-12-05',
    parserVersion: 'reviewed-ogino-20261205',
    dates: [...decemberSpecialDates, '2027-01-01', '2027-01-02', '2027-01-03'],
  },
  {
    url: new URL('https://ogino-park.jp/db/wp-content/uploads/2026/12/競技場予定表（12月-1月）_20261220.pdf').href,
    hash: '56bd282782bf57b748a720a21af07cfe746355c738a85a47ec1af16a2977ae21',
    publishedAt: '2026-12-20',
    parserVersion: 'reviewed-ogino-20261220',
    closedDate: '2027-01-30',
    dates: [...decemberSpecialDates, '2027-01-01', '2027-01-02', '2027-01-03'],
  },
];

export function reviewedOginoSchedule(packet: AiPacket, now: Date) {
  const records = new Map<string, TrackAvailability>();
  if (packet.key !== 'ogino' || packet.trackId !== 'ogino-sports-park-track' || packet.landingPageUrl !== landing)
    return records;

  const documents = packet.sources.filter(source => source.kind === 'image' && /\.pdf$/i.test(source.url));
  if (documents.length !== 1) return records;
  const [document] = documents;
  const schedule = schedules.find(item => item.url === document.url && item.hash === document.originalPdfHash);
  if (!schedule) return records;

  for (const date of packet.dates) {
    const closed = date === schedule.closedDate;
    if (!closed && !schedule.dates.includes(date)) continue;
    records.set(date, makeRecord({
      trackId: packet.trackId,
      date,
      now,
      status: closed ? 'unavailable' : 'partially_available',
      url: schedule.url,
      landingPageUrl: landing,
      publicationFormat: 'pdf',
      publishedAt: schedule.publishedAt,
      fetchedAt: now.toISOString(),
      sourceHash: `sha256:${schedule.hash}`,
      collector: closed ? 'reviewed-ogino-track' : 'reviewed-ogino-year-end',
      parserVersion: schedule.parserVersion,
      confidence: 'high',
      periods: closed ? [{
        from: null,
        to: null,
        status: 'unavailable',
        scope: 'full_track',
        eligibility: 'public',
        conditions: ['あつぎ駅伝競走大会の前日準備のため走路使用不可'],
      }] : [{
        from: '09:00',
        to: null,
        status: 'available',
        scope: 'full_track',
        eligibility: 'public',
        conditions: ['09:00〜日没まで', 'track_only', '備品の貸出なし'],
      }],
    }));
  }
  return records;
}
