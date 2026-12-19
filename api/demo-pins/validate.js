import { setCorsHeaders } from "../_lib/cors.js";
import { getDemoPin, isValidDemoType, normalizeDemoType } from "../_lib/demoPinStore.js";

import { issueDemoAccess, isDemoProductAllowed } from "../_lib/demoAccess.js";
import { getRedis } from "../_lib/redisClient.js";

function setNoStore(res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
}

function normalizePin(value) {
  return String(value || "").trim();
}



export default async function handler(req, res) {
  if (setCorsHeaders(req, res)) return;
  setNoStore(res);

  if (req.method !== "POST") {
    return res.status(405).json({ valid: false, error: "Method not allowed" });
  }

  try {
    const pin = normalizePin(req.body?.pin);
    const demoType = normalizeDemoType(req.body?.demoType);

    if (!pin || !isValidDemoType(demoType) || demoType === "all") {
      return res.status(400).json({ valid: false, error: "Enter a valid demo PIN." });
    }

    // Throttle PIN guess attempts per requester before any lookup.
    const ip=String(req.headers["x-vercel-forwarded-for"]||req.headers["x-forwarded-for"]||req.socket?.remoteAddress||"unknown").split(",")[0].trim().slice(0,128);
    const rateKey="visualizer:demo-pin-attempt:"+ip;
    const attempts=await getRedis().eval("local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],60) end; return n",[rateKey],[]);
    if(Number(attempts)>15)return res.status(429).json({valid:false,error:"Too many attempts. Try again in a minute."});

    const demoPin = await getDemoPin(pin);

    if (!demoPin) {
      return res.status(403).json({ valid: false, error: "PIN not found or expired." });
    }

    if (!isDemoProductAllowed(demoPin) || (demoPin.demoType !== "all" && demoPin.demoType !== demoType)) {
      return res.status(403).json({ valid: false, error: "This PIN is for a different demo." });
    }

    if (demoPin.status !== "active") {
      return res.status(403).json({ valid: false, error: "This PIN is no longer active." });
    }

    if (Date.now() >= new Date(demoPin.expiresAt).getTime()) {
      return res.status(403).json({ valid: false, error: "This PIN has expired." });
    }

    const companyKey=await issueDemoAccess(demoPin);
    return res.status(200).json({ valid: true, demoType, access: demoPin.demoType, expiresAt: demoPin.expiresAt, companyKey });
  } catch (error) {
    return res.status(400).json({ valid: false, error: error?.message || "Demo PIN validation failed." });
  }
}
