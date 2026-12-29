import {isLegacyDemoKey} from "./demoTemplate.js";
import { isLegacyDemoKey } from "./demoTemplate.js";
// Quota state is kept exclusively in the app's configured Redis store.
// Never accept a browser-supplied URL, credential, or registered allowance.
import {REP_DEMO_KEY,reserveRepDemo} from "./repDemo.js";
import {getRedis} from "./redisClient.js";
import {randomUUID} from "node:crypto";
import {cleanCompanyKey,getMonthKey,usageKey,limitEmailSentKey,getCustomer} from "./customerStore.js";
import {RESERVE,SETTLE,quotaKeys,packEligible} from "./previewPacks.js";
export async function getGenerationQuota(body, {redis=getRedis(), now=new Date(),proof}={}){
  // Links contain public customer identifiers, never credentials or allowances.
  const key=cleanCompanyKey(body?.companyKey);
  if(!key)return {ok:false,error:"A customer key is required."};
  if(key===REP_DEMO_KEY)return {ok:true,key,proof,limit:0,repDemo:true};
  const isDemo=key.startsWith("kpm-demo-");
  let account=isDemo||isLegacyDemoKey(key)?await getCustomer(key):await redis.get("customer:"+key)||await redis.get("visualizer:customer:"+key);
  if(typeof account==="string"){try{account=JSON.parse(account);}catch{account=null;}}
  if(!account||typeof account!=="object"||Array.isArray(account))return {ok:false,error:"Customer account not found."};
  if(account.companyKey&&cleanCompanyKey(account.companyKey)!==key)return {ok:false,error:"Customer account not found."};
  // Older registered records may omit status. The admin treats these as active.
  if(account.status&&account.status!=="active")return {ok:false,error:"This account has been deactivated."};
  const rawLimit=account.monthlyLimit??account.limit;
  const limit=typeof rawLimit==="number"||typeof rawLimit==="string"&&rawLimit.trim()!==""?Number(rawLimit):NaN;
  if(!Number.isSafeInteger(limit)||limit<0)return {ok:false,error:"No valid monthly allowance is configured. Contact your administrator."};
  const month=isDemo?account.demoQuotaMonth:getMonthKey(now);
  return {ok:true,key,limit,usedKey:usageKey(key,month),pendingKey:`visualizer:${key}:${month}:pending`,markerKey:limitEmailSentKey(key,month),keys:quotaKeys(key,month,usageKey(key,month),null,`visualizer:${key}:${month}:pending`),allowPacks:packEligible(key)};
}
export async function reserveGeneration(quota,{redis=getRedis(),id=randomUUID(),now=Date.now()}={}){
  if(quota.repDemo){const r=await reserveRepDemo(quota.proof);quota.limit=r.limit;return {ok:r.allowed,used:r.used,quota,repDemo:true};}
  const result=await redis.eval(RESERVE,quota.keys,[quota.limit,now,now+900000,id,quota.allowPacks?"1":"0"]);
  if(!Array.isArray(result)||![0,1].includes(Number(result[0]))||!Number.isSafeInteger(Number(result[1]))||Number(result[1])<0)throw new Error("Usage tracking unavailable.");
  return {ok:Number(result[0])===1,used:Number(result[1]),id,quota,redis};
}
export async function finishGeneration(reservation,success){
  if(!reservation?.ok)return null;
  if(reservation.repDemo)return reservation.used;
  const redis=reservation.redis||getRedis(),q=reservation.quota;
  const result=await redis.eval(SETTLE,q.keys,[reservation.id,success?"1":"0"]);
  if(!Array.isArray(result)||![-1,1].includes(Number(result[0]))||!Number.isSafeInteger(Number(result[1]))||Number(result[1])<0)throw new Error("Usage tracking unavailable.");
  if(success&&Number(result[0])!==1)throw new Error("Preview reservation expired. Please retry.");
  const used=Number(result[1]);
  if(success&&used>=q.limit)await redis.set(q.markerKey,"yes").catch(()=>{});
  return used;
}
