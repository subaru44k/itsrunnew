// Read-only: no network, no deployment credentials, no writes to the checkout.
import {readFile, mkdtemp, rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
import {createAvailabilityPublication,writeAvailabilityPublication,validateAvailabilityPublication} from './publication.mjs';
import {validateFreshRange} from './freshness.mjs';
import {withReservations} from './oda-reservations';
import {projectApproval} from './oda-approval.mjs';
import {checkDelivery} from './oda-proposal.mjs';
import {reviewedYoyogiNotices,yoyogiNoticeDigest} from './yoyogi-official';

const [root,approvalFile,facilityFile,noticeFile]=process.argv.slice(2);
assert(root && approvalFile && facilityFile && noticeFile,'Expected daily snapshot, approval JSON, facility HTML, notice HTML');
const json=async (path:string)=>JSON.parse(await readFile(path,'utf8'));
const m=await json(join(root,'manifest.json'));
const ids=(await json(join(root,'tracks.json'))).map((track:any)=>track.id);
const original=await Promise.all(m.dates.map(async (date:string)=>{
  assert.match(date,/^\d{4}-\d{2}-\d{2}$/);
  const {generation,...data}=await json(join(root,date+'.json'));
  assert.equal(generation,m.generation);
  return data;
}));
validateFreshRange(m,original,ids);
assert.deepEqual(createAvailabilityPublication(m,original,m.sourceCommit).manifest,m);
const notice=yoyogiNoticeDigest(await readFile(noticeFile,'utf8'));
const page=await readFile(facilityFile,'utf8');
const approved=projectApproval(await json(approvalFile));
const trackId='yoyogi-park-athletic-track';
for(const doc of [approved,{revision:approved.revision+1,posts:[]}]){
  const rows=structuredClone(original);
  const changed=[];
  for(const day of rows){
    const index=day.facilities.findIndex((r:any)=>r.trackId===trackId);
    assert(index>=0);
    const record=day.facilities[index];
    const notices=reviewedYoyogiNotices(page,record.date);
    assert(notices?.includes(notice),'Official guidance changed or missing');
    if(record.date.startsWith('2027-01-'))assert(!record.source.supplement,'Snapshot already contains January supplements');
    const next=await withReservations(record,notices,async()=>notice,doc);
    if(next!==record)changed.push([record.date,next.reviewSlots]);
    day.facilities[index]=next;
  }
  validateFreshRange(m,rows,ids);
  const pub=createAvailabilityPublication(m,rows,m.sourceCommit);
  if(doc===approved)assert(changed.length,'No applicable approvals');
  else assert.deepEqual(pub.manifest,m);
  const dir=await mkdtemp(join(tmpdir(),'oda-rehearsal-'));
  try{
    await writeAvailabilityPublication(dir,pub);
    await validateAvailabilityPublication(dir,pub.manifest,rows);
    const track=pub.files['generations/'+pub.manifest.generation+'/tracks/'+trackId+'.json'];
    const result=await checkDelivery({mergedSha:m.sourceCommit,run:{path:'.github/workflows/deploy-production.yml',
      repository:{full_name:'subaru44k/itsrunnew'},head_branch:'master',head_sha:m.sourceCommit,
      status:'completed',conclusion:'success',event:'workflow_run'},attempt:0,readMaster:async()=>m.sourceCommit,
      readPublic:(path:string)=>json(join(dir,path)),expectedTrack:track,retry:assert.fail,notify:assert.fail});
    assert.equal(result,'published');
    console.log('Offline rehearsal',doc===approved?'apply':'withdraw',ids.length,'tracks',pub.manifest.generation,changed);
  }finally{await rm(dir,{recursive:true,force:true});}
}
