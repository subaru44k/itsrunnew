import { readFileSync } from 'node:fs';
import { describe,it,expect,vi } from 'vitest';
import { createHandler, japanDate, validateInput } from './core.mjs';
const now = new Date('2026-09-16T14:00:00Z');
const body = {trackId:'track',date:'2026-09-16',outcome:'partial',comment:'1〜2レーン閉鎖',clientId:'19d9a74a-1cfa-41c0-b183-6b8aecb8fc97',website:''};
function setup() {
  const storage = {list:vi.fn().mockResolvedValue([]),save:vi.fn().mockResolvedValue(undefined)};
  const handler = createHandler({storage,trackIds:new Set(['track']),origins:['https://itsrun.info'],secret:'test',now:()=>now,uuid:()=> 'report-id'});
  const event = {rawPath:'/reports',headers:{origin:'https://itsrun.info','content-type':'application/json'},requestContext:{http:{method:'POST',sourceIp:'192.0.2.1'}},body:JSON.stringify(body)};
  return {storage,handler,event};
}
describe('field report boundary',()=>{
  it('uses JST midnight, validates actual dates and requires today',()=>{
    expect(japanDate(new Date('2026-09-16T15:00:00Z'))).toBe('2026-09-17');
    expect(validateInput({...body,date:'2026-02-30'},new Set(['track']),now)).toBe('invalid_input');
    expect(validateInput({...body,date:'2026-09-15'},new Set(['track']),now)).toBe('date_changed');
  });
  it.each([{outcome:'five_stars'},{trackId:'missing'},{comment:'a'.repeat(201)},{clientId:'spoof'},{website:'bot'},{extra:'x'},{comment:23}])('rejects invalid values %j',patch=>expect(validateInput({...body,...patch},new Set(['track']),now)).toBe('invalid_input'));
  it.each(['https://spam.example','<script>alert(1)</script>','spam@example.com','x'.repeat(20),'test\u0000'])('rejects basic spam %s',comment=>expect(validateInput({...body,comment},new Set(['track']),now)).toBe('spam'));
  it('saves structured report with atomic limit rules and no raw identifiers',async()=>{
    const {handler,storage,event} = setup(); const result = await handler(event);
    expect(result.statusCode).toBe(201);
    expect(storage.save).toHaveBeenCalledOnce();
    const [report,rules] = storage.save.mock.calls[0];
    expect(report).toMatchObject({schemaVersion:1,status:'visible',outcome:'partial'});
    expect(rules).toHaveLength(5);
    expect(rules[2]).toMatchObject({limit:3,cooldown:1800});
    expect(JSON.stringify(storage.save.mock.calls)).not.toContain('192.0.2.1');
    expect(JSON.stringify(storage.save.mock.calls)).not.toContain(body.clientId);
    expect(JSON.parse(result.body).report).not.toHaveProperty('status');
  });
  it('rejects disallowed origins, large payloads, malformed JSON and wrong date',async()=>{
    const {handler,storage,event}=setup();
    expect((await handler({...event,headers:{...event.headers,origin:'https://evil.example'}})).statusCode).toBe(403);
    expect((await handler({...event,body:'x'.repeat(5000)})).statusCode).toBe(400);
    expect((await handler({...event,body:'{'})).statusCode).toBe(400);
    expect((await handler({...event,body:JSON.stringify({...body,date:'2026-09-15'})})).statusCode).toBe(409);
    expect(storage.save).not.toHaveBeenCalled();
  });
  it('returns rate limit without pretending success; storage errors fail closed',async()=>{
    const {handler,storage,event}=setup();
    storage.save.mockRejectedValue({name:'TransactionCanceledException',CancellationReasons:[{Code:'ConditionalCheckFailed'}]});
    expect((await handler(event)).statusCode).toBe(429);
    storage.save.mockRejectedValue({name:'ServiceUnavailable'});
    expect((await handler(event)).statusCode).toBe(503);
  });
  it('hides moderated/expired records, bounds latest list, reports visible count',async()=>{
    const {handler,storage,event}=setup();
    storage.list.mockResolvedValue([{id:'hidden',status:'hidden',expiresAt:9999999999},{id:'expired',status:'visible',expiresAt:1},...Array.from({length:23},(_,i)=>({id:`${i}`,status:'visible',expiresAt:9999999999}))]);
    const response = await handler({...event,requestContext:{http:{method:'GET'}},queryStringParameters:{trackId:'track',date:body.date}});
    expect(response.headers['cache-control']).toBe('no-store');
    expect(JSON.parse(response.body)).toMatchObject({count:23});
    expect(JSON.parse(response.body).reports).toHaveLength(20);
    expect(JSON.parse(response.body).reports[0].id).toBe('0');
  });
});

