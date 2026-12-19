import { setCorsHeaders } from "../_lib/cors.js";
import { getDemoPin, isValidDemoType, normalizeDemoType } from "../_lib/demoPinStore.js";

import { issueDemoAccess, isDemoProductAllowed } from "../_lib/demoAccess.js";
import { getRedis } from "../_lib/redisClient.js";
import { getCustomer, getCustomerUsage } from "../_lib/customerStore.js";

function setNoStore(res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
}

function normalizePin(value) {
  return String(value || "").trim();
}



async function demoStatus(companyKey){
  if(!/^kpm-demo-[0-9a-f]{48}$/.test(companyKey))return null;
  const customer=await getCustomer(companyKey);
  if(!customer||customer.status!=="active"||!customer.demoQuotaMonth||!customer.expiresAt)return null;
  const usage=await getCustomerUsage(companyKey,customer.demoQuotaMonth);
  const limit=Number(customer.monthlyLimit),used=Number(usage.used);
  if(!Number.isFinite(limit)||!Number.isFinite(used)||limit<0||used<0)throw Error("Demo usage unavailable.");
  return {expiresAt:customer.expiresAt,previewLimit:limit,used,remaining:Math.max(0,limit-used)};
}

export default async function handler(req, res) {
  if (setCorsHeaders(req, res)) return;
  setNoStore(res);

  if (req.method !== "POST") {
    return res.status(405).json({ valid: false, error: "Method not allowed" });
  }

  try {
    if(req.body?.action==="status"){
      const companyKey=String(req.body?.companyKey||"");
      if(!/^kpm-demo-[0-9a-f]{48}$/.test(companyKey))return res.status(403).json({valid:false,error:"Demo access unavailable."});
      const status=await demoStatus(companyKey);
      if(!status)return res.status(403).json({valid:false,error:"Demo expired or unavailable."});
      return res.status(200).json({valid:true,...status});
    }
    const pin = normalizePin(req.body?.pin);
    const demoType = normalizeDemoType(req.body?.demoType);

    if (!pin || (demoType==="portal"&&!/^\d{6}$/.test(pin)) || (demoType!=="portal"&&(!isValidDemoType(demoType)||demoType === "all"))) {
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

    if (!isDemoProductAllowed(demoPin) || (demoType!=="portal" && demoPin.demoType !== "all" && demoPin.demoType !== demoType)) {
      return res.status(403).json({ valid: false, error: "This PIN is for a different demo." });
    }

    if (demoPin.status !== "active") {
      return res.status(403).json({ valid: false, error: "This PIN is no longer active." });
    }

    if (Date.now() >= new Date(demoPin.expiresAt).getTime()) {
      return res.status(403).json({ valid: false, error: "This PIN has expired." });
    }

    const companyKey=await issueDemoAccess(demoPin);
    if(demoType==="portal"){
      if(!isValidDemoType(demoPin.demoType))return res.status(403).json({valid:false,error:"Demo edition unavailable."});
      const status=await demoStatus(companyKey);
      if(!status)return res.status(403).json({valid:false,error:"This demo account is unavailable. Contact your KPM representative."});
      return res.status(200).json({valid:true,access:demoPin.demoType,companyKey,...status});
    }
    return res.status(200).json({ valid: true, demoType, access: demoPin.demoType, expiresAt: demoPin.expiresAt, companyKey });
  } catch (error) {
    return res.status(400).json({ valid: false, error: error?.message || "Demo PIN validation failed." });
  }
}
