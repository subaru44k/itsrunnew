import assert from 'node:assert/strict';

import {lockedByDate,latest} from './oda-policy.mjs';

// Keep the verified source identity pinned independently of manual edits.
export const source = {
  month: '2027-01',
  url: 'https://www.instagram.com/p/DhRqfWuxjLk/',
  publishedAt: '2026-12-23T03:30:36.000Z',
  captionHash: 'sha256:73b596cb18cc05c0c37267f011484ea619759038b92f254e637298704e2dada6',
  imageHashes: ['sha256:2aa0e7446ccbec3efb1e4e110f8d2c776afadfd93f278a17ed65461ce448df36'],
};
const days = Array.from({length:31},(_,i)=>String(i+1).padStart(2,'0'));

export const board = /^https:\/\/itsrun\.info\/tracks\/yoyogi-park-athletic-track#board-[a-f0-9]{32}$/;
export function expectedSlots(posts,date,at){
  return [0,1,2].map(i=>latest(posts,date,i,at)?.cell??'-').join('');
}
export function validateApproval(doc) {
  assert(Number.isSafeInteger(doc.revision) && doc.revision >= 0, 'Invalid revision');
  assert.deepEqual(Object.keys(doc).sort(), ['posts','revision']);
  assert(Array.isArray(doc.posts) && doc.posts.length <= 24, 'Unexpected posts');
  const seen=new Set();
  for (const post of doc.posts) {
    const {changes,...identity} = post;
    const {month,url,publishedAt,imageHashes,captionHash}=identity;
    assert.deepEqual(Object.keys(identity).sort(),Object.keys(source).sort());
    assert(/^20\d\d-(0[1-9]|1[012])$/.test(month)&&month>='2027-01');
    assert(typeof url==='string'&&!seen.has(month+url));
    seen.add(month+url);
    assert(new Date(publishedAt).toISOString()===publishedAt);
    const valid=h=>typeof h==='string'&&/^sha256:[a-f0-9]{64}$/.test(h);
    if(board.test(url)){
      assert.deepEqual(imageHashes,[]);assert.equal(captionHash,null);
    }else{
      assert(/^https:\/\/www\.instagram\.com\/p\/[A-Za-z0-9_-]{1,32}\/$/.test(url));
      assert(Array.isArray(imageHashes)&&imageHashes.length<=20&&imageHashes.every(valid));
      assert(captionHash===null||valid(captionHash));
      assert(imageHashes.length||captionHash);
      if(url===source.url)assert.deepEqual(identity,source);
    }
    assert(changes && Object.getPrototypeOf(changes) === Object.prototype && Object.keys(changes).length);
    for (const [day,row] of Object.entries(changes)) {
      assert(new Date(month+'-'+day).toISOString().slice(0,10)===month+'-'+day);
      assert(days.includes(day) && typeof row === 'string' && /^[APU-]{3}$/.test(row) && row !== '---');
      assert([...row].every((c,i)=>c==='-' || !lockedByDate(post.month+'-'+day,i)), 'Protected closure or maintenance');
    }
  }
  return doc;
}

// Input must come from a verified, merged approval snapshot, never an AI draft.
export function projectApproval(snapshot) {
  assert(Array.isArray(snapshot.posts));
  const posts = snapshot.posts.filter(p=>p.month !== '2026-12').map(p=>board.test(p.url)?{...p,imageHashes:[],captionHash:null}:p);
  return validateApproval({revision:snapshot.revision,posts});
}

// Keep the diff in calendar order even though JS sorts "10" before "07".
export function approvalText(doc) {
  validateApproval(doc);
  const keys = ['revision','posts','month','changes','url','publishedAt','captionHash','imageHashes',
    ...days];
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
