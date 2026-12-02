import type { PdfParseResult } from './pdf';
import type { AvailabilityPeriod } from '../../src/model/availability';

// Official October/November/December originals, reviewed against every date, event and closing note.
// The landing page must still affirm that hours outside events are public.
export const kohnodaiOctoberHash = 'sha256:d7821db1027230dae579b01b7cb17ca9ee50a715b428e0897a554853be686058';
export const kohnodaiOctober26Hash = 'sha256:1f7b4efafa26c4f9d6cb0ba1701408d7d978b05e76705896737a730f9d8b65d9';
export const kohnodaiOctober30Hash = 'sha256:410adf2e83c2b32039ad648a85ad1d6368f7a5a30c1a2d781b900b0ee1a6015c';
export const kohnodaiNovemberReviewedHash = 'sha256:cb0da1895e9a30ad935d0ec56b7b9663baa501a114f4ebb482e801d286809a76';
export const kohnodaiNovemberOctober31Hash = 'sha256:6c5cb2143dddaae5e8c1099690cfe52e95e14ed5b4cf5441faf6c04a0b9a0b3d';
export const kohnodaiNovemberNovember4Hash = 'sha256:399f7b264cad54405981de3b824bd5e3bd3d0a83bb120f92a62e442c423264ff';
export const kohnodaiNovemberNovember7Hash = 'sha256:b368c654e7ccb11ad69529079ba3cdf186cf0cfd0e819514e203c8b7926c567f';
export const kohnodaiNovemberNovember17Hash = 'sha256:3ed42a50bd19c22bd10d23df71feda8d3f17b7a2a741116738089e5e674f5b98';
export const kohnodaiNovemberNovember18Hash = 'sha256:ff0fde1746629d82d585ab8ccaebadbe21f56d8432e6b8c6ba04b3aa4b98de28';
export const kohnodaiNovemberNovember19Hash = 'sha256:73afdc23edb970f2c46e99c6220e7405680475f70cd2aee50fed0474f7bf0ad1';
export const kohnodaiNovemberNovember23Hash = 'sha256:bafcfc7f91f9afab4303572f2f9011ccd8f3a5f133be6d6f0e67e7ac50a5aeee';
export const kohnodaiNovemberNovember25Hash = 'sha256:caff1d9af22c37423cc9bb57a8ee6bcd4ef48cfeda11c0db0750c11bdc97e897';
export const kohnodaiNovemberNovember29Hash = 'sha256:57d8ac6efa27740653a74fdd382b5c96f094063f7efa0a6913cf797128430bdd';
export const kohnodaiDecemberHash = 'sha256:6a7af2fc563f276a9c285276861e660ffefb9f696f09b6c7bc803b28d1930065';
export const kohnodaiDecemberNovember17Hash = 'sha256:ea8c473a1b2f37a9f89cfda4a9370b90dce05d2b7100f9fb12413d79eab630e9';
const kohnodaiJanuaryHash = 'sha256:a21958194d1840226c2110a195201ba1e6244c25b486ef407c4f8a1b49656e38';

function reviewedJanuary(date: string): PdfParseResult | null {
  if (!/^2027-01-(?:0[1-9]|[12]\d|3[01])$/.test(date)) return null;
  const day = Number(date.slice(8));
  const closed = day <= 4 || day === 25;
  const booking = [9, 10, 11, 16].includes(day);
  const closeTime = [5, 12, 13, 18].includes(day) ? '17:00' : '21:00';
  const blocked = (from: string | null, to: string | null, condition: string): AvailabilityPeriod => ({
    from, to, status: 'unavailable', scope: 'full_track', eligibility: 'public', conditions: [condition],
  });
  const renewal = '陸上競技場の公認更新作業のため個人利用不可。';
  const periods = closed ? [blocked(null, null, '公式予定表の休場日。')]
    : booking ? [
      blocked('09:00', '17:00', day === 16 ? '大会予備日のため公式予定を確認してください。' : '大会中の個人利用はできません。'),
      blocked('17:00', closeTime, renewal),
    ]
    : [blocked('09:00', closeTime, renewal)];
  return { status: 'unavailable', periods, confidence: 'high', warnings: ['公式予定は変更される場合があります。'] };
}

