import {getGenerationQuota,reserveGeneration,finishGeneration} from "./_lib/generationQuota.js";
import {profileType,profileInstruction,profileGuide,selection,isCustom,imageRef,heightInstruction,imageEditSize,previewFrameMatches,finishMaterialTile} from "./_lib/cabinetRendering.js";
export const config = {
  api: {
    bodyParser: {
      sizeLimit: "25mb"
    }
  }
};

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

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(200).end();

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  let reservation=null;
  try {
    const {
      image,
      mainCustomColorImage,
      islandCustomColorImage,
      color,
      island,
      style,
      upperHeight,
      hardware,
      countertop,
      backsplash,
      flooring
    }=req.body||{};
    if(!process.env.OPENAI_API_KEY)return res.status(500).json({error:"Image service is not configured."});
    const quota=await getGenerationQuota(req.body||{});
    if(!quota.ok)return res.status(403).json({error:quota.error});
    const safeMonthlyLimit=quota.limit;

    if (!image) {
      return res.status(400).json({ error: "Missing kitchen image." });
    }

    const kitchenBase64 = stripDataUrl(image);

    if (!imageRef(image)) {
      return res.status(400).json({ error: "Invalid kitchen image." });
    }

    const kitchenMime = getMimeType(image, "image/jpeg");
    const kitchenExt = getExt(kitchenMime);

    const hasMainCustom =
      isCustom(color) && !!imageRef(mainCustomColorImage);

    const hasBaseCustom =
      isCustom(island) && !!imageRef(islandCustomColorImage);

    if((isCustom(color)&&!hasMainCustom)||(isCustom(island)&&!hasBaseCustom))return res.status(400).json({error:"Upload the selected custom cabinet finish image again."});
    const mainMaterialRef=hasMainCustom?await finishMaterialTile(mainCustomColorImage):null;
    const baseMaterialRef=hasBaseCustom?await finishMaterialTile(islandCustomColorImage):null;
    if((hasMainCustom&&!mainMaterialRef)||(hasBaseCustom&&!baseMaterialRef))return res.status(400).json({error:"Could not read the selected cabinet finish image."});
    const mainBase64=stripDataUrl(mainMaterialRef),baseBase64=stripDataUrl(baseMaterialRef);
    const mainMime="image/png",baseMime="image/png",mainExt="png",baseExt="png";

    const upperColorText = hasMainCustom
      ? "the uploaded upper cabinet reference image"
      : color || "white painted cabinets";

    const baseColorText = hasBaseCustom
      ? "the uploaded base/lower cabinet reference image"
      : island || "the same finish as the upper cabinets";

    const selectedStyle = style || "shaker cabinet doors";

    const selectedUpperHeight =
      upperHeight || "Keep existing upper cabinets exactly as they are.";

    const selectedHardware = hardware || "matte black cabinet pulls";

    const selectedCountertop = selection(countertop);
    const selectedBacksplash = selection(backsplash);
    const selectedFlooring = selection(flooring);

    const countertopInstruction = selectedCountertop
      ? `Replace only the visible countertop surfaces with ${selectedCountertop}. Preserve the exact countertop shape, edge, thickness, overhang, sink cutout, appliance openings, seams, shadows, and layout.`
      : "Keep the existing countertops unchanged.";

    const backsplashInstruction = selectedBacksplash
      ? `Replace only the visible backsplash area with ${selectedBacksplash}. Preserve outlets, windows, trim, cabinets, countertops, wall layout, shadows, and perspective.`
      : "Keep the existing backsplash unchanged.";

    const flooringInstruction = selectedFlooring
      ? `Replace only the visible flooring with ${selectedFlooring}. Preserve the floor perspective, plank or tile scale, shadows, cabinets, appliances, furniture, rugs, walls, and room layout.`
      : "Keep the existing flooring unchanged.";

    const guideType=profileType(selectedStyle);
    const guide=await profileGuide(guideType);
    const references=[];
    let n=1+(guide?1:0)+(hasMainCustom?1:0)+(hasBaseCustom?1:0);
    for(const [key,value] of [["countertop",selectedCountertop],["backsplash",selectedBacksplash],["flooring",selectedFlooring]]){
      if(!isCustom(value))continue;
      const ref=imageRef(req.body[key+"CustomImage"]||req.body[key+"CustomReference"]);
      if(!ref)return res.status(400).json({error:"Upload the selected "+key+" reference again."});
      references.push({key,ref,index:++n});
    }
    const prompt = `
Edit image 1 as the original fixed canvas; keep the same entire frame, crop, camera, room and permanent landmarks. No recentering, zooming, new scene, new fixtures or cabinet runs. Reference images supply geometry/material ONLY, never a new room.

This is a cabinet refacing preview with REQUIRED changes to the removable door and drawer-front style, NOT a remodel.

The original kitchen is the source of truth for layout only, not for old door face geometry.

ATTACHMENTS: image 1 is the original kitchen. ${guide?"Image 2 is the required selected door and drawer geometry reference — do not copy its neutral color.":""}
${hasMainCustom?"Upper finish swatch: image "+(guide?3:2)+".":""}
${hasBaseCustom?"Base finish swatch: image "+(2+(guide?1:0)+(hasMainCustom?1:0))+".":""}
${references.map(r=>"Image "+r.index+" is the selected "+r.key+" material reference.").join("\n")}

The original uploaded kitchen photo is the source of truth.

MOST IMPORTANT RULE:
Preserve the exact existing cabinet BOX layout and openings; replace the geometry of every removable cabinet door and drawer face.

Do NOT:
- redesign the kitchen
- change any door into a drawer
- change any drawer into a door
- add doors
- add drawers
- remove doors
- remove drawers
- change cabinet box sizes except an explicitly selected upper extension
- change cabinet positions
- move seams
- move face-frame openings
- change appliance openings
- change the camera angle
- change the perspective
- change the room shape

Change the selected door and drawer profile, cabinet finish colors, hardware appearance, and the countertop, backsplash, or flooring only when those options are selected.

CABINET GROUPS:
Treat the cabinets as exactly two FINISH groups, but ONE identical door profile on every upper, lower and tall hinged cabinet door. Color and wood stain must never change the selected geometry.

GROUP 1: UPPER / WALL CABINETS
Upper cabinets means every cabinet mounted above the countertops.

GROUP 2: BASE / LOWER CABINETS
Base cabinets means every cabinet surface below the countertops across the entire kitchen.

This does NOT mean island only.
This does NOT mean peninsula only.
This does NOT mean only the right-side cabinets.
This means ALL lower cabinets from left to right.

UPPER CABINET FINISH:
Apply this finish to every upper cabinet:
${upperColorText}

This includes:
- every upper cabinet door
- every upper cabinet side panel
- every upper face frame
- every upper rail
- every upper stile
- every upper filler strip
- every upper cabinet trim piece

BASE / LOWER CABINET FINISH:
Apply this finish to every lower cabinet:
${baseColorText}

This includes:
- every lower cabinet door
- every lower drawer front
- every drawer stack
- every sink base door
- every range-side lower cabinet
- every dishwasher-side lower panel
- every exposed side panel
- every exposed end panel
- every lower face frame
- every lower rail
- every lower stile
- every lower filler strip
- every toe kick
- every island cabinet
- every peninsula cabinet
- every lower cabinet trim piece

BASE CABINET CONSISTENCY:
Every cabinet below the countertop must match the selected base/lower finish.

Do not leave any lower cabinet door in the old finish.
Do not leave any lower drawer front in the old finish.
Do not leave any lower face frame in the old finish.
Do not leave any toe kick in the old finish.
Do not leave any exposed side panel in the old finish.
Do not leave any left-side lower cabinet in the old finish.
Do not leave any sink-base lower cabinet in the old finish.
Do not leave any range-side lower cabinet in the old finish.
Do not leave any dishwasher-side lower cabinet in the old finish.

The entire lower cabinet run must look professionally refinished together as one continuous cabinet group.

DOOR STYLE:
The customer selected this door style:
${selectedStyle}

PRIMARY REQUIRED CHANGE: ${profileInstruction(selectedStyle)}
BASE DOORS FIRST: Replace every hinged base door face in the entire kitchen with the selected door profile, including the doors below drawers, under the sink, beside the range, on the island and at the image edges. The lower doors must have the exact same panel depth, rail/stile geometry and bevels as the upper doors, even when the lower finish is wood and the upper finish is painted. No older base door pattern may remain. Then refit the upper and tall doors using the same profile, and use the guide's appropriate drawer-front geometry only on drawers. The finish reference tiles contain color and wood grain, never alternative door designs.
Apply the selected door profile to EVERY cabinet door and drawer face, including uppers, lowers, island, pantry and drawers. Remove the original face profiles, rails, stiles and surface details as needed. A simple color change retaining the old profile is incorrect.

Do NOT redraw or restructure the cabinet layout to force the door style.
Do NOT change the number of cabinet doors.
Do NOT change the number of drawer fronts.
Do NOT change the size or position of doors or drawers.

Fit the new profile within each original door/drawer opening; preserve boxes and openings, never the old face profile.

UPPER CABINET HEIGHT:
${heightInstruction(selectedUpperHeight)}

HARDWARE:
Use this hardware style:
${selectedHardware}

Keep hardware placement close to the original layout.

COUNTERTOP INSTRUCTION:
${countertopInstruction}

BACKSPLASH INSTRUCTION:
${backsplashInstruction}

FLOORING INSTRUCTION:
${flooringInstruction}

IMPORTANT MATERIAL RULE:
If countertops, backsplash, or flooring are set to Keep Existing or are blank, leave that surface unchanged.
If a new countertop, backsplash, or flooring option is selected, change only that selected surface and preserve everything else.

DO NOT CHANGE:
- appliances
- walls except the selected backsplash area if backsplash is selected
- sink
- faucet
- windows
- trim
- decor
- lighting
- ceiling
- room dimensions
- camera angle
- perspective

FINAL SELF-CHECK:
Before final output, inspect every hinged lower door individually, especially those immediately below drawers and next to the range or sink. Every lower door must reproduce the upper door panel relief and selected profile, not merely match the lower color. Verify all door and drawer faces match the selection.

If any lower cabinet door, drawer front, panel, frame, filler, toe kick, or exposed side is still the original finish, recolor it to the selected base/lower finish before finalizing.

The result must look like the exact same kitchen photo with visibly new selected door and drawer fronts and professionally refaced finishes.
`.trim();

    const form = new FormData();
    const outputSize=await imageEditSize(image);
    if(!outputSize)return res.status(400).json({error:"Please upload a valid kitchen photo with an aspect ratio between 1:3 and 3:1."});
    form.append("model", "gpt-image-2");
    form.append("prompt", prompt);
    form.append("size", outputSize);

    form.append(
      "image[]",
      new File(
        [Buffer.from(kitchenBase64, "base64")],
        `kitchen.${kitchenExt}`,
        { type: kitchenMime }
      )
    );

    if(guide)form.append("image[]",new File([guide],guideType+"-door-profile.png",{type:"image/png"}));

    if (hasMainCustom && mainBase64) {
      form.append(
        "image[]",
        new File(
          [Buffer.from(mainBase64, "base64")],
          `upper-reference.${mainExt}`,
          { type: mainMime }
        )
      );
    }

    if (hasBaseCustom && baseBase64) {
      form.append(
        "image[]",
        new File(
          [Buffer.from(baseBase64, "base64")],
          `base-reference.${baseExt}`,
          { type: baseMime }
        )
      );
    }

    for(const r of references){
      const mime=getMimeType(r.ref);form.append("image[]",new File([Buffer.from(stripDataUrl(r.ref),"base64")],r.key+"-reference."+getExt(mime),{type:mime}));
    }
    reservation=await reserveGeneration(quota);
    if(!reservation.ok)return res.status(403).json({error:"Preview limit reached or remaining previews are in progress.",used:reservation.used,limit:quota.limit});
    const openaiResponse = await fetch("https://api.openai.com/v1/images/edits", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`
      },
      body: form
    });

    const result = await openaiResponse.json();

    if (!openaiResponse.ok) {
      return res.status(openaiResponse.status).json({
        error:
          result?.error?.message ||
          result?.message ||
          "OpenAI image edit failed."
      });
    }

    const imageBase64 = result?.data?.[0]?.b64_json;
    const imageUrl = result?.data?.[0]?.url;

    if (!imageBase64 && !imageUrl) return res.status(502).json({error:"No image returned from OpenAI."});
    if(imageBase64&&!(await previewFrameMatches(imageBase64,outputSize)))return res.status(502).json({error:"The preview did not preserve the original photo frame. Please try again; no preview was used."});
    const updatedUsed=await finishGeneration(reservation,true);
    reservation=null;

    if (imageBase64) {
      return res.status(200).json({
        image: `data:image/png;base64,${imageBase64}`,
        used: updatedUsed,
        limit: safeMonthlyLimit
      });
    }

    if (imageUrl) {
      return res.status(200).json({
        image: imageUrl,
        used: updatedUsed,
        limit: safeMonthlyLimit
      });
    }

    return res.status(500).json({
      error: "No image returned from OpenAI."
    });
  } catch (error) {
    return res.status(500).json({error:"Could not generate preview. Please try again."});
  } finally {
    if(reservation?.ok)await finishGeneration(reservation,false).catch(()=>{});
  }
}
