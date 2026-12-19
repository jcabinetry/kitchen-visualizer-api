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
