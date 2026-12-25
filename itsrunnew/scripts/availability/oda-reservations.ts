import type { TrackAvailability } from '../../src/model/availability';
import { validateApproval } from './oda-approval.mjs';
import approvals from './oda-approved.json';

import {applyReviewed} from './oda-policy.mjs';
const approved = validateApproval(approvals);

export async function withReservations(
  record: TrackAvailability, notices: readonly string[], noticeHash: () => Promise<string>,
  snapshot = approved,
): Promise<TrackAvailability> {
  const post = validateApproval(snapshot).posts[0];
  const { date, freshness } = record;
  if (!post || record.trackId !== 'yoyogi-park-athletic-track' || !date.startsWith(post.month+'-') ||
      record.status === 'unavailable' || record.source.supplement || record.source.type !== 'official' ||
      record.evidence.collector !== 'yoyogi-fixed' || freshness.validForDate !== date ||
      !(Date.parse(freshness.checkedAt) >= Date.parse(post.publishedAt) &&
        Date.parse(freshness.checkedAt) < Date.parse(freshness.expiresAt)) ||
      (record.status === 'unknown' && record.unknownReason !== 'insufficient_information')) return record;
  const row = post.changes[date.slice(-2)];
  if (!row) return record;
  try {
    if (!notices.includes(await noticeHash())) return record;
  } catch { return record; }
  const next = applyReviewed(record,[post],freshness.checkedAt);
  // Keep the existing public display code for downstream readers during rollout.
  if (next===record) return record;
  return {...next,reviewSlots:next.reviewSlots.replaceAll('P','L')};
}
