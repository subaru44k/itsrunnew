import {it,expect,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createAvailabilityPublication} from './publication.mjs';
import {source} from './oda-approval.mjs';

const now=new Date('2027-01-01T02:00:00Z');
const dates=Array.from({length:31},(_,i)=>'2027-01-'+String(i+1).padStart(2,'0'));
const meta={schemaVersion:1,timezone:'Asia/Tokyo',generatedAt:now.toISOString()};
const id='yoyogi-park-athletic-track',parent='a'.repeat(40),sha='b'.repeat(40);
const fixture=name=>gunzipSync(readFileSync(new URL('./fixtures/yoyogi-20261219-'+name+'.html.gz',import.meta.url))).toString();
const official=vi.fn(async url=>new Response(fixture(String(url).includes('/facility/')?'facility':'notice')));
const reader=pub=>async key=>structuredClone(pub.files[key]);
const load=async doc=>{
 vi.resetModules();
 vi.doMock('./oda-approved.json',()=>({default:doc}));
 return (await import('./oda-refresh.mts')).rebuildOda;
};
it('rebuilds only Oda, retains timestamps, rejects stale or corrupted partitions and restores on cancellation',async()=>{
 try{
  const approved={revision:1,posts:[{...source,changes:{'07':'P-P','09':'PP-'}}]};
  const empty={revision:2,posts:[]};
  await load(empty);
  const {collectFixed,fixedCollectorConfigs}=await import('./collectors');
  const config=fixedCollectorConfigs.find(c=>c.trackId===id);
  const rows=await Promise.all(dates.map(async date=>{
    const record=(await import('./continuity')).confirmed(await collectFixed(config,{date,now,fetchImpl:official}),now);
    return {...meta,date,facilities:[record,{...record,trackId:'other'}]};
  }));
  const base=createAvailabilityPublication({...meta,dates,startDate:dates[0],endDate:dates.at(-1)},rows,parent);
  const rebuild=await load(approved);
  const run=(read=reader(base),time=now,fetcher=official)=>rebuild(read,parent,sha,[id,'other'],fetcher,time);
  official.mockClear();
  const pub=await run();
  expect(official).toHaveBeenCalledTimes(2);
  expect(pub.files['2027-01-07.json'].facilities[0].reviewSlots).toBe('L?L');
  expect(pub.files['2027-01-09.json'].facilities[0].reviewSlots).toBe('LLA');
  expect(pub.files['2027-01-07.json'].facilities[1]).toEqual(rows[6].facilities[1]);
  expect(pub.manifest.generatedAt).toBe(meta.generatedAt);
  await expect(run(reader(pub))).rejects.toThrow();
  await expect(run(reader(base),new Date(+now+6*3600000))).rejects.toThrow();
  await expect(run(async key=>{
   const data=await reader(base)(key);
   if(data.facilities)data.facilities[0].status='changed';
   return data;
  })).rejects.toThrow();
  await expect(run(reader(base),now,async()=>new Response('changed'))).rejects.toThrow();
  const withdraw=await load(empty);
  const restored=await withdraw(reader(pub),sha,parent,[id,'other'],official,now);
  expect(restored.manifest).toEqual(base.manifest);
 }finally{vi.doUnmock('./oda-approved.json');vi.resetModules()}
},15000);
