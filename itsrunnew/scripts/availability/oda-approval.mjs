import assert from 'node:assert/strict';

// Initial rollout: only the inspected January timetable. Never infer a reservation
// from an arbitrary AI "P" (priority, closure and maintenance can also use P).
export const source = {
  month: '2027-01',
  url: 'https://www.instagram.com/p/DhRqfWuxjLk/',
  publishedAt: '2026-12-23T03:30:36.000Z',
  captionHash: 'sha256:73b596cb18cc05c0c37267f011484ea619759038b92f254e637298704e2dada6',
  imageHashes: ['sha256:2aa0e7446ccbec3efb1e4e110f8d2c776afadfd93f278a17ed65461ce448df36'],
};
const reserved = {
  '07':'P-P','09':'PP-','10':'PP-','11':'P--','14':'--P','17':'PP-','21':'P-P','23':'PP-',
  '24':'P--','28':'P-P','30':'P--','31':'PP-',
};

export function validateApproval(doc) {
  assert(Number.isSafeInteger(doc.revision) && doc.revision >= 0, 'Invalid revision');
  assert.deepEqual(Object.keys(doc).sort(), ['posts','revision']);
  assert(Array.isArray(doc.posts) && doc.posts.length <= 1, 'Unexpected posts');
  for (const post of doc.posts) {
    const {changes,...identity} = post;
    assert.deepEqual(identity, source, 'Unexpected source');
    assert(changes && Object.getPrototypeOf(changes) === Object.prototype && Object.keys(changes).length);
    for (const [day,row] of Object.entries(changes)) {
      assert(Object.hasOwn(reserved,day) && typeof row === 'string' && /^[P-]{3}$/.test(row) && row !== '---');
      assert([...row].every((c,i)=>c==='-' || reserved[day][i]==='P'), 'Unverified reservation');
    }
  }
  return doc;
}

// Input must come from a verified, merged approval snapshot, never an AI draft.
export function projectApproval(snapshot) {
  assert(Array.isArray(snapshot.posts));
  const posts = snapshot.posts.filter(p=>p.month !== '2026-12');
  return validateApproval({revision:snapshot.revision,posts});
}

// Keep the diff in calendar order even though JS sorts "10" before "07".
export function approvalText(doc) {
  validateApproval(doc);
  const keys = ['revision','posts','month','url','publishedAt','captionHash','imageHashes','changes',
    ...Object.keys(reserved).sort()];
  const text = JSON.stringify(doc, keys, 2) + '\n';
  assert.deepEqual(JSON.parse(text), doc);
  return text;
}

export function checkApprovalChange(before, after) {
  const old = validateApproval(JSON.parse(before));
  const next = validateApproval(JSON.parse(after));
  assert.equal(after, approvalText(next), 'Expected canonical approval JSON');
  if (next.revision === old.revision) assert.deepEqual(next, old, 'Changed approval without revision');
  else assert(next.revision > old.revision, 'Stale approval revision');
}
