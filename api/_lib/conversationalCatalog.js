// Shared cabinet preview engine. A vision-capable mainline model interprets the
// original photographs and calls the detailed image editor exactly once.
// No masks, local cabinet overlays, generated geometry masters or paid retries.
import {selection,imageRef,isCustom} from "./cabinetRendering.js";

export const CONVERSATION_MODEL = "gpt-6.3-astra";
export const CONVERSATION_IMAGE_MODEL = "gpt-image-2.6-sunburst";

// Default to the tested high-quality JPEG encoding. Pass previewTransport:"png-v1"
// to use the previous PNG encoding. All model, prompt and reference settings remain unchanged.
export const isTransportTest = body => body?.previewTransport==="jpeg-v1" || body?.previewTransport==="png-v1";
export const isJpegTransportTest = body => body?.previewTransport!=="png-v1";
// Isolated opt-in preview benchmark. Normal callers retain high quality.
export const previewQuality = body => body?.previewQuality==="medium-v1"?"medium":"high";
export function previewTransportResult(body, base64, started, aiStarted, aiFinished, finished=Date.now()){
  const head=Buffer.from(base64.slice(0,24),"base64");
  const mime=head[0]===0xff&&head[1]===0xd8?"image/jpeg":"image/png";
  const image="data:"+mime+";base64,"+base64;
  return {image,...(isTransportTest(body)?{transport:{
    requested:isJpegTransportTest(body)?"JPEG":"PNG",
    quality:previewQuality(body),
    format:mime==="image/jpeg"?"JPEG":"PNG",
    bytes:Buffer.byteLength(base64,"base64"),
    serverMs:finished-started,
    aiMs:aiFinished-aiStarted
  }}:{})};
}
const clean = v => String(v || "").replace(/\s+/g," ").trim().slice(0,200);
const finish = (name,hex) => [clean(name),/^#[0-9a-f]{6}$/i.test(String(hex||""))?hex:""].filter(Boolean).join(" ") || "the selected finish";

export function buildConversationalCatalogRequest(body,details,size,refs){
  const images=[];
  const attach=(role,reference,fileName)=>{
    if(!imageRef(reference))return null;
    images.push({role,reference,fileName});
    return images.length;
  };
  attach("Original kitchen photograph",body.image,"kitchen");
  const doorKind=refs.doorKind||"catalog";
  const doorLabel=doorKind==="builtin"?"Selected standard door and drawer profile":doorKind==="legacy"?"Selected saved catalog door reference":"Original customer-facing catalog door photograph";
  const hasDoor=attach(doorLabel,refs.door,doorKind==="builtin"?"selected-standard-door-profile":"selected-catalog-door-original");
  const drawer=attach("Original matching drawer photograph",refs.drawer,"selected-catalog-drawer-original");
  const customFinishes=[];
  if(isCustom(body.color)&&refs.upper){
    const i=attach("Selected custom upper cabinet finish",refs.upper,"upper-finish");
    if(i)customFinishes.push("Image "+i+" is the upper finish only (color, grain and sheen), not a door design.");
  }
  if(isCustom(body.island)&&refs.base&&refs.base!==refs.upper){
    const i=attach("Selected custom base cabinet finish",refs.base,"base-finish");
    if(i)customFinishes.push("Image "+i+" is the base and island finish only (color, grain and sheen), not a door design.");
  }
  const surfaces=[];
  for(const [key,label] of [["countertop","countertops"],["backsplash","backsplash"],["flooring","flooring"]]){
    if(!selection(details[key]))continue;
    const i=isCustom(body[key])?attach("Selected "+label+" reference",refs[key],key+"-reference"):null;
    surfaces.push(i?"Change only the "+label+" to the material shown in image "+i+".":"Change only the "+label+" to "+clean(details[key])+".");
  }
  const prompt=[
    hasDoor?(doorKind==="builtin"?"Please edit the kitchen in image 1 using the selected standard cabinet door and drawer profile in image 2. Treat image 2 as geometry only, never its neutral color. Produce one natural, photorealistic after photograph.":"Please edit the kitchen in image 1 using the exact cabinet door design in image 2, as if the kitchen had been professionally refaced with the actual manufacturer product. Produce one natural, photorealistic after photograph."):
      "Please edit the kitchen in image 1 with this selected cabinet door style: "+clean(details.doorName)+". Produce one natural, photorealistic after photograph.",
    hasDoor?"Study image 2 itself before editing. Reproduce its actual raised/recessed or flat construction, edge profile, rail and stile proportions, panel outline, decorative details and bevel transitions; do not infer a generic design from the product name. Apply the same physical hinged-door design consistently to every existing upper, base, tall and island cabinet door, including doors beneath drawers. Match the reference at each door's real size and camera perspective.":
      "Apply the selected physical hinged-door design consistently to every upper, base, tall and island cabinet door, including doors beneath drawers. Match the selected profile at each door's real size and camera perspective.",
    "Show the finished refacing with cabinet doors and drawers CLOSED. Swing every open or partly open cabinet door shut; close pulled-out drawers. If a normal cabinet box has an exposed opening because its door or drawer front is missing, fit a new matching closed front in that SAME opening, using the selected reference profile and that cabinet group's finish and hardware. Match neighboring front sizes, gaps, handles and alignment, with one door or a pair as appropriate. Do not leave dishes or stored items visible through a normal enclosed cabinet opening. Conceal those items behind the installed fronts rather than removing the cabinet interiors. Treat framed cabinet-box openings within a run of doors as enclosed storage unless clearly designed as intentional open display shelving; preserve standalone decorative shelves and intentional open niches. Do not add new cabinet boxes or change the kitchen layout.",
    drawer?"Image "+drawer+" is the matching drawer-front design; use it only on drawers, never on hinged cabinet doors.":hasDoor?"If the door photograph shows both a tall hinged door and a shorter matching drawer sample, use each for its corresponding cabinet front. If no drawer is shown, use a compatible drawer front.":"Use compatible matching drawer fronts.",
    "Upper cabinets: "+finish(details.upperName,details.upperHex)+". Base, tall lower and island cabinets: "+finish(details.baseName,details.baseHex)+". The selected finishes replace the sample's color, not its physical profile.",
    ...customFinishes,
    clean(body.hardware)?"Selected hardware: "+clean(body.hardware)+".":"",
    /^(no hardware|without hardware|handleless)/i.test(clean(body.hardware))?
      "Use a clean handleless design with no visible pulls, knobs, or unused hardware holes.":
      "Install cabinet hardware like a professional cabinetmaker, following the actual cabinet divisions and original hinge/swing direction where visible. For a PAIR of hinged doors sharing an opening, mirror the two pulls on the adjacent INNER meeting stiles near the center seam (left door on its right edge, right door on its left edge), never both on the same side or on the outer hinge edges. On a single hinged door, mount the pull or knob on the free opening edge opposite the hinges. Wall/upper cabinet pulls are vertical near the lower opening corner; base cabinet hinged-door pulls are vertical near the upper opening corner. Tall pantry doors use the free edge at a practical reach height, consistently aligned. Install drawer pulls horizontally centered on individual drawer fronts (not across seams), with knobs centered if knobs are selected. Keep hardware on the flat mounting surface near the edge, not on decorative bevels or cabinet frames. Use consistent proportions, offsets and alignment across neighboring fronts. Remove old hardware and unused screw holes; show one correctly attached handle or knob per normal front, no duplicates, floating hardware or handles on open shelves, walls or appliances.",
    /extend.*ceiling/i.test(String(body.upperHeight||""))?"Extend only existing upper cabinet boxes to the ceiling within their current footprint.":"",
    ...surfaces,
    "Preserve the camera angle, image framing, kitchen layout, original cabinet openings and all unselected surfaces, appliances and objects outside the newly closed cabinets. Render authentic wood or paint, three-dimensional relief, light falloff, contact shadows, hardware and narrow natural gaps between fronts. Return the finished edited kitchen photograph only, without sample images, labels, collage or overlay."
  ].filter(Boolean).join("\n");
  const request={
    model:CONVERSATION_MODEL,
    store:false,
    max_tool_calls:1,
    parallel_tool_calls:false,
    tool_choice:{type:"image_generation"},
    input:[{role:"user",content: [
      {type:"input_text",text:prompt},
      ...images.map(x=>({type:"input_image",image_url:x.reference,detail:"high"}))
    ]}],
    tools:[{type:"image_generation",model:CONVERSATION_IMAGE_MODEL,action:"edit",size,quality:previewQuality(body),output_format:isJpegTransportTest(body)?"jpeg":"png",...(isJpegTransportTest(body)?{output_compression:95}:{})}]
  };
  return {request,prompt,images};
}

export function readConversationalCatalogResult(response){
  const calls=Array.isArray(response?.output)?response.output.filter(x=>x?.type==="image_generation_call"):[];
  if(calls.length!==1 || calls[0].status!=="completed" || typeof calls[0].result!=="string" || !calls[0].result)
    return {imageBase64:null,revisedPrompt:"",error:"The AI did not return one completed cabinet preview. No preview was counted."};
  return {imageBase64:calls[0].result,revisedPrompt:typeof calls[0].revised_prompt==="string"?calls[0].revised_prompt.slice(0,8000):"",error:null};
}
