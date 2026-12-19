import {getGenerationQuota,reserveGeneration,finishGeneration} from "./_lib/generationQuota.js";
import sharp from "sharp";
import {buildConversationalCatalogRequest,readConversationalCatalogResult,previewTransportResult,CONVERSATION_MODEL,CONVERSATION_IMAGE_MODEL} from "./_lib/conversationalCatalog.js";
import {selection,isCustom,imageRef,imageEditSize,previewFrameMatches,finishMaterialTile} from "./_lib/cabinetRendering.js";
export const config = {
  api: {
    bodyParser: {
      sizeLimit: "35mb"
    }
  }
};

import {
  saveGenerationRecord,
  updateGenerationRecord
} from "./_lib/generationInspectorStore.js";

const DEFAULT_CATALOG_IMAGE_MODEL = CONVERSATION_IMAGE_MODEL;

function stripDataUrl(dataUrl) {
  if (!dataUrl || typeof dataUrl !== "string") return null;
  const parts = dataUrl.split(",");
  return parts.length > 1 ? parts[1] : null;
}

function getMimeType(dataUrl, fallback = "image/jpeg") {
  if (!dataUrl || typeof dataUrl !== "string") return fallback;
  const match = dataUrl.match(/^data:(.*?);base64,/);
  return match ? match[1] : fallback;
}

function getExt(mime) {
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  return "jpg";
}

