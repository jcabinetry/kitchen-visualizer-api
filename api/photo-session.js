import crypto from "crypto";
import { put, del } from "@vercel/blob";
import { getRedis } from "./_lib/redisClient.js";
import { setCorsHeaders } from "./_lib/cors.js";

const TTL_SECONDS = 30 * 60;
const MAX_DATA_URL_LENGTH = 3_500_000;
const ALLOWED_TYPES = new Set(["image/jpeg","image/png","image/webp"]);

function keyFor(id){ return "photo-session:" + id; }
function clean(value, max=120){
  return String(value || "").trim().replace(/[^a-zA-Z0-9._-]+/g,"-").slice(0,max);
}
function parseStored(value){
  if(!value) return null;
  if(typeof value === "string"){
    try { return JSON.parse(value); } catch { return null; }
  }
  return value;
}
function sessionId(){
  return crypto.randomBytes(18).toString("base64url");
}
function extFromType(type){
  if(type === "image/png") return "png";
  if(type === "image/webp") return "webp";
  return "jpg";
}
function publicRecord(record){
  return {
    session: record.session,
    status: record.status,
    app: record.app,
    expiresAt: record.expiresAt,
    uploadedAt: record.uploadedAt || null,
    imageUrl: record.status === "ready" ? record.imageUrl : null
  };
}

export default async function handler(req,res){
  if(setCorsHeaders(req,res,"GET, POST, PUT, DELETE, OPTIONS")) return;
  res.setHeader("Cache-Control","no-store, max-age=0");

  try{
    const redis = getRedis();

    if(req.method === "POST"){
      const companyKey = clean(req.body?.companyKey || "public", 100) || "public";
      const app = clean(req.body?.app || "visualizer", 40) || "visualizer";
      const session = sessionId();
      const now = Date.now();
      const record = {
        session,
        companyKey,
        app,
        status:"waiting",
        createdAt:now,
        expiresAt:now + TTL_SECONDS*1000
      };
      await redis.set(keyFor(session), JSON.stringify(record), { ex: TTL_SECONDS });
      return res.status(200).json(publicRecord(record));
    }

    if(req.method === "GET"){
      const session = clean(req.query?.session, 120);
      if(!session) return res.status(400).json({error:"Session required."});
      const record = parseStored(await redis.get(keyFor(session)));
      if(!record) return res.status(404).json({error:"Upload session expired or not found."});
      return res.status(200).json(publicRecord(record));
    }

    if(req.method === "PUT"){
      const session = clean(req.body?.session, 120);
      const image = String(req.body?.image || "");
      const fileName = clean(req.body?.fileName || "photo", 100);
      if(!session) return res.status(400).json({error:"Session required."});
      if(!image.startsWith("data:image/") || image.length > MAX_DATA_URL_LENGTH){
        return res.status(413).json({error:"Photo is too large. Please choose a smaller photo."});
      }

      const record = parseStored(await redis.get(keyFor(session)));
      if(!record) return res.status(404).json({error:"Upload session expired. Scan the new QR code on the showroom screen."});

      const match = image.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\r\n]+)$/i);
      if(!match) return res.status(400).json({error:"Unsupported photo format."});
      const contentType = match[1].toLowerCase();
      if(!ALLOWED_TYPES.has(contentType)) return res.status(400).json({error:"Unsupported photo format."});
      const bytes = Buffer.from(match[2], "base64");
      if(bytes.length > 2_700_000) return res.status(413).json({error:"Photo is too large after processing."});

      if(!process.env.BLOB_READ_WRITE_TOKEN){
        return res.status(500).json({error:"Photo upload storage is not configured."});
      }

      if(record.blobUrl){
        try{ await del(record.blobUrl); }catch(_){}
      }

      const safeCompany = clean(record.companyKey || "public", 80) || "public";
      const safeApp = clean(record.app || "visualizer", 40) || "visualizer";
      const pathname = [
        "qr-photo-sessions",
        safeApp,
        safeCompany,
        session + "-" + Date.now() + "." + extFromType(contentType)
      ].join("/");

      const blob = await put(pathname, bytes, {
        access:"public",
        contentType
      });

      const updated = {
        ...record,
        status:"ready",
        imageUrl:blob.url,
        blobUrl:blob.url,
        fileName,
        uploadedAt:Date.now()
      };
      const secondsLeft = Math.max(60, Math.ceil((record.expiresAt - Date.now())/1000));
      await redis.set(keyFor(session), JSON.stringify(updated), { ex: secondsLeft });
      return res.status(200).json(publicRecord(updated));
    }

    if(req.method === "DELETE"){
      const session = clean(req.body?.session || req.query?.session, 120);
      if(!session) return res.status(400).json({error:"Session required."});
      const record = parseStored(await redis.get(keyFor(session)));
      if(record?.blobUrl){
        try{ await del(record.blobUrl); }catch(_){}
      }
      await redis.del(keyFor(session));
      return res.status(200).json({ok:true});
    }

    return res.status(405).json({error:"Method not allowed."});
  }catch(error){
    return res.status(500).json({error:error?.message || "Photo session failed."});
  }
}
