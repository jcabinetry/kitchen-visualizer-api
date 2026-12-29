import {randomBytes,randomUUID,scrypt,timingSafeEqual} from "node:crypto";
import {promisify} from "node:util";
import {Resend} from "resend";
import {getRedis} from "./redisClient.js";
import {hash,validEmail,limited,escapeHtml,isCustomerKey} from "./portalProduct.js";
import {runProduct} from "./portalRemote.js";
const derive=promisify(scrypt),prefix="kpm:customer-portal:v1:";
export const PORTAL_URL="https://portal.kpmvisuals.com/customer-portal.html";
export const db=()=>getRedis();
export const accountKey=id=>prefix+"account:"+id,userKey=id=>prefix+"user:"+id,emailKey=e=>prefix+"email:"+hash(e),linkKey=ref=>prefix+"link:"+ref.product+":"+ref.key+":"+hash(ref.createdAt||"").slice(0,24),sessionKey=t=>prefix+"session:"+hash(t),inviteKey=t=>prefix+"invite:"+hash(t);
export const accountIndex=prefix+"accounts";
const secret=()=>randomBytes(32).toString("base64url");
export const normalizeEmail=e=>String(e||"").trim().toLowerCase();
export const safeUser=u=>({id:u.id,name:u.name,email:u.email,role:u.role,status:u.status,lastLogin:u.lastLogin||null,inviteStatus:u.inviteStatus||null,inviteAttemptAt:u.inviteAttemptAt||null,inviteAcceptedAt:u.inviteAcceptedAt||null,notification:u.notification||{email:true,push:false,reminders:true}});
export const safeAccount=a=>({id:a.id,number:a.number,name:a.name,refs:a.refs,status:a.status,ownerId:a.ownerId});
const validRef=r=>r&&["cabinet","floor"].includes(r.product)&&isCustomerKey(r.key)&&!(r.product==="floor"&&r.key==="f333")&&typeof r.createdAt==="string"&&r.createdAt.length<=60;
export async function getAccountFor(ref,d=db()){
 if(!validRef(ref))throw Error("Invalid customer reference.");
 const id=await d.get(linkKey(ref));return id?await d.get(accountKey(id)):null;
}
export async function sendEmail(to,subject,html){
 if(!validEmail(to))throw Error("Invalid email address.");
 const resend=new Resend(process.env.RESEND_API_KEY);
 const result=await resend.emails.send({from:process.env.KPM_PORTAL_FROM||"KPM Technology <leads@cabinetvisualizer.com>",to:[to],subject,html});
 if(result.error||!result.data?.id)throw Error("Email provider did not accept the message.");return result.data.id;
}
// Issue only to the email and account version that were actually reviewed.
export async function issueInvite(user,{d=db(),kind="invite"}={}){
 if(!user||!validEmail(user.email))throw Error("Invalid or unavailable portal owner email.");
 const token=secret(),digest=hash(token),now=Date.now(),expires=now+86400000;
 const issued=await d.eval("local u=redis.call('GET',KEYS[1]); if not u then return 0 end; local v=cjson.decode(u); if v.status=='disabled' or v.email~=ARGV[3] or (v.version or 0)~=tonumber(ARGV[4]) then return 0 end; if v.inviteStatus=='sending' and (tonumber(ARGV[5])-(v.inviteAttemptAt or 0))<45000 then return 0 end; local previous=v.inviteDigest or ''; v.inviteDigest=ARGV[1]; v.inviteStatus='sending'; v.inviteAttemptAt=tonumber(ARGV[5]); redis.call('SET',KEYS[1],cjson.encode(v)); redis.call('SET',KEYS[2],ARGV[2],'EX',86400); return 'ok:'..previous",[userKey(user.id),inviteKey(token)],[digest,JSON.stringify({uid:user.id,digest,expires}),user.email,user.version||0,now]);
 if(typeof issued!=="string"||!issued.startsWith("ok:"))throw Error("Invitation already in progress or account changed. Refresh and retry shortly.");
 const previous=issued.slice(3),link=PORTAL_URL+"#"+(kind==="reset"?"reset":"invite")+"="+token;
 let sent=false;try{await sendEmail(user.email,kind==="reset"?"Reset your KPM Customer Portal password":"Welcome to your KPM Customer Portal","<p>Hello "+escapeHtml(user.name||"")+",</p><p>"+(kind==="reset"?"A password reset was requested.":"Your company now has access to preview balances, visualizers and homeowner inquiries.")+"</p><p><strong>Step 1: "+(kind==="reset"?"Reset your password":"Set your password")+"</strong></p><p><a href='"+link+"'>"+(kind==="reset"?"Reset your password":"Set your password")+"</a></p><p>This private, one-time link expires in 24 hours. If you did not expect it, ignore this email.</p><hr><p><strong>Step 2: Save your permanent Customer Portal login</strong></p><p><a href='"+PORTAL_URL+"'>Open KPM Customer Portal</a></p><p>"+PORTAL_URL+"</p><p>Login email: "+escapeHtml(user.email)+"</p><p>Bookmark this permanent address or add it to your phone's Home Screen. Once your password is set, use this address anytime. You do not need the private setup link again.</p>");sent=true}catch{console.warn("KPM portal invitation email not confirmed by provider");}
 // A rejected send shouldn't invalidate a previous usable invitation. Never undo a newer resend, correction, or redemption.
 try{await d.eval("local raw=redis.call('GET',KEYS[1]); if not raw then return 0 end; local v=cjson.decode(raw); if v.inviteDigest~=ARGV[1] or v.email~=ARGV[4] then return 0 end; v.inviteStatus=ARGV[2]; if ARGV[2]=='accepted' then v.inviteAcceptedAt=tonumber(ARGV[5]) else if ARGV[3]~='' then v.inviteDigest=ARGV[3] else v.inviteDigest=nil end; redis.call('DEL',KEYS[2]) end; redis.call('SET',KEYS[1],cjson.encode(v)); return 1",[userKey(user.id),inviteKey(token)],[digest,sent?"accepted":"failed",previous,user.email,Date.now()]);}catch{console.warn("KPM portal invitation delivery state could not be saved");}
 console.info("KPM portal invitation",sent?"provider accepted":"provider not confirmed");
 return sent?{sent:true}:{sent:false,error:"Email provider did not confirm the invitation. Check the recipient address and retry."};
}
// Owner-admin may fix an unredeemed setup address. Never transfer an established login.
export async function correctInvitedOwnerEmail(account,expectedEmail,newEmail,d=db()){
 expectedEmail=normalizeEmail(expectedEmail);newEmail=normalizeEmail(newEmail);
 if(!validEmail(expectedEmail)||!validEmail(newEmail)||newEmail===expectedEmail)throw Error("Enter a different valid login email.");
 if(!account||account.status!=="active")throw Error("Only an active portal can be updated.");
 const uid=account.ownerId;
 const changed=await d.eval("local ar=redis.call('GET',KEYS[1]); local ur=redis.call('GET',KEYS[2]); if not ar or not ur then return -1 end; local a=cjson.decode(ar); local u=cjson.decode(ur); if a.status~='active' or a.ownerId~=ARGV[1] or u.accountId~=a.id or u.role~='owner' or u.status~='invited' or u.password or u.lastLogin or u.email~=ARGV[2] or redis.call('GET',KEYS[3])~=ARGV[1] then return -1 end; if redis.call('EXISTS',KEYS[4])~=0 then return -2 end; u.email=ARGV[3]; u.inviteDigest=nil; u.inviteStatus=nil; u.inviteAttemptAt=nil; u.inviteAcceptedAt=nil; u.version=(u.version or 0)+1; redis.call('SET',KEYS[2],cjson.encode(u)); redis.call('SET',KEYS[4],ARGV[1]); redis.call('DEL',KEYS[3]); return 1",[accountKey(account.id),userKey(uid),emailKey(expectedEmail),emailKey(newEmail)],[uid,expectedEmail,newEmail]);
 if(Number(changed)===-2)throw Error("This login email is already in use. No change was made.");
 if(Number(changed)!==1)throw Error("Invitation status or address changed. Only an unredeemed owner invitation can be corrected.");
 const user=await d.get(userKey(uid));if(!user||user.email!==newEmail)throw Error("Invitation address changed. Refresh before retrying.");
 try{return {changed:true,email:newEmail,...await issueInvite(user,{d})}}catch{return {changed:true,email:newEmail,sent:false,error:"Email saved. The invitation could not be sent; refresh and resend."}}
}
export async function enablePortal(ref,{email,name,attachId=null,send=true}={},d=db()){
 if(!validRef(ref))throw Error("Invalid customer reference.");
 const snapshot=await runProduct(ref,"snapshot"),existing=await getAccountFor(ref,d);
 if(existing)return {account:safeAccount(existing),already:true};
 email=normalizeEmail(email||snapshot.email);if(!validEmail(email))throw Error("A valid customer login email is required.");
 if(attachId){
  const a=await d.get(accountKey(attachId));const owner=a&&await d.get(userKey(a.ownerId));
  if(!a||!owner||owner.email!==email||a.status!=="active")throw Error("Selected portal account and email do not match.");
  const ok=await d.eval("if redis.call('EXISTS',KEYS[1])~=0 then return 0 end; local raw=redis.call('GET',KEYS[2]); if not raw then return 0 end; local a=cjson.decode(raw); if a.status~='active' then return 0 end; if #a.refs>=20 then return 0 end; table.insert(a.refs,cjson.decode(ARGV[1])); redis.call('SET',KEYS[2],cjson.encode(a)); redis.call('SET',KEYS[1],a.id); return 1",[linkKey(ref),accountKey(a.id)],[JSON.stringify(ref)]);
  if(!ok)throw Error("Link changed; refresh and retry.");return {account:safeAccount(await d.get(accountKey(a.id))),attached:true};
 }
 const uid=randomUUID(),id=randomUUID();const a={id,number:ref.key,name:snapshot.name,refs:[ref],status:"active",ownerId:uid,users:[uid],createdAt:new Date().toISOString()};
 const user={id:uid,accountId:id,email,name:String(name||snapshot.name).trim().slice(0,120),role:"owner",status:"invited",version:1,notification:{email:true,push:false,reminders:true}};
 const okay=await d.eval("if redis.call('EXISTS',KEYS[1])~=0 or redis.call('EXISTS',KEYS[2])~=0 then return 0 end; redis.call('SET',KEYS[1],ARGV[1]); redis.call('SET',KEYS[2],ARGV[2]); redis.call('SET',KEYS[3],ARGV[3]); redis.call('SET',KEYS[4],ARGV[4]); redis.call('SADD',KEYS[5],ARGV[1]); return 1",[linkKey(ref),emailKey(email),accountKey(id),userKey(uid),accountIndex],[id,uid,JSON.stringify(a),JSON.stringify(user)]);
 if(!okay)throw Error("This login email or visualizer is already linked. Choose the existing company portal explicitly.");
 return {account:safeAccount(a),...(send?await issueInvite(user,{d}):{sent:false})};
}
export async function accountDetail(ref,d=db()){
 const a=await getAccountFor(ref,d);if(!a)return {account:null};
 const users=await Promise.all(a.users.map(id=>d.get(userKey(id))));return {account:safeAccount(a),users:users.filter(Boolean).map(safeUser)};
}
// Sales server receives only the current assigned customer's portal handoff metadata.
export async function salesPortalHandoff(product,key,d=db()){
 if(!["cabinet","floor"].includes(product)||!isCustomerKey(key)||product==="floor"&&key==="f333")throw Error("Invalid product account.");
 const ids=await d.smembers(accountIndex),matches=[];
 for(let i=0;i<ids.length;i+=75){const accounts=await d.mget(...ids.slice(i,i+75).map(accountKey));for(const a of accounts.filter(Boolean)){const ref=a.refs?.find(r=>r.product===product&&r.key===key);if(ref)matches.push({a,ref});}}
 const current=[];
 for(const match of matches){try{await runProduct(match.ref,"snapshot");current.push(match)}catch{/* Removed or replaced account reference is never returned. */}}
 if(current.length>1)throw Error("Multiple portal matches. Ask the owner to review.");
 if(!current.length){if(matches.length)throw Error("Portal status could not be verified. Ask the owner to refresh.");return {state:"notEnabled",portalUrl:PORTAL_URL};}
 const {a}=current[0],u=await d.get(userKey(a.ownerId));if(!u||u.accountId!==a.id||u.role!=="owner")throw Error("Portal owner could not be verified.");
 return {state:a.status!=="active"?"suspended":u.status==="active"?"ready":u.status==="invited"?"invited":"unavailable",email:u.email,inviteStatus:u.inviteStatus||null,inviteAcceptedAt:u.inviteAcceptedAt||null,lastLogin:u.lastLogin||null,portalUrl:PORTAL_URL};
}
export async function findByEmail(email,d=db()){
 const uid=await d.get(emailKey(normalizeEmail(email)));const u=uid&&await d.get(userKey(uid));const a=u&&await d.get(accountKey(u.accountId));
 return a&&u.role==="owner"?{account:safeAccount(a),email:u.email}:null;
}
export async function addEmployee(a,owner,b,d=db()){
 if(owner.role!=="owner"||owner.accountId!==a.id)throw Error("Owner permission required.");
 const email=normalizeEmail(b.email),name=String(b.name||"").trim().slice(0,120);if(!validEmail(email)||!name)throw Error("Enter a name and valid email.");
 const id=randomUUID(),u={id,accountId:a.id,name,email,role:"employee",status:"invited",version:1,notification:{email:true,push:false,reminders:true}};
 const ok=await d.eval("if redis.call('EXISTS',KEYS[1])~=0 then return 0 end; local a=cjson.decode(redis.call('GET',KEYS[2])); if #a.users>=25 or a.status~='active' then return 0 end; table.insert(a.users,ARGV[1]); redis.call('SET',KEYS[2],cjson.encode(a)); redis.call('SET',KEYS[1],ARGV[1]); redis.call('SET',KEYS[3],ARGV[2]); return 1",[emailKey(email),accountKey(a.id),userKey(id)],[id,JSON.stringify(u)]);
 if(!ok)throw Error("Email already in use or account user limit reached.");return {user:safeUser(u),...await issueInvite(u,{d})};
}
export async function patchUser(id,changes,d=db()){
 const r=await d.eval("local raw=redis.call('GET',KEYS[1]); if not raw then return nil end; local u=cjson.decode(raw); local c=cjson.decode(ARGV[1]); for k,v in pairs(c) do u[k]=v end; redis.call('SET',KEYS[1],cjson.encode(u)); return cjson.encode(u)",[userKey(id)],[JSON.stringify(changes)]);return typeof r==="string"?JSON.parse(r):r;
}
export async function setAccountStatus(a,status,d=db()){
 if(!["active","suspended"].includes(status))throw Error("Invalid status.");
 await d.eval("local a=cjson.decode(redis.call('GET',KEYS[1])); a.status=ARGV[1]; a.sessionVersion=(a.sessionVersion or 0)+1; redis.call('SET',KEYS[1],cjson.encode(a)); return 1",[accountKey(a.id)],[status]);
}
const passwordOK=p=>typeof p==="string"&&p.length>=6&&p.length<=128;
async function derivePassword(password,salt){return (await derive(password,Buffer.from(salt,"hex"),64,{N:32768,r:8,p:1,maxmem:64*1024*1024})).toString("hex")}
export async function redeem(token,password,d=db()){
 if(!/^[A-Za-z0-9_-]{43}$/.test(token||"")||!passwordOK(password))throw Error("Invalid or expired link, or password must be 6–128 characters.");
 const inv=await d.get(inviteKey(token));if(!inv||inv.expires<Date.now())throw Error("Invitation expired. Request a new link.");
 const user=await d.get(userKey(inv.uid)),a=user&&await d.get(accountKey(user.accountId));
 if(!a||a.status!=="active"||user.status==="disabled")throw Error("Account is not active.");
 const salt=randomBytes(16).toString("hex"),pw=await derivePassword(password,salt);
 const okay=await d.eval("local raw=redis.call('GET',KEYS[1]); if not raw then return 0 end; local u=cjson.decode(raw); if u.inviteDigest~=ARGV[1] or u.status=='disabled' or redis.call('EXISTS',KEYS[2])==0 then return 0 end; u.salt=ARGV[2]; u.password=ARGV[3]; u.status='active'; u.inviteDigest=nil; u.inviteStatus='redeemed'; u.version=(u.version or 0)+1; redis.call('DEL',KEYS[2]); redis.call('SET',KEYS[1],cjson.encode(u)); return 1",[userKey(user.id),inviteKey(token)],[hash(token),salt,pw]);
 if(!okay)throw Error("Invitation expired or already used.");return await d.get(userKey(user.id));
}
export async function login(email,password,d=db()){
 email=normalizeEmail(email);if(!passwordOK(password)||!validEmail(email))throw Error("Incorrect email or password.");
 const id=await d.get(emailKey(email)),u=id&&await d.get(userKey(id));const salt=u?.salt||"0".repeat(32),pw=await derivePassword(password,salt);
 if(!u||u.status!=="active"||!u.password||!timingSafeEqual(Buffer.from(pw,"hex"),Buffer.from(u.password,"hex")))throw Error("Incorrect email or password.");
 const a=await d.get(accountKey(u.accountId));if(a?.status!=="active")throw Error("Account inactive.");return u;
}
export async function newSession(u,d=db()){
 const a=await d.get(accountKey(u.accountId));if(a?.status!=="active")throw Error("Account inactive.");
 const token=secret();await d.set(sessionKey(token),{uid:u.id,version:u.version,accountVersion:a.sessionVersion||0},{ex:604800});
 await patchUser(u.id,{lastLogin:new Date().toISOString()},d);return token;
}
export async function authenticate(token,d=db()){
 if(!/^[A-Za-z0-9_-]{43}$/.test(token||""))return null;
 const s=await d.get(sessionKey(token)),u=s&&await d.get(userKey(s.uid)),a=u&&await d.get(accountKey(u.accountId));
 return a?.status==="active"&&u.status==="active"&&s.version===u.version&&s.accountVersion===(a.sessionVersion||0)&&a.users.includes(u.id)?{a,u}:null;
}
export async function reset(email,d=db()){
 const uid=await d.get(emailKey(normalizeEmail(email))),u=uid&&await d.get(userKey(uid)),a=u&&await d.get(accountKey(u.accountId));if(u&&a?.status==="active"&&u.status!=="disabled"){try{await issueInvite(u,{d,kind:"reset"})}catch{/* public reset must not disclose whether an account exists */}}return {ok:true};
}
export async function rate(req,email,action,d=db()){
 const ip=String(req.headers["x-vercel-forwarded-for"]||req.headers["x-forwarded-for"]||"unknown").split(",")[0];
 return await limited(d,prefix+"rate:"+action+":"+hash(ip),action==="reset"?5:12,600)&&await limited(d,prefix+"rate:"+action+":mail:"+hash(normalizeEmail(email)||ip),action==="reset"?3:8,600);
}
