import { isReservedDemoKey } from "./demoTemplate.js";
import {createHash, randomUUID} from "node:crypto";
import {getRedis} from "./redisClient.js";
import {getCustomer,getCustomerUsage} from "./customerStore.js";
export const PRODUCT="cabinet";
export const hash=v=>createHash("sha256").update(String(v)).digest("hex");
const clean=(v,n=200)=>typeof v==="string"?v.trim().slice(0,n):"";
export const validEmail=v=>typeof v==="string"&&v.length<=254&&/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(v);
export const isCustomerKey=k=>typeof k==="string"&&/^[a-z0-9_-]{1,80}$/.test(k)&&!isReservedDemoKey(k);
const fields=["upperColor","islandColor","doorStyle","hardware","countertop","backsplash","flooring","supplier","collection","coatingSystem","systemType","color","flakeColor","flakeBlend","baseCoat","primaryPigment","secondaryPigment","accentPigment","pattern","movement","finish","texture","stemWalls","concreteSteps"];
export function normalizeInquiry(p){
 const name=clean(p.customerName,120),email=clean(p.customerEmail,254),phone=clean(p.customerPhone,40),notes=clean(p.notes,2000),zip=clean(p.customerZip,20);
 if(!name||(!validEmail(email)&&phone.replace(/\D/g,"").length<7))throw Error("Enter your name and a valid email or phone number.");
 if(email&&!validEmail(email))throw Error("Enter a valid email address.");
 return {name,email,phone,notes,zip,design:Object.fromEntries(fields.map(k=>[k,clean(p[k],300)]).filter(([,v])=>v))};
}
export function identity(c){return {product:PRODUCT,key:c.companyKey,createdAt:String(c.createdAt||"")};}
const base=c=>"kpm:customer-inquiries:v1:"+PRODUCT+":"+c.companyKey+":"+hash(c.createdAt||"").slice(0,24)+":";
const index=c=>base(c)+"index", item=(c,id)=>base(c)+"lead:"+id, photoKey=(c,id)=>base(c)+"photos:"+id,unreadKey=c=>base(c)+"unread",newKey=c=>base(c)+"new";
const photo=v=>{if(typeof v!=="string"||v.length>180000||!/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(v))return null;const b=Buffer.from(v.split(",")[1],"base64");return b.length>4&&b[0]===255&&b[1]===216&&b[b.length-2]===255&&b[b.length-1]===217?v:null};
export const escapeHtml=s=>String(s??"").replace(/[&<>"']/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[x]));
export async function limited(db,k,max,seconds){
 const n=Number(await db.eval("local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]) end; return n",[k],[seconds]));return n<=max;
}
export async function captureInquiry(company,p,ip,{db=getRedis(),now=Date.now()}={}){
 const lead=normalizeInquiry(p);
 if(!isCustomerKey(company.companyKey))return {demo:true,lead};
 const key=base(company);
 if(!await limited(db,key+"rate:"+hash(ip||"unknown"),12,600)||!await limited(db,key+"rate:all",100,600))throw Error("Too many requests. Please try again in a few minutes.");
 const id=randomUUID(), createdAt=new Date(now).toISOString(), photos=p.sharePhotos===true?{before:photo(p.beforeImage),after:photo(p.previewImage)}:null, hasPhotos=!!(photos?.before||photos?.after), row={id,product:PRODUCT,companyKey:company.companyKey,createdAt,...lead,status:"new",openedAt:null,contactedAt:null,internalNotes:"",emailStatus:"pending",emailRecipients:[],revision:1,hasPhotos,photosExpiresAt:hasPhotos?new Date(now+30*86400000).toISOString():null};
 const dedupe=key+"dedupe:"+hash(JSON.stringify(lead));
 const result=await db.eval("local old=redis.call('GET',KEYS[1]); if old then return old end; redis.call('SET',KEYS[2],ARGV[1]); redis.call('ZADD',KEYS[3],ARGV[2],ARGV[3]); redis.call('SADD',KEYS[5],ARGV[3]); redis.call('SADD',KEYS[6],ARGV[3]); if ARGV[4]~='' then redis.call('SET',KEYS[4],ARGV[4],'EX',2592000) end; redis.call('SET',KEYS[1],ARGV[3],'EX',600); return ARGV[3]",[dedupe,item(company,id),index(company),photoKey(company,id),unreadKey(company),newKey(company)],[JSON.stringify(row),now,id,hasPhotos?JSON.stringify(photos):""]);
 return {row:result===id?row:await db.get(item(company,result)),duplicate:result!==id};
}
export async function patchInquiry(company,id,changes,{db=getRedis()}={}){
 if(typeof id!=="string"||!/^[a-f0-9-]{36}$/.test(id))throw Error("Invalid inquiry.");
 const result=await db.eval("local raw=redis.call('GET',KEYS[1]); if not raw then return nil end; local row=cjson.decode(raw); local changes=cjson.decode(ARGV[1]); for k,v in pairs(changes) do row[k]=v end; if changes.openedAt then redis.call('SREM',KEYS[2],row.id) end; if changes.status then if changes.status=='new' then redis.call('SADD',KEYS[3],row.id) else redis.call('SREM',KEYS[2],row.id); redis.call('SREM',KEYS[3],row.id) end end; row.revision=(row.revision or 0)+1; local out=cjson.encode(row); redis.call('SET',KEYS[1],out); return out",[item(company,id),unreadKey(company),newKey(company)],[JSON.stringify(changes)]);
 return typeof result==="string"?JSON.parse(result):result;
}
export async function readInquiries(company,{db=getRedis(),offset=0,limit=75}={}){
 const ids=await db.zrange(index(company),offset,offset+limit-1,{rev:true});
 return ids.length?(await db.mget(...ids.map(i=>item(company,i)))).filter(Boolean):[];
}
// Expose only the customer's public logo and palette when the authenticated portal requests them.
export function portalBranding(c){
 const b=c.branding||{},origin=PRODUCT==="floor"?"https://floor-coating-visualizer.vercel.app":"https://showroom.kpmvisuals.com";
 const color=(...values)=>{for(const v of values){if(typeof v!=="string")continue;const h=v.trim();if(/^#[0-9a-f]{6}$/i.test(h))return h.toLowerCase();if(/^#[0-9a-f]{3}$/i.test(h))return "#"+h.slice(1).split("").map(x=>x+x).join("").toLowerCase()}return ""};
 const val=String(c.logoUrl||b.logoUrl||"").trim();let logoUrl="";
 if(val.length<=1000000&&/^data:image\/(?:png|jpe?g|webp|gif|avif);base64,[a-z0-9+/]+={0,2}$/i.test(val))logoUrl=val;
 else if(val&&val.length<=2048&&!/^data:/i.test(val)){try{const url=new URL(val,origin);if(url.protocol==="https:"&&!url.username&&!url.password)logoUrl=url.href}catch{}}
 return {logoUrl,primaryColor:color(c.primaryColor,b.primaryColor),secondaryColor:color(c.secondaryColor,b.secondaryColor),accentColor:color(c.accentColor,b.accentColor),backgroundColor:color(c.backgroundColor,b.backgroundColor),cardColor:color(c.cardColor,b.cardColor)};
}
export async function productAction(ref,action,body={}){
 if(ref.product!==PRODUCT||!isCustomerKey(ref.key))throw Error("Invalid product account.");
 const c=await getCustomer(ref.key);
 if(!c||c.status!=="active"||String(c.createdAt||"")!==String(ref.createdAt||""))throw Error("Product account inactive or changed.");
 if(action==="snapshot"){
  const usage=await getCustomerUsage(c.companyKey);
  return {ref:identity(c),name:c.companyName,...(body.includeBranding===true?{branding:portalBranding(c)}:{}),plan:c.plan,accountType:c.accountType||"customer",packageVersion:c.packageVersion||"",price:c.monthlyPrice,limit:c.monthlyLimit,usage,renewalDate:c.billing?.renewalDate||"",billingStatus:c.billing?.status||"",email:c.contact?.email||c.email||"",website:c.public?.websiteUrl||c.websiteUrl||"",leadCount:Number(await getRedis().zcard(index(c))),unreadCount:Number(await getRedis().scard(unreadKey(c))),newCount:Number(await getRedis().scard(newKey(c)))};
 }
 if(action==="list")return {rows:await readInquiries(c,{offset:Math.max(0,Math.min(100000,Number(body.offset)||0)),limit:75}),total:Number(await getRedis().zcard(index(c)))};
 if(action==="detail"){
  if(typeof body.id!=="string"||!/^[a-f0-9-]{36}$/.test(body.id))throw Error("Invalid inquiry.");
  const d=getRedis(),row=await d.get(item(c,body.id));if(!row)throw Error("Inquiry not found.");
  return {row,photos:await d.get(photoKey(c,body.id))||null};
 }
 if(action==="update"){
  const changes={};const now=new Date().toISOString();
  if(body.opened===true)changes.openedAt=now;
  if(body.status!==undefined){if(!["new","contacted","quoted","won","lost"].includes(body.status))throw Error("Invalid status.");changes.status=body.status;if(body.status!=="new")changes.contactedAt=now;}
  if(body.notes!==undefined)changes.internalNotes=clean(body.notes,3000);
  if(!Object.keys(changes).length)throw Error("No changes.");
  const row=await patchInquiry(c,body.id,changes);if(!row)throw Error("Inquiry not found.");return {row};
 }
 throw Error("Unknown product operation.");
}

