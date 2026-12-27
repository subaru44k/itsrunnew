import type { TrackAvailability as Row } from './availability';

const hour = 3600000;
const day = 24 * hour;
export function scheduleKind(r: Row) {
  const { collector } = r.evidence;
  if (/koshigaya-today|x-kurume/.test(collector)) return 'today';
  if (
    (r.regular && collector !== 'yoyogi-fixed') ||
    /x-urayasu|ryuhokuNotice/.test(collector) ||
    r.source.supplement?.url.includes('/DhUbsVHnaGY/')
  )
    return 'extra';
  if (/weekly|toneri|hattori/i.test(collector)) return 'weekly';
  if (
    /x-akirudai|suitaDec/.test(collector) ||
    ['pdf', 'image', 'fixed_schedule'].includes(r.source.publicationFormat)
  )
    return 'monthly';
  return 'calendar';
}

// A shorter cap first takes effect at the corresponding JST midnight, even
// when the absolute age threshold was crossed before that midnight.
export function confirmationEnd(r: Row, checked: number) {
  const start = Date.parse(r.date + 'T00:00:00+09:00');
  const end = Math.min(start + day, Date.parse(r.freshness.expiresAt));
  const kind = scheduleKind(r);
  if (kind === 'today' && checked < start) return NaN;
  if (r.status === 'unavailable' && r.periods.some((p) => p.status === 'unavailable')) return end;
  const hours = { today: 24, monthly: 168, weekly: 72, calendar: 72, extra: 48 };
  return Math.min(
    end,
    checked + hours[kind] * hour,
    Math.max(start - 7 * day, checked + 72 * hour),
    Math.max(start - 2 * day, checked + 48 * hour),
    Math.max(start - day, checked + 36 * hour),
  );
}

export function stale(r: Row): Row {
  const { supplement, additionalSupplements, ...source } = r.source;
  return {
    ...r,
    regular: undefined,
    source,
    status: 'unknown',
    periods: [],
    reviewSlots: undefined,
    reviewOverrides: undefined,
    unknownReason: 'source_stale',
  };
}
