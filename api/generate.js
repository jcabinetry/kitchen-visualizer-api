import {getGenerationQuota,reserveGeneration,finishGeneration} from "./_lib/generationQuota.js";
import {profileType,profileGuide,profileInstruction,selection,isCustom,imageRef,imageEditSize,previewFrameMatches} from "./_lib/cabinetRendering.js";
import {buildConversationalCatalogRequest,readConversationalCatalogResult,previewTransportResult} from "./_lib/conversationalCatalog.js";
import catalogHandler from "./generate-catalog.js";

export const config={api:{bodyParser:{sizeLimit:"25mb"}}};

export default async function handler(req,res){
  res.setHeader("Access-Control-Allow-Origin","*");
  res.setHeader("Access-Control-Allow-Methods","POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers","Content-Type");
  if(req.method==="OPTIONS")return res.status(200).end();
  if(req.method!=="POST")return res.status(405).json({error:"Method not allowed"});
  const started=Date.now();
  const body=req.body||{};
  // Old catalog embeds may still target this endpoint. Route any supplied
  // catalog reference through the exact same original-photo implementation.
  if(imageRef(body.catalogDoorSourceReference)||imageRef(body.catalogDoorReference))return catalogHandler(req,res);
  let reservation=null;
  try{
    if(!process.env.OPENAI_API_KEY)return res.status(500).json({error:"Image service is not configured."});
    const quota=await getGenerationQuota(body,{proof:req.headers["x-kpm-rep-demo"]});
    if(!quota.ok)return res.status(403).json({error:quota.error});
    if(!imageRef(body.image))return res.status(400).json({error:"Upload a valid kitchen photo."});
    const upper=imageRef(body.mainCustomColorImage||body.mainCustomReference);
    const base=imageRef(body.islandCustomColorImage||body.islandCustomReference);
    if((isCustom(body.color)&&!upper)||(isCustom(body.island)&&!base))return res.status(400).json({error:"Upload the selected custom cabinet finish image again."});
    const size=await imageEditSize(body.image);
    if(!size)return res.status(400).json({error:"Please upload a valid kitchen photo with an aspect ratio between 1:3 and 3:1."});
    const style=body.style||"shaker cabinet doors";
    const kind=profileType(style),guide=await profileGuide(kind);
    const door=guide?"data:image/png;base64,"+guide.toString("base64"):null;
    const sameBase=!selection(body.island);
    const upperName=isCustom(body.color)?"the uploaded upper cabinet finish":body.color||"white painted cabinets";
    const baseName=sameBase?upperName:isCustom(body.island)?"the uploaded base cabinet finish":body.island;
    const details={doorName:profileInstruction(style),upperName,baseName,upperHex:body.mainCustomHex||"",baseHex:sameBase?body.mainCustomHex||"":body.islandCustomHex||""};
    const surfaces={};
    for(const key of ["countertop","backsplash","flooring"]){
      details[key]=selection(body[key]);
      if(!isCustom(details[key]))continue;
      surfaces[key]=imageRef(body[key+"CustomImage"]||body[key+"CustomReference"]);
      if(!surfaces[key])return res.status(400).json({error:"Upload the selected "+key+" reference again."});
    }
    const {request}=buildConversationalCatalogRequest({...body,hardware:body.hardware||"matte black cabinet pulls"},details,size,{door,doorKind:"builtin",upper,base:sameBase?upper:base,...surfaces});
    reservation=await reserveGeneration(quota);
    if(!reservation.ok)return res.status(403).json({error:"Preview limit reached or remaining previews are in progress.",used:reservation.used,limit:quota.limit});
    const aiStarted=Date.now();
    const response=await fetch("https://api.openai.com/v1/responses",{method:"POST",headers:{Authorization:`Bearer ${process.env.OPENAI_API_KEY}`,"Content-Type":"application/json"},body:JSON.stringify(request)});
    const result=await response.json();
    const aiFinished=Date.now();
    if(!response.ok)return res.status(response.status).json({error:result?.error?.message||result?.message||"OpenAI image edit failed."});
    const edited=readConversationalCatalogResult(result);
    if(edited.error)return res.status(502).json({error:edited.error});
    if(!(await previewFrameMatches(edited.imageBase64,size)))return res.status(502).json({error:"The preview did not preserve the original photo frame. Please try again; no preview was used."});
    const used=await finishGeneration(reservation,true);
    reservation=null;
    return res.status(200).json({...previewTransportResult(body,edited.imageBase64,started,aiStarted,aiFinished),used,limit:quota.limit});
  }catch(error){
    return res.status(500).json({error:"Could not generate preview. Please try again."});
  }finally{
    if(reservation?.ok)await finishGeneration(reservation,false).catch(()=>{});
  }
}
