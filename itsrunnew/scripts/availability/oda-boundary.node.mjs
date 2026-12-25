import {test} from 'node:test';
import assert from 'node:assert/strict';
import {approvalText, checkApprovalChange, source} from './oda-approval.mjs';

const empty = { revision: 0, posts: [] };
const approved = { revision: 1, posts: [{ ...source, changes: { '07': 'P-P', '17': 'PP-' } }] };
test('approval, reformat and withdrawal preserve the source and chronological slots', () => {
  const text = approvalText(approved);
  assert(text.indexOf('"changes"') < text.indexOf('"imageHashes"'));
  assert(text.indexOf('"07"') < text.indexOf('"17"'));
  checkApprovalChange(approvalText(empty), text);
  checkApprovalChange(JSON.stringify(approved), text);
  checkApprovalChange(text, approvalText({...empty, revision: 2}));
});
test('reject stale, ambiguous, unsupported and non-public changes', () => {
  const text = approvalText(approved);
  for (const patch of [{changes:{'01':'AAA'}},{changes:{'15':'A--'}},{changes:{'07':'Z--'}},
    {url:'other'},{captionHash:'wrong'},{imageHashes:[]},{comment:'not public'}]) {
    assert.throws(() => approvalText({...approved,posts:[{...approved.posts[0],...patch}]}));
  }
  assert.throws(() => checkApprovalChange(text, approvalText(empty)));
  assert.throws(() => checkApprovalChange(text, approvalText({...empty,revision:1})));
  assert.throws(() => checkApprovalChange(text, text.replace('"revision"', '"revision": 1, "revision"')));
});
