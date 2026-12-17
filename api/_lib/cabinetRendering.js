import sharp from "sharp";

const styles={
  shaker:"Five-piece Shaker: four straight square rails and stiles surrounding a visibly recessed, flat rectangular center. Crisp inside corners, subtle recess shadows; no raised center or ornamental bevel.",
  raised:"Traditional raised panel: the rectangular center visibly projects forward, with a sloped bevel transitioning down toward the surrounding frame. Not a recessed Shaker panel and not a slab.",
  slab:"Slab: one continuous smooth flat flush face. Remove all old rails, stiles, panel grooves, raised/recessed panels, molding and bevel steps. Retain only the outer reveals between separate fronts."
};
export function profileType(style){
  const value=String(style||"shaker cabinet doors").toLowerCase();
  return /shaker/.test(value)?"shaker":/raised/.test(value)?"raised":/slab|flat[- ]panel|flat face/.test(value)?"slab":"";
}
export function profileInstruction(style){
  return styles[profileType(style)]||String(style||"selected door profile");
}
export function selection(value){
  const s=String(value||"").trim();
  return /^(keep (existing|as is)|same as (main|upper)|no change)/i.test(s)?"":s;
}
export function isCustom(value){return /^custom\s+.*reference$/i.test(String(value||"").trim());}
export function imageRef(value){return typeof value==="string"&&/^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=\r\n]+$/i.test(value)?value:null;}
// Preserve the original frame with GPT Image 2's supported flexible resolution.
// About 1.5MP, both dimensions divisible by 16, aspect ratio no greater than 3:1.
export async function imageEditSize(dataUrl){
  if(!imageRef(dataUrl))return null;
  try{
    const meta=await sharp(Buffer.from(dataUrl.split(",")[1],"base64")).metadata();
    const rotated=meta.orientation>=5&&meta.orientation<=8;
    const w=rotated?meta.height:meta.width,h=rotated?meta.width:meta.height;
    if(!w||!h||w/h>3||h/w>3)return null;
    const scale=Math.sqrt(1536*1024/(w*h));
    let outW=Math.max(16,Math.round(w*scale/16)*16),outH=Math.max(16,Math.round(h*scale/16)*16);
    if(outW>outH*3)outH=Math.ceil(outW/3/16)*16;
    if(outH>outW*3)outW=Math.ceil(outH/3/16)*16;
    return outW+"x"+outH;
  }catch{return null;}
}
// Local validation: the returned image must have the requested frame. No
// additional network call or customer-image disclosure is involved.
export async function previewFrameMatches(base64,requestedSize){
  try{
    const [w,h]=requestedSize.split("x").map(Number);
    const meta=await sharp(Buffer.from(base64,"base64")).metadata();
    return meta.width===w&&meta.height===h;
  }catch{return false;}
}
// A finish chip is a material/color sample, not another door design.
// A central texture crop removes surrounding rails, stiles, frames and margins.
export async function finishMaterialTile(reference){
  if(!imageRef(reference))return null;
  try{
    const normalized=await sharp(Buffer.from(reference.split(",")[1],"base64")).rotate().flatten({background:"#ffffff"}).png().toBuffer();
    const meta=await sharp(normalized).metadata();
    if(!meta.width||!meta.height)return null;
    const side=Math.max(1,Math.floor(Math.min(meta.width,meta.height)*0.48));
    const pixels=await sharp(normalized).extract({left:Math.floor((meta.width-side)/2),top:Math.floor((meta.height-side)/2),width:side,height:side}).resize(256,256,{fit:"fill"}).png().toBuffer();
    return "data:image/png;base64,"+pixels.toString("base64");
  }catch{return null;}
}
export function catalogDepthRule(type){
  const key=String(type||"").toLowerCase();
  if(key==="raised")return "The center panel of BOTH base and upper cabinet doors must visibly project forward, with the exact raised-panel bevel/transition of image 2. Show natural highlight on the raised face and relief shadows at the bevel in BOTH painted and stained wood finishes. Do not substitute a recessed Shaker panel or a flat slab on any base door.";
  if(key==="inset")return "The center panel of BOTH base and upper cabinet doors must visibly sit behind the surrounding frame, with the exact recess outline and transitions of image 2. Never replace lower door geometry with a raised center, smooth slab, or a generic Shaker design.";
  if(key==="slab")return "ALL base and upper door faces are continuous slab faces matching image 2: remove every former rail, stile, recessed panel, applied molding and decorative groove from every door face. Lower doors cannot retain their old framed design.";
  return "Use the exact visible panel depth, transitions, bevel shape and frame geometry of image 2 on BOTH base and upper cabinet doors. Never simplify or retain a different lower-door profile.";
}
export function heightInstruction(value){
  return /extend.*ceiling/i.test(String(value||""))?"Extend ONLY the existing upper cabinets upward to the ceiling within their original horizontal footprint; preserve the kitchen layout, appliances, and all lower cabinets. Match the new door geometry and finish.":"Preserve existing cabinet box sizes and heights.";
}
const cache=new Map();
export async function profileGuide(type){
  if(!styles[type])return null;
  if(cache.has(type))return cache.get(type);
  function face(x,y,w,h){
    let b=Math.round(Math.min(w,h)*.19),ix=x+b,iy=y+b,iw=w-2*b,ih=h-2*b;
    let outer='<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="3" fill="url(#face)" stroke="#808780" stroke-width="2"/>';
    if(type==="slab")return outer;
    if(type==="shaker")return outer+'<rect x="'+ix+'" y="'+iy+'" width="'+iw+'" height="'+ih+'" fill="#aeb4aa" stroke="#747d72" stroke-width="3"/><path d="M'+(ix+3)+' '+(iy+ih-4)+' h'+(iw-6)+'" stroke="#eff2e9" stroke-width="4"/>';
    let q=Math.max(7,Math.round(b*.5));
    return outer+'<rect x="'+(ix-q)+'" y="'+(iy-q)+'" width="'+(iw+2*q)+'" height="'+(ih+2*q)+'" fill="#888e85"/><rect x="'+ix+'" y="'+iy+'" width="'+iw+'" height="'+ih+'" fill="url(#bevel)" stroke="#dfe3dc" stroke-width="2"/><rect x="'+(ix+q)+'" y="'+(iy+q)+'" width="'+(iw-2*q)+'" height="'+(ih-2*q)+'" fill="url(#face)" stroke="#e8ede3" stroke-width="2"/>';
  }
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="500" height="660" viewBox="0 0 500 660"><defs><linearGradient id="face" x2="0.8" y2="1"><stop stop-color="#e5e9e0"/><stop offset="1" stop-color="#aeb5ab"/></linearGradient><linearGradient id="bevel" x2="0.8" y2="1"><stop stop-color="#f1f2ec"/><stop offset="1" stop-color="#858c81"/></linearGradient></defs><rect width="500" height="660" fill="#f5f6f3"/>'+face(70,42,360,415)+face(70,490,360,130)+'</svg>';
  const png=await sharp(Buffer.from(svg)).png().toBuffer();
  cache.set(type,png);return png;
}
export function applyCatalogInstructions(body,refs,details){
  const attachments=[["Original customer kitchen: the only IMAGE TO EDIT. Preserve its exact composition, layout and all unselected pixels.",true],[refs.doorSource?"Selected original catalog door photograph: exact door geometry.":"Selected cabinet-door master: exact door geometry.",true],[refs.drawerSource?"Selected original catalog drawer photograph: exact drawer geometry.":"Selected drawer-front master: exact drawer geometry.",refs.drawer],["Upper finish swatch: color/material only. Cropped texture tile, never a door design.",refs.upper],["Base finish swatch: color/material only. Cropped texture tile, never a door design.",refs.base],["Countertop reference: material only.",refs.countertop],["Backsplash reference: material only.",refs.backsplash],["Flooring reference: material only.",refs.flooring]];
  let order=0,labels=[],indices={};
  const keys=["kitchen","door","drawer","upper","base","countertop","backsplash","flooring"];
  attachments.forEach(([label,present],i)=>{if(present){indices[keys[i]]=++order;labels.push(order+". "+label);}});
  const surface=(key,label)=>{const v=selection(details[key]);return v?"Replace only "+label+" with "+(indices[key]?"the exact material in image "+indices[key]:v)+". Preserve dimensions, openings, edges, geometry and perspective.":"Leave the "+label+" unchanged.";};
  return `EDIT IMAGE 1 ONLY, using a localized cabinet refacing edit. Output the exact same photograph, from the identical fixed camera point, with the original frame dimensions, crop, perspective, original room and original object locations. Do NOT generate a new kitchen inspired by these images. All other input images are references for specific surface materials or removable door/drawer faces, never room or scene templates.

NON-NEGOTIABLE SCENE LOCK: Retain all visible appliances and their exact sizes, locations and orientations (particularly any range, oven, microwave, refrigerator or dishwasher). Preserve sinks, faucet locations, windows, doors, wall corners, island/peninsula outlines, counter shapes, cabinet box/opening positions, floor lines, decorations, original lighting, perspective and visible background. Preserve the entire field of view including the original image borders. No cropping, zooming, recentering, new cabinet runs, new fixtures, or kitchen redesign. When a selected edit does not affect a pixel, leave that part of image 1 alone. The exact original photo is the starting canvas, not a conceptual room reference.

ATTACHMENTS IN ACTUAL ORDER:
${labels.join("\n")}

PRIMARY REQUIRED CHANGE: Replace EVERY existing removable cabinet door face with the exact selected catalog design in image 2 (${details.doorName}). The original kitchen is the authority for cabinet boxes, openings, counts, room and perspective, NOT the old door profile. The selected original catalog photograph, if attached, is the authority for door profile geometry; an inferred description may clarify ambiguous depth but must never override clear visible details. Do not copy reference wood color or framing. Change the old rail/stile arrangement, panel depth, bevels, grooves and surface geometry wherever necessary to replicate the selected door. Match the visible contour, frame proportions, profile sequence, panel outline and depth direction. Do not merely recolor old doors or use a generic replacement.
ONE DOOR PROFILE, TWO FINISH GROUPS. The selected geometry in image 2 is the same for every door, regardless of color, wood species, stain, paint, size or location. Treat all base and upper doors as the same catalog model scaled only to fit the existing openings.
BASE / LOWER DOOR REPLACEMENT FIRST: Replace every hinged base door with the exact selected door profile from image 2, including beneath drawers, left and right of the range, around the sink, below countertops, on the island and peninsula, on tall storage and on partly visible edge cabinets. Remove the old lower door face pattern entirely; do not merely stain or refinish an existing lower face. A different base color never justifies a different door construction.
UPPER / WALL DOOR REPLACEMENT: Apply the identical selected door profile to every upper hinged door. Base and upper panel relief, rail and stile profiles, edge and bevel detail must match one another and image 2 even when the finishes differ.
Door construction: ${details.doorConstructionType||"match reference"}.
${catalogDepthRule(details.doorConstructionType)}
Door profile: ${body.catalogDoorProfileDescription||"match image 2"}.
Avoid: ${body.catalogDoorProfileMustAvoid||"old door profile and generic substitutes"}.

DRAWER FRONTS: ${indices.drawer?"Replace every drawer front with the exact drawer-front design in image "+indices.drawer+". Match its independent profile, relief, proportions, and bevels. This reference is ONLY for separate drawer fronts, never for the hinged base doors directly below drawers.":"No separate drawer-front master is attached. Match the selected door family's design adapted naturally to drawer-front proportions. Do not take geometry from a finish swatch."}
${indices.drawer?"Drawer profile: "+(body.catalogDrawerProfileDescription||"match reference")+". Avoid: "+(body.catalogDrawerProfileMustAvoid||"generic substitutions"):""}

UPPER FINISH: ${details.upperName} ${!indices.upper&&details.upperHex||""}. ${indices.upper?"Match the actual material and color in cropped texture image "+indices.upper+"; apply to the SAME specified door geometry.":""} Apply to every upper face, frame, end panel, filler and trim.
BASE FINISH: ${details.baseName} ${!indices.base&&details.baseHex||""}. ${indices.base?"Match the actual material and color in cropped texture image "+indices.base+"; apply to the SAME specified door geometry.":"Use the upper finish reference when the same finish is chosen."} Apply to ALL lower cabinets, island, peninsula, drawer fronts, frames, toe kicks, and exposed sides.
Finish texture images supply only color, stain, sheen and visible grain. Do not infer or copy any cabinet shape from a finish tile. Stained wood must retain the same physical panel relief as painted doors.

${heightInstruction(body.upperHeight)}
Hardware: ${body.hardware||"Preserve existing hardware appearance and placement"}. Keep placement natural and consistent.
${surface("countertop","countertops")}
${surface("backsplash","backsplash")}
${surface("flooring","flooring")}

LOCKED SCENE: Do not move or add cabinet boxes, openings, doors, drawers, appliances, countertops, walls, windows, sink, decor or lighting. Keep the identical camera, lens, field of view and framing. No added sink, island, appliances, cabinets, walls or windows. Only the selected door and drawer surface geometry, finishes, hardware, optional upper extension and selected surfaces may change. Final check: if viewed as a before/after overlay, permanent landmarks must align at the same image coordinates and the selected door profile must be visible on EVERY lower hinged door as clearly as it is on every upper hinged door. Inspect the doors beneath the drawers, under the sink and beside the range individually. If any lower door looks like a different profile (even if the color is correct), correct its geometry before finalizing.`;
}

