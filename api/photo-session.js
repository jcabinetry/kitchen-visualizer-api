import { randomBytes, createHash } from "node:crypto";
import { getRedis } from "./_lib/redisClient.js";
import sharp from "sharp";

export const config = {api:{bodyParser:{sizeLimit:"3mb"}}};
const TTL_SECONDS=600;
const MAX_DATA_LENGTH=1_800_000;
const MAX_BYTES=1_350_000;
const HOSTS={cabinet:"https://kitchen-visualizer-api.vercel.app",floor:"https://floor-coating-visualizer.vercel.app"};
const idPattern=/^[A-Za-z0-9_-]{24}$/;
const tokenPattern=/^[A-Za-z0-9_-]{43}$/;
const hash=value=>createHash("sha256").update(value).digest("hex");
const key=id=>"qr-photo:v2:"+id;
const limited=`
local n=redis.call('INCR',KEYS[1])
if n==1 then redis.call('EXPIRE',KEYS[1],600) end
return n
`;
const stateScript=`
local raw=redis.call('GET',KEYS[1])
if not raw then return {404,'expired'} end
local ttl=redis.call('PTTL',KEYS[1])
if ttl<=0 then return {404,'expired'} end
local r=cjson.decode(raw)
local a=ARGV[1]
local supplied=ARGV[2]
if a=='check' or a=='upload' then
  if supplied~=r.uploadHash then return {404,'expired'} end
else
  if supplied~=r.desktopHash then return {404,'expired'} end
end
if a=='close' then redis.call('DEL',KEYS[1]); return {200,'closed'} end
if a=='upload' then
  if r.status~='waiting' then return {409,'already uploaded'} end
  r.status='ready';r.image=ARGV[3]
  redis.call('SET',KEYS[1],cjson.encode(r),'PX',ttl)
  return {200,'ready',r.expiresAt}
end
if a=='poll' then return {200,r.status,r.expiresAt,r.image or ''} end
return {200,r.status,r.expiresAt}
`;

async function renderQR(url){
  const {default:QRCode}=await import("qrcode");
  return QRCode.toDataURL(url,{width:320,margin:4,errorCorrectionLevel:"M"});
}
async function validatePhoto(image){
  if(typeof image!=="string"||image.length>MAX_DATA_LENGTH)return false;
  const m=image.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/);
  if(!m)return false;
  const bytes=Buffer.from(m[1],"base64");
  if(bytes.length<32||bytes.length>MAX_BYTES)return false;
  try{
    const info=await sharp(bytes,{limitInputPixels:5_000_000,failOn:"error"}).metadata();
    return info.format==="jpeg"&&info.width>0&&info.height>0&&info.width*info.height<=5_000_000;
  }catch{return false;}
}
export function createPhotoSessionHandler({getStore=getRedis,qr=renderQR,validate=validatePhoto}={}){
  return async function handler(req,res){
    res.setHeader("Access-Control-Allow-Origin","*");
    res.setHeader("Access-Control-Allow-Methods","POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers","Content-Type");
    res.setHeader("Cache-Control","no-store, max-age=0");
    res.setHeader("Referrer-Policy","no-referrer");
    if(req.method==="OPTIONS")return res.status(204).end();
    if(req.method!=="POST")return res.status(405).json({error:"Use the current showroom photo uploader."});
    const body=req.body||{},action=body.action;
    if(!["create","check","poll","upload","close"].includes(action))return res.status(400).json({error:"Invalid upload action."});
    try{
      const redis=getStore();
      if(action==="create"){
        const app=body.app;
        if(!Object.hasOwn(HOSTS,app))return res.status(400).json({error:"Invalid visualizer."});
        const ip=String(req.headers?.["x-forwarded-for"]||req.headers?.["x-real-ip"]||"unknown").split(",")[0].trim().slice(0,100);
        const count=Number(await redis.eval(limited,["qr-photo:rate:"+hash(ip)],[]));
        if(count>20)return res.status(429).json({error:"Too many upload links. Please try again in a few minutes."});
        const session=randomBytes(18).toString("base64url");
        const uploadToken=randomBytes(32).toString("base64url");
        const desktopToken=randomBytes(32).toString("base64url");
        const expiresAt=Date.now()+TTL_SECONDS*1000;
        const url=HOSTS[app]+"/qr-photo-upload.html#"+new URLSearchParams({session,uploadToken,app}).toString();
        const qrImage=await qr(url);
        const record={app,status:"waiting",uploadHash:hash(uploadToken),desktopHash:hash(desktopToken),expiresAt};
        await redis.set(key(session),JSON.stringify(record),{ex:TTL_SECONDS});
        return res.status(200).json({session,desktopToken,uploadUrl:url,qrImage,expiresAt});
      }
      const session=String(body.session||""),token=String(body.token||"");
      if(!idPattern.test(session)||!tokenPattern.test(token))return res.status(404).json({error:"This upload link expired or is invalid. Create a new QR code."});
      const args=[action,hash(token)];
      if(action==="upload"){
        const check=await redis.eval(stateScript,[key(session)],["check",args[1]]);
        if(Number(check[0])!==200)return res.status(404).json({error:"This upload link expired or is invalid. Scan a new QR code."});
        if(check[1]!=="waiting")return res.status(409).json({error:"This photo link has already been used."});
        if(!await validate(body.image))return res.status(400).json({error:"Choose a valid JPEG photo under the upload size limit."});
        args.push(body.image);
      }
      const row=await redis.eval(stateScript,[key(session)],args),code=Number(row[0]);
      if(code===404)return res.status(404).json({error:"This upload link expired or is invalid. Create a new QR code."});
      if(code===409)return res.status(409).json({error:"This photo link has already been used."});
      if(code!==200)throw Error("Unrecognized upload session state");
      const reply={status:row[1],expiresAt:Number(row[2])||null};
      if(action==="poll"&&reply.status==="ready")reply.image=String(row[3]||"");
      return res.status(200).json(reply);
    }catch(err){
      console.warn("QR photo session request failed",err?.name||"Error");
      return res.status(503).json({error:"Phone upload is temporarily unavailable. Please try again or upload the photo directly."});
    }
  };
}
export default createPhotoSessionHandler();