const events: Record<number, Array<[string, string]>> = {
  1: [['14:00', '16:00']], 2: [['09:00', '15:00']],
  3: [['09:00', '12:00'], ['12:00', '17:00']], 4: [['09:00', '17:00']],
  5: [['09:00', '16:00']], 9: [['09:00', '16:00']],
  10: [['09:00', '12:00'], ['12:00', '17:00']], 11: [['09:00', '17:00']],
  12: [['09:00', '14:00'], ['14:00', '17:00']],
  17: [['09:00', '19:00']], 18: [['09:00', '19:00']],
  20: [['09:00', '15:00']], 21: [['09:00', '16:00']], 22: [['09:00', '16:00']],
  23: [['09:00', '13:00']], 24: [['09:00', '17:00']], 25: [['09:00', '17:00']],
  27: [['09:00', '13:00']], 30: [['09:00', '17:00']], 31: [['09:00', '17:00']],
};
export function reviewedKohnodaiPdf(hash: string, date: string): PdfParseResult | null {
  if (hash === kohnodaiJanuaryHash) return reviewedJanuary(date);
  if (![kohnodaiOctoberHash, kohnodaiOctober26Hash, kohnodaiOctober30Hash, kohnodaiNovemberReviewedHash, kohnodaiNovemberOctober31Hash, kohnodaiNovemberNovember4Hash, kohnodaiNovemberNovember7Hash, kohnodaiNovemberNovember17Hash, kohnodaiNovemberNovember18Hash, kohnodaiNovemberNovember19Hash, kohnodaiNovemberNovember23Hash, kohnodaiNovemberNovember25Hash, kohnodaiNovemberNovember29Hash, kohnodaiDecemberHash, kohnodaiDecemberNovember17Hash].includes(hash)) return null;
  const december = hash === kohnodaiDecemberHash || hash === kohnodaiDecemberNovember17Hash;
  const shortenedNovember28Booking = hash === kohnodaiNovemberNovember29Hash;
  const reserveDayCancelled = hash === kohnodaiNovemberNovember25Hash || shortenedNovember28Booking;
  const shortenedWeekendBookings = hash === kohnodaiNovemberNovember23Hash || reserveDayCancelled;
  const novemberRegularHoursRestored = hash === kohnodaiNovemberNovember19Hash || shortenedWeekendBookings;
  const novemberTournamentCancelled = hash === kohnodaiNovemberNovember18Hash || novemberRegularHoursRestored;
  const novemberLateRevision = hash === kohnodaiNovemberNovember17Hash || novemberTournamentCancelled;
  const november = novemberLateRevision || [kohnodaiNovemberReviewedHash, kohnodaiNovemberOctober31Hash, kohnodaiNovemberNovember4Hash, kohnodaiNovemberNovember7Hash].includes(hash);
  if (!(december ? /^2026-12-(?:0[1-9]|[12]\d|3[01])$/ : november ? /^2026-11-(?:0[1-9]|[12]\d|30)$/ : /^2026-10-(?:0[1-9]|[12]\d|3[01])$/).test(date))
    return { status: 'unknown', periods: [], unknownReason: 'outside_published_period' };
  const day = Number(date.slice(8));
  const slot = (from: string | null, to: string | null, status: AvailabilityPeriod['status']): AvailabilityPeriod => ({
    from, to, status, scope: 'full_track', eligibility: 'public',
    conditions: [status === 'unavailable' ? '大会・イベント中の個人利用はできません。' : '公式案内に基づき使用時間以外を一般開放。'],
  });
  if (december ? [21, 28, 29, 30, 31].includes(day) : day === (november ? 30 : 26)) return {
    status: 'unavailable', periods: [{ ...slot(null, null, 'unavailable'), conditions: ['公式予定表の休場日。'] }],
    confidence: 'high', warnings: ['公式予定は変更される場合があります。'],
  };
  const earlyClosing = december ? [7, 14] : november ? [2, 4, 9, 16, 18, 24] : [5, 13, 19];
  const restoredRegularHours = novemberRegularHoursRestored && day === 18;
  const end = earlyClosing.includes(day) && !restoredRegularHours ? '17:00' : '21:00';
  const periods: AvailabilityPeriod[] = [];
  let cursor = '09:00';
  // October 26 revision removes the 22nd/27th bookings and shortens
  // the 18th/25th. Never apply these cancellations to the older scan.
  const revisedEvents: Record<number, Array<[string, string]>> = {
    18: [['09:00', '17:00']], 22: [], 25: [['09:00', '13:00']], 27: [],
  };
  // The October 30 packet shortens the 30th booking to 16:00.
  const novemberEvents: Record<number, Array<[string, string]>> = {
    1: [['09:00', '17:00']], 3: [['09:00', '17:00']],
    5: [['09:00', '16:00']], 6: [['09:00', '16:00']],
    7: [['09:00', '17:00']], 8: [['09:00', '17:00']],
    14: [['09:00', '12:00'], ['12:00', '17:00']], 15: [['09:00', '17:00']],
    17: [['09:00', '17:00']], 18: [['09:00', '16:00']], 19: [['09:00', '16:00']],
    20: [['09:00', '17:00']], 21: [['09:00', '12:00']],
    22: [['09:00', '17:00']], 23: [['09:00', '17:00']],
    24: [['09:00', '15:00']], 25: [['09:00', '15:00']],
    28: [['09:00', '17:00']], 29: [['09:00', '17:00']],
  };
  // The October 31 retrieval removes only November 15's reserve booking.
  // Keep the reservation in the earlier reviewed original.
  const decemberEvents: Record<number, Array<[string, string]>> = {
    5: [['09:00', '12:00'], ['12:00', '17:00']], 6: [['09:00', '17:00']],
    12: [['09:00', '13:00'], ['14:00', '17:00']], 13: [['09:00', '17:00']],
    19: [['09:00', '12:00'], ['12:00', '17:00']], 20: [['09:00', '17:00']],
    26: [['09:00', '17:00']], 27: [['09:00', '13:00'], ['13:00', '17:00']],
  };
  // November 4 removes November 5's booking; November 17 removes only November 20's reserve booking.
  // November 18 also removes the tournament and reserve bookings on the 18th and 19th.
  // Revisions retain the corresponding earlier cancellations and the shortened booking on the 6th.
  const novemberCancellation = (hash === kohnodaiNovemberOctober31Hash || hash === kohnodaiNovemberNovember4Hash || hash === kohnodaiNovemberNovember7Hash || novemberLateRevision) && day === 15
    || (hash === kohnodaiNovemberNovember4Hash || hash === kohnodaiNovemberNovember7Hash || novemberLateRevision) && day === 5
    || novemberLateRevision && day === 20
    || novemberTournamentCancelled && (day === 18 || day === 19)
    || reserveDayCancelled && day === 25;
  // The November 23 original shortens two bookings without changing the facility hours.
  if (shortenedWeekendBookings) {
    novemberEvents[22] = [['09:00', '13:00']];
    novemberEvents[29] = [['09:00', '16:00']];
  }
  if (shortenedNovember28Booking) novemberEvents[28] = [['09:00', '14:00']];
  // November 17 original extends December 12's first reservation to 14:00.
  // The earlier original still has its 13:00–14:00 public opening.
  const bookings = hash === kohnodaiDecemberNovember17Hash && day === 12 ? [['09:00', '14:00'], ['14:00', '17:00']] : (hash === kohnodaiNovemberNovember7Hash || novemberLateRevision) && day === 6 ? [['09:00', '15:00']] : december ? decemberEvents[day] : november ? novemberCancellation ? [] : novemberEvents[day]
    : hash === kohnodaiOctober30Hash && day === 30 ? [['09:00', '16:00']]
    : hash === kohnodaiOctober26Hash || hash === kohnodaiOctober30Hash ? revisedEvents[day] ?? events[day] : events[day];
  for (const [from, to] of bookings ?? []) {
    if (cursor < from) periods.push(slot(cursor, from, 'available'));
    periods.push(slot(from, to, 'unavailable'));
    cursor = to;
  }
  if (cursor < end) periods.push(slot(cursor, end, 'available'));
  return {
    status: periods.every(p => p.status === 'available') ? 'available' : 'partially_available',
    periods, confidence: 'high', warnings: ['公式予定は変更される場合があります。'],
  };
}
