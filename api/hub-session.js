import {enablePortal} from "./_lib/portalAccounts.js";
import {createHash,createPrivateKey,randomBytes,scryptSync,sign,timingSafeEqual} from "node:crypto";
import {getRedis} from "./_lib/redisClient.js";
const PREFIX="kpm:owner-hub:v1:", CREDENTIAL=PREFIX+"credential", COOKIE="__Host-kpm_owner";
const ORIGINS=new Set(["https://showroom.kpmvisuals.com","https://kitchen-visualizer-api.vercel.app","https://admin.kpmvisuals.com"]);
const MAX_ACCESS=180;
const sha=v=>createHash("sha256").update(v).digest("hex");
const same=(a,b)=>{if(typeof a!=="string"||typeof b!=="string")return false;const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y)};
const derive=(password,salt)=>scryptSync(password,Buffer.from(salt,"hex"),64,{N:32768,r:8,p:2,maxmem:64*1024*1024}).toString("hex");
const sessionKey=token=>PREFIX+"session:"+sha(token);
function setCookie(res,token,seconds,remember){res.setHeader("Set-Cookie",COOKIE+"="+token+"; Path=/; HttpOnly; Secure; SameSite=None"+(remember?"; Max-Age="+seconds:""))}
function clearCookie(res){res.setHeader("Set-Cookie",COOKIE+"=; Path=/; HttpOnly; Secure; SameSite=None; Max-Age=0")}
function sessionToken(req){
 const auth=req.headers.authorization;
 if(typeof auth==="string"&&auth.startsWith("Bearer ")){const t=auth.slice(7);if(/^[A-Za-z0-9_-]{43}$/.test(t))return t;}
 const cookies=String(req.headers.cookie||"").split(/;\s*/);
 const t=cookies.find(x=>x.startsWith(COOKIE+"="))?.slice(COOKIE.length+1)||"";
 return /^[A-Za-z0-9_-]{43}$/.test(t)?t:"";
}
function mint(record){
 const now=Math.floor(Date.now()/1000), exp=Math.min(now+MAX_ACCESS,Math.floor(record.expiresAt/1000));
 if(exp<=now)throw Error("Session expired");
 const key=createPrivateKey({key:Buffer.from(process.env.KPM_HUB_SIGNING_PRIVATE_KEY||"","base64"),format:"der",type:"pkcs8"});
 const access={};
 for(const aud of ["cabinet","floor","sales"]){const payload=Buffer.from(JSON.stringify({iss:"kpm-owner-hub",typ:"workspace",sid:record.sid,aud,iat:now,exp})).toString("base64url");const unsigned="kpm1."+payload;access[aud]=unsigned+"."+sign(null,Buffer.from(unsigned),key).toString("base64url")}
 return {authenticated:true,access,accessExpiresAt:exp*1000,expiresAt:record.expiresAt};
}