function createGenerationId() {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  return `gen-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function dataUrlBytes(dataUrl) {
  const base64 = stripDataUrl(dataUrl);
  return base64 ? Buffer.byteLength(base64, "base64") : 0;
}

function describeImage(role, dataUrl, fileName, order) {
  return {
    order,
    role,
    fileName,
    mime: getMimeType(dataUrl, "image/jpeg"),
    bytes: dataUrlBytes(dataUrl),
    dataUrl: ""
  };
}

function imageSizeLabel(image) {
  if (!image) return "";
  if (String(image).startsWith("data:")) {
    return `${getMimeType(image, "image/png")} / ${dataUrlBytes(image)} bytes`;
  }
  return "remote image URL";
}

function parseMaterial(prompt, heading, pattern) {
  const text = String(prompt || "");
  if (!text.includes(heading)) return "";
  const match = text.match(pattern);
  return match ? String(match[1] || "").trim() : "";
}

function normalizeConstructionType(value) {
  const type = String(value || "").trim().toLowerCase();
  if (type === "raised" || type === "raised-panel" || type === "raised panel") return "raised";
  if (type === "inset" || type === "recessed" || type === "recessed-panel" || type === "inset-panel") return "inset";
  if (type === "slab" || type === "flat" || type === "flat-panel") return "slab";
  return "";
}

function selectedDetails(body) {
  const prompt = body.prompt || "";
  const countertopFromPrompt = parseMaterial(prompt, "COUNTERTOP INSTRUCTION", /COUNTERTOP INSTRUCTION:\s*Replace only the visible countertop surfaces with\s+(.+?)\.\s+Preserve/is);
  const backsplashFromPrompt = parseMaterial(prompt, "BACKSPLASH INSTRUCTION", /BACKSPLASH INSTRUCTION:\s*Replace only the visible backsplash area with\s+(.+?)\.\s+Preserve/is);
  const flooringFromPrompt = parseMaterial(prompt, "FLOORING INSTRUCTION", /FLOORING INSTRUCTION:\s*Replace only the visible flooring with\s+(.+?)\.\s+Preserve/is);
  return {
    doorName: body.catalogDoorName || body.style || "selected catalog door reference",
    drawerName: body.catalogDrawerName || body.catalogDoorName || body.style || "selected drawer front reference",
    doorConstructionType: normalizeConstructionType(body.catalogDoorConstructionType),
    drawerConstructionType: normalizeConstructionType(body.catalogDrawerConstructionType),
    upperName: body.upperSwatchName || body.color || "selected upper/wall swatch",
    baseName: body.baseSwatchName || body.island || body.upperSwatchName || body.color || "selected base/lower swatch",
    upperHex: body.upperSwatchHex || body.mainCustomHex || "",
    baseHex: body.baseSwatchHex || body.islandCustomHex || body.upperSwatchHex || body.mainCustomHex || "",
    countertop: body.countertop || countertopFromPrompt,
    backsplash: body.backsplash || backsplashFromPrompt,
    flooring: body.flooring || flooringFromPrompt
  };
}

function appendImage(form, dataUrl, fallbackName) {
  const base64 = stripDataUrl(dataUrl);
  if (!base64) return false;
  const mime = getMimeType(dataUrl, "image/jpeg");
  form.append("image[]", new File([Buffer.from(base64, "base64")], `${fallbackName}.${getExt(mime)}`, { type: mime }));
  return true;
}

// Prefer the uploaded, customer-facing reference. Old clients that have only a
// saved reference still work, but the full original always takes priority.
async function colorHex(reference,explicit){
  if(/^#[0-9a-f]{6}$/i.test(explicit||""))return explicit;
  if(!imageRef(reference))return "";
  try{
    const sample=await finishMaterialTile(reference);
    if(!sample)return "";
    const stats=await sharp(Buffer.from(sample.split(",")[1],"base64")).stats();
    return "#"+stats.channels.slice(0,3).map(c=>Math.round(c.mean).toString(16).padStart(2,"0")).join("");
  }catch{return "";}
}

export default async function handler(req,res){
  res.setHeader("Access-Control-Allow-Origin","*");
  res.setHeader("Access-Control-Allow-Methods","POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers","Content-Type");
  if(req.method==="OPTIONS")return res.status(200).end();
  if(req.method!=="POST")return res.status(405).json({error:"Method not allowed"});
  let reservation=null;
  try{
    const requestStarted=Date.now();
    const body=req.body||{};
    if(!process.env.OPENAI_API_KEY)return res.status(500).json({error:"Missing OPENAI_API_KEY."});
    if(!imageRef(body.image))return res.status(400).json({error:"Upload a valid kitchen photo."});
    const quota=await getGenerationQuota(body,{proof:req.headers["x-kpm-rep-demo"]});
    if(!quota.ok)return res.status(403).json({error:quota.error});
    const originalDoor=imageRef(body.catalogDoorSourceReference);
    const door=originalDoor||imageRef(body.catalogDoorReference);
    const drawer=imageRef(body.catalogDrawerSourceReference)||(!originalDoor?imageRef(body.catalogDrawerReference):null);
    if(!door)return res.status(400).json({error:"The selected style needs an original door photo in Catalog Manager. Select the style again after the catalog loads."});
    const upper=imageRef(isCustom(body.color)?body.mainCustomColorImage||body.mainCustomReference:body.catalogSwatchReference||body.mainCustomReference||body.mainCustomColorImage||body.mainCustomColorData);
    const sameBase=Object.hasOwn(body,"island")&&!selection(body.island);
    const customBase=imageRef(body.islandCustomColorImage||body.islandCustomReference);
    const base=sameBase?upper:imageRef(isCustom(body.island)?customBase:body.catalogBaseSwatchReference||body.islandCustomReference||body.islandCustomColorImage||body.islandCustomColorData)||upper;
    if(isCustom(body.color)&&!upper)return res.status(400).json({error:"Upload the selected custom upper finish again."});
    if(isCustom(body.island)&&!customBase)return res.status(400).json({error:"Upload the selected custom base finish again."});
    const surfaces={};
    for(const key of ["countertop","backsplash","flooring"]){
      if(!isCustom(body[key]))continue;
      surfaces[key]=imageRef(body[key+"CustomReference"]||body[key+"CustomImage"]);
      if(!surfaces[key])return res.status(400).json({error:"Upload the selected "+key+" reference again."});
    }
    const size=await imageEditSize(body.image);
    if(!size)return res.status(400).json({error:"Please upload a valid kitchen photo with an aspect ratio between 1:3 and 3:1."});
    const details=selectedDetails(body);
    if(sameBase){details.baseName=details.upperName;details.baseHex=details.upperHex;}
    for(const key of ["countertop","backsplash","flooring"])if(Object.hasOwn(body,key))details[key]=selection(body[key]);
    details.upperHex=await colorHex(upper,details.upperHex);
    details.baseHex=sameBase?details.upperHex:await colorHex(base,body.baseSwatchHex||body.islandCustomHex||"");
    const {request,prompt,images}=buildConversationalCatalogRequest(body,details,size,{door,drawer,upper,base,...surfaces,doorKind:originalDoor?"catalog":"legacy"});
    const generationId=createGenerationId(),started=Date.now(),version="v20-conversational-cabinet-hardware";
    const attachedImages=images.map((item,i)=>describeImage(item.role,item.reference,item.fileName+"."+getExt(getMimeType(item.reference)),i+1));
    const attachmentStatus={kitchen:true,catalogDoor:true,catalogDrawer:!!drawer,upperSwatch:!!upper||!!details.upperHex,baseSwatch:!!base||!!details.baseHex,localCatalogProjection:false};
    reservation=await reserveGeneration(quota);
    if(!reservation.ok)return res.status(403).json({error:"Preview limit reached or remaining previews are in progress.",used:reservation.used,limit:quota.limit});
    await saveGenerationRecord({
      generationId,timestamp:new Date(started).toISOString(),status:"sent",
      model:DEFAULT_CATALOG_IMAGE_MODEL,quality:request.tools[0].quality,promptVersion:version,prompt,attachmentStatus,
      summary:{manufacturer:body.manufacturer||body.selectedCatalog||"",cabinetLine:body.cabinetLine||"",doorStyle:details.doorName,drawerFront:body.catalogDrawerName||"",upperFinish:details.upperName,baseFinish:details.baseName,countertop:details.countertop||"",backsplash:details.backsplash||"",flooring:details.flooring||"",promptMode:"conversational-reference-edit",requestCount:1},
      payload:{model:DEFAULT_CATALOG_IMAGE_MODEL,mainlineModel:CONVERSATION_MODEL,endpoint:"/v1/responses",size,quality:request.tools[0].quality,promptVersion:version,prompt,generationMode:"conversational-reference-edit",requestCount:1,maxImageCalls:1,passes:[{stage:"vision-guided image edit",prompt}],attachmentStatus,attachments:attachedImages},
      referenceImages:attachedImages,warnings:originalDoor?[]:["Legacy saved door reference used; original photo was not supplied by this client."]
    }).catch(error=>console.warn("Generation inspector logging skipped.",error?.message||error));
    const aiStarted=Date.now();
    const response=await fetch("https://api.openai.com/v1/responses",{method:"POST",headers:{Authorization:`Bearer ${process.env.OPENAI_API_KEY}`,"Content-Type":"application/json"},body:JSON.stringify(request)});
    const result=await response.json();
    const aiFinished=Date.now();
    if(!response.ok){
      const message=result?.error?.message||result?.message||"OpenAI image edit failed.";
      await updateGenerationRecord(generationId,{status:"error",error:{status:response.status,message}}).catch(()=>{});
      return res.status(response.status).json({error:message});
    }
    const edited=readConversationalCatalogResult(result);
    if(edited.error||!(await previewFrameMatches(edited.imageBase64,size))){
      const message=edited.error||"The preview did not preserve the original photo frame. Please try again; no preview was used.";
      await updateGenerationRecord(generationId,{status:"error",error:{status:502,message}}).catch(()=>{});
      return res.status(502).json({error:message});
    }
    const used=await finishGeneration(reservation,true);
    reservation=null;
    const output=previewTransportResult(body,edited.imageBase64,requestStarted,aiStarted,aiFinished);
    const image=output.image;
    await updateGenerationRecord(generationId,{status:"complete",result:{generationTimeMs:Date.now()-started,image:"",imageSize:imageSizeLabel(image),revisedPrompt:edited.revisedPrompt,...(output.transport?{transport:output.transport}:{})}}).catch(()=>{});
    return res.status(200).json({...output,used,limit:quota.limit});
  }catch(error){
    return res.status(500).json({error:"Could not generate preview. Please try again."});
  }finally{
    if(reservation?.ok)await finishGeneration(reservation,false).catch(()=>{});
  }
}
