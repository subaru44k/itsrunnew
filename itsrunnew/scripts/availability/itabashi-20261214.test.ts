import { describe, expect, it, vi } from 'vitest';
import { collectAvailability, collectReviewedClosure } from './collectors';
import { reviewedClosureFor } from '../../src/model/reviewed-closures';
import { trackById } from '../../src/model/tracks';

const arakawa = 'arakawa-todabashi-athletic-track';
const shingashi = 'shingashi-athletic-track';
const now = new Date('2026-10-01T00:00:00Z');

describe('Itabashi individual use', () => {
  it.each(['2026-10-01', '2026-12-14', '2027-07-31'])('publishes a reviewed all-day renovation closure on %s', date => {
    const closure = reviewedClosureFor(arakawa, date);
    expect(closure).not.toBeNull();
    expect(collectReviewedClosure(arakawa, date, now)).toMatchObject({
      status: 'unavailable',
      unknownReason: null,
      periods: [{ from: null, to: null, status: 'unavailable', conditions: ['facility_renovation'] }],
      source: { url: closure?.url, publishedAt: '2026-09-11' },
    });
  });

  it('does not extend closure or assert reopening outside the inclusive dates', () => {
    expect(collectReviewedClosure(arakawa, '2026-09-30', now)).toBeNull();
    expect(collectReviewedClosure(arakawa, '2027-08-01', now)).toBeNull();
    expect(collectReviewedClosure(shingashi, '2026-12-14', now)).toBeNull();
  });

  it('publishes the reviewed closure once and leaves Shingashi day-level status unconfirmed', async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 404 }));
    const closed = await collectAvailability('2026-12-14', { now, fetchImpl });
    expect(closed.filter(record => record.trackId === arakawa).map(record => record.status)).toEqual(['unavailable']);
    expect(closed.filter(record => record.trackId === shingashi)).toMatchObject([{
      status: 'unknown',
      periods: [],
      source: { url: 'https://www.shisetsu-tds.jp/tokyo-itabashi-shingashi-rikujou/fee/' },
    }]);
    expect(trackById(shingashi)?.individualUse.status).toBe('available');
    const after = await collectAvailability('2027-08-01', { now, fetchImpl });
    expect(after.filter(record => record.trackId === arakawa).map(record => record.status)).toEqual(['unknown']);
  });
});