async function completeOnboarding(record,ownerToken,b){
 const id=String(b.id||""),activationId=String(b.activationId||""),key=String(b.companyKey||"");
 if(!/^[a-f0-9-]{36}$/.test(id)||!/^[a-f0-9-]{36}$/.test(activationId)||!/^sales-[a-f0-9]{24}$/.test(key))throw Error("Invalid activation reference.");
 const access=mint(record).access, sales="https://sales.kpmvisuals.com/api/sales", admin="https://admin.kpmvisuals.com";
 const call=async(url,token,body,origin)=>{const response=await fetch(url,{method:body?"POST":"GET",headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{}),...(origin?{Origin:origin}:{})},...(body?{body:JSON.stringify(body)}:{}),redirect:"error",signal:AbortSignal.timeout(15000)});if(!response.ok)throw Error("Connection verification failed (HTTP "+response.status+"). Resume activation.");return response;};
 const read=await (await call(sales,access.sales,{action:"getOnboarding",id})).json(),o=read.onboarding;
 if(!o||o.companyKey!==key||o.activationId!==activationId||!["cabinet","floor"].includes(o.productId))throw Error("Activation no longer matches the reviewed sale.");
 if(o.status==="active")return {ok:true};
 if(o.status!=="activating")throw Error("Sale is not awaiting activation.");
 const url=new URL("/api/admin/customers",o.productId==="cabinet"?admin:"https://floor-coating-visualizer.vercel.app");url.searchParams.set("companyKey",key);
 const {customer}=await (await call(url,access[o.productId])).json();
 if(customer?.companyKey!==key||customer.status!=="active"||customer.crm?.notes!=="KPM onboarding "+id)throw Error("Active customer account could not be verified.");
 if(o.fields?.packageVersion==="kpm-standard-v1"&&(customer.packageVersion!==o.fields.packageVersion||customer.plan!==o.fields.plan||Number(customer.monthlyLimit)!==Number(o.fields.limit)||Number(customer.monthlyPrice)!==Number(o.fields.monthly)))throw Error("Plan, allowance or price does not match the reviewed application. Review the product account before finalizing.");
 const account={kind:o.productId,id:key,name:o.fields.company,createdAt:customer.createdAt||""};
 const docs=await (await call(admin+"/api/admin/legal-documents",ownerToken,{action:"profileList",account},admin)).json();
 const required=(o.documents||[]).map(d=>({filename:"Signed "+d.id.slice(0,8)+" - "+String(d.filename||"Signed document").replace(/[^a-zA-Z0-9 ._()-]/g,"_").replace(/\.pdf$/i,"").trim().slice(0,90)+".pdf",sha:d.sha}));
 if(read.assets?.agreement)required.unshift({filename:"KPM Signed Customer Agreement "+key+".pdf",sha:sha(Buffer.from(read.assets.agreement,"base64"))});
 if(!required.length||required.length!==(o.documentCount??required.length)||required.length>6||required.some(d=>!/^[a-f0-9]{64}$/.test(d.sha||"")))throw Error("Signed document verification metadata is incomplete.");
 for(const item of required){
  let verified=false;
  for(const file of (docs.files||[]).filter(d=>d.filename===item.filename)){
   if(file.sha===item.sha){verified=true;break}
   if(!file.sha){const response=await call(admin+"/api/admin/legal-documents",ownerToken,{action:"profileDownload",account,id:file.id},admin);if(sha(Buffer.from(await response.arrayBuffer()))===item.sha){verified=true;break}}
  }
  if(!verified)throw Error("Signed document not verified: "+item.filename+". Resume activation.");
 }
 const now=Math.floor(Date.now()/1000),claims=Buffer.from(JSON.stringify({typ:"activation-receipt",aud:"sales",id,activationId,companyKey:key,iat:now,exp:now+60})).toString("base64url"),unsigned="kpm-receipt1."+claims;
 const privateKey=createPrivateKey({key:Buffer.from(process.env.KPM_HUB_SIGNING_PRIVATE_KEY,"base64"),format:"der",type:"pkcs8"}),receipt=unsigned+"."+sign(null,Buffer.from(unsigned),privateKey).toString("base64url");
 const result=await (await call(sales,mint(record).access.sales,{action:"finishOnboardingActivation",id,activationId,companyKey:key,receipt})).json();
 if(!result.ok||result.onboarding?.status!=="active")throw Error("Sales ledger confirmation failed. Resume activation.");
 // Portal provisioning never rolls back an already verified sale or changes its quota.
 let portal;try{const invite=await enablePortal({product:o.productId,key,createdAt:customer.createdAt||""},{email:customer.contact?.email||customer.email,name:customer.contact?.name||customer.companyName});portal={created:!!invite.account,sent:!!invite.sent,already:!!invite.already};}catch{portal={created:false,needsReview:true};}
 return {ok:true,portal};
}

