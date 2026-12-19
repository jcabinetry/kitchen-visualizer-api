// Quota state is kept exclusively in the app's configured Redis store.
// Never accept a browser-supplied URL, credential, or registered allowance.
import {REP_DEMO_KEY,reserveRepDemo} from "./repDemo.js";
import {getRedis} from "./redisClient.js";
import {randomUUID} from "node:crypto";
import {cleanCompanyKey,getMonthKey,usageKey,limitEmailSentKey,getCustomer} from "./customerStore.js";
const reserveScript=`
local n=tonumber(redis.call('GET',KEYS[1]) or '0')
redis.call('ZREMRANGEBYSCORE',KEYS[2],'-inf',ARGV[1])
if n+redis.call('ZCARD',KEYS[2])>=tonumber(ARGV[2]) then return {0,n} end
redis.call('ZADD',KEYS[2],ARGV[3],ARGV[4])
redis.call('EXPIRE',KEYS[2],960)
return {1,n}
`;
const finishScript=`
local removed=redis.call('ZREM',KEYS[2],ARGV[1])
if removed==1 and ARGV[2]=='1' then return redis.call('INCR',KEYS[1]) end
return tonumber(redis.call('GET',KEYS[1]) or '0')
`;
export async function getGenerationQuota(body, {redis=getRedis(), now=new Date(),proof}={}){
  // Links contain public customer identifiers, never credentials or allowances.
  const key=cleanCompanyKey(body?.companyKey);
  if(!key)return {ok:false,error:"A customer key is required."};
  if(key===REP_DEMO_KEY)return {ok:true,key,proof,limit:0,repDemo:true};
  const isDemo=key.startsWith("kpm-demo-");
  let account=isDemo?await getCustomer(key):await redis.get("customer:"+key)||await redis.get("visualizer:customer:"+key);
  if(typeof account==="string"){try{account=JSON.parse(account);}catch{account=null;}}
  if(!account||typeof account!=="object"||Array.isArray(account))return {ok:false,error:"Customer account not found."};
  if(account.companyKey&&cleanCompanyKey(account.companyKey)!==key)return {ok:false,error:"Customer account not found."};
  // Older registered records may omit status. The admin treats these as active.
  if(account.status&&account.status!=="active")return {ok:false,error:"This account has been deactivated."};
  const rawLimit=account.monthlyLimit??account.limit;
  const limit=typeof rawLimit==="number"||typeof rawLimit==="string"&&rawLimit.trim()!==""?Number(rawLimit):NaN;
  if(!Number.isSafeInteger(limit)||limit<0)return {ok:false,error:"No valid monthly allowance is configured. Contact your administrator."};
  const month=isDemo?account.demoQuotaMonth:getMonthKey(now);
  return {ok:true,key,limit,usedKey:usageKey(key,month),pendingKey:`visualizer:${key}:${month}:pending`,markerKey:limitEmailSentKey(key,month)};
}
export async function reserveGeneration(quota){
  if(quota.repDemo){const r=await reserveRepDemo(quota.proof);quota.limit=r.limit;return {ok:r.allowed,used:r.used,quota,repDemo:true};}
  const redis=getRedis(),id=randomUUID(),now=Date.now();
  const [ok,used]=await redis.eval(reserveScript,[quota.usedKey,quota.pendingKey],[now,quota.limit,now+900000,id]);
  return {ok:ok===1,used:Number(used),id,quota};
}
export async function finishGeneration(reservation,success){
  if(!reservation?.ok)return null;
  if(reservation.repDemo)return reservation.used;
  const redis=getRedis(),q=reservation.quota;
  const used=Number(await redis.eval(finishScript,[q.usedKey,q.pendingKey],[reservation.id,success?"1":"0"]));
  if(success&&used>=q.limit)await redis.set(q.markerKey,"yes").catch(()=>{});
  return used;
}
