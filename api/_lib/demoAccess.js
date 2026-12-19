import { createHmac } from "node:crypto";
import { getRedis } from "./redisClient.js";
import { getDemoPin } from "./demoPinStore.js";

export const DEMO_ACCESS_PREFIX="kpm-demo-";
export const DEFAULT_DEMO_PREVIEW_LIMIT=10;
export const DEMO_PRODUCT="cabinet";
// Legacy PINs retain their original behavior. New PINs are explicitly product-scoped.
export function isDemoProductAllowed(record){return !!record&&(record.productId===undefined||record.productId===DEMO_PRODUCT);}
const storageKey=key=>"visualizer:demo-access:"+key;
function secret(){
  const value=process.env.KPM_DEMO_SIGNING_SECRET||process.env.ADMIN_API_TOKEN||process.env.ADMIN_TOKEN;
  if(!value)throw new Error("Demo access is not configured.");
  return value;
}
function expiry(record){return Date.parse(record?.expiresAt);}
function allowed(record,now){
  return isDemoProductAllowed(record)&&record?.status==="active"&&Number.isFinite(expiry(record))&&expiry(record)>now&&typeof record.createdAt==="string"&&Number.isFinite(Date.parse(record.createdAt));
}
function limitOf(record){
  const value=record?.previewLimit??DEFAULT_DEMO_PREVIEW_LIMIT;
  return Number.isSafeInteger(value)&&value>=1&&value<=100?value:null;
}
// One opaque key per PIN issuance, shared across both editions, never the PIN itself.
export async function issueDemoAccess(record,{redis=getRedis(),now=Date.now(),signingSecret=secret()}={}){
  if(!allowed(record,now)||!limitOf(record))throw new Error("Demo unavailable.");
  const digest=createHmac("sha256",signingSecret).update(JSON.stringify([record.pin,record.createdAt])).digest("hex").slice(0,48);
  const key=DEMO_ACCESS_PREFIX+digest;
  await redis.set(storageKey(key),{pin:record.pin,createdAt:record.createdAt},{ex:Math.max(1,Math.ceil((expiry(record)-now)/1000))});
  return key;
}
export async function resolveDemoAccess(key,{redis=getRedis(),now=Date.now(),findPin=getDemoPin}={}){
  if(!/^kpm-demo-[0-9a-f]{48}$/.test(key))return null;
  let mapping=await redis.get(storageKey(key));
  if(typeof mapping==="string"){try{mapping=JSON.parse(mapping);}catch{return null;}}
  if(!mapping||typeof mapping.pin!=="string")return null;
  const record=await findPin(mapping.pin);
  if(!allowed(record,now)||record.createdAt!==mapping.createdAt)return null;
  const limit=limitOf(record);
  if(!limit)return null;
  return {companyKey:key,monthlyLimit:limit,demoQuotaMonth:new Date(record.createdAt).toISOString().slice(0,7),expiresAt:record.expiresAt};
}