const SALES_API="https://sales.kpmvisuals.com/api/sales",ADMIN_BASE="https://admin.kpmvisuals.com",PRODUCT_BASE={cabinet:ADMIN_BASE,floor:"https://floor-coating-visualizer.vercel.app"};
async function serviceJson(url,token,{method="GET",body,origin,timeout=18000}={}){
 const r=await fetch(url,{method,headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{}),...(origin?{Origin:origin}:{})},...(body?{body:JSON.stringify(body)}:{}),redirect:"error",signal:AbortSignal.timeout(timeout)});
 const j=await r.json().catch(()=>({}));if(!r.ok)throw Error(typeof j.error==="string"?j.error.slice(0,240):"Service returned HTTP "+r.status);return j;
}
// Preserve the existing legal document template and account scope. Sales stores a signed version immediately;
// the owner-authorized archive copies that exact PDF into the same Documents/Drive store used elsewhere.
const REP_INVITE_ACTIONS=new Set(["repInviteList","repInviteCreate","repInviteRevoke","repSignedAgreement","repInviteArchive","repGoogleRetry","repCompensationGet","repCompensationSave","repCompensationPreview"]);
async function salesInviteAction(db,record,ownerToken,b){
 const sales=body=>serviceJson(SALES_API,mint(record).access.sales,{method:"POST",body,timeout:20000});
 const legal=body=>serviceJson(ADMIN_BASE+"/api/admin/legal-documents",ownerToken,{method:"POST",body,origin:ADMIN_BASE,timeout:18000});
 if(b.action==="repInviteList")return sales({action:b.action});
 if(b.action==="repGoogleRetry")return serviceJson(SALES_API,mint(record).access.sales,{method:"POST",body:{action:b.action,id:b.id},timeout:52000});
 if(b.action==="repInviteRevoke")return sales({action:b.action,id:b.id});
 if(b.action==="repSignedAgreement")return sales({action:b.action,id:b.id});
 if(["repInviteCreate","repCompensationGet","repCompensationSave","repCompensationPreview"].includes(b.action)){
  if(b.action==="repInviteCreate"&&(b.autoGoogle||b.autoVoice)){
   const g=await serviceJson(ADMIN_BASE+"/api/admin/google-provisioning",ownerToken,{method:"POST",body:{action:"status"},origin:ADMIN_BASE,timeout:10000});
   if(!g.connected||!g.webhookReady)throw Error("Connect Google administrator access before approving automatic Google setup.");
  }
  // Always fetch the live, owner-approved agreement from the existing Contracts library.
  const r=await fetch(ADMIN_BASE+"/api/admin/legal-documents",{method:"POST",headers:{Authorization:"Bearer "+ownerToken,Origin:ADMIN_BASE,"Content-Type":"application/json"},body:JSON.stringify({action:"download",id:"sales"}),redirect:"error",signal:AbortSignal.timeout(15000)});
  if(!r.ok||!String(r.headers.get("content-type")||"").startsWith("application/pdf"))throw Error("Sales representative agreement unavailable. Upload your approved PDF under Workspace → Contracts, then retry.");
  const bytes=Buffer.from(await r.arrayBuffer());if(bytes.length>1024*1024)throw Error("Sales agreement must be under 1 MB.");
  const individual={representativeName:b.representativeName,terms:b.terms,existingRepId:b.existingRepId||"",username:b.username,email:b.email,phone:b.phone,voiceEmail:b.voiceEmail,googleEmailReady:b.googleEmailReady,googleVoiceReady:b.googleVoiceReady,autoGoogle:b.autoGoogle===true,autoVoice:b.autoVoice===true,firstRate:b.firstRate,recurringRate:b.recurringRate,hours:b.hours};
  if(b.action.startsWith("repCompensation"))return sales({action:b.action,agreement:bytes.toString("base64"),settings:b.settings,settingsRevision:b.settingsRevision,...individual});
  return sales({action:b.action,settingsRevision:b.settingsRevision,reviewProof:b.reviewProof,companySign:b.companySign===true,...individual,agreement:bytes.toString("base64")});
 }
 if(b.action==="repInviteArchive"){
  const id=String(b.id||"");if(!/^[a-f0-9-]{36}$/.test(id))throw Error("Invalid representative.");
  const lock=PREFIX+"rep-agreement-archive:"+id,value=randomBytes(16).toString("hex");
  if(!await db.set(lock,value,{nx:true,ex:120}))throw Error("Agreement archive is already running. Refresh in a moment.");
  try{
   const j=await sales({action:"repSignedAgreement",id}),a=j.account,f=j.file;
   if(!j.ok||!a||a.kind!=="sales"||a.id!==id||!a.createdAt||!f||!(/^[a-f0-9]{64}$/.test(f.sha))||typeof f.data!=="string"||f.data.length>Math.ceil(2*1024*1024/3)*4)throw Error("Invalid signed agreement.");
   const signed=Buffer.from(f.data,"base64");if(sha(signed)!==f.sha)throw Error("Signed agreement hash mismatch.");
   const listed=await legal({action:"profileList",account:a});
   let file=(listed.files||[]).find(d=>d.sha===f.sha);
   if(!file){const uploaded=await legal({action:"profileUpload",account:a,filename:f.filename,data:f.data});file=uploaded.file;}
   if(!file||file.sha!==f.sha||!(/^[a-f0-9-]{36}$/.test(file.id||"")))throw Error("Documents storage could not confirm the signed PDF. Retry archive.");
   const marked=await sales({action:"repAgreementArchived",id,sha:f.sha,documentId:file.id});if(!marked.ok)throw Error("Archive saved but confirmation pending. Retry archive.");
   return {ok:true,id,documentId:file.id};
  }finally{await db.eval("if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) end; return 0",[lock],[value]).catch(()=>{})}
 }
 throw Error("Unknown invitation action.");
}
function saleAccessReceipt(id,change,operation){
 const now=Math.floor(Date.now()/1000),claims=Buffer.from(JSON.stringify({typ:"sale-access-receipt",aud:"sales",id,requestId:change.requestId,companyKey:change.companyKey,target:change.target,operation,iat:now,exp:now+60})).toString("base64url"),unsigned="kpm-sale-access1."+claims;
 const key=createPrivateKey({key:Buffer.from(process.env.KPM_HUB_SIGNING_PRIVATE_KEY,"base64"),format:"der",type:"pkcs8"});
 return unsigned+"."+sign(null,Buffer.from(unsigned),key).toString("base64url");
}
async function manageSaleAccess(record,b){
 const id=String(b.id||""),reverse=b.action==="reverseLinkedSale";
 if(!/^[a-f0-9-]{36}$/.test(id)||(!reverse&&!["active","archived"].includes(b.target)))throw Error("Invalid customer access request.");
 const access=mint(record).access;
 const sales=body=>serviceJson(SALES_API,access.sales,{method:"POST",body});
 const plan=await sales(reverse?{action:"getSaleAccessChange",id}:{action:"beginSaleAccessChange",id,target:b.target});
 const {identity,change}=plan;
 if(!identity||identity.id!==id||!Object.hasOwn(PRODUCT_BASE,identity.productId)||!/^sales-[a-f0-9]{24}$/.test(identity.companyKey)||!change||change.companyKey!==identity.companyKey||change.id!==id||!["active","archived"].includes(change.target))throw Error("The sales account link could not be verified.");
 if(reverse&&(change.status!=="complete"||change.target!=="archived"))throw Error("Suspend visualizer access before reversing the sale.");
 if(!reverse&&(change.status!=="pending"||change.target!==b.target))throw Error("Resume the existing pending access change.");
 const accountUrl=PRODUCT_BASE[identity.productId]+"/api/admin/customers",url=accountUrl+"?companyKey="+encodeURIComponent(identity.companyKey),productToken=access[identity.productId];
 const verifyAccount=c=>c?.companyKey===identity.companyKey&&c.crm?.notes==="KPM onboarding "+id;
 let {customer}=await serviceJson(url,productToken);
 if(!verifyAccount(customer))throw Error("Customer account missing or not owned by this sale. No account was changed.");
 if(reverse&&customer.status!=="archived")throw Error("The visualizer is active. Suspend access before reversing.");
 if(!reverse&&customer.status!==change.target){
  const result=await serviceJson(accountUrl,productToken,{method:"PATCH",body:{companyKey:identity.companyKey,status:change.target}});
  if(!verifyAccount(result.customer)||result.customer.status!==change.target)throw Error("Visualizer could not confirm the change. Resume from the sales card.");
 }
 // Re-read the actual product account; confirmation is not trusted from the browser.
 ({customer}=await serviceJson(url,productToken));if(!verifyAccount(customer)||customer.status!==change.target)throw Error("Account status could not be verified. Resume the access change.");
 const receipt=saleAccessReceipt(id,change,reverse?"reverse":"change");
 const finished=await serviceJson(SALES_API,mint(record).access.sales,{method:"POST",body:reverse?{action:"reverseSale",id,receipt}:{action:"finishSaleAccessChange",id,requestId:change.requestId,receipt}});
 if(!finished.ok)throw Error("Sales confirmation unavailable. Resume the operation.");
 return {ok:true,status:reverse?"reversed":change.target};
}
async function systemHealth(record,ownerToken,db){
 const access=mint(record).access, month=new Date().toISOString().slice(0,7),checks=[], data={};
 const check=async(id,label,fn)=>{const start=Date.now();try{const r=await fn();return {id,label,state:r.state||"healthy",detail:r.detail,ms:Date.now()-start}}catch{return {id,label,state:"attention",detail:"Read-only connection check failed. Open the service to review.",ms:Date.now()-start}}};
 const product=(id,label)=>check(id,label,async()=>{const j=await serviceJson(PRODUCT_BASE[id]+"/api/admin/customers?month="+month,access[id]);if(!Array.isArray(j.customers)||j.monthKey!==month)throw Error("Invalid response");data[id]=j.customers;return {detail:j.customers.length+" product accounts; authenticated customer API responding."}});
 const results=await Promise.all([
  check("owner","Owner session & database",async()=>{await db.get(CREDENTIAL);return {detail:"Owner authentication and database read succeeded."}}),
  product("cabinet","Cabinet Visualizer"),product("floor","Floor Coating Visualizer"),
  check("sales","Sales Portal",async()=>{const j=await serviceJson(SALES_API,access.sales,{method:"POST",body:{action:"systemHealth"}});if(!j.ok||!Array.isArray(j.leads))throw Error("Invalid sales summary");data.sales=j;return {detail:j.leads.length+" prospect records; "+j.repCount+" active sales reps."}}),
  check("stripe","Stripe payments",async()=>{const k=String(process.env.KPM_STRIPE_READ_KEY||"").trim();if(!/^rk_(live|test)_[A-Za-z0-9]+$/.test(k))return {state:"attention",detail:"Read-only Stripe credential is missing or invalid."};const rs=await Promise.all(["charges","invoices","subscriptions","customers"].map(path=>fetch("https://api.stripe.com/v1/"+path+"?limit=1",{headers:{Authorization:"Bearer "+k},redirect:"error",signal:AbortSignal.timeout(10000)})));if(rs.some(r=>!r.ok))throw Error("Stripe permission denied");return {state:k.startsWith("rk_test_")?"attention":"healthy",detail:(k.startsWith("rk_test_")?"Test-mode":"Live")+" read permissions verified. Subscription writes and webhooks are not enabled by this check."}}),
  check("documents","Contract & document storage",async()=>{const j=await serviceJson(ADMIN_BASE+"/api/admin/legal-documents",ownerToken,{method:"POST",origin:ADMIN_BASE,body:{action:"health"}});return {state:j.connected?"healthy":"attention",detail:j.connected?"Private Google Drive authorization and KPM root-folder read verified.":"Document storage online; Google Drive is not connected."}}),
  check("gmail","Gmail",async()=>{const j=await serviceJson(ADMIN_BASE+"/api/admin/google-workspace",ownerToken,{method:"POST",origin:ADMIN_BASE,body:{action:"health"}});data.google=j;return {state:j.gmail?"healthy":"attention",detail:j.gmail?"Gmail profile read succeeded; no messages were sent.":"Gmail authorization or API access needs review."}}),
 ]);
 results.push({id:"workspace-drive",label:"Google Workspace Drive",state:data.google?.drive?"healthy":"attention",detail:data.google?.drive?"Google Drive API read succeeded.":"Workspace Drive authorization or API access needs review."});
 results.push({id:"demo",label:"Sales Cabinet demo issuer",state:data.sales?.cabinetDemoConfigured&&!!process.env.KPM_SALES_DEMO_ISSUER_TOKEN?"configured":"attention",detail:data.sales?.cabinetDemoConfigured&&!!process.env.KPM_SALES_DEMO_ISSUER_TOKEN?"Both server credentials are configured; no invitation or paid image was created in this check.":"Sales/Cabinet demo issuer settings could not be confirmed."});
 const findings=[];
 if(data.sales&&Array.isArray(data.cabinet)&&Array.isArray(data.floor)){
  const productMaps=Object.fromEntries(["cabinet","floor"].map(p=>[p,new Map(data[p].map(c=>[c.companyKey,c]))]));
  for(const l of data.sales.leads){
   if(!l.companyKey||!productMaps[l.productId])continue;
   const c=productMaps[l.productId].get(l.companyKey);
   if(l.onboardingStatus==="activating")findings.push({kind:"Activation incomplete",product:l.productId,company:c?.companyName||"Pending application",key:l.companyKey,detail:c?.status==="active"?"Visualizer active; sales confirmation is pending.":"Application needs activation review."});
   if(l.sold&&!c)findings.push({kind:"Missing product account",product:l.productId,company:"Linked sale",key:l.companyKey,detail:"Sales ledger links an account that was not found."});
   if(l.accessStatus==="pending")findings.push({kind:"Access change pending",product:l.productId,company:c?.companyName||"Linked sale",key:l.companyKey,detail:"Resume the access change in Sales Manager."});
   if(l.accessStatus==="complete"&&c&&c.status!==l.target)findings.push({kind:"Access mismatch",product:l.productId,company:c.companyName||"Linked sale",key:l.companyKey,detail:"Product account status differs from the last confirmed sales access change."});
  }
  // Detect likely duplicate accounts within a product, without deleting or merging any record.
  for(const product of ["cabinet","floor"]){const byEmail=new Map();for(const c of data[product]){if(c.status!=="active"||c.companyKey==="demo")continue;const email=String(c.contact?.email||c.email||"").trim().toLowerCase();if(!email)continue;const prev=byEmail.get(email);if(prev)findings.push({kind:"Possible duplicate",product,company:c.companyName||"Customer",key:c.companyKey,detail:"Another active account uses the same contact email. Review manually."});else byEmail.set(email,c.companyKey);}}
  results.push({id:"sync",label:"Customer synchronization",state:findings.length?"attention":"healthy",detail:findings.length?findings.length+" account issue(s) need review.":"No linked-sale discrepancies or same-email active duplicates detected in this check."});
 }else results.push({id:"sync",label:"Customer synchronization",state:"attention",detail:"Cannot compare until both product APIs and the sales API respond."});
 return {asOf:new Date().toISOString(),checks:results,findings:findings.slice(0,100),findingCount:findings.length};
}
async function limit(db,req){
 const ip=String(req.headers["x-vercel-forwarded-for"]||req.headers["x-forwarded-for"]||"unknown").split(",")[0].trim();
 const slot=Math.floor(Date.now()/600000);
 const keys=[PREFIX+"attempt:ip:"+sha(ip)+":"+slot,PREFIX+"attempt:global:"+slot];
 const counts=await Promise.all(keys.map(async k=>{const count=await db.incr(k);if(count===1)await db.expire(k,660);return count}));
 return counts[0]<=8&&counts[1]<=40;
}
function validPassword(p){return typeof p==="string"&&p.length>=8&&p.length<=128}
export default async function handler(req,res){
 res.setHeader("Cache-Control","no-store, max-age=0");res.setHeader("Pragma","no-cache");res.setHeader("X-Content-Type-Options","nosniff");
 if(req.method!=="POST")return res.status(405).json({error:"Method not allowed"});
 if(!ORIGINS.has(req.headers.origin)||!String(req.headers["content-type"]||"").startsWith("application/json"))return res.status(403).json({error:"Invalid origin"});
 if(!process.env.KPM_HUB_SIGNING_PRIVATE_KEY)return res.status(503).json({error:"Owner sign-in is not configured"});
 try{
  const db=getRedis(), b=typeof req.body==="string"?JSON.parse(req.body):req.body||{}, action=b.action;
  const token=sessionToken(req);
  if(REP_INVITE_ACTIONS.has(action)){
   const record=token?await db.get(sessionKey(token)):null;
   if(!record||record.expiresAt<=Date.now())return res.status(401).json({error:"Owner session expired."});
   try{return res.json(await salesInviteAction(db,record,token,b))}
   catch(e){return res.status(409).json({error:e.message||"Representative onboarding request failed."})}
  }
  if(["crmCommunicationAccounts","crmCommunicationSettings"].includes(action)){
   const record=token?await db.get(sessionKey(token)):null;
   if(!record||record.expiresAt<=Date.now())return res.status(401).json({error:"Owner session expired."});
   const body=action==="crmCommunicationSettings"?{action,target:b.target,fields:b.fields}:{action};
   try{return res.json(await serviceJson(SALES_API,mint(record).access.sales,{method:"POST",body}))}
   catch(e){return res.status(502).json({error:e.message||"Communication accounts unavailable."})}
  }
  if(["activityFeed","notificationFeed","markNotificationsRead"].includes(action)){
   const record=token?await db.get(sessionKey(token)):null;if(!record||record.expiresAt<=Date.now())return res.status(401).json({error:"Owner session expired."});
   try{return res.json(await serviceJson(SALES_API,mint(record).access.sales,{method:"POST",body:{action,...(action==="markNotificationsRead"?{ids:b.ids}:{})}}))}catch(e){return res.status(502).json({error:e.message||"Activity feed unavailable."})}
  }
  if(["systemHealth","manageSaleAccess","reverseLinkedSale"].includes(action)){
   const record=token?await db.get(sessionKey(token)):null;if(!record||record.expiresAt<=Date.now())return res.status(401).json({error:"Owner session expired."});
   try{return res.json(action==="systemHealth"?await systemHealth(record,token,db):await manageSaleAccess(record,b))}catch(e){return res.status(409).json({error:e.message||"Operation could not be verified. Retry from Admin Hub."})}
  }
  if(action==="completeOnboarding"){
   const record=token?await db.get(sessionKey(token)):null;if(!record||record.expiresAt<=Date.now())return res.status(401).json({error:"Owner session expired."});
   try{return res.json(await completeOnboarding(record,token,b))}catch(e){return res.status(409).json({error:e.message||"Activation verification failed. Resume activation."})}
  }
  if(action==="logout"){if(token)await db.del(sessionKey(token));clearCookie(res);return res.status(200).json({authenticated:false})}
  if(action==="status"||action==="refresh"){
   const record=token?await db.get(sessionKey(token)):null;
   if(record&&record.expiresAt>Date.now())return res.status(200).json(mint(record));
   if(action==="refresh")return res.status(401).json({error:"Session expired"});
   const credential=await db.get(CREDENTIAL);
   return res.status(200).json({authenticated:false,needsSetup:!credential});
  }
  if(action!=="login"&&action!=="setup")return res.status(400).json({error:"Invalid action"});
  if(!await limit(db,req))return res.status(429).json({error:"Too many attempts. Try again in ten minutes."});
  if(!validPassword(b.password))return res.status(400).json({error:"Choose a password at least 8 characters long."});
  let credential=await db.get(CREDENTIAL);
  if(action==="setup"){
   if(credential)return res.status(409).json({error:"Owner is already configured. Sign in instead."});
   if(Date.now()>Number(process.env.KPM_HUB_SETUP_EXPIRES_AT||0)||typeof b.code!=="string"||b.code.length>128||!same(sha(b.code.trim()),process.env.KPM_HUB_SETUP_CODE_HASH))return res.status(401).json({error:"Invalid or expired setup code."});
   const salt=randomBytes(16).toString("hex");
   credential={salt,hash:derive(b.password,salt),createdAt:Date.now()};
   if(!await db.set(CREDENTIAL,credential,{nx:true}))return res.status(409).json({error:"Owner is already configured. Sign in instead."});
  }else{
   if(!credential||!same(derive(b.password,credential.salt),credential.hash))return res.status(401).json({error:"Incorrect owner password."});
  }
  const remember=b.remember===true, seconds=remember?7*86400:8*3600;
  const next=randomBytes(32).toString("base64url"), record={sid:randomBytes(16).toString("hex"),expiresAt:Date.now()+seconds*1000};
  await db.set(sessionKey(next),record,{ex:seconds});
  if(token)await db.del(sessionKey(token));
  setCookie(res,next,seconds,remember);
  // The tab-only fallback is held in memory, never local/session storage; Webador may block third-party cookies.
  return res.status(200).json({...mint(record),tabToken:next});
 }catch(error){return res.status(500).json({error:"Owner sign-in is temporarily unavailable."})}
}

