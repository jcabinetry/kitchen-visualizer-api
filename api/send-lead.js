import {restrictedEdition} from "./_lib/kpmPlans.js";
import {Resend} from "resend";
import {getCustomer} from "./_lib/customerStore.js";
import {captureInquiry,patchInquiry,escapeHtml,validEmail} from "./_lib/portalProduct.js";
const PRODUCT="Cabinet Visualizer";
const PORTAL="https://admin.kpmvisuals.com/customer-portal.html";
const labels={upperColor:"Upper color",islandColor:"Base/island color",doorStyle:"Door style",hardware:"Hardware",countertop:"Countertop",backsplash:"Backsplash",flooring:"Flooring",supplier:"Supplier",collection:"Collection",coatingSystem:"Coating system",systemType:"System",color:"Color",flakeColor:"Flake color",flakeBlend:"Flake blend",baseCoat:"Base coat",primaryPigment:"Primary pigment",secondaryPigment:"Secondary pigment",accentPigment:"Accent pigment",pattern:"Pattern",movement:"Movement",finish:"Finish",texture:"Texture",stemWalls:"Stem walls",concreteSteps:"Concrete steps"};
export default async function handler(req,res){
 res.setHeader("Access-Control-Allow-Origin","*");res.setHeader("Access-Control-Allow-Methods","POST, OPTIONS");res.setHeader("Access-Control-Allow-Headers","Content-Type");res.setHeader("Cache-Control","no-store");
 if(req.method==="OPTIONS")return res.status(200).end();
 if(req.method!=="POST")return res.status(405).json({error:"Method not allowed"});
 const p=req.body||{},key=typeof p.companyKey==="string"?p.companyKey.trim():"";
 if(!/^[a-z0-9_-]{1,80}$/.test(key))return res.status(400).json({error:"Invalid company account."});
 try{
  const c=await getCustomer(key);if(!c)return res.status(404).json({error:"Company not found."});if(c.status&&c.status!=="active")return res.status(403).json({error:"Account inactive."});if(restrictedEdition(c,"lead"))return res.status(403).json({error:"Lead Generation is not included in your package."});
  let captured;try{captured=await captureInquiry(c,p,String(req.headers["x-vercel-forwarded-for"]||req.headers["x-forwarded-for"]||"unknown").split(",")[0])}catch(e){if(/^(Enter|Too many)/.test(e.message))return res.status(e.message.startsWith("Too many")?429:400).json({error:e.message});throw e;}
  if(captured.demo)return res.json({success:true,demo:true});
  const row=captured.row;if(!row)return res.status(503).json({error:"Could not confirm your request. Please retry."});
  if(captured.duplicate)return res.json({success:true,id:row.id,notification:row.emailStatus,duplicate:true});
  const emails=[...new Set([c.contact?.email||c.email||c.contactEmail||c.branding?.email||c.branding?.contactEmail,process.env.LEAD_COPY_EMAIL||"cabinetvisualizer@gmail.com"].filter(validEmail).map(x=>x.toLowerCase()))];
  const part=(label,value)=>"<p><strong>"+escapeHtml(label)+":</strong> "+escapeHtml(value||"—")+"</p>";
  const html="<div style='font-family:Arial,sans-serif;line-height:1.5'><h2>New "+escapeHtml(PRODUCT)+" estimate request</h2>"+part("Company",c.companyName)+part("Name",row.name)+part("Phone",row.phone)+part("Email",row.email)+part("ZIP",row.zip)+part("Project notes",row.notes)+Object.entries(row.design).map(([k,v])=>part(labels[k]||k,v)).join("")+"<p><a href='"+PORTAL+"'>Open your KPM Customer Portal</a></p></div>";
  let results=[];try{const resend=new Resend(process.env.RESEND_API_KEY);results=await Promise.all(emails.map(async email=>{try{const r=await resend.emails.send({from:PRODUCT+" <leads@cabinetvisualizer.com>",to:[email],subject:"New estimate request | "+String(c.companyName||"").replace(/[\r\n]/g," ").slice(0,100),html});return {email,status:r.error?"failed":"accepted",id:r.data?.id||null}}catch{return {email,status:"failed"}}}));}catch{}
  const status=results.length&&results.every(x=>x.status==="accepted")?"accepted":results.some(x=>x.status==="accepted")?"partial":"failed";
  // A persisted inquiry is successful even if the email provider is unavailable.
  try{await patchInquiry(c,row.id,{emailStatus:status,emailRecipients:results})}catch{}
  return res.json({success:true,id:row.id,notification:status});
 }catch{return res.status(503).json({error:"The request could not be saved. Please try again."})}
}

