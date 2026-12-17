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
  const attachments=[["Kitchen photo: layout, lighting, camera and room ONLY.",true],["Selected cabinet-door master: exact door geometry.",true],["Selected drawer-front master: exact drawer geometry.",refs.drawer],["Upper finish swatch: color/material only.",refs.upper],["Base finish swatch: color/material only.",refs.base],["Countertop reference: material only.",refs.countertop],["Backsplash reference: material only.",refs.backsplash],["Flooring reference: material only.",refs.flooring]];
  let order=0,labels=[],indices={};
  const keys=["kitchen","door","drawer","upper","base","countertop","backsplash","flooring"];
  attachments.forEach(([label,present],i)=>{if(present){indices[keys[i]]=++order;labels.push(order+". "+label);}});
  const surface=(key,label)=>{const v=selection(details[key]);return v?"Replace only "+label+" with "+(indices[key]?"the exact material in image "+indices[key]:v)+". Preserve dimensions, openings, edges, geometry and perspective.":"Leave the "+label+" unchanged.";};
  return `Create one photorealistic cabinet refacing preview.

ATTACHMENTS IN ACTUAL ORDER:
${labels.join("\n")}

PRIMARY REQUIRED CHANGE: Replace EVERY existing removable cabinet door face with the exact selected catalog design in image 2 (${details.doorName}). The original kitchen is the authority for cabinet boxes, openings, counts, room and perspective, NOT the old door profile. Change the old rail/stile arrangement, panel depth, bevels, grooves and surface geometry wherever necessary to replicate the selected door. Match the visible contour, frame proportions, profile sequence, panel outline and depth direction. Do not merely recolor old doors or use a generic replacement.
Door construction: ${details.doorConstructionType||"match reference"}.
Door profile: ${body.catalogDoorProfileDescription||"match image 2"}.
Avoid: ${body.catalogDoorProfileMustAvoid||"old door profile and generic substitutes"}.

DRAWER FRONTS: ${indices.drawer?"Replace every drawer front with the exact drawer-front design in image "+indices.drawer+". Match its independent profile, relief, proportions, and bevels.":"No separate drawer-front master is attached. Match the selected door family's design adapted naturally to drawer-front proportions. Do not take geometry from a finish swatch."}
${indices.drawer?"Drawer profile: "+(body.catalogDrawerProfileDescription||"match reference")+". Avoid: "+(body.catalogDrawerProfileMustAvoid||"generic substitutions"):""}

UPPER FINISH: ${details.upperName} ${details.upperHex||""}. ${indices.upper?"Match material/color in image "+indices.upper+".":""} Apply to every upper face, frame, end panel, filler and trim.
BASE FINISH: ${details.baseName} ${details.baseHex||""}. ${indices.base?"Match material/color in image "+indices.base+".":"Use the upper finish reference when the same finish is chosen."} Apply to ALL lower cabinets, island, peninsula, drawer fronts, frames, toe kicks, and exposed sides.
Finish images cannot change door geometry.

${heightInstruction(body.upperHeight)}
Hardware: ${body.hardware||"Preserve existing hardware appearance and placement"}. Keep placement natural and consistent.
${surface("countertop","countertops")}
${surface("backsplash","backsplash")}
${surface("flooring","flooring")}

LOCKED SCENE: Do not move or add cabinet boxes, openings, doors, drawers, appliances, countertops, walls, windows, sink, decor or lighting. Keep the camera and perspective. Only the selected door and drawer surface geometry, finishes, hardware, optional upper extension and selected surfaces may change. Final check: ensure the selected door style is visually obvious across the whole kitchen, not merely a color change.`;
}
