const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path"),crypto=require("node:crypto"),util=require("node:util");
const root=path.resolve(__dirname,".."),emails=[],products=new Map(),calls=[];
class Redis{
 constructor(){this.map=new Map();this.sets=new Map();this.zsets=new Map()}
 async get(k){return this.map.get(k)??null}
 async set(k,v,o={}){if(o.nx&&this.map.has(k))return null;this.map.set(k,structuredClone(v));return "OK"}
 async del(k){return this.map.delete(k)?1:0}
 async mget(...k){return Promise.all(k.map(x=>this.get(x)))}
 async smembers(k){return [...(this.sets.get(k)||[])]}
 async zrange(k,a,b,{rev}={}){let t=[...(this.zsets.get(k)||[])].sort((a,b)=>a[1]-b[1]);if(rev)t.reverse();return t.slice(a,b+1).map(x=>x[0])}
 async zcard(k){return this.zsets.get(k)?.size||0}
 async scard(k){return this.sets.get(k)?.size||0}
 async sscan(k){return ["0",[...(this.sets.get(k)||[])]]}
 add(k,v){if(!this.sets.has(k))this.sets.set(k,new Set());this.sets.get(k).add(v)}
 async eval(s,k,a){
  if(s.includes("INCR")){const x=(this.map.get(k[0])||0)+1;this.map.set(k[0],x);return x}
  if(s.includes("local old=redis.call('GET'")){if(this.map.has(k[0]))return this.map.get(k[0]);this.map.set(k[1],JSON.parse(a[0]));if(!this.zsets.has(k[2]))this.zsets.set(k[2],new Map());this.zsets.get(k[2]).set(a[2],a[1]);this.add(k[4],a[2]);this.add(k[5],a[2]);if(a[3])this.map.set(k[3],JSON.parse(a[3]));this.map.set(k[0],a[2]);return a[2]}
  if(s.includes("local row=cjson.decode(raw)")){const row=this.map.get(k[0]);if(!row)return null;const changes=JSON.parse(a[0]);Object.assign(row,changes);if(changes.openedAt)this.sets.get(k[1])?.delete(row.id);if(changes.status){if(changes.status==="new")this.add(k[2],row.id);else{this.sets.get(k[1])?.delete(row.id);this.sets.get(k[2])?.delete(row.id)}}row.revision++;return JSON.stringify(row)}
  if(s.includes("return 'ok:'..previous")){const u=this.map.get(k[0]);if(!u||u.status==="disabled"||u.email!==a[2]||u.version!==Number(a[3])||u.inviteStatus==="sending"&&(Number(a[4])-u.inviteAttemptAt)<45000)return 0;const previous=u.inviteDigest||"";u.inviteDigest=a[0];u.inviteStatus="sending";u.inviteAttemptAt=Number(a[4]);this.map.set(k[1],JSON.parse(a[1]));return "ok:"+previous}
  if(s.includes("v.inviteStatus=ARGV[2]")){const u=this.map.get(k[0]);if(!u||u.email!==a[3]||u.inviteDigest!==a[0])return 0;u.inviteStatus=a[1];if(a[1]==="accepted")u.inviteAcceptedAt=Number(a[4]);else{if(a[2])u.inviteDigest=a[2];else delete u.inviteDigest;this.map.delete(k[1])}return 1}
  if(s.includes("u.email=ARGV[3]")){const acct=this.map.get(k[0]),u=this.map.get(k[1]);if(!acct||!u||acct.status!=="active"||acct.ownerId!==a[0]||u.accountId!==acct.id||u.role!=="owner"||u.status!=="invited"||u.password||u.lastLogin||u.email!==a[1]||this.map.get(k[2])!==a[0])return -1;if(this.map.has(k[3]))return -2;u.email=a[2];delete u.inviteDigest;delete u.inviteStatus;delete u.inviteAttemptAt;delete u.inviteAcceptedAt;u.version++;this.map.set(k[3],a[0]);this.map.delete(k[2]);return 1}
  if(s.includes("or redis.call('EXISTS',KEYS[2])~=0")){if(this.map.has(k[0])||this.map.has(k[1]))return 0;this.map.set(k[0],a[0]);this.map.set(k[1],a[1]);this.map.set(k[2],JSON.parse(a[2]));this.map.set(k[3],JSON.parse(a[3]));this.add(k[4],a[0]);return 1}
  if(s.includes("table.insert(a.refs")){if(this.map.has(k[0]))return 0;const account=this.map.get(k[1]);if(!account||account.status!=="active")return 0;account.refs.push(JSON.parse(a[0]));this.map.set(k[0],account.id);return 1}
  if(s.includes("table.insert(a.users")){if(this.map.has(k[0]))return 0;const account=this.map.get(k[1]);account.users.push(a[0]);this.map.set(k[0],a[0]);this.map.set(k[2],JSON.parse(a[1]));return 1}
  if(s.includes("u.inviteDigest~=ARGV[1]")){const u=this.map.get(k[0]);if(!u||u.inviteDigest!==a[0]||!this.map.has(k[1])||u.status==="disabled")return 0;Object.assign(u,{salt:a[1],password:a[2],status:"active",version:u.version+1});delete u.inviteDigest;this.map.delete(k[1]);return 1}
  if(s.includes("local c=cjson.decode(ARGV[1])")){const u=this.map.get(k[0]);if(!u)return null;Object.assign(u,JSON.parse(a[0]));return JSON.stringify(u)}
  if(s.includes("a.sessionVersion=")){const a1=this.map.get(k[0]);a1.status=a[0];a1.sessionVersion=(a1.sessionVersion||0)+1;return 1}
  throw Error("Unexpected script "+s);
 }
}
const d=new Redis(),ctx=vm.createContext({Buffer,Date,Math,JSON,console,URL,process,structuredClone,AbortSignal,fetch:async()=>{throw Error("Real network forbidden")}}),cache=new Map();
function synthetic(id,values){const m=new vm.SyntheticModule(Object.keys(values),function(){for(const [k,v] of Object.entries(values))this.setExport(k,v)},{context:ctx,identifier:id});cache.set(id,m);return m}
let rejectEmail=false;const resend={Resend:class{constructor(){} emails={send:async data=>{emails.push(data);return rejectEmail?{error:{message:"fixture"}}:{data:{id:"fixture"}}}}}};
const getCustomer=async key=>products.get(key)||null,getCustomerUsage=async()=>({monthKey:"2026-12",used:23,includedUsed:20,purchasedUsed:3,purchasedRemaining:17});
async function load(file){if(cache.has(file))return cache.get(file);const source=fs.readFileSync(file,"utf8"),m=new vm.SourceTextModule(source,{context:ctx,identifier:file});cache.set(file,m);return m}
async function link(spec,parent){
 if(spec==="node:crypto")return cache.get(spec)||synthetic(spec,crypto);if(spec==="node:util")return cache.get(spec)||synthetic(spec,util);
 if(spec==="resend")return cache.get(spec)||synthetic(spec,resend);
 const f=path.resolve(path.dirname(parent.identifier),spec);
 if(cache.has(f))return cache.get(f);
 if(spec.endsWith("adminAuth.js"))return synthetic(f,{requireAdmin:()=>false});
 if(spec.endsWith("redisClient.js"))return synthetic(f,{getRedis:()=>d});
 if(spec.endsWith("customerStore.js"))return synthetic(f,{getCustomer,getCustomerUsage});
 if(spec.endsWith("portalRemote.js"))return synthetic(f,{runProduct:async(ref,action,b)=>{calls.push([ref,action]);const p=await productModule;return p.productAction({...ref,product:"cabinet"},action,b)}});
 return load(f);
}
async function setup(f){const m=await load(path.resolve(root,f));if(m.status==="unlinked")await m.link(link);if(m.status==="linked")await m.evaluate();return m.namespace}
const productModule=setup("api/_lib/portalProduct.js");
const account=(key,createdAt="2026-01-01T00:00:00Z")=>({companyKey:key,companyName:key+" company",createdAt,status:"active",plan:"Starter",monthlyLimit:200,monthlyPrice:149,contact:{email:key+"@example.com"}});
function resp(){return {statusCode:200,headers:{},setHeader(k,v){this.headers[k]=v;return this},status(n){this.statusCode=n;return this},json(v){this.body=v;return this},end(){return this}}}
async function request(handler,action,payload={},token="",origin="https://admin.kpmvisuals.com"){const r=resp();await handler({method:"POST",headers:{origin,"content-type":"application/json",cookie:token?"__Host-kpm_customer="+token:"","x-forwarded-for":"fixture"},body:{action,...payload}},r);return r}
(async()=>{
 const p=await productModule,a=account("company-a"),b=account("company-b"),f=account("floor-a");a.branding={logoUrl:"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+VrWcAAAAASUVORK5CYII=",primaryColor:"#135b42",accentColor:"#fed92d",secondaryColor:"#486a65",backgroundColor:"#f4f7f3",cardColor:"#fff",privateNote:"never expose"};b.branding={logoUrl:"https://another-company.example/logo.png",primaryColor:"#ff0000"};f.branding={logoUrl:"https://linked-product.example/logo.png",primaryColor:"#0000ff"};for(const x of [a,b,f])products.set(x.companyKey,x);
 const snapshot=await p.productAction(p.identity(a),"snapshot",{includeBranding:true});assert.equal(snapshot.branding.logoUrl,a.branding.logoUrl);assert.equal(snapshot.branding.cardColor,"#ffffff");assert.equal(snapshot.branding.privateNote,undefined);assert.equal((await p.productAction(p.identity(a),"snapshot")).branding,undefined);
 const malformed=p.portalBranding({branding:{logoUrl:"javascript:alert(1)",primaryColor:"red;display:none",accentColor:"#ABC"}});assert.equal(malformed.logoUrl,"");assert.equal(malformed.primaryColor,"");assert.equal(malformed.accentColor,"#aabbcc");assert.equal(p.portalBranding({logoUrl:"/logos/a.png"}).logoUrl,"https://showroom.kpmvisuals.com/logos/a.png");assert.equal(p.portalBranding({logoUrl:"http://unsafe.example/logo.png"}).logoUrl,"");
 const inquiry={customerName:"Fixture Homeowner",customerEmail:"fixture@example.com",customerPhone:"5551234567",notes:"Test",upperColor:"White",flakeBlend:"Gravel"};
 assert.throws(()=>p.normalizeInquiry({customerName:"No contact"}));assert.throws(()=>p.normalizeInquiry({...inquiry,customerEmail:"bad"}));
 const x=await p.captureInquiry(a,inquiry,"test",{db:d}),dup=await p.captureInquiry(a,inquiry,"test",{db:d});assert.equal(x.row.id,dup.row.id);assert.equal(dup.duplicate,true);
 assert.equal((await p.readInquiries(a,{db:d})).length,1);assert.equal((await p.readInquiries(b,{db:d})).length,0);
 assert.equal((await p.productAction(p.identity(a),"snapshot")).unreadCount,1);
 await p.productAction(p.identity(a),"update",{id:x.row.id,opened:true,status:"contacted",notes:"Called"});assert.equal((await p.productAction(p.identity(a),"snapshot")).newCount,0);
 await assert.rejects(p.productAction(p.identity(b),"update",{id:x.row.id,status:"won"}));await assert.rejects(p.productAction({...p.identity(a),createdAt:"wrong"},"list"));
 const ac=await setup("api/_lib/portalAccounts.js"),ref=p.identity(a),other=p.identity(b);
 const inv=await ac.enablePortal(ref,{email:"owner-a@example.com",name:"Owner A"},d);assert.equal(inv.sent,true);
 assert.equal(ac.PORTAL_URL,"https://portal.kpmvisuals.com/customer-portal.html");
 const inviteHtml=emails.at(-1).html;assert.ok(inviteHtml.includes("href='"+ac.PORTAL_URL+"'"));assert.ok(inviteHtml.includes("Login email: owner-a@example.com"));assert.ok(inviteHtml.includes("href='"+ac.PORTAL_URL+"#invite="));
 const invite=inviteHtml.match(/#invite=([A-Za-z0-9_-]{43})/)[1];
 await assert.rejects(ac.redeem(invite,"aB1x!",d),/6–128/);
 const user=await ac.redeem(invite,"aB1x!9",d);await assert.rejects(ac.redeem(invite,"aB1x!9",d));
 const logged=await ac.login("owner-a@example.com","aB1x!9",d);assert.equal(user.id,logged.id);await assert.rejects(ac.login("owner-a@example.com","wrong password here",d));await assert.rejects(ac.login("owner-a@example.com","aB1x!",d));
 const token=await ac.newSession(user,d);assert.equal((await ac.authenticate(token,d)).a.id,inv.account.id);
 await assert.rejects(ac.enablePortal(other,{email:"owner-a@example.com"},d));const otherPortal=await ac.enablePortal(other,{email:"owner-b@example.com",send:false},d);assert.notEqual(otherPortal.account.id,inv.account.id);
 await assert.rejects(ac.enablePortal(p.identity(f),{email:"wrong@example.com",attachId:inv.account.id},d));const linked=await ac.enablePortal(p.identity(f),{email:"owner-a@example.com",attachId:inv.account.id},d);assert.equal(linked.account.refs.length,2);
 // Misspelled unredeemed email can be corrected, old links revoked, duplicate and active email changes fail closed.
 const pending=await ac.getAccountFor(other,d),pendingUser=await d.get(ac.userKey(pending.ownerId));await ac.issueInvite(pendingUser,{d});const oldInvite=emails.at(-1).html.match(/#invite=([A-Za-z0-9_-]{43})/)[1];
 rejectEmail=true;const failed=await ac.issueInvite(await d.get(ac.userKey(pending.ownerId)),{d});assert.equal(failed.sent,false);assert.equal((await d.get(ac.userKey(pending.ownerId))).inviteDigest,ac.hash?ac.hash(oldInvite):p.hash(oldInvite));rejectEmail=false;
 await assert.rejects(ac.correctInvitedOwnerEmail(pending,"owner-b@example.com","owner-a@example.com",d),/already in use/);
 const correction=await ac.correctInvitedOwnerEmail(pending,"owner-b@example.com","corrected-b@example.com",d);assert.equal(correction.sent,true);assert.equal(await d.get(ac.emailKey("owner-b@example.com")),null);assert.equal(await d.get(ac.emailKey("corrected-b@example.com")),pending.ownerId);await assert.rejects(ac.redeem(oldInvite,"a secure test password",d));
 const handoff=await ac.salesPortalHandoff("cabinet","company-b",d);assert.equal(handoff.email,"corrected-b@example.com");assert.equal(handoff.state,"invited");assert.equal(handoff.inviteStatus,"accepted");assert.equal(handoff.inviteDigest,undefined);assert.equal(handoff.password,undefined);
 await assert.rejects(ac.correctInvitedOwnerEmail(await ac.getAccountFor(ref,d),"owner-a@example.com","changed@example.com",d),/unredeemed/);
 const service=await setup("api/admin/customer-portal.js"),serviceSecret=process.env.KPM_SALES_DEMO_ISSUER_TOKEN;process.env.KPM_SALES_DEMO_ISSUER_TOKEN="a".repeat(64);try{const ts=Date.now(),product="cabinet",key="company-b",body={action:"salesHandoff",ts,product,key},sig=crypto.createHmac("sha256",process.env.KPM_SALES_DEMO_ISSUER_TOKEN).update(JSON.stringify(["kpm-sales-portal-handoff-v1",product,key,ts])).digest("hex");let rr=resp();await service.default({method:"POST",headers:{authorization:"Bearer wrong"},body},rr);assert.equal(rr.statusCode,401);rr=resp();await service.default({method:"POST",headers:{authorization:"Bearer "+sig,origin:"https://sales.kpmvisuals.com"},body},rr);assert.equal(rr.statusCode,401);rr=resp();await service.default({method:"POST",headers:{authorization:"Bearer "+sig},body},rr);assert.equal(rr.statusCode,200);assert.equal(rr.body.email,"corrected-b@example.com");assert.equal(rr.body.password,undefined);rr=resp();await service.default({method:"POST",headers:{authorization:"Bearer "+sig},body:{...body,key:"company-a"}},rr);assert.equal(rr.statusCode,401)}finally{if(serviceSecret===undefined)delete process.env.KPM_SALES_DEMO_ISSUER_TOKEN;else process.env.KPM_SALES_DEMO_ISSUER_TOKEN=serviceSecret}
 const api=await setup("api/customer-portal.js");
 let r=await request(api.default,"dashboard",{},token);assert.equal(r.statusCode,200);assert.equal(r.body.products.length,2);assert.equal(r.body.products[0].usage.purchasedRemaining,17);assert.equal(r.body.branding.logoUrl,a.branding.logoUrl);assert.equal(r.body.branding.primaryColor,"#135b42");assert.equal(r.body.branding.privateNote,undefined);assert.ok(r.body.products.every(p=>p.branding===undefined));
 r=await request(api.default,"list",{product:"cabinet",key:"company-b"},token);assert.notEqual(r.statusCode,200);
 r=await request(api.default,"detail",{product:"cabinet",key:"company-b",id:x.row.id},token);assert.notEqual(r.statusCode,200);
 r=await request(api.default,"update",{product:"cabinet",key:"company-b",id:x.row.id,status:"won"},token);assert.notEqual(r.statusCode,200);
 r=await request(api.default,"dashboard",{},"");assert.equal(r.statusCode,401);
 r=await request(api.default,"dashboard",{},token,"https://other.example");assert.equal(r.statusCode,403);
 r=await request(api.default,"inviteEmployee",{name:"Staff",email:"staff-a@example.com"},token);assert.equal(r.statusCode,200);const staffTokenLink=emails.at(-1).html.match(/#invite=([A-Za-z0-9_-]{43})/)[1];const staff=await ac.redeem(staffTokenLink,"staff secure password",d),staffToken=await ac.newSession(staff,d);
 r=await request(api.default,"dashboard",{},staffToken);assert.equal(r.body.products[0].price,undefined);assert.equal(r.body.branding.logoUrl,a.branding.logoUrl);
 r=await request(api.default,"inviteEmployee",{name:"Other",email:"other@example.com"},staffToken);assert.notEqual(r.statusCode,200);
 r=await request(api.default,"disableEmployee",{id:staff.id},token);assert.equal(r.statusCode,200);assert.equal(await ac.authenticate(staffToken,d),null);
 const acc=await ac.getAccountFor(ref,d);await ac.setAccountStatus(acc,"suspended",d);assert.equal(await ac.authenticate(token,d),null);await ac.setAccountStatus(acc,"active",d);assert.equal(await ac.authenticate(token,d),null);
 const n=await setup("api/_lib/portalNotify.js");const now=Date.now();assert.equal(n.validateSubscription({endpoint:"https://127.0.0.1",keys:{p256dh:"a".repeat(87),auth:"a".repeat(22)}}),false);assert.equal(n.validateSubscription({endpoint:"https://fcm.googleapis.com/fcm/send/test",keys:{p256dh:"a".repeat(87),auth:"a".repeat(22)}}),true);assert.equal(n.notificationStages({...x.row,createdAt:new Date(now-3600000).toISOString(),status:"new"},now,0).at(-1),"followup");assert.deepEqual(Array.from(n.dueStages({...x.row,status:"contacted",createdAt:new Date(now-3600000).toISOString()},now,0)),["new"]);
 assert.deepEqual(Array.from(api.allowedVersions("floor","Showroom & Sales")),["showroom"]);assert.deepEqual(Array.from(api.allowedVersions("floor","Lead Generation")),["lead"]);assert.deepEqual(Array.from(api.allowedVersions("floor","Complete Package")),["showroom","lead"]);
 const sender=await setup("api/send-lead.js");const result=resp();await sender.default({method:"POST",headers:{"x-forwarded-for":"fixture2"},body:{...inquiry,companyKey:"company-b",notes:"<img src=x onerror=alert(1)>"}},result);assert.equal(result.body.success,true);assert.ok(emails.at(-1).html.includes("&lt;img"));assert.equal((await p.readInquiries(b,{db:d})).length,1);
 console.log("PASS: durable inquiry, email escape, duplicate protection, tenant isolation, exact product linkage, real scrypt login, one-time invitation, suspended session revocation, employee permissions, origin checks, reminders and push endpoint filtering. Mock Redis and email; no production calls.");
})().catch(e=>{console.error(e);process.exitCode=1});