// A deliberately small alternative to the multi-reference catalog prompt.
// The actual uploaded door photo is the sole design authority; no predefined
// style vocabulary, generated masters, or separate finish images are needed.
export function directCatalogInstructions(body, details) {
  const desc=value=>String(value||"").replace(/\s+/g," ").trim().slice(0,240);
  const finish=(name,hex)=>{
    const color=/^#[0-9a-f]{6}$/i.test(String(hex||""))?hex:"";
    return [desc(name),color].filter(Boolean).join(" ")||"the selected finish";
  };
  const upper=finish(details.upperName,details.upperHex);
  const base=finish(details.baseName,details.baseHex);
  const surfaceEdits=[["countertop","countertops"],["backsplash","backsplash"],["flooring","flooring"]]
    .map(([key,label])=>selection(details[key])?label+": "+desc(details[key]):"").filter(Boolean);
  return [
    "Edit the first image (the original kitchen photo). Replace every cabinet door with the exact door design shown in the second image. Match its visible shape, panel profile, frame proportions, routed details and bevels as closely as possible. Use this same design on ALL upper, lower, tall and island doors. Do not leave the old lower door style or substitute a generic style.",
    "Upper cabinet finish: "+upper+". Base and island cabinet finish: "+base+". Use the selected finishes while keeping the door geometry identical. Adapt matching drawer fronts naturally.",
    "Keep the original kitchen layout, camera angle, framing, cabinet openings, appliances and other objects unchanged.",
    desc(body.hardware)?"Hardware: "+desc(body.hardware)+".":"",
    /extend.*ceiling/i.test(String(body.upperHeight||""))?"Extend the existing upper cabinets to the ceiling.":"",
    surfaceEdits.length?"Other selected changes only: "+surfaceEdits.join("; ")+".":"",
    "Return a realistic edited photograph of the original kitchen, not a different kitchen."
  ].filter(Boolean).join("\n");
}
