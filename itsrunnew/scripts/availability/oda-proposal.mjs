// No credentials or deployment client in this module. The caller supplies a
// repository-scoped GitHub transport and a trusted, merged review snapshot.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {projectApproval,validateApproval,source} from './oda-approval.mjs';

export const file = 'itsrunnew/scripts/availability/oda-approved.json';
const repo = 'subaru44k/itsrunnew';
const sha = /^[0-9a-f]{40}$/;

export async function propose(api, snapshot, expectedBase) {
  const next = projectApproval(snapshot);
  const call = (method,path,body) => api(method,'/repos/'+repo+'/'+path,body);
  const head = async () => (await call('GET','git/ref/heads/master')).object.sha;
  const base = await head();
  assert(sha.test(base));
  const existing = await call('GET','contents/'+file+'?ref='+base);
  const current = validateApproval(JSON.parse(Buffer.from(existing.content,'base64').toString()));
  if (isDeepStrictEqual(current,next)) return {stage:'merged',base};
  assert.equal(base,expectedBase,'Master changed; recompute the proposal');
  assert(next.revision>current.revision,'Stale approval');
  const text = JSON.stringify(next,null,2)+'\n';
  const branch = 'oda-review/'+createHash('sha256').update(base+text).digest('hex').slice(0,24);
  const ref = 'git/ref/heads/'+branch;
  let tip = (await call('GET',ref))?.object.sha; // transport returns null ONLY for a missing ref
  if (!tip) {
    await call('POST','git/refs',{ref:'refs/heads/'+branch,sha:base});
    tip = base;
  }
  if (tip===base) {
    const result = await call('PUT','contents/'+file,{message:'織田フィールドの承認済み利用枠を更新',
      branch,sha:existing.sha,content:Buffer.from(text).toString('base64')});
    tip=result.commit.sha;
  }
  assert(sha.test(tip));
  const commit=await call('GET','commits/'+tip);
  assert.deepEqual(commit.parents.map(p=>p.sha),[base]);
  assert.deepEqual(commit.files.map(f=>[f.filename,f.status]),[[file,'modified']]);
  assert.equal((await call('GET','contents/'+file+'?ref='+tip)).content.replace(/\s/g,''),Buffer.from(text).toString('base64'));
  const list=await call('GET','pulls?state=open&base=master&head='+encodeURIComponent('subaru44k:'+branch));
  assert(list.length<=1);
  const pr=list[0] ?? await call('POST','pulls',{base:'master',head:branch,title:'織田フィールドの承認済み利用枠を更新'});
  assert.equal(pr.head.repo.full_name,repo);
  assert.equal(pr.head.sha,tip);
  assert.equal(pr.base.ref,'master');
  assert.equal(await head(),base);
  // Ask GitHub to enforce protected-master checks. Do not merge directly.
  if (!pr.auto_merge) {
    const result=await api('POST','/graphql',{
      query:'mutation Enable($pr:ID!,$sha:GitObjectID!){enablePullRequestAutoMerge(input:{pullRequestId:$pr,expectedHeadOid:$sha,mergeMethod:SQUASH}){pullRequest{id}}}',
      variables:{pr:pr.node_id,sha:tip}});
    assert(!result.errors && result.data?.enablePullRequestAutoMerge?.pullRequest?.id===pr.node_id);
  }
  return {stage:'checking',number:pr.number,tip};
}

// Retry only transient transport errors. The transport must distinguish a
// missing ref from access errors and tag retryable failures explicitly.
export async function submit(api,snapshot,base,onFailure,delay) {
  for(let attempt=1;attempt<=3;attempt++){
    try { return await propose(api,snapshot,base); }
    catch(error){
      if(!error.retryable || attempt===3){
        await onFailure({stage:'proposal-failed',attempt});
        throw error;
      }
      await delay(1000*2**(attempt-1));
    }
  }
}

// Installation tokens are supplied by the trusted caller, never read from
// the browser, Git history, check output or an ambient personal gh session.
export function githubTransport(token, request=fetch) {
  assert(token);
  return async(method,path,body)=>{
    assert(path==='/graphql' || path.startsWith('/repos/'+repo+'/'));
    let response;
    try {
      response=await request('https://api.github.com'+path,{method,redirect:'error',
        signal:AbortSignal.timeout(15000),headers:{Authorization:'Bearer '+token,
          Accept:'application/vnd.github+json','Content-Type':'application/json'},
        body:body && JSON.stringify(body)});
    } catch {
      throw Object.assign(Error('GitHub transport unavailable'),{retryable:true});
    }
    if(response.status===404 && method==='GET' && path.startsWith('/repos/'+repo+'/git/ref/heads/oda-review/'))return null;
    if(!response.ok)throw Object.assign(Error('GitHub HTTP '+response.status),{retryable:response.status>=500});
    return response.status===204 ? null : response.json();
  };
}

// Call after GitHub reports a completed deployment. The scheduler supplies
// persisted attempts; it owns the lock and must never retry a superseded run.
export async function checkDelivery({mergedSha,run,attempt,readMaster,readPublic,expectedTrack,retry,notify}){
  assert(sha.test(mergedSha) && Number.isSafeInteger(attempt) && attempt>=0);
  assert(run.path==='.github/workflows/deploy-production.yml' && run.head_branch==='master' &&
    run.repository.full_name===repo && run.head_sha===mergedSha && run.event==='workflow_run');
  if(await readMaster()!==mergedSha)return 'superseded';
  if(run.status!=='completed')return 'publishing';
  try{
    if(run.conclusion==='success'){
      const manifest=await readPublic('manifest.json');
      assert.equal(manifest.sourceCommit,mergedSha);
      assert.match(manifest.generation,/^[0-9a-f]{24}$/);
      const prefix='generations/'+manifest.generation+'/';
      const track=await readPublic(prefix+'tracks/yoyogi-park-athletic-track.json');
      assert.equal(track.generation,manifest.generation);
      assert.deepEqual(track.dates,manifest.dates);
      assert.equal(track.records.length,31);
      assert.equal(manifest.dates.length,31);
      assert.deepEqual(track,expectedTrack,'Unexpected production generation');
      assert.equal(track.trackId,'yoyogi-park-athletic-track');
      for(const [i,date] of manifest.dates.entries()){
        assert.match(date,/^\d{4}-\d{2}-\d{2}$/);
        if(!date.startsWith(source.month+'-'))continue;
        const day=await readPublic(prefix+'dates/'+date+'.json');
        assert.equal(day.generation,manifest.generation);
        assert.equal(track.records[i].date,date);
        assert.deepEqual(track.records[i],day.facilities.find(r=>r.trackId==='yoyogi-park-athletic-track'));
      }
      assert.equal((await readPublic('manifest.json')).generation,manifest.generation);
      return 'published';
    }
    if(run.conclusion==='failure' && attempt===0 && await readMaster()===mergedSha){
      await retry(run.id);
      return 'retrying';
    }
  } catch {
    // No response bodies, credentials or unpublished data in the alert.
  }
  await notify({stage:'publication-failed',run:run.id});
  return 'failed';
}
