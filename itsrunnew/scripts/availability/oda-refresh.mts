// Reuse only the exact publication of the immediate parent. Re-run the same
// official collector from scratch, so withdrawals cannot leave old periods.
import {confirmed} from './continuity';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {appendFile, readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {collectFixed, fixedCollectorConfigs} from './collectors';
import {createCachedFetch} from './range';
import {createSourceFetch} from './source-fetch';
import {validateFreshRange} from './freshness.mjs';
import {createAvailabilityPublication, writeAvailabilityPublication} from './publication.mjs';
import {checkApprovalChange, expectedSlots} from './oda-approval.mjs';
import approvals from './oda-approved.json';
import {file} from './oda-proposal.mjs';
import type {AvailabilityDataset} from '../../src/model/availability';

const git = (...args:string[]) => execFileSync('git', args, {encoding:'utf8'});
const trackId = 'yoyogi-park-athletic-track';
export async function rebuildOda(read:(key:string)=>Promise<any>, parent:string, sha:string,
  ids:string[], official:typeof fetch, now=new Date()) {
  const m = await read('manifest.json');
  assert.equal(m.sourceCommit, parent);
  assert.match(parent,/^[a-f0-9]{40}$/);
  assert.match(m.generation,/^[a-f0-9]{24}$/);
  assert(Array.isArray(m.dates) && m.dates.length===31);
  // Leave enough time for the remaining pre-publication checks.
  assert(now.getTime()-Date.parse(m.generatedAt)<(360-3)*60000);
  const rows:AvailabilityDataset[] = [];
  for (let i=0; i<31; i+=16) {
    rows.push(...await Promise.all(m.dates.slice(i,i+16).map(async (date:string)=>{
      assert.match(date,/^\d{4}-\d{2}-\d{2}$/);
      const {generation,...day}=await read('generations/'+m.generation+'/dates/'+date+'.json');
      assert.equal(generation,m.generation);
      return day;
    })));
  }
  validateFreshRange(m,rows,ids,now);
  assert(rows.every(day=>day.facilities.every(r=>!r.confirmation?.failure)));
  assert.deepEqual(createAvailabilityPublication(m,rows,parent).manifest,m);
  const config=fixedCollectorConfigs.find(c=>c.trackId===trackId)!;
  const cached=createCachedFetch(official);
  for (const day of rows) {
    if (day.date<'2027-01-01') continue;
    const index=day.facilities.findIndex(r=>r.trackId===trackId);
    const old=day.facilities[index];
    assert.equal(old.evidence.collector,'yoyogi-fixed');
    const record=await collectFixed(config,{date:day.date, now:new Date(m.generatedAt), fetchImpl:cached.fetch});
    assert(record.evidence.sourceHash && record.evidence.sourceHash===old.evidence.sourceHash);
    assert(record.status!=='unknown'||record.unknownReason==='insufficient_information');
    const desired=expectedSlots(approvals.posts,day.date,m.generatedAt);
    assert.equal(record.reviewOverrides??'---',desired);
    day.facilities[index]=confirmed(record, new Date(m.generatedAt));
  }
  assert.deepEqual(await read('manifest.json'),m);
  validateFreshRange(m,rows,ids,now);
  return createAvailabilityPublication(m,rows,sha);
}

async function main() {
  const sha = git('rev-parse','HEAD').trim();
  assert.equal(sha,process.env.ITSRUN_SOURCE_SHA);
  const parent = git('rev-parse','HEAD^').trim();
  if (git('diff','--name-status','--no-renames',parent,sha)!=='M\t'+file+'\n') return;
  checkApprovalChange(git('show',parent+':'+file),git('show',sha+':'+file));
  assert.equal(process.env.PRODUCTION_URL?.replace(/\/$/,''),'https://itsrun.info');
  const ids=JSON.parse(await readFile('src/data/tracks.json','utf8')).map((t:{id:string})=>t.id);
  const read=async(key:string)=>{
    const r=await fetch('https://itsrun.info/availability/'+key,{redirect:'error', signal:AbortSignal.timeout(8000)});
    assert(r.ok);
    return r.json();
  };
  const result=await rebuildOda(read,parent,sha,ids,createSourceFetch(fetch));
  await writeAvailabilityPublication('src/data/availability',result);
  console.log('Verified Oda-only publication',result.manifest.generation,result.manifest.generatedAt);
  if(process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT,'reused=true\n');
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {await main()} catch(error) {
    console.warn('Oda reuse unavailable; running full collection',error instanceof Error ? error.name : 'error');
  }
}
