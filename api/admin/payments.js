import {createHash} from "node:crypto";
import {getRedis} from "../_lib/redisClient.js";
const ORIGINS=new Set(["https://showroom.kpmvisuals.com","https://kitchen-visualizer-api.vercel.app","https://admin.kpmvisuals.com"]);
function token(req){
 const bearer=String(req.headers.authorization||"").match(/^Bearer ([A-Za-z0-9_-]{43})$/);
 if(bearer)return bearer[1];
 const cookie=String(req.headers.cookie||"").split(/;\s*/).find(s=>s.startsWith("__Host-kpm_owner="))?.slice("__Host-kpm_owner=".length)||"";
 return /^[A-Za-z0-9_-]{43}$/.test(cookie)?cookie:"";
}
const id=x=>typeof x==="string"?x:x?.id||null;
const amount=x=>Number.isSafeInteger(x)?x:0;
const txt=x=>typeof x==="string"?x.slice(0,250):"";
async function list(key,path,params={}){
 const data=[];let after=null;
 for(let page=0;page<5;page++){
  const q=new URLSearchParams({limit:"100",...params});if(after)q.set("starting_after",after);
  const r=await fetch("https://api.stripe.com/v1/"+path+"?"+q,{method:"GET",headers:{Authorization:"Bearer "+key},redirect:"error",signal:AbortSignal.timeout(7000)});
  if(!r.ok){const e=new Error("Stripe request failed");e.stripeStatus=r.status;throw e;}
  const j=await r.json();if(!Array.isArray(j.data))throw Error("Unexpected response");
  data.push(...j.data);if(!j.has_more)return {data,partial:false};
  after=j.data.at(-1)?.id;if(!after)throw Error("Invalid pagination");
 }
 return {data,partial:true};
}
function totals(rows,value){
 const result=new Map();
 for(const row of rows){if(!/^[a-z]{3}$/.test(row.currency||""))continue;result.set(row.currency,(result.get(row.currency)||0)+value(row));}
 return [...result].map(([currency,minor])=>({currency,minor}));
}
export default async function handler(req,res){
 res.setHeader("Cache-Control","private, no-store, max-age=0");res.setHeader("Pragma","no-cache");res.setHeader("X-Content-Type-Options","nosniff");
 if(req.method!=="POST")return res.status(405).json({error:"Method not allowed."});
 if(!ORIGINS.has(req.headers.origin)||!String(req.headers["content-type"]||"").startsWith("application/json"))return res.status(403).json({error:"Invalid request origin."});
 try{
  const t=token(req);if(!t)return res.status(401).json({error:"Owner sign-in required."});
  const record=await getRedis().get("kpm:owner-hub:v1:session:"+createHash("sha256").update(t).digest("hex"));
  if(!record?.sid||!(record.expiresAt>Date.now()))return res.status(401).json({error:"Owner session expired."});
  let body;try{body=typeof req.body==="string"?JSON.parse(req.body):req.body||{};}catch{return res.status(400).json({error:"Invalid request."});}
  const month=body?.month||new Date().toISOString().slice(0,7);
  if(typeof month!=="string"||!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month))return res.status(400).json({error:"Select a valid month."});
  const key=(process.env.KPM_STRIPE_READ_KEY||"").trim();
  if(!key)return res.status(200).json({configured:false});
  if(!/^rk_(live|test)_[A-Za-z0-9]+$/.test(key))return res.status(200).json({configured:false,invalidKey:true});
  const mode=key.startsWith("rk_live_")?"live":"test";
  const [year,m]=month.split("-").map(Number);
  const [charges,invoices,subscriptions,customers]=await Promise.all([
   list(key,"charges",{"created[gte]":String(Date.UTC(year,m-1,1)/1000),"created[lt]":String(Date.UTC(year,m,1)/1000)}),
   list(key,"invoices"),list(key,"subscriptions",{status:"all"}),list(key,"customers")
  ]);
  const captured=charges.data.filter(x=>x.status==="succeeded"&&x.paid&&x.captured);
  const open=invoices.data.filter(x=>x.status==="open");
  const subs=subscriptions.data;
  return res.status(200).json({configured:true,mode,month,asOf:new Date().toISOString(),
   partial:Object.entries({charges,invoices,subscriptions,customers}).filter(([,v])=>v.partial).map(([k])=>k),
   summary:{gross:totals(captured,x=>amount(x.amount_captured??x.amount)),refunds:totals(captured,x=>amount(x.amount_refunded)),unpaid:totals(open,x=>amount(x.amount_remaining)),active:subs.filter(x=>x.status==="active").length,pastDue:subs.filter(x=>["past_due","unpaid"].includes(x.status)).length},
   payments:charges.data.map(x=>({id:id(x),customer:id(x.customer),email:txt(x.billing_details?.email||x.receipt_email),name:txt(x.billing_details?.name),amount:amount(x.amount),captured:amount(x.amount_captured),refunded:amount(x.amount_refunded),currency:txt(x.currency),status:txt(x.status),date:x.created,capturedFlag:!!x.captured})),
   invoices:invoices.data.map(x=>({id:id(x),customer:id(x.customer),email:txt(x.customer_email),name:txt(x.customer_name),number:txt(x.number),currency:txt(x.currency),due:amount(x.amount_due),remaining:amount(x.amount_remaining),status:txt(x.status),date:x.created})),
   subscriptions:subs.map(x=>({id:id(x),customer:id(x.customer),status:txt(x.status),cancelAtPeriodEnd:!!x.cancel_at_period_end,periodEnd:x.current_period_end||Math.min(...(x.items?.data||[]).map(i=>i.current_period_end).filter(Number.isFinite))||null,plans:(x.items?.data||[]).slice(0,20).map(i=>({description:txt(i.price?.nickname||i.plan?.nickname||id(i.price)||"Plan"),amount:i.price?.unit_amount??i.plan?.amount??null,currency:txt(i.price?.currency||i.plan?.currency),interval:txt(i.price?.recurring?.interval||i.plan?.interval),intervalCount:i.price?.recurring?.interval_count||i.plan?.interval_count||1,quantity:i.quantity}))})),
   customers:customers.data.map(x=>({id:id(x),name:txt(x.name),email:txt(x.email)}))
  });
 }catch(e){return res.status(e.stripeStatus===401||e.stripeStatus===403?502:503).json({error:e.stripeStatus===401||e.stripeStatus===403?"Stripe rejected the restricted key or its read permissions. Check the key configuration.":"Payments are temporarily unavailable. Try refreshing."});}
}
