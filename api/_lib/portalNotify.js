import {hash,escapeHtml} from "./portalProduct.js";
import {db as getDb,accountIndex,accountKey,userKey,sendEmail,PORTAL_URL,patchUser} from "./portalAccounts.js";
import {runProduct} from "./portalRemote.js";
const PREFIX="kpm:customer-portal:v1:",KEY=PREFIX+"vapid";
async function library(){return (await import("web-push")).default}
export async function pushKeys(d=getDb()){
 let keys=await d.get(KEY);if(keys)return keys;
 keys=(await library()).generateVAPIDKeys();await d.set(KEY,keys,{nx:true});return await d.get(KEY);
}
export function validateSubscription(s){
 if(!s||typeof s.endpoint!=="string"||s.endpoint.length>2048)return false;
 try{const u=new URL(s.endpoint),h=u.hostname;const allowed=h==="fcm.googleapis.com"||h==="updates.push.services.mozilla.com"||h.endsWith(".push.services.mozilla.com")||h==="web.push.apple.com"||h.endsWith(".push.apple.com")||h.endsWith(".notify.windows.com");return u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&allowed&&/^[A-Za-z0-9_-]{86,90}$/.test(s.keys?.p256dh||"")&&/^[A-Za-z0-9_-]{20,30}$/.test(s.keys?.auth||"")}catch{return false;}
}
export async function setSubscription(user,s,d=getDb()){
 if(!validateSubscription(s))throw Error("Unsupported push subscription.");
 const subscriptions=[...(user.subscriptions||[]).filter(x=>x.endpoint!==s.endpoint),{endpoint:s.endpoint,keys:{p256dh:s.keys.p256dh,auth:s.keys.auth}}].slice(-5);
 return patchUser(user.id,{subscriptions,notification:{...user.notification,push:true}},d);
}
async function push(u,title,body,d){
 const keys=await pushKeys(d),webpush=await library();let accepted=0;
 for(const s of u.subscriptions||[]){
  if(!validateSubscription(s))continue;
  try{await webpush.sendNotification(s,JSON.stringify({title,body,url:"/customer-portal.html#inbox"}),{vapidDetails:{subject:"mailto:support@kpmvisuals.com",publicKey:keys.publicKey,privateKey:keys.privateKey},TTL:900,timeout:5000});accepted++}
  catch(e){if([404,410].includes(e.statusCode)){const fresh=await d.get(userKey(u.id));if(fresh)await patchUser(u.id,{subscriptions:(fresh.subscriptions||[]).filter(x=>x.endpoint!==s.endpoint)},d)}}
 }
 return accepted>0;
}
export function dueStages(row,now,start){
 const created=Date.parse(row.createdAt);if(!Number.isFinite(created)||created<start||now-created>7*86400000)return [];
 const stages=["new"];if(row.status!=="new")return stages;
 const mins=(now-created)/60000;
 if(!row.openedAt&&mins>=15)stages.push("unopened");
 if(mins>=60)stages.push("followup");
 if(mins>=1440)stages.push("overdue");
 if(mins>=2880)stages.push("escalate");return stages;
}
export function notificationStages(row,now,start){
 const stages=dueStages(row,now,start);if(stages.length<=1)return stages;
 // If processing resumes after downtime, only send the current reminder, not a burst.
 return [stages.at(-1)];
}
const titles={new:"New homeowner estimate request",unopened:"New lead is still unopened",followup:"Lead follow-up due",overdue:"Lead is overdue",escalate:"Lead needs owner attention"};
async function notifyOnce(d,ref,row,u,stage,channel){
 const key=PREFIX+"sent:"+hash([ref.product,ref.key,ref.createdAt,row.id,u.id,stage,channel].join("|"));
 if(!await d.set(key,"processing",{nx:true,ex:180}))return;
 try{
  let ok=false;
  if(channel==="email"){
   // Initial legacy notification has already reached this address's email provider.
   if(stage==="new"&&row.emailRecipients?.some(x=>x.email===u.email&&x.status==="accepted"))ok=true;
   else {await sendEmail(u.email,titles[stage],"<p>"+escapeHtml(titles[stage])+" for your "+escapeHtml(ref.product)+" visualizer.</p><p>Sign in to view the inquiry and contact the homeowner.</p><p><a href='"+PORTAL_URL+"#inbox'>Open KPM Customer Portal</a></p>");ok=true;}
  }else ok=await push(u,titles[stage],"Open KPM Customer Portal to view your inquiry.",d);
  if(ok)await d.set(key,"sent",{ex:14*86400});else await d.del(key);
 }catch{await d.del(key)}
}
export async function processNotifications(d=getDb(),now=Date.now()){
 if(!await d.set(PREFIX+"cron-lock","running",{nx:true,ex:120}))return {busy:true};
 try{
  const cursor=String(await d.get(PREFIX+"cron-cursor")||"0"),[next,ids]=await d.sscan(accountIndex,cursor,{count:8});
  let checked=0;
  for(const id of ids){
   const a=await d.get(accountKey(id));if(a?.status!=="active")continue;
   const users=(await Promise.all(a.users.map(x=>d.get(userKey(x))))).filter(u=>u?.status==="active");
   if(!users.length)continue;
   for(const ref of a.refs){
    let rows;try{const snap=await runProduct(ref,"snapshot");if(ref.product==="floor"&&!["lead generation","complete package","complete"].includes(String(snap.plan||"").toLowerCase().trim()))continue;({rows}=await runProduct(ref,"list",{}))}catch{continue}
    for(const row of rows){
     for(const stage of notificationStages(row,now,Date.parse(a.createdAt))){
      // Do not send a delayed "new" notification after the lead was already handled.
      if(stage==="new"&&row.status!=="new")continue;
      for(const u of users){const n=u.notification||{};if(stage!=="new"&&!n.reminders)continue;if(stage==="escalate"&&u.role!=="owner")continue;
       if(n.email)await notifyOnce(d,ref,row,u,stage,"email");if(n.push&&(u.subscriptions||[]).length)await notifyOnce(d,ref,row,u,stage,"push");
      }
     }
    }
    checked++;
   }
  }
  await d.set(PREFIX+"cron-cursor",String(next));return {checked};
 }finally{await d.del(PREFIX+"cron-lock")}
}
