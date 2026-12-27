import type { TrackAvailability } from '../../src/model/availability';
import { validateApproval } from './oda-approval.mjs';
import approvals from './oda-approved.json';

import {applyReviewed} from './oda-policy.mjs';
const approved = validateApproval(approvals);

export async function withReservations(
  record: TrackAvailability, notices: readonly string[], noticeHash: () => Promise<string>,
  snapshot = approved,
): Promise<TrackAvailability> {

  const { date, freshness } = record;
  const posts = validateApproval(snapshot).posts.filter((p:any)=>date.startsWith(p.month+'-') && p.changes[date.slice(-2)] && Date.parse(p.publishedAt)<=Date.parse(freshness.checkedAt));
  if (!posts.length || record.trackId !== 'yoyogi-park-athletic-track' ||
      record.status === 'unavailable' || record.source.supplement || record.source.type !== 'official' ||
      record.evidence.collector !== 'yoyogi-fixed' || freshness.validForDate !== date ||
      !(Date.parse(freshness.checkedAt) < Date.parse(freshness.expiresAt)) ||
      (record.status === 'unknown' && record.unknownReason !== 'insufficient_information')) return record;

  // A notice failure must never turn a booked slot into a regular opening.
  const blocked = (unknownReason: 'source_changed'|'fetch_failed'): TrackAvailability => ({
    ...record, status:'unknown', periods:[], unknownReason,
  });
  try {
    if (!notices.includes(await noticeHash())) return blocked('source_changed');
  } catch { return blocked('fetch_failed'); }
  const next = applyReviewed(record,posts,freshness.checkedAt);
  // Keep the existing public display code for downstream readers during rollout.
  if (next===record) return record;
  return {...next,reviewSlots:next.reviewSlots.replaceAll('P','L')};
}
