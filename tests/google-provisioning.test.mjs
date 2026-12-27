import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
const code=fs.readFileSync('api/admin/google-provisioning.js','utf8').replace("import {getRedis} from '../_lib/redisClient.js';","const getRedis=()=>globalThis.__mockRedis;");
const {default:handler,testHelpers:h}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
process.env.KPM_GOOGLE_PROVISION_WEBHOOK='test-webhook-secret';
process.env.KPM_LEGAL_DOCS_KEY_V1='f'.repeat(64);
process.env.KPM_GOOGLE_DRIVE_CLIENT_ID='fixture-client';
process.env.KPM_GOOGLE_DRIVE_CLIENT_SECRET='fixture-secret';
const OWNER='dusty@kpmvisuals.com',BASE='https://admin.kpmvisuals.com',P='kpm:google-provisioning:v1:';
class DB{m=new Map();async get(k){return structuredClone(this.m.get(k)??null)}async set(k,v,o={}){if(o.nx&&this.m.has(k))return null;this.m.set(k,structuredClone(v));return 'OK'}async del(k){return this.m.delete(k)?1:0}async getdel(k){const v=await this.get(k);this.m.delete(k);return v}async eval(_,K,A){if(this.m.get(K[0])===A[0])return this.del(K[0]);return 0}}
const db=new DB();globalThis.__mockRedis=db;
const session='a'.repeat(43);await db.set('kpm:owner-hub:v1:session:'+createHash('sha256').update(session).digest('hex'),{sid:'fixture-session',expiresAt:Date.now()+100000});
let userEmail=OWNER,scope='https://www.googleapis.com/auth/admin.directory.user https://www.googleapis.com/auth/apps.licensing',voiceFail=false;const accounts=new Map([[OWNER,{primaryEmail:OWNER,isAdmin:true,id:'owner',isMailboxSetup:true}]]),licenses=new Set(['Google-Apps/1010020027/'+OWNER]);let posts=0,licensePosts=0;
const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
globalThis.fetch=async(raw,opts={})=>{const u=new URL(raw),method=opts.method||'GET';if(u.hostname==='oauth2.googleapis.com')return response({access_token:'fixture-access',refresh_token:'fixture-refresh',scope});if(u.hostname==='openidconnect.googleapis.com')return response({email:userEmail,email_verified:true});if(u.hostname==='admin.googleapis.com'){
 if(method==='POST'){const d=JSON.parse(opts.body);posts++;assert.equal(d.changePasswordAtNextLogin,true);assert(d.password.length>20);if(accounts.has(d.primaryEmail))return response({},409);const u={primaryEmail:d.primaryEmail,id:'google-'+d.primaryEmail,externalIds:d.externalIds,isMailboxSetup:true};accounts.set(d.primaryEmail,u);return response(u)}
 const email=decodeURIComponent(u.pathname.split('/').at(-1));return accounts.has(email)?response(accounts.get(email)):response({},404)
}
if(u.hostname==='licensing.googleapis.com'){const parts=u.pathname.split('/'),sku=parts.slice(5,8); // sku format: product/{product}/sku/{sku}/user
 const product=parts[5],edition=parts[7]; // actual path inspected below
 const i=parts.indexOf('product'),key=parts[i+1]+'/'+parts[i+3]+'/';
 if(method==='POST'){licensePosts++;const email=JSON.parse(opts.body).userId;if(voiceFail&&parts[i+1]==='101033')return response({},403);licenses.add(key+email);return response({userId:email})}
 const email=decodeURIComponent(parts.at(-1));return licenses.has(key+email)?response({userId:email}):response({},404)
}throw Error('Unexpected API '+raw)};
const call=async (body,{owner=true,method='POST',query={},origin=BASE,host='admin.kpmvisuals.com'}={})=>{const out={code:200,headers:{},setHeader(k,v){this.headers[k]=v},status(c){this.code=c;return this},json(j){this.body=j;return this},redirect(c,v){this.code=c;this.location=v;return this},end(){return this}};await handler({method,headers:{host,origin,...(owner?{authorization:'Bearer '+session}:{})},body,query},out);return out};
assert.equal((await call({action:'status'},{owner:false})).code,401);
assert.equal((await call({action:'status'},{origin:'https://evil.example'})).code,403);
let c=await call({action:'connect'});assert.equal(c.code,200);const u=new URL(c.body.url);assert.equal(u.searchParams.get('redirect_uri'),BASE+'/api/admin/google-provisioning');assert.equal(u.searchParams.get('access_type'),'offline');assert(u.searchParams.get('scope').includes('apps.licensing'));assert.equal(u.searchParams.get('code_challenge_method'),'S256');
userEmail='wrong@example.com';let cb=await call({}, {method:'GET',query:{state:u.searchParams.get('state'),code:'fixture'}});assert.match(cb.location,/Use%20dusty/);assert.equal((await call({action:'status'})).body.connected,false);
userEmail=OWNER;c=await call({action:'connect'});cb=await call({}, {method:'GET',query:{state:new URL(c.body.url).searchParams.get('state'),code:'fixture'}});assert.match(cb.location,/googleProvisioning=connected/);assert.equal((await call({action:'status'})).body.connected,true);assert(!JSON.stringify([...db.m.values()]).includes('fixture-refresh'));
const payload={repId:'11111111-1111-4111-8111-111111111111',email:'testnew@kpmvisuals.com',name:'Test New',voice:true,issuedAt:Date.now()};
const signed=p=>({action:'provision',payload:p,signature:h.hmac(p,process.env.KPM_GOOGLE_PROVISION_WEBHOOK)});
assert.equal((await call({action:'provision',payload,signature:'0'.repeat(64)},{owner:false})).code,401);
assert.equal((await call(signed({...payload,email:OWNER}),{owner:false})).code,401);
assert.equal((await call(signed({...payload,issuedAt:Date.now()-999999}),{owner:false})).code,401);
voiceFail=true;let a=await call(signed(payload),{owner:false});assert.equal(a.body.result.state,'attention');assert(a.body.result.accountCreated);assert(a.body.result.workspaceAssigned);assert(!a.body.result.voiceLicensed);assert(a.body.result.bootstrap);const bootstrap=a.body.result.bootstrap;assert(!JSON.stringify([...db.m.values()]).includes(bootstrap));
voiceFail=false;a=await call(signed(payload),{owner:false});assert.equal(a.body.result.state,'complete');assert.equal(a.body.result.bootstrap,bootstrap);assert.equal(a.body.result.voiceLicensed,true);assert.equal(a.body.result.mailboxReady,true);assert.equal(posts,1);
a=await call(signed(payload),{owner:false});assert.equal(posts,1);assert.equal(licensePosts,3);assert.equal(a.body.result.state,'complete');
const existing={...payload,repId:'22222222-2222-4222-8222-222222222222',email:'existing@kpmvisuals.com'};accounts.set(existing.email,{primaryEmail:existing.email,id:'already-existing',isMailboxSetup:true});a=await call(signed(existing),{owner:false});assert.equal(a.body.result.state,'attention');assert.match(a.body.result.message,/already belongs/);assert.equal(posts,1);assert.equal(licensePosts,3);
a=await call({action:'verify',email:payload.email});assert(a.body.result.exists&&a.body.result.workspaceAssigned&&a.body.result.voiceLicensed);assert(!('bootstrap' in a.body.result));
a=await call({action:'verify',email:'nobody@kpmvisuals.com'});assert.equal(a.body.result.exists,false);assert.equal(posts,1);
await call({action:'disconnect'});assert.equal((await call({action:'status'})).body.connected,false);assert.equal(accounts.size,3);
console.log('Google provisioning simulated tests passed: owner-only OAuth + verified identity, signed service request, no takeover, retry after Voice denial, one account / idempotent licenses, encrypted temporary credential, read-only verification, disconnect preserves accounts.');
