import type { TrackAvailability } from '../../src/model/availability';
import { validateApproval } from './oda-approval.mjs';
import approvals from './oda-approved.json';

const windows = [['09:00','12:00'],['13:00','17:00'],['18:00','21:00']] as const;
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
  const periods = [...record.periods];
  const slots = windows.map(([from,to],i)=>{
    const overlaps = periods.filter(p=>(!p.from || p.from<to) && (!p.to || p.to>from));
    if (overlaps.length) {
      const [p] = overlaps;
      if (overlaps.length !== 1 || !p.from || p.from>from || !p.to || p.to<to) return '?';
      return p.status==='available' ? 'A' : p.status==='unavailable' ? 'P' : '?';
    }
    if (row[i] !== 'P') return '?';
    periods.push({from,to,status:'unavailable',scope:'full_track',eligibility:'public',conditions:[]});
    return 'L';
  });
  if (!slots.includes('L')) return record;
  try {
    if (!notices.includes(await noticeHash())) return record;
  } catch { return record; }
  const {url,imageHashes,captionHash,publishedAt} = post;
  const supplement = {url,imageHashes,captionHash,publishedAt:publishedAt.slice(0,10)};
  return {...record, reviewSlots:slots.join(''), periods:periods.sort((a,b)=>(a.from??'').localeCompare(b.from??'')),
    source:{...record.source,supplement}};
}
