import {createHash,createCipheriv,createDecipheriv,randomBytes} from "node:crypto";
const PREFIX="kpm:owner-legal:drive:v1:",CONNECTION=PREFIX+"connection";
const EMAIL="dusty@kpmvisuals.com";
const REDIRECT="https://admin.kpmvisuals.com/api/admin/legal-documents";
const SCOPE="https://www.googleapis.com/auth/drive.file";
const BASE="https://www.googleapis.com/drive/v3/";
const hash=b=>createHash("sha256").update(b).digest("hex");
export const driveConfigured=()=>!!(process.env.KPM_GOOGLE_DRIVE_CLIENT_ID&&process.env.KPM_GOOGLE_DRIVE_CLIENT_SECRET);
const keyParams=()=>({client_id:process.env.KPM_GOOGLE_DRIVE_CLIENT_ID,client_secret:process.env.KPM_GOOGLE_DRIVE_CLIENT_SECRET});
function encrypt(value,key){
 const iv=randomBytes(12),c=createCipheriv("aes-256-gcm",key,iv);c.setAAD(Buffer.from(CONNECTION));
 return {iv:iv.toString("base64"),data:Buffer.concat([c.update(Buffer.from(JSON.stringify(value))),c.final()]).toString("base64"),tag:c.getAuthTag().toString("base64")};
}
function decrypt(record,key){
 const c=createDecipheriv("aes-256-gcm",key,Buffer.from(record.iv,"base64"));c.setAAD(Buffer.from(CONNECTION));c.setAuthTag(Buffer.from(record.tag,"base64"));
 return JSON.parse(Buffer.concat([c.update(Buffer.from(record.data,"base64")),c.final()]).toString());
}
async function request(url,opts={}){
 const r=await fetch(url,{...opts,redirect:"error",signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error("Google Drive request failed ("+r.status+").");
 return r;
}
async function exchange(params){
 if(!driveConfigured())throw Error("Google Drive credentials are not configured.");
 return (await request("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({...keyParams(),...params})})).json();
}
async function api(token,path,opts={}){
 return request(BASE+path,{...opts,headers:{Authorization:"Bearer "+token,...opts.headers}});
}
async function about(token){
 const r=await api(token,"about?fields=user(emailAddress,permissionId)");const j=await r.json();
 if(String(j.user?.emailAddress||"").toLowerCase()!==EMAIL||!j.user?.permissionId)throw Error("Connect the KPM business Google account.");
 return j.user;
}
export async function driveStatus(db,key){
 const record=await db.get(CONNECTION);
 if(!record)return {configured:driveConfigured(),connected:false,email:EMAIL};
 try{const saved=decrypt(record,key);return {configured:driveConfigured(),connected:driveConfigured()&&saved.email===EMAIL,email:EMAIL,rootId:saved.rootId||null,authorized:!!saved.refreshToken};}catch{return {configured:driveConfigured(),connected:false,email:EMAIL,error:true};}
}
export async function driveStart(db,sessionHash){
 if(!driveConfigured())throw Error("Google Drive credentials are not configured.");
 const state=randomBytes(32).toString("base64url"),verifier=randomBytes(48).toString("base64url");
 await db.set(PREFIX+"state:"+hash(state),{sessionHash,verifier},{ex:600,nx:true});
 const params=new URLSearchParams({client_id:process.env.KPM_GOOGLE_DRIVE_CLIENT_ID,redirect_uri:REDIRECT,response_type:"code",scope:SCOPE,access_type:"offline",prompt:"consent",login_hint:EMAIL,state,code_challenge:createHash("sha256").update(verifier).digest("base64url"),code_challenge_method:"S256"});
 return "https://accounts.google.com/o/oauth2/v2/auth?"+params;
}
export async function driveCallback(db,key,query){
 if(!/^[A-Za-z0-9_-]{43}$/.test(String(query.state||""))||typeof query.code!=="string"||query.code.length>4096)throw Error("Invalid authorization.");
 const saved=await db.getdel(PREFIX+"state:"+hash(query.state));
 if(!saved?.sessionHash||!(await db.get("kpm:owner-hub:v1:session:"+saved.sessionHash))?.expiresAt||!saved.verifier)throw Error("Authorization expired.");
 const session=await db.get("kpm:owner-hub:v1:session:"+saved.sessionHash);
 if(!session?.sid||session.expiresAt<=Date.now())throw Error("Authorization expired.");
 const tokens=await exchange({code:query.code,grant_type:"authorization_code",redirect_uri:REDIRECT,code_verifier:saved.verifier});
 if(!tokens.access_token||!tokens.refresh_token||!String(tokens.scope||"").split(/\s+/).includes(SCOPE))throw Error("Google Drive permission or offline access was not granted.");
 const user=await about(tokens.access_token),old=await db.get(CONNECTION);
 let prior=null;if(old){prior=decrypt(old,key);if(prior.permissionId!==user.permissionId)throw Error("Existing Drive account cannot be replaced.");}
 // Reuse existing root when reconnecting, never create a new public share.
 const rootId=prior?.rootId||await folder(tokens.access_token,"KPM Technology LLC","root","kpm-root");
 await db.set(CONNECTION,encrypt({email:EMAIL,permissionId:user.permissionId,refreshToken:tokens.refresh_token,rootId},key));
}
async function folder(token,name,parent,marker){
 const q="trashed = false and mimeType = 'application/vnd.google-apps.folder' and '"+parent+"' in parents and appProperties has { key='kpmMarker' and value='"+marker+"' }";
 const found=await (await api(token,"files?"+new URLSearchParams({q,fields:"files(id),nextPageToken",pageSize:"100"}))).json();
 if(found.files?.[0]?.id)return found.files[0].id;
 const j=await (await api(token,"files?fields=id",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name,mimeType:"application/vnd.google-apps.folder",parents:[parent],appProperties:{kpmMarker:marker}})})).json();
 if(!j.id)throw Error("Folder creation failed.");
 return j.id;
}
export async function driveConnection(db,key){
 const record=await db.get(CONNECTION);
 if(!record)return null;
 // If connection exists but credentials fail, fail closed rather than silently switching to Redis.
 const saved=decrypt(record,key);
 if(saved.email!==EMAIL||!saved.refreshToken||!saved.rootId)throw Error("Google Drive connection is invalid.");
 const tokens=await exchange({refresh_token:saved.refreshToken,grant_type:"refresh_token"});
 if(!tokens.access_token)throw Error("Google Drive authorization expired.");
 return {token:tokens.access_token,rootId:saved.rootId};
}
const groups={cabinet:"Cabinet Customers",floor:"Floor Coating Customers",sales:"Sales Representatives"};
function safeFolder(s){return String(s||"Account").replace(/[\u0000-\u001f/\\]/g,"_").trim().slice(0,100)||"Account";}
export async function driveStore(connection,bytes,filename,identity,account=null){
 const {token,rootId}=connection;
 const parent=account?await folder(token,groups[account.kind],rootId,"kpm-"+account.kind):await folder(token,"Legal Document Templates",rootId,"kpm-templates");
 const scope=account?hash(JSON.stringify([account.kind,account.id,account.createdAt||""])):"templates";
 const dest=account?await folder(token,safeFolder(account.name)+" ("+scope.slice(0,8)+")",parent,"profile-"+scope):parent;
 const marker=hash(identity+":"+hash(bytes)); // Reuse a verified prior upload if a database commit failed.
 const q="trashed = false and '"+dest+"' in parents and appProperties has { key='kpmFile' and value='"+marker+"' }";
 const found=await (await api(token,"files?"+new URLSearchParams({q,fields:"files(id)",pageSize:"5"}))).json();
 let id=found.files?.[0]?.id;
 if(!id){
  const boundary="kpm_"+randomBytes(18).toString("hex");
  const meta=JSON.stringify({name:filename,mimeType:"application/pdf",parents:[dest],appProperties:{kpmFile:marker}});
  const body=Buffer.concat([Buffer.from("--"+boundary+"\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n"+meta+"\r\n--"+boundary+"\r\nContent-Type: application/pdf\r\n\r\n"),bytes,Buffer.from("\r\n--"+boundary+"--\r\n")]);
  const j=await (await request("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"multipart/related; boundary="+boundary},body})).json();
  id=j.id;
 }
 if(!id)throw Error("Google Drive upload failed.");
 const record={version:3,driveId:id,size:bytes.length,sha:hash(bytes),updatedAt:new Date().toISOString()};
 await driveRead(connection,record); // Download and compare SHA-256 before discarding any local file data.
 return record;
}
export async function driveRead(connection,record){
 if(!connection||!record||!/^[-_a-zA-Z0-9]{5,200}$/.test(record.driveId||"")||!Number.isSafeInteger(record.size)||record.size<1||record.size>2*1024*1024)throw Error("Invalid Drive document reference.");
 const response=await api(connection.token,"files/"+encodeURIComponent(record.driveId)+"?alt=media");
 const bytes=Buffer.from(await response.arrayBuffer());
 if(bytes.length!==record.size||hash(bytes)!==record.sha)throw Error("Document integrity check failed.");
 return bytes;
}
