import {timingSafeEqual} from "node:crypto";
import {processNotifications} from "./_lib/portalNotify.js";
export default async function handler(req,res){
 res.setHeader("Cache-Control","no-store");
 const secret=String(process.env.CRON_SECRET||""),expected=Buffer.from("Bearer "+secret),actual=Buffer.from(String(req.headers.authorization||""));
 if(req.method!=="GET"||!secret||actual.length!==expected.length||!timingSafeEqual(actual,expected))return res.status(401).json({error:"Unauthorized"});
 try{return res.json(await processNotifications())}catch{return res.status(503).json({error:"Notification processing unavailable."})}
}
