import {beforeEach,afterEach,expect,it,vi} from 'vitest';
import {kick} from './kick.mjs';
vi.mock('./kick.mjs',()=>({kick:vi.fn()}));
import {handler} from './api.mjs';
import {candidate,read,save} from './shared.mjs';
vi.mock('./shared.mjs',()=>({candidate:vi.fn(),read:vi.fn(),save:vi.fn()}));

const proposed={sha:'a'.repeat(40),doc:{revision:10,posts:[{changes:{'07':'P-P'}}]}};
const live={revision:9,posts:[]};
function request(method='POST'){
 return {rawPath:'/state',headers:{origin:'https://admin.test','content-type':'application/json'},
  requestContext:{domainName:'admin.test',http:{method},authorizer:{jwt:{claims:{
    username:'reviewer',sub:'admin',token_use:'access',client_id:'client',auth_time:Math.floor(Date.now()/1000)
  }}}},body:JSON.stringify({action:'publish',sha:proposed.sha,version:'old'})};
}
beforeEach(()=>{
 vi.stubEnv('CLIENT','client');vi.stubEnv('ADMIN','admin');
 candidate.mockResolvedValue(proposed);
 read.mockResolvedValue({stage:'published',live,version:'old'});
});
afterEach(()=>{vi.unstubAllEnvs();vi.resetAllMocks()});
it('requires a fresh access token for the assigned account and client',async()=>{
 for(const change of [{sub:'other'},{auth_time:0},{client_id:'preview'},{token_use:'id'}]){
  const e=request('GET');Object.assign(e.requestContext.authorizer.jwt.claims,change);
  expect((await handler(e)).statusCode).toBe(403);
 }
 expect(read).not.toHaveBeenCalled();
});
it('queues only the server-side snapshot with a matching version and origin',async()=>{
 const e=request();e.headers.origin='https://other.test';
 expect((await handler(e)).statusCode).toBe(403);
 expect((await handler({...request(),body:'{}'})).statusCode).toBe(409);
 expect(save).not.toHaveBeenCalled();
 expect((await handler(request())).statusCode).toBe(202);
 expect(kick).toHaveBeenCalledTimes(1);
 expect(save).toHaveBeenCalledWith(expect.objectContaining({version:'old'}),expect.objectContaining({
  stage:'queued',live,target:proposed.doc,source:proposed.sha
 }));
});
it('prevents duplicate, stale, in-flight or concurrent publication',async()=>{
 for(const change of [{stage:'checking'},{live:proposed.doc},{live:{...live,revision:11}},{version:'new'}]){
  read.mockResolvedValueOnce({stage:'published',live,version:'old',...change});
  expect((await handler(request())).statusCode).toBe(409);
 }
 expect(save).not.toHaveBeenCalled();
 save.mockRejectedValueOnce({name:'ConditionalCheckFailedException'});
 expect((await handler(request())).statusCode).toBe(409);
});
it('allows removal of the last reservation with a new approved revision',async()=>{
 read.mockResolvedValue({stage:'published',live:proposed.doc,version:'old'});
 candidate.mockResolvedValue({sha:'b'.repeat(40),doc:{revision:11,posts:[]}});
 expect(JSON.parse((await handler(request('GET'))).body).canSubmit).toBe(true);
});

it('keeps a durable queue if the immediate invocation fails',async()=>{
 vi.mocked(kick).mockRejectedValueOnce(Error('unavailable'));
 expect((await handler(request())).statusCode).toBe(202);
 expect(save).toHaveBeenCalledTimes(1);
});
