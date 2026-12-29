import { isReservedDemoKey } from "./demoTemplate.js";
// Purchased previews are a separate, non-expiring per-product balance.
// Reservations have short lifetimes; charge only successfully delivered renders.
import { getRedis } from "./redisClient.js";

const PRODUCT = "cabinet";
export const packBalanceKey = key => `kpm:${PRODUCT}:${key}:preview-packs:balance`;
export const packUsedKey = (key, month) => `kpm:${PRODUCT}:${key}:preview-packs:${month}:used`;
const packPendingKey = key => `kpm:${PRODUCT}:${key}:preview-packs:pending`;
const packLedgerKey = key => `kpm:${PRODUCT}:${key}:preview-packs:purchases`;
export const packEligible = key => !isReservedDemoKey(key);

export function quotaKeys(key, month, used, legacy, pending) {
  return [used, legacy || `kpm:${PRODUCT}:${key}:${month}:unused-legacy`, pending, packBalanceKey(key), packUsedKey(key, month), packPendingKey(key)];
}
const READ = `
local function count(k)
  local n=tonumber(redis.call('GET',k) or '0')
  if not n or n<0 or n~=math.floor(n) then error('Invalid preview counter') end
  return n
end
local used=count(KEYS[1])+count(KEYS[2])
local purchased=count(KEYS[5])
local balance=count(KEYS[4])
if purchased>used then error('Invalid purchased usage counter') end
`;
export const RESERVE = READ + `
local now=tonumber(ARGV[2])
local limit=tonumber(ARGV[1])
redis.call('ZREMRANGEBYSCORE',KEYS[3],'-inf',now)
redis.call('ZREMRANGEBYSCORE',KEYS[6],'-inf',now)
local included=used-purchased
local pending=KEYS[3]
if included<limit then
  -- Wait for pending subscription previews to finish instead of using a pack early.
  if included+redis.call('ZCARD',pending)>=limit then return {0,used} end
else
  if ARGV[5]~='1' then return {0,used} end
  pending=KEYS[6]
  if balance<=redis.call('ZCARD',pending) then return {0,used} end
end
redis.call('ZADD',pending,ARGV[3],ARGV[4])
redis.call('EXPIRE',pending,3600)
return {1,used}
`;
export const SETTLE = READ + `
local id=ARGV[1]
local isPack=redis.call('ZSCORE',KEYS[6],id)~=false
local pending=isPack and KEYS[6] or KEYS[3]
if redis.call('ZSCORE',pending,id)==false then return {-1,used} end
if ARGV[2]=='1' then
  if isPack then
    if balance<1 then error('Purchased preview balance unavailable') end
    redis.call('DECR',KEYS[4])
    redis.call('INCR',KEYS[5])
  end
  redis.call('INCR',KEYS[1])
  used=used+1
end
redis.call('ZREM',pending,id)
return {1,used}
`;
const CREDIT = `
local old=redis.call('HGET',KEYS[2],ARGV[1])
local balance=tonumber(redis.call('GET',KEYS[1]) or '0')
if not balance or balance<0 or balance~=math.floor(balance) then error('Invalid purchased preview balance') end
if old then
  if tonumber(cjson.decode(old).quantity)~=tonumber(ARGV[2]) then return {-1,balance} end
  return {0,balance}
end
balance=redis.call('INCRBY',KEYS[1],ARGV[2])
redis.call('HSET',KEYS[2],ARGV[1],ARGV[3])
return {1,balance}
`;
export async function addPreviewPack(companyKey, quantity, reference, {redis=getRedis()}={}) {
  if(!packEligible(companyKey))throw Error("Preview packs are only available for customer accounts.");
  if(!Number.isSafeInteger(quantity)||quantity<1||quantity>10000)throw Error("Enter a whole number from 1 to 10,000.");
  if(typeof reference!=="string"||!reference.trim()||reference.trim().length>160)throw Error("Enter a unique payment or invoice reference (up to 160 characters).");
  const ref=reference.trim().toLowerCase();
  const result=await redis.eval(CREDIT,[packBalanceKey(companyKey),packLedgerKey(companyKey)],[ref,quantity,JSON.stringify({quantity,reference:reference.trim(),creditedAt:new Date().toISOString()})]);
  if(!Array.isArray(result)||![-1,0,1].includes(Number(result[0]))||!Number.isSafeInteger(Number(result[1])))throw Error("Preview pack credit could not be confirmed. Retry with the same reference.");
  if(Number(result[0])===-1)throw Error("This payment reference has already been credited with a different quantity.");
  return {credited:Number(result[0])===1,purchasedRemaining:Number(result[1])};
}
export async function readPackUsage(redis, key, month, usedKeys) {
  // Single snapshot prevents showing a mismatched total while a render settles.
  const values=await redis.mget(...usedKeys,packUsedKey(key,month),packBalanceKey(key));
  const nums=values.map(v=>Number(v||0));
  if(nums.some(n=>!Number.isSafeInteger(n)||n<0))throw Error("Invalid preview counters.");
  const used=nums.slice(0,usedKeys.length).reduce((a,b)=>a+b,0);
  const purchasedUsed=nums[usedKeys.length];
  if(purchasedUsed>used)throw Error("Invalid purchased usage.");
  return {used,includedUsed:used-purchasedUsed,purchasedUsed,purchasedRemaining:nums[usedKeys.length+1]};
}
