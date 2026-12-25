import {kick} from './kick.mjs';
import {read,save,candidate} from './shared.mjs';
import {readFileSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
const headers={'cache-control':'no-store','x-robots-tag':'noindex,nofollow','referrer-policy':'no-referrer','x-content-type-options':'nosniff',
 'content-security-policy':"default-src 'none'; connect-src 'self' https://cognito-idp.ap-northeast-1.amazonaws.com; script-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"};
const respond=(statusCode,body='',type='application/json')=>({statusCode,headers:{...headers,'content-type':type+'; charset=utf-8'},body});
export async function handler(e){
 try{
 const method=e.requestContext.http.method;
 if(e.rawPath==='/'&&method==='GET')return respond(200,readFileSync('index.html','utf8'),'text/html');
 if(e.rawPath==='/app.js'&&method==='GET')return respond(200,readFileSync('app.js','utf8').replace('__CLIENT__',process.env.CLIENT),'text/javascript');
 const c=e.requestContext.authorizer?.jwt?.claims;
 if(e.rawPath!=='/state'||c?.username!=='reviewer'||!c.sub||c.sub!==process.env.ADMIN||c.token_use!=='access'||c.client_id!==process.env.CLIENT||!(Date.now()/1000-c.auth_time<900))return respond(403);
 const current=await read();
 let proposed;
 try{proposed=await candidate()}catch{proposed=null}
 const canSubmit=!!proposed&&['published','ready','failed'].includes(current.stage)&&
  proposed.doc.revision>(current.live?.revision??0)&&!isDeepStrictEqual(proposed.doc.posts,current.live?.posts);
 const canRetry=current.stage==='failed'&&current.target&&proposed&&isDeepStrictEqual(current.target,proposed.doc);
 if(method==='GET')return respond(200,JSON.stringify({version:current.version,stage:current.stage,pr:current.pr,
    live:current.live,target:current.target,proposed,canSubmit,canRetry:!!canRetry}));
 if(method!=='POST'||e.headers.origin!=='https://'+e.requestContext.domainName||e.headers['content-type']!=='application/json'||e.body?.length>512)return respond(403);
 const req=JSON.parse(e.body);
 if(current.version!==req.version||!proposed||proposed.sha!==req.sha||!(req.action==='publish'?canSubmit:req.action==='retry'&&canRetry))return respond(409);
 await save(current,{stage:'queued',target:proposed.doc,source:proposed.sha,live:current.live,started:Date.now()});
 // The durable conditional write is authoritative. The schedule recovers
 // missed invocations without asking the reviewer to resubmit.
 try{await kick()}catch{console.warn('Immediate wake-up unavailable, scheduled check retained')}
 return respond(202,'{}');
 }catch(err){return respond(err.name==='ConditionalCheckFailedException'?409:503)}
}
