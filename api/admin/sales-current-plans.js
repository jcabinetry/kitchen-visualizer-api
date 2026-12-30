import { isReservedDemoKey } from "../_lib/demoTemplate.js";
import { createHmac, timingSafeEqual } from "node:crypto";
import { getCustomer } from "../_lib/customerStore.js";

// Purpose-separated credential shared only by the two KPM servers.
// Never accepts rep session tokens or returns customer contact/branding data.
export default async function handler(req,res){
 res.setHeader("Cache-Control","no-store");
 if(req.method!=="POST")return res.status(405).json({error:"Method not allowed"});
 const secret=process.env.KPM_SALES_DEMO_ISSUER_TOKEN||"", supplied=String(req.headers.authorization||"").replace(/^Bearer /,"");
 const expected=createHmac("sha256",secret).update("kpm-sales-current-plans-v1").digest("hex");
 if(!/^[a-f0-9]{64}$/.test(secret)||!/^[a-f0-9]{64}$/.test(supplied)||!timingSafeEqual(Buffer.from(supplied),Buffer.from(expected)))return res.status(401).json({error:"Service authorization required"});
 const keys=req.body?.companyKeys;
 if(!Array.isArray(keys)||keys.length<1||keys.length>50||keys.some(k=>typeof k!=="string"||!/^[a-z0-9_-]{1,80}$/.test(k)||isReservedDemoKey(k)))return res.status(400).json({error:"Invalid account keys"});
 try{
  const rows=await Promise.all([...new Set(keys)].map(async companyKey=>{
   const c=await getCustomer(companyKey);
   return {companyKey,account:c?.companyKey===companyKey?{status:c.status,plan:c.plan,monthlyPrice:c.monthlyPrice,accountType:c.accountType||"customer"}:null};
  }));
  return res.json({rows});
 }catch{return res.status(503).json({error:"Current plans unavailable"})}
}