it('keeps the API facility allowlist synchronized with published facilities',async()=>{
  const {readFileSync}=await import('node:fs');
  const tracks=JSON.parse(readFileSync(new URL('../../src/data/tracks.json',import.meta.url),'utf8'));
  const ids=JSON.parse(readFileSync(new URL('./track-ids.json',import.meta.url),'utf8'));
  expect(ids.sort()).toEqual(tracks.map(track=>track.id).sort());
});

it('keeps the API facility allowlist aligned with the published Track Dataset', () => {
  const ids = JSON.parse(readFileSync(new URL('./track-ids.json', import.meta.url), 'utf8'));
  const tracks = JSON.parse(readFileSync(new URL('../../src/data/tracks.json', import.meta.url), 'utf8'));
  expect([...ids].sort()).toEqual(tracks.map(track => track.id).sort());
});

it('reads today and six preceding JST dates, filtering before the five-report limit',async()=>{
  const {storage,event,handler}=setup();
  event.requestContext.http.method='GET';
  event.queryStringParameters={trackId:'track',date:'2026-09-20',days:'7'};
  const row={status:'visible',expiresAt:2000000000};
  storage.list.mockImplementation(async pk=>[
    {...row,status:'hidden'}, {...row,expiresAt:0}, {...row,id:pk.slice(-2)}
  ]);
  const response=await handler(event);
  expect(storage.list.mock.calls.map(([key])=>key)).toEqual(['16','15','14','13','12','11','10'].map(d=>'REPORT#track#2026-09-'+d));
  const result=JSON.parse(response.body);
  expect(result).toMatchObject({through:'2026-09-16',count:7});
  expect(result.reports.map(r=>r.id)).toEqual(['16','15','14','13','12']);
  storage.list.mockRejectedValueOnce(new Error('unavailable'));
  expect((await handler(event)).statusCode).toBe(503);
  event.queryStringParameters.days='8';
  expect((await handler(event)).statusCode).toBe(400);
});

it.each(['09:00-12:00','18:00-21:00','23:00-24:00','morning','afternoon','evening'])('stores and publishes the optional visit slot %s', async visitSlot=>{
  const {storage,event,handler}=setup();
  event.body=JSON.stringify({...body,visitSlot});
  const result=await handler(event);
  expect(result.statusCode).toBe(201);
  expect(JSON.parse(result.body).report.visitSlot).toBe(visitSlot);
  storage.list.mockResolvedValueOnce([storage.save.mock.calls[0][0]]);
  event.requestContext.http.method='GET';
  event.queryStringParameters={trackId:body.trackId,date:body.date,days:'7'};
  expect(JSON.parse((await handler(event)).body).reports[0].visitSlot).toBe(visitSlot);
});
it.each(['',null,[],123,'25:00-26:00','10:60-12:00','12:00-12:00','13:00-12:00','23:01-24:00','free text'])('rejects invalid or future slot %j',visitSlot=>{
  expect(validateInput({...body,visitSlot},new Set(['track']),now)).toBe('invalid_input');
});
it('uses the visit start in Japan time and accepts an omitted slot',()=>{
  const early=new Date('2026-09-16T00:00:00Z');
  const ids=new Set(['track']);
  expect(validateInput({...body,visitSlot:'afternoon'},ids,early)).toBe('invalid_input');
  expect(validateInput({...body,visitSlot:'09:00-12:00'},ids,early)).toBeNull();
  expect(validateInput(body,ids,early)).toBeNull();
});
