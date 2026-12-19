import { randomInt } from "node:crypto";
import { getRedis } from "./redisClient.js";

const DEMO_PIN_PREFIX = "visualizer:demo-pin:";
const DEMO_PIN_INDEX_KEY = "visualizer:demo-pins:index";
const DEMO_TYPES = new Set(["showroom", "lead", "custom", "all"]);
const DURATIONS = new Set([24, 48, 72, 168, 336, 720]);

function pinKey(pin) {
  return DEMO_PIN_PREFIX + String(pin || "").trim();
}

function pinFromKey(key) {
  return String(key || "").replace(DEMO_PIN_PREFIX, "").trim();
}

export function normalizeDemoType(value) {
  return String(value || "").trim().toLowerCase();
}

export function normalizeDurationHours(value) {
  const hours = Number(value);
  return Number.isFinite(hours) ? hours : 0;
}

export function normalizeDemoPin(value) {
  return String(value || "").trim();
}

export function isValidDemoType(value) {
  return DEMO_TYPES.has(normalizeDemoType(value));
}

export function isValidDurationHours(value) {
  return DURATIONS.has(normalizeDurationHours(value));
}

export function createDemoPin() {
  return String(randomInt(100000,1000000));
}

function isExpired(record) {
  return Date.now() >= new Date(record?.expiresAt).getTime();
}

export async function saveDemoPin(record) {
  const redis = getRedis();
  const ttlSeconds = Math.max(60, Math.ceil((new Date(record.expiresAt).getTime() - Date.now()) / 1000));
  await Promise.all([
    redis.set(pinKey(record.pin), record, { ex: ttlSeconds }),
    redis.sadd(DEMO_PIN_INDEX_KEY, record.pin)
  ]);
  return record;
}

export async function allocateDemoPin(record) {
  const redis=getRedis(),ttl=Math.max(1,Math.ceil((Date.parse(record.expiresAt)-Date.now())/1000));
  for(let i=0;i<20;i++){
    const pin=createDemoPin(),candidate={...record,pin};
    if(!await redis.set(pinKey(pin),candidate,{nx:true,ex:ttl}))continue;
    await redis.sadd(DEMO_PIN_INDEX_KEY,pin);
    return candidate;
  }
  throw new Error("Could not allocate a demo PIN. Try again.");
}

export async function getDemoPin(pin) {
  const redis = getRedis();
  const safePin = normalizeDemoPin(pin);
  const record = await redis.get(pinKey(safePin));
  if (!record) return null;
  if (isExpired(record)) {
    await redis.srem(DEMO_PIN_INDEX_KEY, safePin).catch(function() {});
    return null;
  }
  return record;
}

export async function listDemoPins() {
  const redis = getRedis();
  const indexedPins = await redis.smembers(DEMO_PIN_INDEX_KEY).catch(function() { return []; });
  const looseKeys = await redis.keys(DEMO_PIN_PREFIX + "*").catch(function() { return []; });
  const pins = Array.from(new Set([
    ...indexedPins,
    ...looseKeys.map(pinFromKey)
  ]))
    .map(normalizeDemoPin)
    .filter(Boolean);

  const records = await Promise.all(
    pins.map(async function(pin) {
      const record = await getDemoPin(pin);
      return record;
    })
  );
  const liveRecords = records.filter(Boolean);
  const livePins = liveRecords.map(function(record) { return record.pin; }).filter(Boolean);

  if (livePins.length) {
    await redis.sadd(DEMO_PIN_INDEX_KEY, ...livePins).catch(function() {});
  }

  return liveRecords
    .sort(function(a, b) {
      const aStatus = a.status === "active" ? 0 : 1;
      const bStatus = b.status === "active" ? 0 : 1;
      if (aStatus !== bStatus) return aStatus - bStatus;
      return new Date(a.expiresAt).getTime() - new Date(b.expiresAt).getTime();
    });
}

export async function deactivateDemoPin(pin) {
  const safePin = normalizeDemoPin(pin);
  const record = await getDemoPin(safePin);
  if (!record) throw new Error("Demo PIN not found or expired.");
  const updated = {
    ...record,
    status: "inactive",
    deactivatedAt: new Date().toISOString()
  };
  await saveDemoPin(updated);
  return updated;
}

export async function reactivateDemoPin(pin) {
  const safePin = normalizeDemoPin(pin);
  const record = await getDemoPin(safePin);
  if (!record) throw new Error("Demo PIN not found or expired.");
  const updated = {
    ...record,
    status: "active",
    reactivatedAt: new Date().toISOString()
  };
  delete updated.deactivatedAt;
  await saveDemoPin(updated);
  return updated;
}

export async function deleteDemoPin(pin) {
  const redis = getRedis();
  const safePin = normalizeDemoPin(pin);
  if (!safePin) throw new Error("Demo PIN is required.");
  await Promise.all([
    redis.del(pinKey(safePin)),
    redis.srem(DEMO_PIN_INDEX_KEY, safePin)
  ]);
  return { pin: safePin, deleted: true };
}
