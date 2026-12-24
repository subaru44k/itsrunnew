import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import { collectTokyoGymnasium, parseTokyoGymnasium } from './collectors';
import { sourceUrls } from './config';

const fixture = (file:string) => readFileSync(new URL('./fixtures/' + file, import.meta.url));
const html = gunzipSync(fixture('tokyo-gym-closure-20261224.html.gz')).toString();
const notice = gunzipSync(fixture('tokyo-gym-newyear-20261224.html.gz')).toString();
const pdf = fixture('tokyo-gym-newyear-20261224.pdf');
const now = new Date('2026-12-24T09:00:00Z');
const parse = (date:string,body=html) => parseTokyoGymnasium(body,{date,now});
const get = (date:string,body=html,noticeBody=notice,pdfBody: Buffer=pdf) => {
  const fetchImpl = vi.fn(async (url: string|URL|Request) => {
    if(String(url)===sourceUrls.tokyoGymnasium) return new Response(body);
    if(String(url)==='https://www.tef.or.jp/news/post-484.html') return new Response(noticeBody);
    if(String(url)==='https://www.tef.or.jp/news/78cfbd6984c026fb8a963f9defe51ec7_1.pdf') return new Response(new Uint8Array(pdfBody));
    throw Error('Unexpected URL '+url);
  }) as typeof fetch;
  return collectTokyoGymnasium({date,now,fetchImpl});
};
const open = (to:string,entry:string)=>({status:'available',periods:[{from:'09:00',to,scope:'full_track',status:'available',conditions:[`最終入場 ${entry}`]}]});
describe('Tokyo Gymnasium athletics schedule',()=>{
  it.each([['2026-12-24','23:00','22:00'],['2026-12-26','22:00','21:00'],['2026-12-27','21:00','20:00'],['2027-01-11','21:00','20:00']])('normal rule and holidays %s',(date,end,entry)=>{
    expect(parse(date)).toMatchObject(open(end,entry));
  });
  it.each(['2026-12-14','2026-12-31','2027-01-01','2027-01-02','2027-01-12'])('track or all closed %s',date=>{
    expect(parse(date)).toMatchObject({status:'unavailable',periods:[{status:'unavailable'}]});
  });
  it.each([['2026-12-28','21:00','20:00'],['2026-12-29','21:00','20:00'],['2026-12-30','18:00','17:00'],['2027-01-03','18:00','17:00']])('reviewed year-end athletics row %s',async(date,end,entry)=>{
    expect(parse(date).status).toBe('unknown');
    expect(await get(date)).toMatchObject({...open(end,entry),source:{publicationFormat:'pdf',url:'https://www.tef.or.jp/news/78cfbd6984c026fb8a963f9defe51ec7_1.pdf'}});
  });
  it('keeps open dates unknown on changed PDF or links and retains confirmed closures',async()=>{
    expect(await get('2026-12-30',html,notice,Buffer.from('changed'))).toMatchObject({status:'unknown',unknownReason:'source_changed',periods:[]});
    expect(await get('2027-01-03',html,notice.replace('78cfbd6984c026fb8a963f9defe51ec7_1.pdf','other.pdf'))).toMatchObject({status:'unknown',unknownReason:'source_changed',periods:[]});
    expect(await get('2026-12-31',html,notice,Buffer.from('changed'))).toMatchObject({status:'unavailable'});
  });
  it('new athletics closure wins over reviewed opening',async()=>{
    expect(await get('2026-12-30',html.replace('休館日（サブアリーナ・会議室）','休館日（陸上競技場）'))).toMatchObject({status:'unavailable'});
  });
  it('never uses pool-only restrictions and does not infer unrecognized dates',()=>{
    expect(parse('2026-11-01')).toMatchObject(open('21:00','20:00'));
    expect(parse('2026-12-13').status).toBe('unknown');
    expect(parse('2027-04-01').status).toBe('unknown');
    expect(()=>parse('2026-12-24',html.replace('個人利用施設（トレーニングルーム・屋内プール・陸上競技場）利用時間','プール利用時間'))).toThrow();
  });
});
