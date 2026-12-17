import {getGenerationQuota,reserveGeneration,finishGeneration} from "./_lib/generationQuota.js";
import {applyCatalogInstructions,selection,isCustom,imageRef,imageEditSize,previewFrameMatches,finishMaterialTile,directCatalogInstructions} from "./_lib/cabinetRendering.js";
import {prepareCatalogPhotoTemplates,toPngData} from "./_lib/catalogPhotoTemplates.js";
import {prepareCatalogProjection,locatorPrompt,applyCatalogProjection} from "./_lib/catalogProjection.js";
import {buildConversationalCatalogRequest,readConversationalCatalogResult,CONVERSATION_MODEL,CONVERSATION_IMAGE_MODEL} from "./_lib/conversationalCatalog.js";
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

const DEFAULT_CATALOG_IMAGE_MODEL = "gpt-image-2";
const CATALOG_IMAGE_QUALITY = "high";
const CLEAN_TEST_COMPANY_KEY = "13333";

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

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  let reservation=null;
  try {
    const body = req.body || {};
    const projected = body.renderMode === "catalog-photo-projection";
    const direct = body.renderMode === "direct-catalog-photo";
    const conversational = body.renderMode === "conversational-catalog-photo";
    const photoOnly=direct||projected||conversational;
    if (!process.env.OPENAI_API_KEY) return res.status(500).json({ error: "Missing OPENAI_API_KEY." });
    if (!body.image) return res.status(400).json({ error: "Missing kitchen image." });
    if (!imageRef(body.image)) return res.status(400).json({ error: "Invalid kitchen image." });

    const quota=await getGenerationQuota(body);
    if(!quota.ok)return res.status(403).json({error:quota.error});
    const safeCompanyKey=quota.key,safeMonthlyLimit=quota.limit;
    const cleanPromptTest=safeCompanyKey===CLEAN_TEST_COMPANY_KEY;

    const mainReference = imageRef(isCustom(body.color)?(body.mainCustomColorImage||body.mainCustomReference):(body.catalogSwatchReference||body.mainCustomReference||body.mainCustomColorImage||body.mainCustomColorData));
    const sameBase=Object.hasOwn(body,"island")&&!selection(body.island);
    const baseReference=sameBase?mainReference:imageRef(isCustom(body.island)?(body.islandCustomColorImage||body.islandCustomReference):(body.catalogBaseSwatchReference||body.islandCustomReference||body.islandCustomColorImage||body.islandCustomColorData))||mainReference;
    const doorSource=imageRef(body.catalogDoorSourceReference);
    const drawerSource=imageRef(body.catalogDrawerSourceReference);
    // The actual selected manufacturer photograph is authoritative. A generated
    // geometry master remains a fallback for older catalog entries.
    let doorReference=photoOnly?doorSource:(doorSource||imageRef(body.catalogDoorReference));
    const drawerReference=photoOnly?null:(drawerSource||imageRef(body.catalogDrawerReference));
    const requireDrawerReference = !photoOnly && body.requireDrawerReference === true;
    const doorConstructionType = normalizeConstructionType(body.catalogDoorConstructionType);
    const drawerConstructionType = normalizeConstructionType(body.catalogDrawerConstructionType);
    const requireConstructionTypes = !photoOnly && body.requireConstructionTypes === true;
    const doorProfileDescription = String(body.catalogDoorProfileDescription || "").trim();
    const drawerProfileDescription = String(body.catalogDrawerProfileDescription || "").trim();
    const doorProfileMustAvoid = String(body.catalogDoorProfileMustAvoid || "").trim();
    const drawerProfileMustAvoid = String(body.catalogDrawerProfileMustAvoid || "").trim();
    const requireProfileDescriptions = !photoOnly && body.requireProfileDescriptions === true;
    // Direct mode deliberately has exactly two attachments. A custom surface
    // photograph cannot be represented accurately by a name alone.
    if((direct||projected) && ["countertop","backsplash","flooring"].some(key=>isCustom(body[key]))) {
      return res.status(400).json({error:"The catalog photo test cannot use additional custom surface photos. Keep those surfaces existing or use the regular visualizer."});
    }
    const countertopReference = (!Object.hasOwn(body,"countertop")||isCustom(body.countertop))?imageRef(body.countertopCustomReference||body.countertopCustomImage):null;
    if(isCustom(body.countertop)&&!countertopReference)return res.status(400).json({error:"Upload the selected countertop reference again."});
    const backsplashReference = (!Object.hasOwn(body,"backsplash")||isCustom(body.backsplash))?imageRef(body.backsplashCustomReference||body.backsplashCustomImage):null;
    if(isCustom(body.backsplash)&&!backsplashReference)return res.status(400).json({error:"Upload the selected backsplash reference again."});
    const flooringReference = (!Object.hasOwn(body,"flooring")||isCustom(body.flooring))?imageRef(body.flooringCustomReference||body.flooringCustomImage):null;
    if(isCustom(body.flooring)&&!flooringReference)return res.status(400).json({error:"Upload the selected flooring reference again."});

    if (!doorReference) {
      if(photoOnly)return res.status(400).json({error:"The original door photo from Catalog Manager is missing. Select a style with an uploaded door photo."});
      return res.status(400).json({ error: "Catalog door image was not sent. Select a catalog door again and generate after the page finishes loading." });
    }
    if (requireDrawerReference && !drawerReference) {
      return res.status(400).json({ error: "Catalog drawer image was not sent. Add and generate the separate AI drawer reference in Catalog Manager before creating this premium custom preview." });
    }
    if (!cleanPromptTest && requireConstructionTypes && !doorConstructionType) {
      return res.status(400).json({ error: "Catalog door construction type was not sent. Edit this door in Catalog Manager and select Inset, Raised panel, or Slab." });
    }
    if (!cleanPromptTest && requireConstructionTypes && !drawerConstructionType) {
      return res.status(400).json({ error: "Catalog drawer-front construction type was not sent. Edit this door in Catalog Manager and select Inset, Raised panel, or Slab for its drawer front." });
    }
    if (!cleanPromptTest && requireProfileDescriptions && (!doorProfileDescription || !drawerProfileDescription || !doorProfileMustAvoid || !drawerProfileMustAvoid || body.profileAnalysisStatus !== "ready")) {
      return res.status(400).json({ error: "This style needs current door and drawer geometry descriptions. Generate them in Catalog Manager, save the catalog, and reload the visualizer." });
    }
    if (!photoOnly && !mainReference) {
      return res.status(400).json({ error: "Catalog color swatch image was not sent. Select a catalog color swatch again and generate after the page finishes loading." });
    }

    if(conversational&&isCustom(body.color)&&!mainReference)return res.status(400).json({error:"Upload the selected custom upper finish again."});
    if((!photoOnly||conversational)&&isCustom(body.island)&&!imageRef(body.islandCustomColorImage||body.islandCustomReference))return res.status(400).json({error:"Upload the selected custom base finish again."});
    const imageModel = conversational?CONVERSATION_IMAGE_MODEL:DEFAULT_CATALOG_IMAGE_MODEL;
    const outputSize=await imageEditSize(body.image);
    if(!outputSize)return res.status(400).json({error:"Please upload a valid kitchen photo with an aspect ratio between 1:3 and 3:1."});
    const activePromptVersion=conversational?"v20-conversational-cabinet-hardware":projected?"v17-local-photo-projection-composited":direct?"v15-direct-separated-catalog-photo":"v14-consistent-upper-base-profile";
    const upperMaterialRef=photoOnly?null:await finishMaterialTile(mainReference);
    const lowerMaterialRef=photoOnly?null:(baseReference===mainReference?upperMaterialRef:await finishMaterialTile(baseReference));
    if(!photoOnly&&(!upperMaterialRef||!lowerMaterialRef))return res.status(400).json({error:"Could not read the selected cabinet finish. Choose a valid finish sample and try again."});
    const details=selectedDetails(body);
    if(sameBase){details.baseName=details.upperName;details.baseHex=details.upperHex;}
    for(const key of ["countertop","backsplash","flooring"]){if(Object.hasOwn(body,key))details[key]=selection(body[key]);}
    let projection=null,sourceWasSplit=false;
    if(projected){
      try{projection=await prepareCatalogProjection(sameBase?{...body,catalogBaseSwatchReference:body.catalogSwatchReference,islandCustomColorImage:body.mainCustomColorImage}:body,details,outputSize);sourceWasSplit=projection.split;}
      catch(error){return res.status(400).json({error:error.message||"Could not read the original catalog photo or selected finish."});}
    }else if(direct){
      try{
        const templates=await prepareCatalogPhotoTemplates(doorSource,null);
        if(templates.split){sourceWasSplit=true;doorReference=toPngData(templates.door);}
      }catch{return res.status(400).json({error:"Could not read the original catalog door photo."});}
    }
    const conversationalRequest=conversational?buildConversationalCatalogRequest(body,details,outputSize,{
      door:doorSource,drawer:drawerSource,upper:mainReference,base:baseReference,countertop:countertopReference,backsplash:backsplashReference,flooring:flooringReference
    }):null;
    const selectedPrompt=conversational?conversationalRequest.prompt:projected?locatorPrompt(body,details,projection):direct?directCatalogInstructions(body,details):applyCatalogInstructions(body,{doorSource:!!doorSource,drawerSource:!!drawerSource,drawer:!!drawerReference,upper:!!mainReference,base:!!baseReference&&baseReference!==mainReference,countertop:!!countertopReference,backsplash:!!backsplashReference,flooring:!!flooringReference},details);
 
    const form = new FormData();
    const generationId = createGenerationId();
    const generationStartedAt = Date.now();
    const attachedImages = [];
    function observeImage(role, dataUrl, fallbackName) {
      if (stripDataUrl(dataUrl)) {
        attachedImages.push(describeImage(role, dataUrl, `${fallbackName}.${getExt(getMimeType(dataUrl, "image/jpeg"))}`, attachedImages.length + 1));
      }
    }
    const attachmentStatus = {
      kitchen: false,
      catalogDoor: false,
      catalogDrawer: !drawerReference,
      upperSwatch: direct||conversational,
      localCatalogProjection: projected,
      baseSwatch: photoOnly || !baseReference || baseReference === mainReference,
      countertop: photoOnly || !countertopReference,
      backsplash: photoOnly || !backsplashReference,
      flooring: photoOnly || !flooringReference
    };
    if(conversational){
      // Record attachment metadata only, never the original image contents.
      for(const item of conversationalRequest.images)observeImage(item.role,item.reference,item.fileName);
      attachmentStatus.kitchen=!!body.image;
      attachmentStatus.catalogDoor=!!doorSource;
    }else{
    form.append("model", imageModel);
    form.append("prompt", selectedPrompt);
    form.append("size", outputSize);
    form.append("quality", CATALOG_IMAGE_QUALITY);
    attachmentStatus.kitchen = appendImage(form, body.image, "kitchen");
    if (attachmentStatus.kitchen) observeImage("Kitchen photo", body.image, "kitchen");
    if(!projected){
      attachmentStatus.catalogDoor = appendImage(form, doorReference, "selected-catalog-door-exact-reference");
      if (attachmentStatus.catalogDoor) observeImage(sourceWasSplit?"Original uploaded door cropped away from its accompanying drawer":doorSource?"Original catalog door photograph":"Approved AI cabinet door master", doorReference, "selected-catalog-door-exact-reference");
    }
    if (drawerReference) attachmentStatus.catalogDrawer = appendImage(form, drawerReference, "selected-catalog-drawer-front-reference");
    if (attachmentStatus.catalogDrawer && drawerReference) observeImage(drawerSource?"Original catalog drawer photograph":"Approved AI drawer-front master", drawerReference, "selected-catalog-drawer-front-reference");
    if(!photoOnly){
    attachmentStatus.upperSwatch = appendImage(form, upperMaterialRef, "selected-upper-swatch-reference");
    if (attachmentStatus.upperSwatch) observeImage("Upper finish material tile", upperMaterialRef, "selected-upper-swatch-reference");
    if (baseReference && baseReference !== mainReference) attachmentStatus.baseSwatch = appendImage(form, lowerMaterialRef, "selected-base-swatch-reference");
    if (attachmentStatus.baseSwatch && baseReference && baseReference !== mainReference) observeImage("Base finish material tile", lowerMaterialRef, "selected-base-swatch-reference");
    if (countertopReference) attachmentStatus.countertop = appendImage(form, countertopReference, "selected-countertop-reference");
    if (attachmentStatus.countertop && countertopReference) observeImage("Countertop reference", countertopReference, "selected-countertop-reference");
    if (backsplashReference) attachmentStatus.backsplash = appendImage(form, backsplashReference, "selected-backsplash-reference");
    if (attachmentStatus.backsplash && backsplashReference) observeImage("Backsplash reference", backsplashReference, "selected-backsplash-reference");
    if (flooringReference) attachmentStatus.flooring = appendImage(form, flooringReference, "selected-flooring-reference");
    if (attachmentStatus.flooring && flooringReference) observeImage("Flooring reference", flooringReference, "selected-flooring-reference");

    }

    }
    if (!attachmentStatus.kitchen) return res.status(400).json({ error: "Kitchen image could not be attached. Upload the kitchen photo again and retry." });
    if (!projected && !attachmentStatus.catalogDoor) return res.status(400).json({ error: "Catalog door image could not be attached. Select the catalog door again after the page finishes loading." });
    if (drawerReference && !attachmentStatus.catalogDrawer) return res.status(400).json({ error: "Catalog drawer front image could not be attached. Select the catalog door style again after the page finishes loading." });
    if (!projected && !attachmentStatus.upperSwatch) return res.status(400).json({ error: "Catalog finish swatch could not be attached. Select the catalog color swatch again after the page finishes loading." });

    const inspectorPayload = {
      model: imageModel,
      size: outputSize,
      quality: CATALOG_IMAGE_QUALITY,
      promptVersion: activePromptVersion,
      prompt: selectedPrompt,
      generationMode: conversational?"conversational-reference-edit":projected?"local-photo-projection":direct?"direct-two-photo":"single-pass",
      sourceWasSplit,
      requestCount: 1,
      ...(conversational?{mainlineModel:CONVERSATION_MODEL,endpoint:"/v1/responses",maxImageCalls:1}:{}),
      passes: [{ stage: conversational?"vision-guided image edit":projected?"automatic face locator":"combined", prompt: selectedPrompt }],
      attachmentStatus,
      attachments: attachedImages.map(function(image) {
        return {
          order: image.order,
          role: image.role,
          fileName: image.fileName,
          mime: image.mime,
          bytes: image.bytes,
          dataUrl: image.dataUrl
        };
      })
    };
    reservation=await reserveGeneration(quota);
    if(!reservation.ok)return res.status(403).json({error:"Preview limit reached or remaining previews are in progress.",used:reservation.used,limit:quota.limit});
    await saveGenerationRecord({
      generationId,
      timestamp: new Date(generationStartedAt).toISOString(),
      status: "sent",
      model: imageModel,
      promptVersion: activePromptVersion,
      quality: CATALOG_IMAGE_QUALITY,
      attachmentStatus,
      summary: {
        manufacturer: body.manufacturer || body.selectedCatalog || "",
        cabinetLine: body.cabinetLine || "",
        doorStyle: body.catalogDoorName || body.selectedDoorStyle || body.style || "",
        drawerFront: body.catalogDrawerName || "",
        doorConstructionType: cleanPromptTest ? "" : doorConstructionType,
        drawerConstructionType: cleanPromptTest ? "" : drawerConstructionType,
        doorProfileDescription: cleanPromptTest ? "" : doorProfileDescription,
        drawerProfileDescription: cleanPromptTest ? "" : drawerProfileDescription,
        doorProfileMustAvoid: cleanPromptTest ? "" : doorProfileMustAvoid,
        drawerProfileMustAvoid: cleanPromptTest ? "" : drawerProfileMustAvoid,
        promptMode: conversational ? "conversational-reference-edit" : projected ? "local-photo-projection" : direct ? "direct-two-photo" : (cleanPromptTest ? "clean-reference-only" : "catalog-guided"),
        requestCount: 1,
        upperFinish: body.upperSwatchName || body.selectedFinishColor || body.color || "",
        baseFinish: body.baseSwatchName || body.selectedBaseFinishColor || body.island || body.upperSwatchName || "",
        countertop: body.countertop || "",
        backsplash: body.backsplash || "",
        flooring: body.flooring || ""
      },
      prompt: selectedPrompt,
      payload: inspectorPayload,
      referenceImages: attachedImages,
      warnings: attachedImages.length ? [] : ["No image attachments were recorded before OpenAI request."]
    }).catch(function(error) {
      console.warn("Generation inspector logging skipped.", error?.message || error);
    });

    const openaiResponse = conversational
      ? await fetch("https://api.openai.com/v1/responses", {method:"POST",headers:{Authorization:`Bearer ${process.env.OPENAI_API_KEY}`,"Content-Type":"application/json"},body:JSON.stringify(conversationalRequest.request)})
      : await fetch("https://api.openai.com/v1/images/edits", { method: "POST", headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` }, body: form });
    let result = await openaiResponse.json();
    if (!openaiResponse.ok) {
      await updateGenerationRecord(generationId, {
        status: "error",
        result: {
          generationTimeMs: Date.now() - generationStartedAt,
          image: "",
          imageSize: ""
        },
        error: {
          status: openaiResponse.status,
          message: result?.error?.message || result?.message || "OpenAI image edit failed."
        }
      }).catch(function(error) {
        console.warn("Generation inspector error logging skipped.", error?.message || error);
      });
      return res.status(openaiResponse.status).json({ error: result?.error?.message || result?.message || "OpenAI image edit failed." });
    }

    const conversationalResult=conversational?readConversationalCatalogResult(result):null;
    if(conversational && conversationalResult.error){
      await updateGenerationRecord(generationId,{status:"error",error:{status:502,message:conversationalResult.error}}).catch(()=>{});
      return res.status(502).json({error:conversationalResult.error});
    }
    let imageBase64 = conversational?conversationalResult.imageBase64:result?.data?.[0]?.b64_json;
    let projectionSummary=null;
    const imageUrl = result?.data?.[0]?.url;
    if(imageBase64&&!(await previewFrameMatches(imageBase64,outputSize))){
      await updateGenerationRecord(generationId,{status:"error",error:{status:502,message:"Preview returned the wrong image dimensions."}}).catch(()=>{});
      return res.status(502).json({error:"The preview did not preserve the original photo frame. Please try again; no preview was used."});
    }
    if(projected&&imageBase64){
      try{
        const projectedResult=await applyCatalogProjection(Buffer.from(imageBase64,"base64"),projection);
        imageBase64=projectedResult.image.toString("base64");
        projectionSummary=projectedResult.summary;
      }catch(error){
        // Never show the temporary locator colors or silently redraw the
        // style. No automatic paid retry; a rejected preview uses no plan unit.
        await updateGenerationRecord(generationId,{status:"error",error:{status:502,message:error.message}}).catch(()=>{});
        return res.status(502).json({error:"The automatic cabinet-face detection could not complete this photo. No unfinished preview was shown or counted."});
      }
    }
    const updatedUsed = imageBase64 ? await finishGeneration(reservation,true) : reservation.used;
    if(imageBase64)reservation=null;
    const generatedImage = imageBase64 ? `data:image/png;base64,${imageBase64}` : imageUrl || "";
    if (generatedImage) {
      await updateGenerationRecord(generationId, {
        status: "complete",
        result: {
          generationTimeMs: Date.now() - generationStartedAt,
          image: "",
          imageSize: imageSizeLabel(generatedImage),
          ...(projected?{projectionSummary}:{}),
          ...(conversational?{revisedPrompt:conversationalResult.revisedPrompt}:{} )
        }
      }).catch(function(error) {
        console.warn("Generation inspector result logging skipped.", error?.message || error);
      });
    }
    if (imageBase64) return res.status(200).json({ image: `data:image/png;base64,${imageBase64}`, used: updatedUsed, limit: safeMonthlyLimit, ...(projected?{projectionSummary}:{}) });
    // Generated URL-only responses cannot be independently verified; do not consume an allowance.
    await updateGenerationRecord(generationId, {
      status: "error",
      result: {
        generationTimeMs: Date.now() - generationStartedAt,
        image: "",
        imageSize: ""
      },
      error: {
        status: 500,
        message: "No image returned from OpenAI."
      }
    }).catch(function(error) {
      console.warn("Generation inspector empty result logging skipped.", error?.message || error);
    });
    return res.status(500).json({ error: "No image returned from OpenAI." });
  } catch (error) {
    return res.status(500).json({error:"Could not generate preview. Please try again."});
  } finally {
    if(reservation?.ok)await finishGeneration(reservation,false).catch(()=>{});
  }
}
