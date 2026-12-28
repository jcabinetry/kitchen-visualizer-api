import {runProduct} from "../_lib/portalRemote.js";
import {requireAdmin} from "../_lib/adminAuth.js";
import {accountDetail,enablePortal,findByEmail,getAccountFor,issueInvite,userKey,db,setAccountStatus,PORTAL_URL} from "../_lib/portalAccounts.js";
export default async function handler(req,res){
 res.setHeader("Cache-Control","no-store");if(req.method!=="POST")return res.status(405).json({error:"Method not allowed"});
 if(req.headers.origin!=="https://admin.kpmvisuals.com"&&req.headers.origin!=="https://showroom.kpmvisuals.com"&&req.headers.origin!=="https://kitchen-visualizer-api.vercel.app")return res.status(403).json({error:"Invalid origin"});
 if(!requireAdmin(req,res))return;
 try{const b=req.body||{},d=db();
  if(b.action==="inquiries"){const x=await runProduct(b.ref,"list",{offset:0});return res.json({total:x.total,rows:x.rows.map(({emailRecipients,...row})=>row)});}
  if(b.action==="detail")return res.json({...await accountDetail(b.ref,d),portalUrl:PORTAL_URL});
  if(b.action==="find")return res.json(await findByEmail(b.email,d)||{account:null});
  if(b.action==="enable")return res.json(await enablePortal(b.ref,{name:b.name,email:b.email,attachId:b.attachId},d));
  const a=await getAccountFor(b.ref,d);if(!a)return res.status(404).json({error:"Portal not enabled."});
  if(b.action==="resend"){const u=await d.get(userKey(a.ownerId));return res.json(await issueInvite(u,{d,kind:u.status==="active"?"reset":"invite"}))}
  if(b.action==="suspend"||b.action==="restore"){await setAccountStatus(a,b.action==="suspend"?"suspended":"active",d);return res.json({ok:true})}
  return res.status(400).json({error:"Unknown action."});
 }catch(e){return res.status(409).json({error:/^(Invalid|A valid|Selected|Link changed|This login|Floor visualizer|Product account)/.test(e.message)?e.message:"Customer portal operation failed. Retry or check account details."})}
}
