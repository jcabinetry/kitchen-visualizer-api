// Run: node --experimental-test-module-mocks --test tests/cabinet-rendering.test.mjs
// No real customer records, Redis, or paid AI calls.
import {test,mock} from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import {readFile} from "node:fs/promises";
import {imageEditSize,profileGuide} from "../api/_lib/cabinetRendering.js";
import {buildConversationalCatalogRequest} from "../api/_lib/conversationalCatalog.js";
let fakeRedis,records,updates;
mock.module("../api/_lib/redisClient.js",{exports:{getRedis:()=>fakeRedis}});
mock.module("../api/_lib/generationInspectorStore.js",{exports:{saveGenerationRecord:async record=>{records.push(record)},updateGenerationRecord:async(id,record)=>{updates.push({id,...record})}}});
const {default:standard}=await import("../api/generate.js");
const {default:catalog}=await import("../api/generate-catalog.js");
const png=await sharp({create:{width:32,height:32,channels:3,background:"#8ea5ab"}}).png().toBuffer();
const png2=await sharp({create:{width:32,height:32,channels:3,background:"#aa8b72"}}).png().toBuffer();
const img="data:image/png;base64,"+png.toString("base64"),swatch="data:image/png;base64,"+png2.toString("base64");
const body={image:img,companyKey:"fixture",monthlyLimit:200,color:"white",island:"",hardware:"matte black cabinet pulls"};
const cat={...body,catalogDoorName:"Sen Ridge",catalogDoorSourceReference:swatch,catalogDoorReference:img,upperSwatchName:"Sage",upperSwatchHex:"#778372",baseSwatchName:"Walnut",baseSwatchHex:"#8a6648",island:"walnut"};
async function invoke(handler,payload,{empty=false,used=0,limit=200,status="active",wrongFrame=false,responseMode="complete",method="POST"}={}){
  const original=globalThis.fetch;let calls=[],increments=0;records=[];updates=[];
  process.env.UPSTASH_REDIS_REST_URL="https://fixture.invalid";
  process.env.UPSTASH_REDIS_REST_TOKEN="fixture";
  process.env.OPENAI_API_KEY="fixture";
  const pending=new Set();
  fakeRedis={get:async key=>key.startsWith("customer:")?{monthlyLimit:limit,status}:null,set:async()=>true,eval:async(script,keys,args)=>{
    if(script.includes("ZREMRANGEBYSCORE")){
      if(used+increments+pending.size>=args[1])return [0,used+increments];
      pending.add(args[3]);return [1,used+increments];
    }
    if(pending.delete(args[0])&&args[1]==="1")increments++;
    return used+increments;
  }};
  globalThis.fetch=async(url,init)=>{
    const u=String(url);
    assert.equal(u,"https://api.openai.com/v1/responses");
    const request=JSON.parse(init.body);calls.push({endpoint:u,request});
    const [w,h]=request.tools[0].size.split("x").map(Number);
    const mockImage=sharp({create:{width:w,height:h,channels:3,background:"#8ea5ab"}});
    const edited=wrongFrame?png:await (request.tools[0].output_format==="jpeg"&&responseMode!=="pngFallback"?mockImage.jpeg({quality:95}):mockImage.png()).toBuffer();
    const imageCall={type:"image_generation_call",status:"completed",revised_prompt:"Fixture edited photo",result:edited.toString("base64")};
    if(responseMode==="unavailable")return {ok:false,status:404,json:async()=>({error:{message:"Model not available"}})};
    if(responseMode==="network")throw new Error("network fixture");
    const output=empty?[]:responseMode==="duplicate"?[imageCall,imageCall]:responseMode==="incomplete"?[{...imageCall,status:"incomplete"}]:[imageCall];
    return {ok:true,json:async()=>({status:"completed",output})};
  };
  const res={code:0,data:null,setHeader(){},status(n){this.code=n;return this;},json(v){this.data=v;return this;},end(){}};
  try{await handler({method,body:payload},res);return {...res,calls,increments,pending:pending.size,records:[...records],updates:[...updates]};}finally{globalThis.fetch=original;}
}
const contents=r=>r.calls[0].request.input[0].content;
const inputs=r=>contents(r).slice(1).map(x=>x.image_url);
const prompt=r=>contents(r)[0].text;
function checkEngine(r){
  const req=r.calls[0].request;
  assert.equal(r.calls.length,1);assert.equal(req.model,"gpt-6.3-astra");
  assert.equal(req.max_tool_calls,1);assert.equal(req.store,false);assert.equal(req.parallel_tool_calls,false);
  assert.deepEqual(req.tool_choice,{type:"image_generation"});
  assert.equal(req.tools.length,1);assert.equal(req.tools[0].model,"gpt-image-2.6-sunburst");
  assert.equal(req.tools[0].quality,"high");assert.equal(req.tools[0].action,"edit");assert.equal(req.tools[0].output_format,"jpeg");assert.equal(req.tools[0].output_compression,95);
  assert.ok(contents(r).slice(1).every(x=>x.detail==="high"));
}
test("standard built-in profiles remain distinct and use the new rendering engine once",async()=>{
  const refs=[];
  for(const [style,kind] of [["shaker cabinet doors","shaker"],["raised panel cabinet doors","raised"],["flat panel cabinet doors","slab"]]){
    const r=await invoke(standard,{...body,style});assert.equal(r.code,200,r.data?.error);assert.equal(r.increments,1);checkEngine(r);
    assert.equal(inputs(r)[0],img);
    assert.equal(inputs(r)[1],"data:image/png;base64,"+(await profileGuide(kind)).toString("base64"));
    assert.match(prompt(r),/Treat image 2 as geometry only/);refs.push(inputs(r)[1]);
  }
  assert.equal(new Set(refs).size,3);
});
test("standard custom style without a reference retains its descriptive selection",async()=>{
  const r=await invoke(standard,{...body,style:"custom bead profile 427"});
  assert.equal(r.code,200,r.data?.error);checkEngine(r);
  assert.deepEqual(inputs(r),[img]);assert.match(prompt(r),/custom bead profile 427/);
});
test("both default catalog endpoint and old test URLs send exact original unmodified door photo",async()=>{
  const combo=await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="410"><rect width="200" height="410" fill="#d6b187"/><rect y="94" width="200" height="8" fill="#523721"/><rect x="24" y="141" width="152" height="229" fill="#96683c"/></svg>')).png().toBuffer();
  const original="data:image/png;base64,"+combo.toString("base64");
  for(const mode of [undefined,"conversational-catalog-photo","direct-catalog-photo","catalog-photo-projection"]){
    const r=await invoke(catalog,{...cat,renderMode:mode,catalogDoorSourceReference:original,requireDrawerReference:true,requireProfileDescriptions:true,requireConstructionTypes:true});
    assert.equal(r.code,200,r.data?.error);assert.equal(r.increments,1);checkEngine(r);
    assert.deepEqual(inputs(r),[img,original]);
    assert.match(prompt(r),/exact cabinet door design in image 2/);
    assert.match(prompt(r),/tall hinged door and a shorter matching drawer sample/);
    assert.doesNotMatch(prompt(r),/locator color|chroma key/);
    assert.equal(r.data.projectionSummary,undefined);
  }
});
test("catalog and standard share the professionally closed cabinet and mirrored hardware rules",async()=>{
  for(const [handler,payload] of [[catalog,cat],[standard,{...body,style:"slab"}]]){
    const r=await invoke(handler,payload);assert.equal(r.code,200,r.data?.error);
    assert.match(prompt(r),/every existing upper, base, tall and island cabinet door/);
    assert.match(prompt(r),/cabinet doors and drawers CLOSED/);
    assert.match(prompt(r),/door or drawer front is missing, fit a new matching closed front in that SAME opening/);
    assert.match(prompt(r),/preserve standalone decorative shelves and intentional open niches/);
    assert.match(prompt(r),/left door on its right edge, right door on its left edge/);
    assert.match(prompt(r),/opposite the hinges/);
    assert.match(prompt(r),/Wall\/upper cabinet pulls are vertical near the lower opening corner/);
    assert.match(prompt(r),/base cabinet hinged-door pulls are vertical near the upper opening corner/);
    assert.match(prompt(r),/drawer pulls horizontally centered/);
    assert.match(prompt(r),/Remove old hardware and unused screw holes/);
  }
});
test("legacy catalog clients can use a saved reference, but original wins and old master is not attached",async()=>{
  const legacy=await invoke(catalog,{...cat,catalogDoorSourceReference:null});
  assert.equal(legacy.code,200);assert.deepEqual(inputs(legacy),[img,img]);assert.match(legacy.records[0].warnings[0],/Legacy/);
  const r=await invoke(catalog,{...cat,catalogDrawerReference:img,catalogDrawerSourceReference:swatch});
  assert.equal(r.code,200);assert.deepEqual(inputs(r),[img,swatch,swatch]);
  assert.match(prompt(r),/Image 3 is the matching drawer-front design/);
  assert.equal(r.records[0].referenceImages[1].dataUrl,"");
});
test("legacy raw embeds calling standard endpoint route exact catalog reference through catalog engine",async()=>{
  const r=await invoke(standard,cat);assert.equal(r.code,200);checkEngine(r);
  assert.deepEqual(inputs(r),[img,swatch]);assert.equal(r.increments,1);
  assert.match(prompt(r),/actual manufacturer product/);
});
test("two-tone finish names, hex values, consistent profile, and same-as-main inheritance are preserved",async()=>{
  const r=await invoke(catalog,cat);assert.equal(r.code,200, r.data?.error);
  assert.match(prompt(r),/Sage #778372/);assert.match(prompt(r),/Walnut #8a6648/);
  const same=await invoke(catalog,{...cat,island:"",baseSwatchName:"Walnut",baseSwatchHex:"#8a6648"});
  assert.match(prompt(same),/Upper cabinets: Sage #778372. Base, tall lower and island cabinets: Sage #778372/);
});
test("cached older clients can take selected upper and base color from actual catalog swatches without extra AI call",async()=>{
  const r=await invoke(catalog,{...cat,upperSwatchHex:"",baseSwatchHex:"",catalogSwatchReference:img,catalogBaseSwatchReference:swatch});
  assert.equal(r.code,200);checkEngine(r);assert.deepEqual(inputs(r),[img,swatch]);
  assert.match(prompt(r),/Sage #8ea5ab/);assert.match(prompt(r),/Walnut #aa8b72/);
});
test("selected custom finish and surface references have correct explicit roles; unused uploads are excluded",async()=>{
  const payload={...cat,catalogDrawerSourceReference:img,color:"custom main color reference",mainCustomColorImage:img,island:"custom base cabinet color reference",islandCustomColorImage:swatch,countertop:"custom countertop reference",countertopCustomReference:img,backsplash:"keep existing",backsplashCustomReference:swatch,upperHeight:"extend upper cabinets to ceiling"};
  const r=await invoke(catalog,payload);assert.equal(r.code,200,r.data?.error);checkEngine(r);
  assert.deepEqual(inputs(r),[img,swatch,img,img,swatch,img]);
  assert.match(prompt(r),/Image 3 is the matching drawer-front design/);
  assert.match(prompt(r),/Image 4 is the upper finish only/);
  assert.match(prompt(r),/Image 5 is the base and island finish only/);
  assert.match(prompt(r),/countertops to the material shown in image 6/);
  assert.match(prompt(r),/Extend only existing upper cabinet boxes/);
  assert.doesNotMatch(prompt(r),/Change only the backsplash/);
  const standardRef=await invoke(standard,{...body,color:"custom main color reference",mainCustomColorImage:swatch,countertop:"custom countertop reference",countertopCustomImage:img,backsplash:"keep existing",backsplashCustomImage:swatch});
  assert.equal(standardRef.code,200);assert.equal(inputs(standardRef).length,4);
  assert.match(prompt(standardRef),/Image 3 is the upper finish only/);
  assert.match(prompt(standardRef),/countertops to the material shown in image 4/);
});
test("all explicitly selected material references are sent; other selected surfaces can be named",async()=>{
  const r=await invoke(catalog,{...cat,countertop:"custom countertop reference",countertopCustomReference:img,backsplash:"custom tile backsplash reference",backsplashCustomReference:swatch,flooring:"custom flooring reference",flooringCustomReference:img});
  assert.equal(r.code,200);assert.equal(inputs(r).length,5);
  for(const [name,i] of [["countertops",3],["backsplash",4],["flooring",5]])assert.match(prompt(r),new RegExp(name+" to the material shown in image "+i));
  const r2=await invoke(standard,{...body,countertop:"white quartz",backsplash:"white subway tile",flooring:"oak hardwood"});
  assert.equal(r2.code,200);assert.match(prompt(r2),/Change only the countertops to white quartz/);assert.match(prompt(r2),/Change only the flooring to oak hardwood/);
});
test("missing requested references, invalid photos, and unavailable catalog source fail before billing",async()=>{
  for(const [handler,payload] of [[catalog,{...cat,catalogDoorReference:null,catalogDoorSourceReference:null}],[catalog,{...cat,countertop:"custom countertop reference"}],[catalog,{...cat,color:"custom main color reference"}],[standard,{...body,island:"custom base cabinet color reference"}],[standard,{...body,image:"not a photo"}]]){
    const r=await invoke(handler,payload);assert.equal(r.code,400,r.data?.error);assert.equal(r.calls.length,0);assert.equal(r.increments,0);
  }
});
test("both endpoints preserve frame and registered quotas, no retries or allowance on errors",async()=>{
  for(const [handler,payload] of [[catalog,cat],[standard,body]]){
    for(const options of [{empty:true},{wrongFrame:true},{responseMode:"duplicate"},{responseMode:"incomplete"},{responseMode:"unavailable"},{responseMode:"network"}]){
      const r=await invoke(handler,payload,options);assert.ok(r.code>=400);assert.equal(r.calls.length,1);assert.equal(r.increments,0);assert.equal(r.pending,0);
    }
    for(const options of [{used:20,limit:20},{status:"archived"}]){
      const r=await invoke(handler,{...payload,monthlyLimit:100000},options);assert.equal(r.code,403);assert.equal(r.calls.length,0);
    }
    const r=await invoke(handler,payload,{used:19,limit:20});assert.equal(r.code,200);assert.equal(r.data.used,20);assert.equal(r.data.limit,20);assert.equal(r.increments,1);
  }
});
test("portrait image requests preserve camera frame aspect ratio",async()=>{
  const portrait=await sharp({create:{width:600,height:800,channels:3,background:"white"}}).png().toBuffer();
  for(const [handler,payload] of [[standard,body],[catalog,cat]]){
    const r=await invoke(handler,{...payload,image:"data:image/png;base64,"+portrait.toString("base64")});assert.equal(r.code,200);
    const [w,h]=r.calls[0].request.tools[0].size.split("x").map(Number);
    assert.ok(Math.abs(w/h-.75)<.02);assert.equal(w%16,0);assert.equal(h%16,0);
  }
});
test("handleless design keeps no hardware",async()=>{
  const r=await invoke(catalog,{...cat,hardware:"no hardware"});assert.equal(r.code,200);
  assert.match(prompt(r),/no visible pulls/);assert.doesNotMatch(prompt(r),/Install cabinet hardware like a professional cabinetmaker/);
});
test("lead identity is not included in the external image request; inspector metadata is retained",async()=>{
  const r=await invoke(catalog,{...cat,customerName:"private-customer",customerEmail:"private@example.invalid",customerPhone:"000-000-0000"});
  assert.equal(r.code,200);assert.doesNotMatch(JSON.stringify(r.calls[0].request),/private-customer|private@example|000-000-0000/);
  assert.equal(r.records[0].summary.promptMode,"conversational-reference-edit");
  assert.equal(r.records[0].payload.requestCount,1);assert.equal(r.updates.at(-1).status,"complete");
  assert.equal(r.updates.at(-1).result.revisedPrompt,"Fixture edited photo");
});
test("preflight and method guards work without reserving a quota or calling the image service",async()=>{
  for(const handler of [catalog,standard]){
    const options=await invoke(handler,{}, {method:"OPTIONS"});assert.equal(options.code,200);assert.equal(options.calls.length,0);
    const get=await invoke(handler,{}, {method:"GET"});assert.equal(get.code,405);assert.equal(get.calls.length,0);
  }
});
test("custom lead and showroom pages require original sources, not AI-derived prerequisites",async()=>{
  for(const page of ["custom-showroom-visualizer-premium-test","custom-lead-visualizer-premium-test"]){
    const html=await readFile(new URL("../public/"+page+".html",import.meta.url),"utf8");
    assert.match(html,/renderMode:"conversational-catalog-photo"/);assert.match(html,/catalogDoorSourceReference:catalogDoorSourceImage/);
    assert.match(html,/catalogSourceData\(doorSource,true\)/);assert.match(html,/body:await fitConversationPayload\(payload\)/);
    assert.doesNotMatch(html,/This catalog style is missing its AI door reference/);
    if(page.includes("lead"))assert.match(html,/customerEmail:leadEmail.value/);
  }
});

test("JPEG trial alters only output encoding; preserves exact prompt, references, model, quality, frame and one paid call",async()=>{
  for(const [handler,payload] of [[catalog,cat],[standard,{...body,style:"shaker"}]]){
    const pngTrial=await invoke(handler,{...payload,previewTransport:"png-v1"});
    const jpegTrial=await invoke(handler,{...payload,previewTransport:"jpeg-v1"});
    assert.equal(pngTrial.code,200);assert.equal(jpegTrial.code,200);
    assert.equal(pngTrial.increments,1);assert.equal(jpegTrial.increments,1);
    assert.equal(pngTrial.calls.length,1);assert.equal(jpegTrial.calls.length,1);
    const normal=structuredClone(pngTrial.calls[0].request),speed=structuredClone(jpegTrial.calls[0].request);
    assert.equal(speed.tools[0].output_format,"jpeg");assert.equal(speed.tools[0].output_compression,95);
    delete speed.tools[0].output_compression;speed.tools[0].output_format="png";
    assert.deepEqual(speed,normal);
    assert.match(jpegTrial.data.image,/^data:image\/jpeg;base64,/);
    const image=await sharp(Buffer.from(jpegTrial.data.image.split(",")[1],"base64")).metadata();
    assert.equal(image.format,"jpeg");
    assert.equal(jpegTrial.data.transport.format,"JPEG");assert.equal(jpegTrial.data.transport.requested,"JPEG");
    assert.ok(jpegTrial.data.transport.bytes>0);assert.ok(jpegTrial.data.transport.aiMs>=0);
    assert.match(pngTrial.data.image,/^data:image\/png;base64,/);
    assert.equal(pngTrial.data.transport.format,"PNG");
    const unchanged=await invoke(handler,payload);
    assert.equal(unchanged.data.transport,undefined);
    assert.deepEqual(unchanged.calls[0].request,jpegTrial.calls[0].request);
    assert.match(unchanged.data.image,/^data:image\/jpeg;base64,/);
    assert.equal(unchanged.increments,1);
  }
});
test("JPEG trial still rejects wrong frames and preserves quota; labels returned PNG correctly",async()=>{
  const failed=await invoke(catalog,{...cat,previewTransport:"jpeg-v1"},{wrongFrame:true});
  assert.equal(failed.code,502);assert.equal(failed.increments,0);assert.equal(failed.calls.length,1);
  const fallback=await invoke(catalog,{...cat,previewTransport:"jpeg-v1"},{responseMode:"pngFallback"});
  assert.equal(fallback.code,200);assert.match(fallback.data.image,/^data:image\/png;base64,/);
  assert.equal(fallback.data.transport.requested,"JPEG");assert.equal(fallback.data.transport.format,"PNG");
});
test("production Atelier page defaults to JPEG, removes experiment controls and sets the correct download extension",async()=>{
 const html=await readFile(new URL("../public/custom-showroom-atelier.html",import.meta.url),"utf8");
 assert.match(html,/previewTransport:"jpeg-v1"/);
 assert.doesNotMatch(html,/studio_transport_mode|Output format \(speed test\)/);
 assert.match(html,/kitchen-preview.jpg/);assert.match(html,/catalogDoorSourceReference:catalogDoorSourceImage/);
 assert.match(html,/body:await fitConversationPayload\(payload\)/);
});

test("existing cabinet downloads respect the actual image format",async()=>{
 for(const path of ['custom-visualizer.html', 'public/lead-visualizer.html', 'public/custom-visualizer-direct-test.html', 'public/showroom-visualizer.html', 'public/custom-lead-visualizer-premium-test.html', 'public/showroom-visualizer-v2.html', 'public/lead-visualizer-premium-test.html', 'public/showroom-visualizer-premium-test.html', 'public/custom-showroom-visualizer-premium-test.html']){
  const html=await readFile(new URL("../"+path,import.meta.url),"utf8");
  assert.match(html,/link.download = .*link.href.*"kitchen-preview.jpg":"kitchen-preview.png"/,path);
 }
});

test("medium JPEG benchmark changes only quality, with high as default and one counted generation",async()=>{
  for(const [handler,payload] of [[catalog,cat],[standard,{...body,style:"shaker"}]]){
    const high=await invoke(handler,{...payload,previewTransport:"jpeg-v1",previewQuality:"high-v1"});
    const medium=await invoke(handler,{...payload,previewTransport:"jpeg-v1",previewQuality:"medium-v1"});
    assert.equal(high.code,200);assert.equal(medium.code,200);
    assert.equal(high.calls.length,1);assert.equal(medium.calls.length,1);
    assert.equal(high.increments,1);assert.equal(medium.increments,1);
    const fast=structuredClone(medium.calls[0].request);
    assert.equal(fast.tools[0].quality,"medium");
    assert.equal(fast.tools[0].output_format,"jpeg");assert.equal(fast.tools[0].output_compression,95);
    fast.tools[0].quality="high";assert.deepEqual(fast,high.calls[0].request);
    assert.equal(medium.data.transport.quality,"medium");assert.equal(high.data.transport.quality,"high");
    if(handler===catalog){assert.equal(medium.records[0].quality,"medium");assert.equal(medium.records[0].payload.quality,"medium");}
    const normal=await invoke(handler,payload);
    assert.deepEqual(normal.calls[0].request,high.calls[0].request);
    const invalid=await invoke(handler,{...payload,previewQuality:"low"});
    assert.deepEqual(invalid.calls[0].request,high.calls[0].request);
  }
});
test("medium trial retains wrong-frame and quota protections",async()=>{
  const failed=await invoke(catalog,{...cat,previewQuality:"medium-v1",previewTransport:"jpeg-v1"},{wrongFrame:true});
  assert.equal(failed.code,502);assert.equal(failed.increments,0);assert.equal(failed.calls.length,1);
  const blocked=await invoke(catalog,{...cat,previewQuality:"medium-v1",previewTransport:"jpeg-v1"},{used:200});
  assert.equal(blocked.code,403);assert.equal(blocked.calls.length,0);assert.equal(blocked.increments,0);
});
test("quality comparison page defaults to medium JPEG, offers current high JPEG and uses preview backend",async()=>{
  const html=await readFile(new URL("../public/custom-showroom-atelier-quality-preview.html",import.meta.url),"utf8");
  assert.match(html,/previewTransport:"jpeg-v1"/);
  assert.match(html,/previewQuality:document.getElementById\("studio_quality_mode"\)/);
  assert.match(html,/Medium quality JPEG \(faster\)/);
  assert.match(html,/High quality JPEG \(current\)/);
  assert.match(html,/fast.value="medium-v1"/);
  assert.match(html,/speedMode.append\(fast,normal\)/);
  assert.match(html,/fetch\("\/api\/generate-catalog"/);
  assert.match(html,/catalogDoorSourceReference:catalogDoorSourceImage/);
  assert.match(html,/data.transport.quality/);
});
