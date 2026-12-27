import { it, expect } from 'vitest';
import { confirmationEnd } from '../../src/model/confirmation';
import { availabilityForTrack, type TrackAvailability } from '../../src/model/availability';
import { makeRecord } from './collectors';
import { confirmed, reconcile, verifiedParent } from './continuity';
import { dateKeys } from './range';
import { createAvailabilityPublication } from './publication.mjs';
import { incidents, plan, prompt } from './recovery.mjs';
import { assertSafeRestore } from './publication-drop.mjs';
import { evaluateHealth } from './health';

const now = new Date('2026-12-28T00:00:00+09:00');
const hour = 3600000;
const after = (h: number) => new Date(+now + h * hour);
const generation = 'd'.repeat(24);
function row(date = '2027-01-12', collector = 'yoyogi-fixed') {
  return makeRecord({
    date,
    now,
    collector,
    trackId: 'track',
    url: 'https://example.org',
    sourceHash: 'sha256:' + 'a'.repeat(64),
    status: 'available',
    publicationFormat: 'fixed_schedule',
    fetchedAt: now.toISOString(),
    periods: [
      {
        from: '09:00',
        to: '17:00',
        status: 'available',
        conditions: [],
        scope: 'full_track',
        eligibility: 'public',
      },
    ],
  });
}
const base = confirmed(row(), now);
const failed: TrackAvailability = {
  ...row(),
  status: 'unknown',
  periods: [],
  unknownReason: 'fetch_failed',
  evidence: { ...base.evidence, sourceHash: null },
  freshness: { ...base.freshness, fetchedAt: null },
};
const day = (record: TrackAvailability) => ({
  schemaVersion: 1,
  timezone: 'Asia/Tokyo' as const,
  date: record.date,
  generatedAt: now.toISOString(),
  facilities: [record],
});

