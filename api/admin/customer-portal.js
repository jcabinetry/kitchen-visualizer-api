import {createHmac,timingSafeEqual} from "node:crypto";
import {runProduct} from "../_lib/portalRemote.js";
import {requireAdmin} from "../_lib/adminAuth.js";
import {accountDetail,enablePortal,findByEmail,getAccountFor,issueInvite,correctInvitedOwnerEmail,salesPortalHandoff,userKey,db,setAccountStatus,PORTAL_URL} from "../_lib/portalAccounts.js";
export default async function handler(req,res){
 res.setHeader("Cache-Control","no-store");if(req.method!=="POST")return res.status(405).json({error:"Method not allowed"});
 // Purpose-bound server-to-server credential. No Sales rep/browser credentials are accepted here.
 if(req.body?.action==="salesHandoff"){
  const {product,key,ts}=req.body,secret=process.env.KPM_SALES_DEMO_ISSUER_TOKEN||"",supplied=String(req.headers.authorization||"").replace(/^Bearer /,"");
  if(req.headers.origin||!["floor","cabinet"].includes(product)||typeof key!=="string"||!/^[a-z0-9_-]{1,80}$/.test(key)||!Number.isSafeInteger(ts)||Math.abs(Date.now()-ts)>60000||!/^[a-f0-9]{64}$/.test(secret)||!/^[a-f0-9]{64}$/.test(supplied))return res.status(401).json({error:"Service authorization required"});
  const expected=createHmac("sha256",secret).update(JSON.stringify(["kpm-sales-portal-handoff-v1",product,key,ts])).digest("hex");
  if(!timingSafeEqual(Buffer.from(supplied),Buffer.from(expected)))return res.status(401).json({error:"Service authorization required"});
  try{return res.json(await salesPortalHandoff(product,key));}catch{return res.status(503).json({error:"Customer portal status unavailable."})}
 }
 if(req.headers.origin!=="https://admin.kpmvisuals.com"&&req.headers.origin!=="https://showroom.kpmvisuals.com"&&req.headers.origin!=="https://kitchen-visualizer-api.vercel.app")return res.status(403).json({error:"Invalid origin"});
 if(!requireAdmin(req,res))return;
 try{const b=req.body||{},d=db();
  if(b.action==="inquiries"){const x=await runProduct(b.ref,"list",{offset:0});return res.json({total:x.total,rows:x.rows.map(({emailRecipients,...row})=>row)});}
  if(b.action==="detail")return res.json({...await accountDetail(b.ref,d),portalUrl:PORTAL_URL});
  if(b.action==="find")return res.json(await findByEmail(b.email,d)||{account:null});
  if(b.action==="enable")return res.json(await enablePortal(b.ref,{name:b.name,email:b.email,attachId:b.attachId},d));
  const a=await getAccountFor(b.ref,d);if(!a)return res.status(404).json({error:"Portal not enabled."});
  if(b.action==="resend"){if(a.status!=="active")return res.status(409).json({error:"Restore portal access before sending an invitation."});const u=await d.get(userKey(a.ownerId));if(!u)return res.status(409).json({error:"Customer portal owner not found."});if(b.expectedEmail&&u.email!==String(b.expectedEmail).trim().toLowerCase())return res.status(409).json({error:"The login email changed. Refresh and verify the new recipient."});return res.json({...(await issueInvite(u,{d,kind:u.status==="active"?"reset":"invite"})),email:u.email,kind:u.status==="active"?"reset":"invite"})}
  if(b.action==="correctInvitationEmail")return res.json(await correctInvitedOwnerEmail(a,b.expectedEmail,b.email,d));
  if(b.action==="suspend"||b.action==="restore"){await setAccountStatus(a,b.action==="suspend"?"suspended":"active",d);return res.json({ok:true})}
  return res.status(400).json({error:"Unknown action."});
 }catch(e){return res.status(409).json({error:/^(Invalid|A valid|Selected|Link changed|This login|Floor visualizer|Product account|Enter a different|Only an active|Invitation already|Invitation status|Invitation address|Email saved)/.test(e.message)?e.message:"Customer portal operation failed. Retry or check account details."})}
}
