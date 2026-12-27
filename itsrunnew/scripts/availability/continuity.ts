import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { execFileSync } from 'node:child_process';
import type { AvailabilityDataset, TrackAvailability as Row } from '../../src/model/availability';
import { confirmationEnd, stale } from '../../src/model/confirmation';
import { createAvailabilityPublication } from './publication.mjs';
import { validateFreshRange } from './freshness.mjs';

const hash = /^(?:sha256:)?[a-f0-9]{64}$/;
export function confirmed(r: Row, now: Date): Row {
  if ((r.status === 'unknown' && !r.reviewOverrides) || r.confirmation) return r;
  if (!r.freshness.fetchedAt || !hash.test(r.evidence.sourceHash ?? '')) {
    return r.status === 'unavailable' ? r : stale(r);
  }
  if (r.regular) r = { ...r, regular: confirmed(r.regular, now) };
  const checked = Date.parse(r.freshness.fetchedAt);
  if (checked > Date.parse(r.freshness.checkedAt)) return stale(r);
  const end = confirmationEnd(r, checked);
  if (!(checked <= +now && +now < end)) {
    if (r.regular?.confirmation) return r.regular;
    return stale({...r, freshness:{...r.freshness,checkedAt:r.freshness.fetchedAt!}});
  }
  const checkedAt = new Date(checked).toISOString();
  return {
    ...r,
    freshness: { ...r.freshness, checkedAt, expiresAt:new Date(end).toISOString() },
    confirmation: { checkedAt, attemptedAt: now.toISOString(), until: new Date(end).toISOString() },
  };
}

export function reconcile(current: Row, prior: Row | undefined, generation: string, now: Date): Row {
  // December additions depend on the notice. A fresh weekly opening remains
  // independently usable after the last checked supplement expires.
  if (current.supplementFailure) {
    const { supplementFailure, ...base } = current;
    const regular = confirmed(current, now);
    if (!prior?.source.supplement || prior.evidence.sourceHash !== current.evidence.sourceHash) return regular;
    const held = reconcile(
      { ...base, status: 'unknown', periods: [], unknownReason: supplementFailure },
      prior,
      generation,
      now,
    );
    if (!held.confirmation?.failure) return regular;
    return regular.confirmation ? { ...held, regular } : held;
  }
  const reason = current.unknownReason;
  if (
    !prior ||
    !prior.confirmation ||
    (prior.status === 'unknown' && !prior.reviewOverrides) ||
    current.status !== 'unknown' ||
    !reason ||
    !['fetch_failed', 'parse_failed', 'extraction_failed'].includes(reason) ||
    current.trackId !== prior.trackId ||
    current.date !== prior.date ||
    current.evidence.collector !== prior.evidence.collector ||
    current.evidence.parserVersion !== prior.evidence.parserVersion ||
    (current.source.url !== prior.source.url &&
      !(
        (reason === 'fetch_failed' || current.evidence.sourceHash === prior.evidence.sourceHash) &&
        current.source.url === prior.source.landingPageUrl &&
        current.source.url === current.source.landingPageUrl
      )) ||
    current.source.landingPageUrl !== prior.source.landingPageUrl ||
    !prior.source.url ||
    !hash.test(prior.evidence.sourceHash ?? '') ||
    current.periods.length ||
    current.reviewOverrides ||
    prior.freshness.validForDate !== current.date ||
    prior.confirmation.checkedAt !== prior.freshness.checkedAt ||
    !(Date.parse(prior.confirmation.checkedAt) <= +now)
  )
    return confirmed(current, now);
  if (current.warnings.some((w) => /HTTP 4(?!08|29)|休場|貸切|制限|中止|閉鎖|差替/.test(w))) return current;
  const same = current.evidence.sourceHash === prior.evidence.sourceHash;
  if (!same && (reason !== 'fetch_failed' || current.evidence.sourceHash || current.freshness.fetchedAt))
    return current;
  const until = Math.min(
    Date.parse(prior.confirmation.until),
    confirmationEnd(prior, Date.parse(prior.confirmation.checkedAt)),
  );
  if (!(+now < until)) {
    if (prior.regular && reason === 'fetch_failed' && !current.evidence.sourceHash) {
      return reconcile({ ...current, source: prior.regular.source }, prior.regular, generation, now);
    }
    return current;
  }
  return {
    ...prior,
    freshness: { ...prior.freshness, expiresAt: new Date(until).toISOString() },
    confirmation: {
      ...prior.confirmation,
      until: new Date(until).toISOString(),
      attemptedAt: now.toISOString(),
      attemptedHash: current.evidence.sourceHash,
      failure: reason,
      parent: generation,
    },
  };
}

export async function verifiedParent(
  read: (key: string) => Promise<any>,
  ids: string[],
  now: Date,
  compatible: (sha: string) => boolean,
) {
  const m = await read('manifest.json');
  assert.match(m.sourceCommit, /^[a-f0-9]{40}$/);
  assert(compatible(m.sourceCommit));
  assert.match(m.generation, /^[a-f0-9]{24}$/);
  assert(Array.isArray(m.dates) && m.dates.length === 31);
  const at = new Date(m.generatedAt);
  assert(+at <= +now);
  const rows: AvailabilityDataset[] = [];
  for (let i = 0; i < 31; i += 8) {
    rows.push(
      ...(await Promise.all(
        m.dates.slice(i, i + 8).map(async (date: string) => {
          assert.match(date, /^\d{4}-\d{2}-\d{2}$/);
          const { generation, ...day } = await read('generations/' + m.generation + '/dates/' + date + '.json');
          assert.equal(generation, m.generation);
          return day;
        }),
      )),
    );
  }
  validateFreshRange(m, rows, ids, at);
  assert(isDeepStrictEqual(createAvailabilityPublication(m, rows, m.sourceCommit).manifest, m));
  assert(isDeepStrictEqual(await read('manifest.json'), m));
  return { generation: m.generation as string, rows };
}

export async function reconcileRange(datasets: AvailabilityDataset[], now: Date, sha?: string) {
  const index = new Map<string, Row>();
  let generation = '';
  if (sha) {
    try {
      const parent = await verifiedParent(
        async (key) => {
          const res = await fetch('https://itsrun.info/availability/' + key, {
            redirect: 'error',
            signal: AbortSignal.timeout(8000),
          });
          if (!res.ok) throw Error('parent HTTP ' + res.status);
          return res.json();
        },
        datasets[0].facilities.map((r) => r.trackId),
        now,
        (commit) => {
          const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8' }).trim();
          if (sha !== git('rev-parse', 'HEAD')) return false;
          return (
            commit === sha ||
            (commit === git('rev-parse', 'HEAD^') &&
              !git(
                'diff',
                '--name-only',
                commit,
                sha,
                '--',
                'scripts/availability',
                'src/data/tracks.json',
                'src/model',
              ))
          );
        },
      );
      generation = parent.generation;
      for (const day of parent.rows) for (const r of day.facilities) index.set(r.date + r.trackId, r);
    } catch {
      console.warn('No compatible verified production parent. Using fresh evidence only.');
    }
  }
  for (const day of datasets)
    day.facilities = day.facilities.map((r) => reconcile(r, index.get(r.date + r.trackId), generation, now));
}
