import {SecretsManagerClient,GetSecretValueCommand} from '@aws-sdk/client-secrets-manager';
import {SSMClient,GetParameterCommand} from '@aws-sdk/client-ssm';
import {sign} from 'node:crypto';
import assert from 'node:assert/strict';
import {isDeepStrictEqual as same} from 'node:util';
import {setTimeout as wait} from 'node:timers/promises';
import {read,save,candidate} from './shared.mjs';
import {githubTransport,submit,file} from '../../scripts/availability/oda-proposal.mjs';
import {validateApproval,expectedSlots} from '../../scripts/availability/oda-approval.mjs';
const repo='/repos/subaru44k/itsrunnew/';
async function client(){
 const secret=await new SecretsManagerClient({}).send(new GetSecretValueCommand({SecretId:process.env.APP_SECRET}));
 const {clientId,privateKey}=JSON.parse(secret.SecretString);
 const now=Math.floor(Date.now()/1000),encode=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
 const msg=encode({alg:'RS256',typ:'JWT'})+'.'+encode({iss:clientId,iat:now-60,exp:now+480});
 const jwt=msg+'.'+sign('RSA-SHA256',Buffer.from(msg),privateKey).toString('base64url');
 const {id}=await githubTransport(jwt)('GET',repo+'installation');
 assert(Number.isSafeInteger(id));
 const res=await fetch('https://api.github.com/app/installations/'+id+'/access_tokens',{method:'POST',redirect:'error',signal:AbortSignal.timeout(9000),
 headers:{Authorization:'Bearer '+jwt,'Content-Type':'application/json'},body:JSON.stringify({repositories:['itsrunnew'],permissions:{contents:'write',pull_requests:'write'}})});
 assert(res.ok,'Installation token unavailable');
 return githubTransport((await res.json()).token);
}
async function getPublic(key){
 const r=await fetch('https://itsrun.info/availability/'+key,{signal:AbortSignal.timeout(8000),redirect:'error'});
 if(!r.ok)throw Error('Public data unavailable');
 return r.json();
}
async function verify(sha,doc){
 const manifest=await getPublic('manifest.json');
 if(sha && manifest.sourceCommit!==sha)return false;
 if(!sha)assert.equal(manifest.startDate,new Date(Date.now()+9*3600000).toISOString().slice(0,10));
 assert.match(manifest.generation,/^[0-9a-f]{24}$/);
 const folder='generations/'+manifest.generation+'/',id='yoyogi-park-athletic-track';
 const track=await getPublic(folder+'tracks/'+id+'.json');
 assert.equal(track.generation,manifest.generation);
 assert.deepEqual(track.dates,manifest.dates);
 assert.equal(track.records.length,31);
 const dates=track.records.filter(r=>r.date>='2027-01-01');
 assert(dates.length);
 for(let off=0;off<dates.length;off+=5){
  await Promise.all(dates.slice(off,off+5).map(async r=>{
   assert.match(r.date,/^20\d\d-\d\d-\d{2}$/);
   const day=await getPublic(folder+'dates/'+r.date+'.json');
   assert.equal(day.generation,manifest.generation);
   assert.deepEqual(day.facilities.find(f=>f.trackId===id),r);
   const expected=expectedSlots(doc.posts,r.date,manifest.generatedAt);
   assert.equal(r.reviewOverrides??'---',expected,'Review slot mismatch');
  }));
 }
 assert.equal((await getPublic('manifest.json')).generation,manifest.generation);
 return true;
}
async function notify(text='織田フィールドの本番反映を確認できませんでした。'){
 const result=await new SSMClient({}).send(new GetParameterCommand({Name:process.env.ALERT,WithDecryption:true}));
 const {token,chat}=JSON.parse(result.Parameter.Value);
 assert(/^\d+:[A-Za-z0-9_-]+$/.test(token)&&/^\d+$/.test(chat));
 const res=await fetch('https://api.telegram.org/bot'+token+'/sendMessage',{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
 headers:{'content-type':'application/json'},body:JSON.stringify({chat_id:chat,text:text+'管理画面から状況を確認してください。\n'+process.env.PORTAL,link_preview_options:{is_disabled:true}})});
 assert(res.ok&&(await res.json()).ok);
}
async function step(state){
 const api=await client();
 const get=path=>api('GET',repo+path);
 const master=async()=>(await get('git/ref/heads/master')).object.sha;
 const sha=await master();
 const doc=validateApproval(JSON.parse(Buffer.from((await get('contents/'+file+'?ref='+sha)).content,'base64').toString()));
 if(state.stage==='initial'){
   if(!await verify(sha,doc))return 'waiting-for-base';
   await save(state,{stage:'ready',live:doc,sha});
   return 'ready';
 }
 if(state.stage==='queued'){
   const c=await candidate();
   assert(c?.sha===state.source&&same(c.doc,state.target),'Stale candidate');
   assert(same(doc,state.live)||same(doc,state.target),'Unexpected master');
   const result=await submit(api,c.doc,sha,async()=>{},wait);
   await save(state,{...state,stage:result.stage==='merged'?'publishing':'checking',pr:result.number,base:sha});
   return result.stage;
 }
 const elapsed=Date.now()-state.started;
 if(!same(doc,state.target)){
   assert(state.stage==='checking'&&elapsed<30*60000,'PR timed out');
   const pr=await get('pulls/'+state.pr);
   assert(pr.state==='open'&&pr.base.ref==='master','PR closed');
   return 'checking';
 }
 if(await verify(sha,doc)){
   assert.equal(await master(),sha);
   await save(state,{stage:'published',live:doc,sha,pr:state.pr});
   return 'published';
 }
 if(!state.mergedAt){
   await save(state,{...state,stage:'publishing',mergedAt:Date.now(),sha});
 }else if(Date.now()-state.mergedAt>25*60000&&!state.retried&&state.sha===sha){
   await save(state,{...state,retried:true});
   await api('POST',repo+'dispatches',{event_type:'availability-refresh',client_payload:{source:'oda-retry'}});
 }else assert(Date.now()-state.mergedAt<45*60000,'Deployment timed out');
 return 'publishing';
}
async function tick(){
 const s=await read();
 if(['published','ready'].includes(s.stage))return s.stage;
 if(s.stage==='failed'){
  if(!s.notified){await notify();await save(s,{...s,notified:true})}
  return 'failed';
 }
 try{return await step(s)}
 catch(error){
  if(error.name==='ConditionalCheckFailedException')return 'changed';
  console.warn('Release check failed',s.stage,error.name,/^GitHub HTTP \d+$/.test(error.message)?error.message:'');
  if(s.stage==='initial')return 'base-unavailable';
  const failures=(s.failures||0)+1;
  if(failures<3){await save(s,{...s,failures});return 'retry-pending'}
  await save(s,{...s,stage:'failed'});
  return 'failed';
 }
}

// Only the authenticated API can request a short burst of status checks.
// Other triggers (including recovery) perform exactly one normal tick.
export async function handler(event,context){
 if(event?.daily){
  for(let attempt=0;attempt<2;attempt++){
   try{
    const api=await client();
    const current=await api('GET',repo+'contents/'+file+'?ref=master');
    const doc=validateApproval(JSON.parse(Buffer.from(current.content,'base64').toString()));
    if(await verify(null,doc))return 'verified';
   }catch{console.warn('Daily Oda verification unavailable')}
   if(!attempt)await wait(7000);
  }
  await notify('織田の定期更新後に承認済みの予定と公開データを照合できませんでした。');
  return 'unverified';
 }
 let result=await tick();
 while(event?.immediate===true && ['checking','publishing'].includes(result)
   && context.getRemainingTimeInMillis()>55000){
  await wait(10000);
  result=await tick();
 }
 return result;
}
