import { timingSafeEqual, createHmac } from "node:crypto";
import { getRedis } from "../_lib/redisClient.js";
import { getCustomerUsage } from "../_lib/customerStore.js";
import { DEMO_PRODUCT } from "../_lib/demoAccess.js";
import { requireAdmin } from "../_lib/adminAuth.js";
import { setCorsHeaders } from "../_lib/cors.js";
import {
  allocateDemoPin,
  deactivateDemoPin,
  deleteDemoPin,
  isValidDurationHours,
  listDemoPins,
  getDemoPin,
  normalizeDemoPin,
  normalizeDurationHours,
  reactivateDemoPin,
  saveDemoPin
} from "../_lib/demoPinStore.js";

function setNoStore(res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
}

function cleanCompanyName(value) {
  return String(value || "").trim().slice(0, 120);
}

export default async function handler(req, res) {
  if (setCorsHeaders(req, res)) return;
  setNoStore(res);
  const configured=process.env.KPM_SALES_DEMO_ISSUER_TOKEN||"", supplied=String(req.headers.authorization||"").replace(/^Bearer /,"");
  const salesIssuer=/^[a-f0-9]{64}$/.test(configured)&&/^[a-f0-9]{64}$/.test(supplied)&&timingSafeEqual(Buffer.from(configured),Buffer.from(supplied));
  // A narrowly scoped sales credential cannot list, modify or delete owner demos.
  if(salesIssuer){
    if(req.method!=="POST")return res.status(403).json({error:"Sales issuance only."});
    if(req.body?.action==="status"){
      const record=await getDemoPin(normalizeDemoPin(req.body.pin));
      const active=!!record&&record.source==="sales"&&record.status==="active";
      if(!active)return res.json({active:false});
      const result={active:true,limit:Number(record.previewLimit??10)};
      // Read engagement only; never issue an access key or start a preview.
      try{
        const secret=process.env.KPM_DEMO_SIGNING_SECRET||process.env.ADMIN_API_TOKEN||process.env.ADMIN_TOKEN;
        if(secret){
          const key="kpm-demo-"+createHmac("sha256",secret).update(JSON.stringify([record.pin,record.createdAt])).digest("hex").slice(0,48);
          const link=await getRedis().get("visualizer:demo-access:"+key);
          if(link&&link.pin===record.pin&&link.createdAt===record.createdAt){
            result.opened=true;const usage=await getCustomerUsage(key,record.createdAt.slice(0,7));
            if(Number.isFinite(Number(usage.used)))result.used=Number(usage.used);
          }else{result.opened=false;result.used=0}
        }
      }catch{}
      return res.json(result);
    }
    if(req.body?.action||Number(req.body?.durationHours)!==24||Number(req.body?.previewLimit??10)!==10)return res.status(400).json({error:"Sales invitations are limited to 24 hours and 10 previews."});
  }else if (!requireAdmin(req, res)) return;

  try {
    if (req.method === "GET") {
      const demoPins = await listDemoPins();
      return res.status(200).json({ demoPins });
    }

    if (req.method === "POST") {
      const durationHours = normalizeDurationHours(req.body?.durationHours);
      const companyName = cleanCompanyName(req.body?.companyName);
      const previewLimit=Number(req.body?.previewLimit??10);
      if(req.body?.productId!==undefined&&req.body.productId!==DEMO_PRODUCT)return res.status(400).json({error:"Select the correct product demo service."});
      if(!Number.isSafeInteger(previewLimit)||previewLimit<1||previewLimit>100)return res.status(400).json({error:"Choose a demo preview limit from 1 to 100."});

      if (!isValidDurationHours(durationHours)) {
        return res.status(400).json({ error: "Choose a valid duration." });
      }

      const createdAt = new Date();
      const expiresAt = new Date(createdAt.getTime() + durationHours * 60 * 60 * 1000);
      const demoPin = await allocateDemoPin({
        demoType: "all",
        productId: DEMO_PRODUCT,
        companyName,
        previewLimit,
        createdAt: createdAt.toISOString(),
        expiresAt: expiresAt.toISOString(),
        status: "active",
        ...(salesIssuer?{source:"sales"}:{})
      });
      return res.status(200).json({ demoPin });
    }

    if (req.method === "PATCH") {
      const pin = normalizeDemoPin(req.body?.pin);
      const action = String(req.body?.action || "deactivate").trim().toLowerCase();

      if (!pin) return res.status(400).json({ error: "Enter a demo PIN." });

      if (action === "deactivate") {
        const demoPin = await deactivateDemoPin(pin);
        return res.status(200).json({ demoPin });
      }

      if (action === "reactivate") {
        const demoPin = await reactivateDemoPin(pin);
        return res.status(200).json({ demoPin });
      }

      return res.status(400).json({ error: "Unsupported demo PIN action." });
    }

    if (req.method === "DELETE") {
      const pin = normalizeDemoPin(req.body?.pin || req.query?.pin);
      if (!pin) return res.status(400).json({ error: "Enter a demo PIN." });

      const result = await deleteDemoPin(pin);
      return res.status(200).json(result);
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (error) {
    return res.status(400).json({ error: error?.message || "Demo PIN request failed." });
  }
}
