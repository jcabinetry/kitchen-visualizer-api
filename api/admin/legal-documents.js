import {createHash,createCipheriv,createDecipheriv,randomBytes,randomUUID} from "node:crypto";
import {getRedis} from "../_lib/redisClient.js";
import {driveStatus,driveStart,driveCallback,driveConnection,driveStore,driveRead} from "../_lib/legalDrive.js";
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
async function readRecord(db,key,record,doc,connection=null){
 if(!record)throw Error("Document missing.");
 return record.version===3?driveRead(connection||await driveConnection(db,key),record):decrypt(record,doc,key);
}
function available(record,doc,key){
 if(record.version===3)return /^[-_a-zA-Z0-9]{5,200}$/.test(record.driveId||"")&&/^[0-9a-f]{64}$/.test(record.sha||"")&&record.size>0;
 decrypt(record,doc,key);return true;
}
async function moveRecord(db,key,record,doc,connection,filename,identity,account=null){
 if(record.version===3){await driveRead(connection,record);return snapshot(record);}
 const bytes=decrypt(record,doc,key);
 return {...await driveStore(connection,bytes,filename,identity,account),updatedAt:record.updatedAt||new Date().toISOString()};
}
// Signed copies are separate from template slots; account identity includes creation date where available.
const FILE_LIMIT=2*1024*1024, ACCOUNTS="kpm:owner-legal:profiles:v1";
function accountScope(value){
 if(!value||!["cabinet","floor","sales"].includes(value.kind)||typeof value.id!=="string"||!value.id.trim()||value.id.length>200)return null;
 const account={kind:value.kind,id:value.id,createdAt:String(value.createdAt||"").slice(0,80),name:String(value.name||value.id).trim().slice(0,200)};
 const scope=sha(JSON.stringify([account.kind,account.id,account.createdAt]));
 return {account,scope};
}
const profileIndex=scope=>ACCOUNTS+":"+scope+":index";
const profileFile=(scope,id)=>ACCOUNTS+":"+scope+":file:"+id;
function attachmentDoc(scope,id){return {name:"profile:"+scope+":"+id};}
function safeFileName(value){return String(value||"Signed document.pdf").replace(/[^a-zA-Z0-9 ._()-]/g,"_").replace(/\.pdf$/i,"").slice(0,115).trim()+".pdf";}
function attachmentPdf(bytes){
 const raw=bytes.toString("latin1");
 return bytes.length<=FILE_LIMIT&&bytes.length>100&&/^%PDF-\d\.\d/.test(raw)&&/%%EOF\s*$/.test(raw.slice(-2048))&&!/\/S\s*\/(?:JavaScript|Launch|SubmitForm|ImportData)\b|\/JS\s*(?:\(|<|\d+\s+\d+\s+R)|\/Subtype\s*\/(?:RichMedia|FileAttachment)\b|\/Encrypt\s+\d+\s+\d+\s+R/.test(raw);
}
async function profileAction(db,key,body,res){
 const action=body.action;
 if(action==="profileDirectory"){
  const entries=Object.values(await db.hgetall(ACCOUNTS)||{});
  return res.json({accounts:entries.sort((a,b)=>String(a.name).localeCompare(String(b.name)))});
 }
 const selected=accountScope(body.account);
 if(!selected)return res.status(400).json({error:"Select an existing customer or sales representative."});
 // Sales-generated company keys identify a unique onboarding application, never a reusable manual customer key.
 // Older customer reads regenerated createdAt; recover only exact matching product + sales key.
 const scopes=new Map([[selected.scope,selected]]);
 const salesKey=["cabinet","floor"].includes(selected.account.kind)&&/^sales-[a-f0-9]{24}$/.test(selected.account.id);
 if(salesKey){
  const registry=await db.hgetall(ACCOUNTS)||{};
  for(const [registeredScope,value] of Object.entries(registry)){
   const old=accountScope(value);
   if(old&&old.scope===registeredScope&&old.account.kind===selected.account.kind&&old.account.id===selected.account.id)scopes.set(old.scope,old);
  }
 }
 if(action==="profileList"){
  const files=new Map();
  for(const candidate of scopes.values()){
   for(const file of Object.values(await db.hgetall(profileIndex(candidate.scope))||{}))if(file?.id)files.set(file.id,file);
  }
  return res.json({files:[...files.values()].sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))).map(f=>({...f,storage:f.storage||"admin"}))});
 }
 let target=selected;
 if(salesKey&&action==="profileUpload"){
  // Continue attaching to the original profile if it already has documents.
  for(const candidate of scopes.values()){
   if(Object.keys(await db.hgetall(profileIndex(candidate.scope))||{}).length){target=candidate;break;}
  }
 }
 if(salesKey&&["profileDownload","profileMigrate"].includes(action)&&typeof body.id==="string"&&/^[a-f0-9-]{36}$/.test(body.id)){
  for(const candidate of scopes.values()){
   if(await db.hget(profileIndex(candidate.scope),body.id)){target=candidate;break;}
  }
 }
 const {scope}=target,account={...target.account,name:selected.account.name},index=profileIndex(scope);
 if(action==="profileUpload"){
  const encoded=body.data;
  if(typeof encoded!=="string"||encoded.length>Math.ceil(FILE_LIMIT/3)*4||!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))return res.status(400).json({error:"Choose a PDF up to 2 MB."});
  const bytes=Buffer.from(encoded,"base64");
  if(!attachmentPdf(bytes))return res.status(400).json({error:"Choose an unencrypted PDF without active content, up to 2 MB."});
  const id=randomUUID(),filename=safeFileName(body.filename),meta={id,filename,createdAt:new Date().toISOString(),size:bytes.length,sha:sha(bytes)};
  const doc=attachmentDoc(scope,id),connection=await driveConnection(db,key);
  if(connection){
   const record=await driveStore(connection,bytes,filename,doc.name,account);meta.storage="drive";
   const tx=db.multi();tx.set(profileFile(scope,id),record);tx.hset(index,{[id]:meta});tx.hset(ACCOUNTS,{[scope]:account});await tx.exec();
   return res.json({file:meta});
  }
  const iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",key,iv);
  cipher.setAAD(Buffer.from(doc.name));const data=Buffer.concat([cipher.update(bytes),cipher.final()]);
  const record={version:2,size:bytes.length,sha:sha(bytes),iv:iv.toString("base64"),tag:cipher.getAuthTag().toString("base64"),data:data.toString("base64")};
  decrypt(record,doc,key);
  const tx=db.multi();tx.set(profileFile(scope,id),record);tx.hset(index,{[id]:meta});tx.hset(ACCOUNTS,{[scope]:account});await tx.exec();
  const saved=await db.get(profileFile(scope,id));if(sha(decrypt(saved,doc,key))!==record.sha)throw Error("Write verification failed.");
  return res.json({file:meta});
 }
 if(action==="profileMigrate"){
  if(typeof body.id!=="string"||!/^[a-f0-9-]{36}$/.test(body.id))return res.status(400).json({error:"Invalid document."});
  const meta=await db.hget(index,body.id),record=await db.get(profileFile(scope,body.id));
  if(!meta||!record)return res.status(404).json({error:"Document not found for this profile."});
  const connection=await driveConnection(db,key);if(!connection)return res.status(409).json({error:"Connect Google Drive first."});
  const doc=attachmentDoc(scope,body.id);
  const moved=await moveRecord(db,key,record,doc,connection,safeFileName(meta.filename),doc.name,account);
  // Update pointer and metadata atomically only after Google's downloaded bytes have matched.
  const tx=db.multi();tx.set(profileFile(scope,body.id),moved);tx.hset(index,{[body.id]:{...meta,storage:"drive"}});await tx.exec();
  return res.json({stored:true});
 }
 if(action==="profileDownload"){
  if(typeof body.id!=="string"||!/^[a-f0-9-]{36}$/.test(body.id))return res.status(400).json({error:"Invalid document."});
  const meta=await db.hget(index,body.id),record=await db.get(profileFile(scope,body.id));
  if(!meta||!record)return res.status(404).json({error:"Document not found for this profile."});
  const bytes=await readRecord(db,key,record,attachmentDoc(scope,body.id));
  res.setHeader("Content-Type","application/pdf");res.setHeader("Content-Disposition",'attachment; filename="'+safeFileName(meta.filename)+'"');res.setHeader("Content-Length",String(bytes.length));
  return res.status(200).send(bytes);
 }
 return res.status(400).json({error:"Invalid action."});
}
export default async function handler(req,res){
 res.setHeader("Cache-Control","private, no-store, max-age=0");res.setHeader("Pragma","no-cache");res.setHeader("X-Content-Type-Options","nosniff");res.setHeader("X-Robots-Tag","noindex, nofollow");
 if(req.method==="GET"){
  res.setHeader("Referrer-Policy","no-referrer");
  if(!req.query?.state)return res.status(405).json({error:"Method not allowed."});
  let status="error";
  try{const hex=process.env.KPM_LEGAL_DOCS_KEY_V1||"";if(!/^[0-9a-f]{64}$/.test(hex)||req.query.error)throw Error("Authorization cancelled.");await driveCallback(getRedis(),Buffer.from(hex,"hex"),req.query);status="connected";}catch{/* no credentials or error details in redirects */}
  res.setHeader("Location","https://admin.kpmvisuals.com/?drive="+status+"#documents");return res.status(303).end();
 }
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
  if(action==="health"){const connection=await driveConnection(db,key);if(!connection)return res.json({connected:false});const response=await fetch("https://www.googleapis.com/drive/v3/files/"+encodeURIComponent(connection.rootId)+"?fields=id,trashed,mimeType",{headers:{Authorization:"Bearer "+connection.token},redirect:"error",signal:AbortSignal.timeout(12000)});const folder=await response.json().catch(()=>({}));if(!response.ok||folder.trashed||folder.mimeType!=="application/vnd.google-apps.folder")return res.status(409).json({error:"Google Drive root folder is unavailable."});return res.json({connected:true});}
  if(action==="driveStatus")return res.json(await driveStatus(db,key));
  if(action==="driveConnect"){const status=await driveStatus(db,key);if(!status.configured)return res.status(503).json({error:"Google OAuth credentials must be configured first."});return res.json({url:await driveStart(db,sha(token))});}
  if(action==="driveMigrationList"){
   const status=await driveStatus(db,key);if(!status.connected)return res.status(409).json({error:"Connect Google Drive first."});
   const accounts=Object.values(await db.hgetall(ACCOUNTS)||{}),items=[];
   for(const account of accounts){const selected=accountScope(account);if(!selected)continue;for(const file of Object.values(await db.hgetall(profileIndex(selected.scope))||{})){if(file.storage!=="drive")items.push({action:"profileMigrate",account,id:file.id});}}
   for(const doc of docs){const r=await db.get(storage(doc.id));if(r&&(r.version!==3||(r.previous&&r.previous.version!==3)))items.push({action:"templateMigrate",id:doc.id});}
   return res.json({items});
  }
  if(action==="templateMigrate"){
   const doc=docs.find(d=>d.id===body.id);if(!doc)return res.status(404).json({error:"Template not found."});
   const current=await db.get(storage(doc.id));if(!current)return res.status(404).json({error:"Template not uploaded."});
   const connection=await driveConnection(db,key);if(!connection)return res.status(409).json({error:"Connect Google Drive first."});
   const next=await moveRecord(db,key,current,doc,connection,doc.downloadName,"template:"+doc.id);
   if(current.previous)next.previous=await moveRecord(db,key,current.previous,doc,connection,"Previous - "+doc.downloadName,"template:"+doc.id);
   // Do not overwrite a newer concurrent replacement.
   if(JSON.stringify(await db.get(storage(doc.id)))!==JSON.stringify(current))return res.status(409).json({error:"Template changed. Refresh and try again."});
   await db.set(storage(doc.id),next);
   return res.json({stored:true});
  }
  if(["profileDirectory","profileList","profileUpload","profileDownload","profileMigrate"].includes(action))return await profileAction(db,key,body,res);
  if(action==="list"){
   const records=await Promise.all(docs.map(async doc=>{const record=await db.get(storage(doc.id));if(!record)return {id:doc.id,stored:false};try{if(!available(record,doc,key))throw Error("Invalid record");return {id:doc.id,stored:true,updatedAt:record.updatedAt||null,canRestore:!!record.previous,storage:record.version===3?"drive":"admin"}}catch{return {id:doc.id,stored:false,error:true}}}));
   return res.json({documents:records});
  }
  if(action==="upload"||action==="replace"){
   const encoded=body.data;
   if(typeof encoded!=="string"||encoded.length>Math.ceil(MAX_PDF/3)*4||!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))return res.status(400).json({error:"Choose a PDF up to 1 MB."});
   const bytes=Buffer.from(encoded,"base64"), digest=sha(bytes);
   const doc=action==="replace"?docs.find(d=>d.id===body.id):docs.find(d=>d.size===bytes.length&&d.sha===digest);
   if(!doc||!validPdf(bytes))return res.status(400).json({error:"Select a valid, unencrypted PDF template without active content. Choose its document slot when replacing."});
   const current=await db.get(storage(doc.id));
   const connection=await driveConnection(db,key);
   if(current){try{const old=await readRecord(db,key,current,doc,connection);if(sha(old)===digest&&(!connection||current.version===3))return res.json({stored:true,id:doc.id,name:doc.downloadName});}catch(e){if(connection||current.version===3)throw e;}}
   if(connection){
    const record=await driveStore(connection,bytes,doc.downloadName,"template:"+doc.id);
    if(current){record.previous=await moveRecord(db,key,current,doc,connection,"Previous - "+doc.downloadName,"template:"+doc.id);}
    if(JSON.stringify(await db.get(storage(doc.id)))!==JSON.stringify(current))return res.status(409).json({error:"Template changed. Refresh and try again."});
    await db.set(storage(doc.id),record);return res.json({stored:true,id:doc.id,name:doc.downloadName});
   }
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
   await readRecord(db,key,current,doc);await readRecord(db,key,current.previous,doc);
   await db.set(storage(doc.id),{...snapshot(current.previous),previous:snapshot(current)});
   return res.json({stored:true,id:doc.id,name:doc.downloadName});
  }
  if(action!=="download")return res.status(400).json({error:"Invalid action."});
  const doc=docs.find(d=>d.id===body.id);if(!doc)return res.status(404).json({error:"Document not found."});
  const record=await db.get(storage(doc.id));if(!record)return res.status(404).json({error:"Upload a PDF template first."});
  const bytes=await readRecord(db,key,record,doc);
  res.setHeader("Content-Type","application/pdf");res.setHeader("Content-Disposition",'attachment; filename="'+doc.downloadName+'"');res.setHeader("Content-Length",String(bytes.length));return res.status(200).send(bytes);
 }catch{return res.status(503).json({error:"Private document storage is temporarily unavailable."})}
}
