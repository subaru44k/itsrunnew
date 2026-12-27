import {it,expect,vi} from 'vitest';
import {source,projectApproval} from './oda-approval.mjs';
import {withReservations} from './oda-reservations';
import {file,submit} from './oda-proposal.mjs';
import {releaseScope} from '../release-scope.mjs';

const snapshot={revision:10,posts:[{...source,changes:{'07':'P-P','09':'PP-'}}]};
const empty={revision:0,posts:[]};
const base='b'.repeat(40),tip='c'.repeat(40);
const r={trackId:'yoyogi-park-athletic-track',date:'2027-01-07',status:'unknown',unknownReason:'insufficient_information',
 source:{type:'official'},evidence:{collector:'yoyogi-fixed'},periods:[],
 freshness:{checkedAt:'2026-12-25T01:45:53.000Z',expiresAt:'2027-01-07T15:00:00.000Z',validForDate:'2027-01-07'}};
const apply=(record=r,doc=snapshot,check=async()=>'ok')=>withReservations(record,['ok'],check,doc);

it('keeps unknown gaps, preserves official periods and restores exactly after withdrawal',async()=>{
 const result=await apply();
 expect(result.reviewSlots).toBe('L?L');
 expect(result.periods.map(p=>p.status)).toEqual(['unavailable','unavailable']);
 expect(result.status).toBe('unknown');
 expect((await apply({...r,periods:[{from:'09:00',to:'12:00',status:'available'}]})).reviewSlots).toBe('A?L');
 expect(await apply(r,{revision:11,posts:[]})).toBe(r);
 for(const changed of [{unknownReason:'source_stale'},{status:'unavailable'},{trackId:'other'}]){
  const record={...r,...changed};expect(await apply(record)).toBe(record);
 }
 expect(await apply(r,snapshot,async()=>{throw Error()})).toMatchObject({status:'unknown',unknownReason:'fetch_failed'});
 expect(await apply(r,snapshot,async()=>'changed')).toMatchObject({status:'unknown',unknownReason:'source_changed'});
});
it('only accepts inspected sources and approved fields; proposal triggers data only',()=>{
 expect(releaseScope([file])).toEqual({deploy_app:false,deploy_data:true});
 for(const extra of [{note:'private'},{changes:{'01':'AAA'}},{changes:{'32':'P--'}},{changes:{'07':'Z--'}},{imageHashes:[]}]){
  expect(()=>projectApproval({...snapshot,posts:[{...snapshot.posts[0],...extra}]})).toThrow();
 }
});
function github(current=empty){
 const state={master:base,branch:null,content:null,pr:null};
 const api=vi.fn(async(method,path,body)=>{
  if(path==='/graphql'){
   expect(body.variables).toEqual({pr:'pr-id',sha:tip});
   state.pr.auto_merge=true;
   return {data:{enablePullRequestAutoMerge:{pullRequest:{id:'pr-id'}}}};
  }
  const route=path.replace('/repos/subaru44k/itsrunnew/','');
  if(route==='git/ref/heads/master')return {object:{sha:state.master}};
  if(route.startsWith('git/ref/heads/oda-review/'))return state.branch && {object:{sha:state.branch}};
  if(route==='git/refs'){state.branch=base;return {};}
  if(route==='contents/'+file+'?ref='+base)return {sha:'blob',content:Buffer.from(JSON.stringify(current)).toString('base64')};
  if(route==='contents/'+file && method==='PUT'){
   expect(body.branch).toMatch(/^oda-review\//);
   state.content=body.content;state.branch=tip;return {commit:{sha:tip}};
  }
  if(route==='commits/'+tip)return {parents:[{sha:base}],files:[{filename:file,status:'modified'}]};
  if(route==='contents/'+file+'?ref='+tip)return {content:state.content};
  if(route.startsWith('pulls?'))return state.pr?[state.pr]:[];
  if(route==='pulls'){
   state.pr={base:{ref:'master'},head:{repo:{full_name:'subaru44k/itsrunnew'},sha:tip},number:5,node_id:'pr-id'};
   throw Object.assign(Error('lost response'),{retryable:true});
  }
  throw Error('Unexpected request');
 });
 return {state,api};
}
it('reuses a PR after a lost response, does not confuse checking and merged',async()=>{
 const {api,state}=github(),fail=vi.fn(),delay=vi.fn();
 expect(await submit(api,snapshot,base,fail,delay)).toEqual({stage:'checking',number:5,tip});
 expect(JSON.parse(Buffer.from(state.content,'base64'))).toEqual(snapshot);
 expect(delay).toHaveBeenCalledWith(1000);
 await submit(api,snapshot,base,fail,delay);
 expect(api.mock.calls.filter(([m])=>m==='PUT')).toHaveLength(1);
 expect(api.mock.calls.filter(([,path])=>path==='/graphql')).toHaveLength(1);
 expect((await submit(github(snapshot).api,snapshot,base,fail,delay)).stage).toBe('merged');
 expect(fail).not.toHaveBeenCalled();
});
it('rejects a stale master or revision, and emits a bounded failure without raw errors',async()=>{
 const fail=vi.fn(),delay=vi.fn();
 await expect(submit(github().api,snapshot,tip,fail,delay)).rejects.toThrow(/Master changed/);
 await expect(submit(github(snapshot).api,empty,base,fail,delay)).rejects.toThrow(/Stale/);
 const down=vi.fn().mockRejectedValue(Object.assign(Error('private'),{retryable:true}));
 await expect(submit(down,snapshot,base,fail,delay)).rejects.toThrow();
 expect(down).toHaveBeenCalledTimes(3);
 expect(fail).toHaveBeenLastCalledWith({stage:'proposal-failed',attempt:3});
});

import {checkDelivery,githubTransport} from './oda-proposal.mjs';
it('never includes API error bodies in exceptions or retries an unauthorized request',async()=>{
 const api=githubTransport('mock',async()=>new Response('private',{status:403}));
 await expect(api('GET','/repos/subaru44k/itsrunnew/git/ref/heads/master')).rejects.toMatchObject({message:'GitHub HTTP 403',retryable:false});
});
it('distinguishes publication, failed readback, superseded jobs and the single retry',async()=>{
 const dates=Array.from({length:31},(_,i)=>'2027-01-'+String(i+1).padStart(2,'0'));
 const generation='f'.repeat(24),trackId=r.trackId;
 const track={generation,trackId,dates,records:dates.map(date=>({trackId,date}))};
 const run={path:'.github/workflows/deploy-production.yml',head_branch:'master',repository:{full_name:'subaru44k/itsrunnew'},
  head_sha:tip,event:'workflow_run',status:'completed',conclusion:'success',id:3};
 const opts={mergedSha:tip,run,attempt:0,readMaster:async()=>tip,expectedTrack:track,
  readPublic:async key=>key==='manifest.json'?{sourceCommit:tip,generation,dates}:key.includes('/tracks/')?track:
    {generation,facilities:track.records.filter(r=>key.endsWith(r.date+'.json'))},retry:vi.fn(),notify:vi.fn()};
 expect(await checkDelivery(opts)).toBe('published');
 expect(opts.notify).not.toHaveBeenCalled();
 expect(await checkDelivery({...opts,expectedTrack:{...track,records:[]}})).toBe('failed');
 run.conclusion='failure';
 expect(await checkDelivery({...opts,readMaster:async()=>base})).toBe('superseded');
 expect(await checkDelivery(opts)).toBe('retrying');
 expect(await checkDelivery({...opts,attempt:1})).toBe('failed');
 expect(opts.retry).toHaveBeenCalledTimes(1);
 expect(opts.notify).toHaveBeenCalledTimes(2);
});

it('feeds a proposed file through the daily collector and restores official data on cancellation',async()=>{
 const {readFileSync}=await import('node:fs');
 const {gunzipSync}=await import('node:zlib');
 const fixture=name=>gunzipSync(readFileSync(new URL('./fixtures/yoyogi-20261219-'+name+'.html.gz',import.meta.url))).toString();
 const api=github();
 await submit(api.api,snapshot,base,vi.fn(),vi.fn());
 const next=JSON.parse(Buffer.from(api.state.content,'base64'));
 const withdrawn=github(next);
 await submit(withdrawn.api,{revision:11,posts:[]},base,vi.fn(),vi.fn());
 const cancel=JSON.parse(Buffer.from(withdrawn.state.content,'base64'));
 try {
  for(const doc of [next,cancel]){
   vi.resetModules();
   vi.doMock('./oda-approved.json',()=>({default:doc}));
   const {reviewedYoyogiCalendar}=await import('./reviewed-yoyogi-calendar');
   const {yoyogiNoticeDigest,reviewedYoyogiNotices}=await import('./yoyogi-official');
   const notices=reviewedYoyogiNotices(fixture('facility'),r.date);
   const actual=await reviewedYoyogiCalendar(r,notices,async()=>yoyogiNoticeDigest(fixture('notice')));
   if(doc===next)expect(actual.reviewSlots).toBe('L?L');
   else expect(actual).toEqual(r);
  }
 }finally{vi.doUnmock('./oda-approved.json');vi.resetModules();}
});

it('applies confirmed exceptions on successive days, with protected closures and withdrawal',async()=>{
 const date='2027-01-06';
 const official={...r,date,status:'available',unknownReason:null,
  periods:[{from:'09:00',to:'21:00',status:'available',scope:'full_track',eligibility:'public',conditions:[]}]};
 const edit=(row)=>({revision:11,posts:[{...source,changes:{'06':row}}]});
 for(const day of ['25','26']){
  const base={...official,freshness:{...r.freshness,validForDate:date,checkedAt:'2026-12-'+day+'T02:00:00Z'}};
  const changed=await apply(base,edit('-P-'));
  expect(changed.reviewSlots).toBe('ALA');
  expect(changed.periods.map(p=>[p.from,p.to,p.status])).toEqual([
   ['09:00','12:00','available'],['13:00','17:00','unavailable'],['18:00','21:00','available']]);
  expect((await apply(base,edit('U--'))).reviewSlots).toBe('?AA');
  expect((await apply(base,edit('PPP'))).status).toBe('unavailable');
  expect(await apply(base,empty)).toBe(base);
  const closure={...base,status:'unavailable',periods:[]};
  expect(await apply(closure,edit('AAA'))).toBe(closure);
  expect(await apply(base,edit('PPP'),async()=>'unexpected notice')).toMatchObject({status:'unknown',periods:[]});
 }
 expect((await apply(r,{revision:12,posts:[{...source,changes:{'07':'AAA'}}]})).status).toBe('available');
});

it('uses the June 2 and June 10 board revisions per slot, independent of approval order',async()=>{
 const {applyReviewed}=await import('./oda-policy.mjs');
 const record={...r,date:'2026-06-11'};
 const photo=(day,row)=>({month:'2026-06',changes:{11:row},url:'fixture-'+day,publishedAt:'2026-06-'+day+'T00:00:00Z'});
 const first=photo('02','PPP'), revised=photo('10','AA-');
 const run=(posts,at='2026-06-10T01:00:00Z')=>applyReviewed(record,posts,at);
 expect(run([first]).reviewSlots).toBe('PPP');
 expect(run([revised,first]).reviewSlots).toBe('AAP');
 expect(run([first,revised],'2026-06-11T01:00:00Z').reviewSlots).toBe('AAP');
 expect(run([first,revised,photo('10','P--')]).reviewSlots).toBe('?AP');
 expect(run([first,revised],'2026-06-09T01:00:00Z').reviewSlots).toBe('PPP');
 expect(run([])).toBe(record);
});

it('distinguishes an ordinary dated restriction from a newer revision or closure',async()=>{
 const period={from:'09:00',to:'12:00',status:'unavailable',scope:'full_track',eligibility:'public',conditions:[]};
 const base={...r,periods:[period],source:{...r.source,publishedAt:'2026-12-22'}};
 const opening={revision:12,posts:[{...source,changes:{'07':'A--'}}]};
 expect((await apply(base,opening)).reviewSlots).toBe('A??');
 for(const record of [{...base,source:{...r.source,publishedAt:'2026-12-24'}},
  {...base,periods:[{...period,conditions:['emergency_closure']}]},
  {...base,periods:[{...period,to:'10:00'}]}])expect(await apply(record,opening)).toBe(record);
});

it('combines later boards with Instagram, strips private hashes and supports February',async()=>{
 const board={...source,url:'https://itsrun.info/tracks/yoyogi-park-athletic-track#board-'+'d'.repeat(32),
  publishedAt:'2026-12-24T00:00:00.000Z',changes:{'07':'AA-'}};
 const next={...board,month:'2027-02',changes:{'07':'P--'}};
 const doc=projectApproval({revision:12,posts:[snapshot.posts[0],board,next]});
 expect(doc.posts[1].imageHashes).toEqual([]);
 expect(doc.posts[1].captionHash).toBeNull();
 expect((await apply(r,doc)).reviewSlots).toBe('AAL');
 expect((await apply({...r,date:'2027-02-07',freshness:{...r.freshness,validForDate:'2027-02-07'}},doc)).reviewSlots).toBe('L??');
 expect(()=>projectApproval({revision:13,posts:[{...next,changes:{'29':'P--'}}]})).toThrow();
 expect(()=>projectApproval({revision:13,posts:[{...next,url:'https://example.org'}]})).toThrow();
});
