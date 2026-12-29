import {db,safeUser,safeAccount,authenticate,newSession,sessionKey,rate,login,redeem,reset,addEmployee,patchUser,userKey,issueInvite} from "./_lib/portalAccounts.js";
import {runProduct} from "./_lib/portalRemote.js";
import {pushKeys,setSubscription} from "./_lib/portalNotify.js";
const COOKIE="__Host-kpm_customer";
const ORIGINS=new Set(["https://admin.kpmvisuals.com","https://portal.kpmvisuals.com","https://showroom.kpmvisuals.com","https://kitchen-visualizer-api.vercel.app"]);
const cookie=req=>String(req.headers.cookie||"").split(/;\s*/).find(x=>x.startsWith(COOKIE+"="))?.slice(COOKIE.length+1)||"";
const setCookie=(res,t,max=604800)=>res.setHeader("Set-Cookie",COOKIE+"="+t+"; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age="+max);
export function allowedVersions(product,plan){
 if(product==="cabinet")return ["showroom","lead"]; // Preserve the existing Cabinet package entitlements.
 const p=String(plan||"").trim().toLowerCase();
 if(p==="showroom & sales"||p==="showroom and sales")return ["showroom"];
 if(p==="lead generation")return ["lead"];
 if(["complete package","complete"].includes(p))return ["showroom","lead"];
 return []; // Unrecognized legacy/custom Floor plans require owner review.
}
export function publicLead(row){const {emailRecipients,companyKey,...safe}=row;return safe;}
export async function resolveRef(a,b){const ref=a.refs.find(x=>x.product===b.product&&x.key===b.key);if(!ref)throw Error("Product not assigned to this account.");return ref;}
export default async function handler(req,res){
 res.setHeader("Cache-Control","no-store");res.setHeader("X-Content-Type-Options","nosniff");
 if(req.method!=="POST")return res.status(405).json({error:"Method not allowed"});
 if(!ORIGINS.has(req.headers.origin)||!String(req.headers["content-type"]||"").startsWith("application/json"))return res.status(403).json({error:"Invalid origin"});
 const b=req.body||{},action=b.action;
 try{
  const d=db(),token=cookie(req);
  if(action==="logout"){if(token)await d.del(sessionKey(token));setCookie(res,"",0);return res.json({ok:true})}
  if(["login","redeem","reset"].includes(action)){
   if(!await rate(req,b.email,action,d))return res.status(429).json({error:"Too many attempts. Try again later."});
   if(action==="reset"){await reset(b.email,d);return res.json({ok:true})}
   const user=action==="login"?await login(b.email,b.password,d):await redeem(b.token,b.password,d);
   setCookie(res,await newSession(user,d));return res.json({ok:true});
  }
  const session=await authenticate(token,d);if(!session)return res.status(401).json({error:"Sign in to your customer account."});
  const {a,u}=session;
  if(action==="dashboard"){
   const snapshots=await Promise.all(a.refs.map(async ref=>{try{const x=await runProduct(ref,"snapshot",{includeBranding:true});if(u.role!=="owner"){delete x.price;delete x.billingStatus;delete x.renewalDate;}return {...x,access:allowedVersions(ref.product,x.plan)}}catch{return {ref,unavailable:true}}}));
   // Prefer the original master customer account. Linked products cannot change the portal theme.
   const master=snapshots.find(p=>!p.unavailable&&p.ref.key===a.number&&p.branding)||snapshots.find(p=>!p.unavailable&&p.branding);
   const products=snapshots.map(({branding,...product})=>product);
   return res.json({account:safeAccount(a),user:safeUser(u),branding:master?.branding||null,products,users:u.role==="owner"?(await Promise.all(a.users.map(id=>d.get(userKey(id))))).filter(Boolean).map(safeUser):undefined});
  }
  if(["list","update","detail"].includes(action)){
   const ref=await resolveRef(a,b);const snap=await runProduct(ref,"snapshot");if(!allowedVersions(ref.product,snap.plan).includes("lead"))return res.status(403).json({error:"Lead inbox is not included in this product plan."});
   const data=await runProduct(ref,action,action==="list"?{offset:b.offset}:{id:b.id,opened:b.opened,status:b.status,notes:b.notes});
   return res.json(action==="list"?{total:data.total,rows:data.rows.map(publicLead)}:{row:publicLead(data.row),...(action==="detail"?{photos:data.photos}: {})});
  }
  if(action==="inviteEmployee")return res.json(await addEmployee(a,u,b,d));
  if(action==="disableEmployee"||action==="resendEmployee"){
   if(u.role!=="owner"||!a.users.includes(b.id)||b.id===u.id)return res.status(403).json({error:"Owner permission required."});
   const target=await d.get(userKey(b.id));if(target?.role!=="employee"||target.accountId!==a.id)return res.status(403).json({error:"Invalid employee."});
   if(action==="disableEmployee"){await patchUser(target.id,{status:"disabled",version:target.version+1,subscriptions:[]},d);return res.json({ok:true})}
   return res.json(await issueInvite(target,{d}));
  }
  if(action==="settings"){const n={email:b.email===true,push:b.push===true,reminders:b.reminders===true};return res.json({user:safeUser(await patchUser(u.id,{notification:n},d))})}
  if(action==="pushKey")return res.json({publicKey:(await pushKeys(d)).publicKey});
  if(action==="subscribePush"){return res.json({user:safeUser(await setSubscription(u,b.subscription,d))})}
  return res.status(400).json({error:"Unknown action."});
 }catch(e){return res.status(400).json({error: /^(Incorrect|Invalid|Invitation|Account|Enter|Email already|Owner permission|Product not|Unsupported|Too many)/.test(e.message)?e.message:"Unable to complete the request. Please retry."})}
}
