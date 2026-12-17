// Quota state is kept exclusively in the app's configured Redis store.
// Never accept a browser-supplied URL, credential, or registered allowance.
import {getRedis} from "./redisClient.js";
import {randomUUID} from "node:crypto";
const defaultLimit=200;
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
export async function getGenerationQuota(body){
  const redis=getRedis(), key=String(body.companyKey||"default-company").toLowerCase().replace(/[^a-z0-9_-]/g,"-").replace(/-+/g,"-").slice(0,80);
  let account=await redis.get("customer:"+key)||await redis.get("visualizer:customer:"+key);
  if(typeof account==="string"){try{account=JSON.parse(account);}catch{account=null;}}
  if(account?.status&&account.status!=="active")return {ok:false,error:"This account has been deactivated."};
  // Keep existing demo and older embed behavior intact; registered customer
  // limits always take precedence over any value supplied by the client.
  const value=Number(account?.monthlyLimit??account?.limit??defaultLimit);
  const limit=Number.isSafeInteger(value)&&value>=0?value:defaultLimit;
  const month=new Date().toISOString().slice(0,7);
  return {ok:true,key,limit,usedKey:`visualizer:${key}:${month}:used`,pendingKey:`visualizer:${key}:${month}:pending`,markerKey:`visualizer:${key}:${month}:limitEmailSent`};
}
export async function reserveGeneration(quota){
  const redis=getRedis(),id=randomUUID(),now=Date.now();
  const [ok,used]=await redis.eval(reserveScript,[quota.usedKey,quota.pendingKey],[now,quota.limit,now+900000,id]);
  return {ok:ok===1,used:Number(used),id,quota};
}
export async function finishGeneration(reservation,success){
  if(!reservation?.ok)return null;
  const redis=getRedis(),q=reservation.quota;
  const used=Number(await redis.eval(finishScript,[q.usedKey,q.pendingKey],[reservation.id,success?"1":"0"]));
  if(success&&used>=q.limit)await redis.set(q.markerKey,"yes").catch(()=>{});
  return used;
}