it.each([
  [0, 24],
  [1, 36],
  [2, 36],
  [3, 48],
  [4, 48],
  [5, 72],
  [7, 72],
  [8, 72],
  [10, 72],
  [11, 96],
  [15, 168],
])('caps a monthly opening %i days ahead across JST midnight', (distance, hours) => {
  const r = row(dateKeys('2026-12-28', 16)[distance]);
  expect(confirmationEnd(r, +now)).toBe(+after(hours));
});
it('applies the shortest source deadline and keeps explicit closures through their target', () => {
  for (const [collector, h] of [
    ['official-schedule-x-toneri', 72],
    ['nerima-weekly-slots', 72],
    ['official-schedule-hattori', 72],
    ['official-schedule-x-urayasu', 48],
    ['official-schedule-x-akirudai', 168],
  ] as const)
    expect(confirmationEnd(row(undefined, collector), +now)).toBe(+after(h));
  expect(confirmed(row(undefined, 'official-schedule-x-kurume'), now).status).toBe('unknown');
  expect(confirmed(row(undefined, 'koshigaya-today-status'), now).status).toBe('unknown');
  const closed = row();
  closed.periods[0].status = 'unavailable';
  closed.status = 'unavailable';
  expect(confirmationEnd(closed, +now)).toBe(Date.parse(closed.freshness.expiresAt));
});
it('retains exact evidence across outages, reports the failure, expires in an open tab, recovers', () => {
  const first = reconcile(failed, base, generation, after(1));
  const second = reconcile(failed, first, generation, after(140));
  expect(second.periods).toEqual(base.periods);
  expect(second.confirmation).toMatchObject({
    checkedAt: now.toISOString(),
    until: after(168).toISOString(),
    failure: 'fetch_failed',
    attemptedAt: after(140).toISOString(),
  });
  expect(evaluateHealth([day(second)], [{ id: 'track', name: { ja: 'track' } }]).events[0].finding?.causes).toEqual(
    ['fetch_failed'],
  );
  expect(availabilityForTrack('track', base.date, after(168), day(second)).periods).toEqual([]);
  expect(reconcile(failed, second, generation, after(168))).toBe(failed);
  expect(reconcile(row(), second, generation, after(150)).confirmation?.failure).toBeUndefined();
});
it('requires an identical original on parse failure and rejects changed or unverified inputs', () => {
  expect(
    reconcile({ ...failed, unknownReason: 'parse_failed', evidence: base.evidence }, base, generation, now).status,
  ).toBe('available');
  for (const r of [
    { ...failed, trackId: 'other' },
    { ...failed, date: '2027-01-13' },
    { ...failed, warnings: ['HTTP 404'] },
    { ...failed, evidence: { ...failed.evidence, sourceHash: 'a'.repeat(64) } },
    { ...failed, unknownReason: 'parse_failed' as const },
    { ...failed, unknownReason: 'source_changed' as const },
    { ...failed, unknownReason: 'insufficient_information' as const },
  ])
    expect(reconcile(r, base, generation, now)).toBe(r);
  expect(reconcile(failed, row(), generation, now)).toBe(failed);
});
it('drops expired additional hours without losing the regular hours', () => {
  const r = confirmed(
    {
      ...row(undefined, 'official-schedule-suitaDec'),
      temporaryOpening: true,
      regular: row(),
      periods: [{ ...row().periods[0], to: '19:00' }],
    },
    now,
  );
  expect(availabilityForTrack(r.trackId, r.date, after(48), day(r)).periods[0].to).toBe('17:00');
});
it('accepts only an intact compatible parent across the JST date rollover', async () => {
  const dates = dateKeys('2026-12-28', 31);
  const pub = createAvailabilityPublication(
    { ...day(base), dates, startDate: dates[0], endDate: dates.at(-1) },
    dates.map((d) => day(confirmed(row(d), now))),
    'b'.repeat(40),
  );
  const read = async (key: string) => structuredClone(pub.files[key]);
  expect((await verifiedParent(read, ['track'], after(25), () => true)).rows.length).toBe(31);
  await expect(verifiedParent(read, ['track'], after(25), () => false)).rejects.toThrow();
  await expect(
    verifiedParent(
      async (key) => {
        const v = await read(key);
        if (v.facilities) v.facilities[0].periods = [];
        return v;
      },
      ['track'],
      after(25),
      () => true,
    ),
  ).rejects.toThrow();
});
it('delays transport investigation, deduplicates retries and removes recovered incidents', () => {
  const held = reconcile(failed, base, generation, after(1));
  const { faults } = incidents([held], {}, +after(1));
  const a = plan(faults, {}, +now);
  expect(a.work).toHaveLength(0);
  const b = plan(faults, a.next, +after(0.1));
  expect(b.work).toHaveLength(1);
  expect(prompt(b.work, generation)).toContain('ESCALATED');
  expect(plan(faults, b.next, +after(0.2)).work).toHaveLength(0);
  expect(plan(incidents([base], {}, +after(1)).faults, b.next, +after(1)).next).toEqual({});
});

it('does not bring back a withdrawn opening by restoring a generation', () => {
  expect(() => assertSafeRestore([day(base)], [day(base)])).not.toThrow();
  expect(() => assertSafeRestore([day(failed)], [day(base)])).toThrow();
  expect(() => assertSafeRestore([day({ ...base, reviewOverrides: 'P--' })], [day(base)])).toThrow();
});

it('keeps only the independent evening slot when a previously verified Oda addition expires', () => {
  const evening = { ...row(), periods: [{ ...row().periods[0], from: '18:00', to: '21:00' }] };
  const prior = confirmed(
    {
      ...evening,
      periods: [...row().periods, ...evening.periods],
      source: { ...evening.source, supplement: { url: 'https://example.org/photo', publishedAt: '2026-12-01' } },
    },
    now,
  );
  const at = after(24);
  const latest = {
    ...evening,
    supplementFailure: 'fetch_failed' as const,
    freshness: { ...evening.freshness, checkedAt: at.toISOString(), fetchedAt: at.toISOString() },
  };
  const held = reconcile(latest, prior, generation, at);
  expect(held.periods).toHaveLength(2);
  expect(availabilityForTrack(held.trackId, held.date, after(168), day(held)).periods).toEqual(evening.periods);
  expect(reconcile(latest, undefined, generation, at).periods).toEqual(evening.periods);
});
