import {createHash,createCipheriv,createDecipheriv,randomBytes} from "node:crypto";
import {getRedis} from "../_lib/redisClient.js";
// Original hashes remain for backward-compatible integrity checks. Owner replacements are encrypted and verified on receipt.
const docs=[{"id":"terms","name":"01_Terms_of_Service.pdf","downloadName":"KPM Terms of Service.pdf","size":32920,"sha":"4ebc2df53ac830a9a965bd1bbeb12f1895254b572b5fa5c9df11df69385eac51"},{"id":"privacy","name":"02_Privacy_and_Photo_Policy.pdf","downloadName":"KPM Privacy and Photo Policy.pdf","size":30337,"sha":"1ca3aabb86af793164827f5269e5816ab1da0b282a601017cf707af9cb277ae1"},{"id":"subscription","name":"03_Subscription_Order_and_Cancellation.pdf","downloadName":"KPM Subscription and Cancellation Agreement.pdf","size":29749,"sha":"2cefc9c9e39ac8400ba38aa8d1fa289ee94779260c43a6af615e038a422eafed"},{"id":"sales","name":"04_Sales_Representative_Agreement.pdf","downloadName":"KPM Sales Representative Agreement.pdf","size":29970,"sha":"2e47a42fb4654bd4330d39bc101c33693e070f21884ce0b205e4ee971abe0993"},{"id":"packet","name":"KPM_Customer_DocuSign_Packet.pdf","downloadName":"KPM Customer Agreement Packet.pdf","size":41014,"sha":"17fec481517507cbd7a420654881686acb29e9e66d64317f40d244133762d28d"}];
const origins=new Set(["https://admin.kpmvisuals.com","https://showroom.kpmvisuals.com","https://kitchen-visualizer-api.vercel.app"]);
const storage=id=>"kpm:owner-legal:v1:"+id;
const sha=b=>createHash("sha256").update(b).digest("hex");
const MAX_PDF=1024*1024;
function validPdf(bytes){
 const raw=bytes.toString("latin1");
 return bytes.length<=MAX_PDF&&bytes.length>100&&/^%PDF-\d\.\d/.test(raw)&&/%%EOF\s*$/.test(raw.slice(-2048))&&(!/\/S\s*\/(?:JavaScript|Launch|SubmitForm|ImportData)\b|\/JS\s*(?:\(|<|\d+\s+\d+\s+R)|\/Subtype\s*\/(?:RichMedia|FileAttachment)\b|\/Encrypt\s+\d+\s+\d+\s+R/.test(raw));
}
function snapshot(record){const {previous,...current}=record;return current;}
function ownerToken(req){
 const match=String(req.headers.authorization||"").match(/^Bearer ([A-Za-z0-9_-]{43})$/);
 if(match)return match[1];
 const cookie=String(req.headers.cookie||"").split(/;\s*/).find(s=>s.startsWith("__Host-kpm_owner="))?.slice("__Host-kpm_owner=".length)||"";
 return /^[A-Za-z0-9_-]{43}$/.test(cookie)?cookie:"";
}
function decrypt(r,doc,key){
 const c=createDecipheriv("aes-256-gcm",key,Buffer.from(r.iv,"base64"));c.setAAD(Buffer.from(doc.name));c.setAuthTag(Buffer.from(r.tag,"base64"));
 const bytes=Buffer.concat([c.update(Buffer.from(r.data,"base64")),c.final()]);
 if(bytes.length!==(r.version===2?r.size:doc.size)||sha(bytes)!==(r.version===2?r.sha:doc.sha))throw Error("Document integrity failure.");
 return bytes;
}
export default async function handler(req,res){
 res.setHeader("Cache-Control","private, no-store, max-age=0");res.setHeader("Pragma","no-cache");res.setHeader("X-Content-Type-Options","nosniff");res.setHeader("X-Robots-Tag","noindex, nofollow");
 if(req.method!=="POST")return res.status(405).json({error:"Method not allowed."});
 if(!origins.has(req.headers.origin)||!String(req.headers["content-type"]||"").startsWith("application/json"))return res.status(403).json({error:"Invalid request origin."});
 try{
  const token=ownerToken(req);if(!token)return res.status(401).json({error:"Owner sign-in required."});
  const db=getRedis(),session=await db.get("kpm:owner-hub:v1:session:"+sha(token));
  if(!session?.sid||!(session.expiresAt>Date.now()))return res.status(401).json({error:"Owner session expired."});
  let body;try{body=typeof req.body==="string"?JSON.parse(req.body):req.body||{}}catch{return res.status(400).json({error:"Invalid request."})}
  const hex=process.env.KPM_LEGAL_DOCS_KEY_V1||"";
  if(!/^[0-9a-f]{64}$/.test(hex))return res.status(503).json({error:"Private document storage is not configured."});
  const key=Buffer.from(hex,"hex"), action=body?.action;
  if(action==="list"){
   const records=await Promise.all(docs.map(async doc=>{const record=await db.get(storage(doc.id));if(!record)return {id:doc.id,stored:false};try{decrypt(record,doc,key);return {id:doc.id,stored:true,updatedAt:record.updatedAt||null,canRestore:!!record.previous}}catch{return {id:doc.id,stored:false,error:true}}}));
   return res.json({documents:records});
  }
  if(action==="upload"||action==="replace"){
   const encoded=body.data;
   if(typeof encoded!=="string"||encoded.length>Math.ceil(MAX_PDF/3)*4||!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))return res.status(400).json({error:"Choose a PDF up to 1 MB."});
   const bytes=Buffer.from(encoded,"base64"), digest=sha(bytes);
   const doc=action==="replace"?docs.find(d=>d.id===body.id):docs.find(d=>d.size===bytes.length&&d.sha===digest);
   if(!doc||!validPdf(bytes))return res.status(400).json({error:"Select a valid, unencrypted PDF template without active content. Choose its document slot when replacing."});
   const current=await db.get(storage(doc.id));
   if(current){try{const old=decrypt(current,doc,key);if(sha(old)===digest)return res.json({stored:true,id:doc.id,name:doc.downloadName});}catch{/* allow repair */}}
   const iv=randomBytes(12),c=createCipheriv("aes-256-gcm",key,iv);c.setAAD(Buffer.from(doc.name));const data=Buffer.concat([c.update(bytes),c.final()]);
   const record={version:2,size:bytes.length,sha:digest,updatedAt:new Date().toISOString(),iv:iv.toString("base64"),tag:c.getAuthTag().toString("base64"),data:data.toString("base64")};
   if(current){try{decrypt(current,doc,key);record.previous=snapshot(current);}catch{/* no verified backup */}}
   decrypt(record,doc,key);await db.set(storage(doc.id),record);
   const saved=await db.get(storage(doc.id));if(sha(decrypt(saved,doc,key))!==digest)throw Error("Write verification failed.");
   return res.json({stored:true,id:doc.id,name:doc.downloadName});
  }
  if(action==="restore"){
   const doc=docs.find(d=>d.id===body.id);if(!doc)return res.status(404).json({error:"Document not found."});
   const current=await db.get(storage(doc.id));if(!current?.previous)return res.status(404).json({error:"No previous version available."});
   decrypt(current,doc,key);decrypt(current.previous,doc,key);
   await db.set(storage(doc.id),{...snapshot(current.previous),previous:snapshot(current)});
   return res.json({stored:true,id:doc.id,name:doc.downloadName});
  }
  if(action!=="download")return res.status(400).json({error:"Invalid action."});
  const doc=docs.find(d=>d.id===body.id);if(!doc)return res.status(404).json({error:"Document not found."});
  const record=await db.get(storage(doc.id));if(!record)return res.status(404).json({error:"Upload a PDF template first."});
  const bytes=decrypt(record,doc,key);
  res.setHeader("Content-Type","application/pdf");res.setHeader("Content-Disposition",'attachment; filename="'+doc.downloadName+'"');res.setHeader("Content-Length",String(bytes.length));return res.status(200).send(bytes);
 }catch{return res.status(503).json({error:"Private document storage is temporarily unavailable."})}
}
