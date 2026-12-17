// Run: node --experimental-test-module-mocks --test tests/cabinet-rendering.test.mjs.
// No real customer records, Redis, or paid AI calls.
import {test,mock} from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import {imageEditSize,finishMaterialTile} from "../api/_lib/cabinetRendering.js";
mock.module("../api/_lib/generationInspectorStore.js",{exports:{saveGenerationRecord:async()=>{},updateGenerationRecord:async()=>{}}});
let fakeRedis;
mock.module("../api/_lib/redisClient.js",{exports:{getRedis:()=>fakeRedis}});
const {default:standard}=await import("../api/generate.js");
const {default:catalog}=await import("../api/generate-catalog.js");
const png=await sharp({create:{width:32,height:32,channels:3,background:"#8ea5ab"}}).png().toBuffer();
const png2=await sharp({create:{width:32,height:32,channels:3,background:"#aa8b72"}}).png().toBuffer();
const img="data:image/png;base64,"+png.toString("base64"),swatch="data:image/png;base64,"+png2.toString("base64");
const body={image:img,companyKey:"fixture",monthlyLimit:200,color:"white",island:"",hardware:"matte black cabinet pulls"};
const cat={...body,catalogDoorName:"Raised panel",catalogDoorReference:img,catalogSwatchReference:swatch,upperSwatchName:"Gray"};
async function invoke(handler,payload,{empty=false,used=0,limit=200,status="active",wrongFrame=false,locator=false,responseMode="complete"}={}){
  const original=globalThis.fetch;let calls=[],increments=0;
  process.env.UPSTASH_REDIS_REST_URL="https://fixture.invalid";
  process.env.UPSTASH_REDIS_REST_TOKEN="fixture";
  process.env.OPENAI_API_KEY="fixture";
  let pending=new Set();
  fakeRedis={
    get:async key=>key.startsWith("customer:")?{monthlyLimit:limit,status}:null,
    set:async()=>true,
    eval:async(script,keys,args)=>{
      if(script.includes("ZREMRANGEBYSCORE")){
        if(used+increments+pending.size>=args[1])return [0,used+increments];
        pending.add(args[3]);return [1,used+increments];
      }
      if(pending.delete(args[0])&&args[1]==="1")increments++;
      return used+increments;
    }
  };
  globalThis.fetch=async(url,init)=>{
    const u=String(url);
    if(u==="https://api.openai.com/v1/responses"){
      const request=JSON.parse(init.body);
      calls.push({endpoint:u,request});
      const [w,h]=request.tools[0].size.split("x").map(Number);
      const edited=wrongFrame?png:await sharp({create:{width:w,height:h,channels:3,background:"#8ea5ab"}}).png().toBuffer();
      const imageCall={type:"image_generation_call",status:"completed",revised_prompt:"Edited selected door photo",result:edited.toString("base64")};
      const output=empty?[]:responseMode==="duplicate"?[imageCall,imageCall]:responseMode==="incomplete"?[{...imageCall,status:"incomplete"}]:[imageCall];
      if(responseMode==="unavailable")return {ok:false,status:404,json:async()=>({error:{message:"Model not available"}})};
      return {ok:true,json:async()=>({status:"completed",output})};
    }
    if(u==="https://api.openai.com/v1/images/edits"){
      calls.push({prompt:init.body.get("prompt"),files:init.body.getAll("image[]"),size:init.body.get("size"),model:init.body.get("model")});
      const [w,h]=init.body.get("size").split("x").map(Number);
      let edited=wrongFrame?png:await sharp({create:{width:w,height:h,channels:3,background:"#8ea5ab"}}).png().toBuffer();
      if(locator){
        const keys=[...String(init.body.get("prompt")).matchAll(/solid [a-z ]+ \((#[0-9A-F]{6})\)/g)].map(m=>m[1]);
        assert.equal(keys.length,4);
        edited=await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 1000 1000"><rect width="1000" height="1000" fill="#ddd"/><polygon points="80,70 300,50 300,430 80,420" fill="'+keys[0]+'"/><polygon points="580,560 840,575 840,950 580,930" fill="'+keys[1]+'"/><polygon points="580,470 840,485 840,550 580,535" fill="'+keys[3]+'"/></svg>')).png().toBuffer();
      }
      return {ok:true,json:async()=>({data:empty?[]:[{b64_json:edited.toString("base64")}]})};
    }
    throw Error("Unexpected third-party request "+u);
  };
  const res={code:0,data:null,setHeader(){},status(n){this.code=n;return this;},json(v){this.data=v;return this;},end(){}};
  try{await handler({method:"POST",body:payload},res);return {...res,calls,increments};}finally{globalThis.fetch=original;}
}
test("three different selected profiles send distinct mandatory geometry images",async()=>{
  const images=[];
  for(const [style,kind] of [["shaker cabinet doors","shaker"],["raised panel cabinet doors","raised"],["flat panel cabinet doors","slab"]]){
    const r=await invoke(standard,{...body,style});
    assert.equal(r.code,200,r.data?.error);assert.equal(r.increments,1);
    const c=r.calls[0];assert.equal(c.files[1].name,kind+"-door-profile.png");
    assert.match(c.prompt,/PRIMARY REQUIRED CHANGE/);assert.doesNotMatch(c.prompt,/light visual\/profile reference|move rails\n- move stiles/);
    images.push(Buffer.from(await c.files[1].arrayBuffer()).toString("base64"));
  }
  assert.equal(new Set(images).size,3);
});
test("standard sends selected surface refs not stale uploads; upper height changes",async()=>{
  const r=await invoke(standard,{...body,style:"slab",upperHeight:"extend upper cabinets to ceiling",countertop:"custom countertop reference",countertopCustomImage:swatch,backsplash:"",backsplashCustomImage:swatch});
  assert.equal(r.code,200,r.data?.error);
  assert.deepEqual(r.calls[0].files.map(f=>f.name),["kitchen.png","slab-door-profile.png","countertop-reference.png"]);
  assert.match(r.calls[0].prompt,/Extend ONLY/);assert.match(r.calls[0].prompt,/Image 3 is the selected countertop/);
});
test("legacy catalog with no drawer attachment does not interpret upper swatch as drawer",async()=>{
  const r=await invoke(catalog,cat);assert.equal(r.code,200,r.data?.error);
  assert.deepEqual(r.calls[0].files.map(f=>f.name),["kitchen.png","selected-catalog-door-exact-reference.png","selected-upper-swatch-reference.png"]);
  assert.match(r.calls[0].prompt,/3\. Upper finish swatch/);assert.match(r.calls[0].prompt,/No separate drawer-front master/);
});
test("catalog with separate drawer, upper, base and countertop has correct exact roles",async()=>{
  const r=await invoke(catalog,{...cat,island:"navy",catalogDrawerReference:swatch,catalogBaseSwatchReference:img,countertop:"custom countertop reference",countertopCustomReference:img,backsplash:"",backsplashCustomReference:swatch});
  assert.equal(r.code,200,r.data?.error);assert.match(r.calls[0].prompt,/3\. Selected drawer-front master/);assert.match(r.calls[0].prompt,/4\. Upper finish swatch/);assert.match(r.calls[0].prompt,/5\. Base finish swatch/);assert.match(r.calls[0].prompt,/6\. Countertop reference/);
  assert.equal(r.calls[0].files.length,6);assert.match(r.calls[0].prompt,/matte black cabinet pulls/);
});
test("selected custom swatch takes precedence over old catalog swatch",async()=>{
  const r=await invoke(catalog,{...cat,color:"custom main color reference",mainCustomColorImage:img});
  assert.equal(r.code,200,r.data?.error);const cropped=await sharp(Buffer.from(await r.calls[0].files[2].arrayBuffer())).raw().toBuffer();
  assert.deepEqual([...cropped.subarray(0,3)],[142,165,171]);
});
test("failed response does not consume preview",async()=>{
  for(const [handler,payload] of [[standard,body],[catalog,cat]]){const r=await invoke(handler,payload,{empty:true});assert.ok(r.code>=500);assert.equal(r.increments,0);}
});
test("registered limits are server-owned; archived accounts cannot generate",async()=>{
  for(const [handler,payload] of [[standard,body],[catalog,cat]]){for(const options of [{used:20,limit:20},{status:"archived"}]){const r=await invoke(handler,{...payload,monthlyLimit:99999},options);assert.equal(r.code,403);assert.equal(r.calls.length,0);}}
});

test("original catalog source takes priority over AI-derived reference",async()=>{
  const r=await invoke(catalog,{...cat,catalogDoorSourceReference:swatch,catalogDrawerReference:img,catalogDrawerSourceReference:swatch});
  assert.equal(r.code,200,r.data?.error);
  assert.match(r.calls[0].prompt,/2\. Selected original catalog door photograph/);
  assert.match(r.calls[0].prompt,/3\. Selected original catalog drawer photograph/);
  assert.deepEqual(Buffer.from(await r.calls[0].files[1].arrayBuffer()),png2);
  assert.deepEqual(Buffer.from(await r.calls[0].files[2].arrayBuffer()),png2);
});
test("new sizes preserve input aspect ratio for standard and custom",async()=>{
  const portrait=await sharp({create:{width:600,height:800,channels:3,background:"white"}}).png().toBuffer();
  const image="data:image/png;base64,"+portrait.toString("base64");
  for(const [handler,payload] of [[standard,body],[catalog,cat]]){
    const r=await invoke(handler,{...payload,image});assert.equal(r.code,200,r.data?.error);
    const [w,h]=r.calls[0].size.split("x").map(Number);assert.equal(w%16,0);assert.equal(h%16,0);assert.ok(Math.abs(w/h-0.75)<0.02);assert.equal(r.calls[0].model,"gpt-image-2");
  }
});
test("wrong output frame rejected before using quota; no extra rendering request",async()=>{
  for(const [handler,payload] of [[standard,body],[catalog,cat]]){
    const r=await invoke(handler,payload,{wrongFrame:true});assert.equal(r.code,502);assert.equal(r.increments,0);assert.equal(r.calls.length,1);assert.match(r.data.error,/original photo frame/);
  }
});

test("two-tone raised-panel catalog must use identical hinged-door geometry on every lower and upper door",async()=>{
  const r=await invoke(catalog,{...cat,style:"sen test 2",catalogDoorName:"sen test 2",catalogDoorConstructionType:"raised",catalogDrawerConstructionType:"slab",catalogDrawerReference:swatch,upperSwatchName:"Sage painted",baseSwatchName:"Walnut stained",island:"walnut",catalogBaseSwatchReference:img});
  assert.equal(r.code,200,r.data?.error);
  const c=r.calls[0];assert.match(c.prompt,/ONE DOOR PROFILE, TWO FINISH GROUPS/);
  assert.match(c.prompt,/BASE \/ LOWER DOOR REPLACEMENT FIRST/);
  assert.match(c.prompt,/center panel of BOTH base and upper cabinet doors must visibly project forward/);
  assert.match(c.prompt,/never for the hinged base doors directly below drawers/);
  assert.match(c.prompt,/Sage painted/);assert.match(c.prompt,/Walnut stained/);
  assert.match(c.prompt,/Stained wood must retain the same physical panel relief/);
  assert.equal(r.calls.length,1);
  assert.deepEqual(Buffer.from(await c.files[1].arrayBuffer()),png);
});
test("cabinet material tile excludes outer door borders but retains the center finish",async()=>{
  const panel=await sharp({create:{width:200,height:200,channels:3,background:"#101010"}}).composite([{input:await sharp({create:{width:120,height:120,channels:3,background:"#a78055"}}).png().toBuffer(),left:40,top:40}]).png().toBuffer();
  const sample="data:image/png;base64,"+panel.toString("base64");
  const material=await finishMaterialTile(sample);
  const pixels=await sharp(Buffer.from(material.split(",")[1],"base64")).raw().toBuffer();
  assert.ok(pixels.length===256*256*3);
  for(let i=0;i<pixels.length;i+=3)assert.deepEqual([...pixels.subarray(i,i+3)],[167,128,85]);
  const r=await invoke(catalog,{...cat,island:"wood",catalogBaseSwatchReference:sample});
  assert.equal(r.code,200,r.data?.error);
  const tile=await sharp(Buffer.from(await r.calls[0].files[3].arrayBuffer())).raw().toBuffer();
  assert.deepEqual(tile,pixels);
});
test("standard two-tone refacing also explicitly preserves lower door geometry",async()=>{
  const r=await invoke(standard,{...body,style:"raised panel cabinet doors",color:"sage green",island:"walnut stained"});
  assert.equal(r.code,200,r.data?.error);assert.match(r.calls[0].prompt,/ONE identical door profile/);assert.match(r.calls[0].prompt,/BASE DOORS FIRST/);assert.match(r.calls[0].prompt,/even when the lower finish is wood and the upper finish is painted/);
});

test("direct test sends exactly the original kitchen and uploaded customer-facing door photo",async()=>{
  const r=await invoke(catalog,{...cat,renderMode:"direct-catalog-photo",catalogDoorName:"Custom one-off profile 427",catalogDoorSourceReference:swatch,catalogDoorReference:img,catalogDrawerSourceReference:img,catalogDrawerReference:img,catalogBaseSwatchReference:img,countertopCustomReference:img,upperSwatchName:"Sage",upperSwatchHex:"#8d947d",baseSwatchName:"Walnut",baseSwatchHex:"#5f432f",island:"walnut",requireDrawerReference:true,requireProfileDescriptions:true,requireConstructionTypes:true});
  assert.equal(r.code,200,r.data?.error);
  assert.equal(r.increments,1);
  assert.equal(r.calls.length,1);
  const c=r.calls[0];
  assert.deepEqual(c.files.map(f=>f.name),["kitchen.png","selected-catalog-door-exact-reference.png"]);
  assert.deepEqual(Buffer.from(await c.files[0].arrayBuffer()),png);
  assert.deepEqual(Buffer.from(await c.files[1].arrayBuffer()),png2);
  assert.match(c.prompt,/exact door design shown in the second image/);
  assert.match(c.prompt,/ALL upper, lower, tall and island doors/);
  assert.match(c.prompt,/Sage #8d947d/);
  assert.match(c.prompt,/Walnut #5f432f/);
  assert.ok(c.prompt.length<1400);
  assert.doesNotMatch(c.prompt,/raised-panel|generated master|ATTACHMENTS IN ACTUAL ORDER/);
});
test("direct mode supports a raw uploaded style without AI master, construction label, drawer or finish image",async()=>{
  const r=await invoke(catalog,{image:img,companyKey:"fixture",catalogDoorSourceReference:swatch,renderMode:"direct-catalog-photo",color:"white",island:"",upperSwatchHex:"#ffffff"});
  assert.equal(r.code,200,r.data?.error);assert.equal(r.calls[0].files.length,2);assert.match(r.calls[0].prompt,/Base and island cabinet finish: white #ffffff/);
});
test("direct mode rejects missing original source and unsupported custom surface photos before spending credits",async()=>{
  for(const payload of [{...cat,renderMode:"direct-catalog-photo"},{...cat,renderMode:"direct-catalog-photo",catalogDoorSourceReference:swatch,countertop:"custom countertop reference",countertopCustomReference:img}]){
    const r=await invoke(catalog,payload);assert.equal(r.code,400);assert.equal(r.calls.length,0);assert.equal(r.increments,0);
  }
});
test("direct mode preserves registered monthly quota, and one failed request does not use an allowance",async()=>{
  const payload={...cat,renderMode:"direct-catalog-photo",catalogDoorSourceReference:swatch};
  const r=await invoke(catalog,payload,{used:200,limit:200});assert.equal(r.code,403);assert.equal(r.calls.length,0);
  const failed=await invoke(catalog,payload,{empty:true});assert.ok(failed.code>=500);assert.equal(failed.calls.length,1);assert.equal(failed.increments,0);
});

test("projected mode sends only the kitchen to the AI, returns a locally projected preview, and counts once",async()=>{
  const payload={...cat,renderMode:"catalog-photo-projection",catalogDoorSourceReference:swatch,catalogDrawerSourceReference:img,upperSwatchHex:"#778372",baseSwatchHex:"#8a6648",island:"walnut",catalogBaseSwatchReference:swatch,requireDrawerReference:true,requireConstructionTypes:true,requireProfileDescriptions:true};
  const r=await invoke(catalog,payload,{locator:true});
  assert.equal(r.code,200,r.data?.error);
  assert.equal(r.calls.length,1);
  assert.equal(r.increments,1);
  assert.deepEqual(r.calls[0].files.map(f=>f.name),["kitchen.png"]);
  assert.deepEqual([r.data.projectionSummary.upperDoors,r.data.projectionSummary.baseDoors,r.data.projectionSummary.baseDrawers],[1,1,1]);
  assert.equal(r.data.projectionSummary.originalDrawer,true);
});
test("an unusable automatic locator image is never delivered or counted; no paid retry",async()=>{
  const payload={...cat,renderMode:"catalog-photo-projection",catalogDoorSourceReference:swatch,upperSwatchHex:"#778372"};
  const r=await invoke(catalog,payload);
  assert.equal(r.code,502);
  assert.equal(r.calls.length,1);
  assert.equal(r.increments,0);
  assert.match(r.data.error,/No unfinished preview was shown or counted/);
});
test("direct mode automatically separates a combined drawer-and-door reference before attaching it",async()=>{
  const combo=await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="410"><rect width="200" height="410" fill="#d6b187"/><rect y="94" width="200" height="8" fill="#523721"/><rect x="24" y="141" width="152" height="229" fill="#96683c"/><rect x="31" y="149" width="138" height="213" fill="#d5ae85"/></svg>')).png().toBuffer();
  const r=await invoke(catalog,{...cat,renderMode:"direct-catalog-photo",catalogDoorSourceReference:"data:image/png;base64,"+combo.toString("base64")});
  assert.equal(r.code,200,r.data?.error);assert.equal(r.calls.length,1);
  const images=r.calls[0].files;assert.equal(images.length,2);
  const m=await sharp(Buffer.from(await images[1].arrayBuffer())).metadata();
  assert.equal(m.width,200);assert.ok(m.height>295&&m.height<315);
});

test("conversation test sends the kitchen and full original catalog image to the newer vision-guided image editor once",async()=>{
  const combo=await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="410"><rect width="200" height="410" fill="#d6b187"/><rect y="94" width="200" height="8" fill="#523721"/><rect x="24" y="141" width="152" height="229" fill="#96683c"/></svg>')).png().toBuffer();
  const originalDoor="data:image/png;base64,"+combo.toString("base64");
  const r=await invoke(catalog,{...cat,renderMode:"conversational-catalog-photo",catalogDoorName:"Sen Ridge",catalogDoorSourceReference:originalDoor,catalogDoorReference:swatch,upperSwatchName:"Sage",upperSwatchHex:"#778372",baseSwatchName:"Walnut",baseSwatchHex:"#8a6648",island:"walnut",countertop:"keep existing",requireProfileDescriptions:true,requireDrawerReference:true});
  assert.equal(r.code,200,r.data?.error);
  assert.equal(r.increments,1);assert.equal(r.calls.length,1);
  assert.equal(r.calls[0].endpoint,"https://api.openai.com/v1/responses");
  const request=r.calls[0].request;
  assert.equal(request.model,"gpt-6.3-astra");
  assert.equal(request.max_tool_calls,1);
  assert.deepEqual(request.tool_choice,{type:"image_generation"});
  assert.equal(request.parallel_tool_calls,false);
  assert.equal(request.store,false);
  assert.equal(request.tools.length,1);
  assert.equal(request.tools[0].model,"gpt-image-2.6-sunburst");
  assert.equal(request.tools[0].action,"edit");
  assert.equal(request.tools[0].quality,"high");
  assert.equal(request.tools[0].output_format,"png");
  const content=request.input[0].content, prompt=content[0].text;
  assert.deepEqual(content.slice(1),[{type:"input_image",image_url:img,detail:"high"},{type:"input_image",image_url:originalDoor,detail:"high"}]);
  assert.match(prompt,/upper, base, tall and island cabinet door/);
  assert.match(prompt,/Sage #778372/);assert.match(prompt,/Walnut #8a6648/);
  assert.match(prompt,/tall hinged door and a shorter matching drawer sample/);
  assert.match(prompt,/cabinet doors and drawers CLOSED/);
  assert.match(prompt,/open or partly open cabinet door shut/);
  assert.match(prompt,/door or drawer front is missing, fit a new matching closed front in that SAME opening/);
  assert.match(prompt,/framed cabinet-box openings within a run of doors as enclosed storage/);
  assert.match(prompt,/preserve standalone decorative shelves and intentional open niches/);
  assert.match(prompt,/Do not add new cabinet boxes or change the kitchen layout/);
  assert.doesNotMatch(prompt,/Keep open shelves open/);
  assert.match(prompt,/left door on its right edge, right door on its left edge/);
  assert.match(prompt,/opposite the hinges/);
  assert.match(prompt,/Wall\/upper cabinet pulls are vertical near the lower opening corner/);
  assert.match(prompt,/base cabinet hinged-door pulls are vertical near the upper opening corner/);
  assert.match(prompt,/drawer pulls horizontally centered/);
  assert.match(prompt,/Remove old hardware and unused screw holes/);
  assert.doesNotMatch(prompt,/locator color|chroma key|Change only the countertops/);
  assert.equal(r.data.projectionSummary,undefined);
});
test("conversation test includes only selected additional reference photos with unambiguous roles",async()=>{
  const r=await invoke(catalog,{...cat,renderMode:"conversational-catalog-photo",catalogDoorSourceReference:swatch,catalogDrawerSourceReference:img,color:"custom main color reference",mainCustomColorImage:img,island:"custom base cabinet color reference",islandCustomColorImage:swatch,countertop:"custom countertop reference",countertopCustomReference:img,backsplash:"keep existing",backsplashCustomReference:swatch});
  assert.equal(r.code,200,r.data?.error);assert.equal(r.calls.length,1);assert.equal(r.increments,1);
  const content=r.calls[0].request.input[0].content;
  assert.deepEqual(content.slice(1).map(x=>x.image_url),[img,swatch,img,img,swatch,img]);
  assert.match(content[0].text,/Image 3 is the matching drawer-front design/);
  assert.match(content[0].text,/Image 4 is the upper finish only/);
  assert.match(content[0].text,/Image 5 is the base and island finish only/);
  assert.match(content[0].text,/countertops to the material shown in image 6/);
  assert.doesNotMatch(content[0].text,/Change only the backsplash/);
});
test("conversation test respects account limits and releases quota on every failed response without a paid retry",async()=>{
  const payload={...cat,renderMode:"conversational-catalog-photo",catalogDoorSourceReference:swatch};
  for(const options of [{empty:true},{wrongFrame:true},{responseMode:"incomplete"},{responseMode:"duplicate"},{responseMode:"unavailable"}]){
    const r=await invoke(catalog,payload,options);
    assert.ok(r.code>=400,r.data?.error);assert.equal(r.increments,0);assert.equal(r.calls.length,1);
  }
  for(const options of [{used:200,limit:200},{status:"archived"}]){
    const r=await invoke(catalog,payload,options);assert.equal(r.code,403);assert.equal(r.calls.length,0);assert.equal(r.increments,0);
  }
  const noSource=await invoke(catalog,{...cat,renderMode:"conversational-catalog-photo"});
  assert.equal(noSource.code,400);assert.equal(noSource.calls.length,0);
});

test("handleless conversational selection does not instruct the AI to install handles",async()=>{
  const r=await invoke(catalog,{...cat,renderMode:"conversational-catalog-photo",catalogDoorSourceReference:swatch,hardware:"no hardware"});
  assert.equal(r.code,200,r.data?.error);
  assert.equal(r.calls.length,1);assert.equal(r.increments,1);
  const prompt=r.calls[0].request.input[0].content[0].text;
  assert.match(prompt,/clean handleless design with no visible pulls/);
  assert.doesNotMatch(prompt,/Install cabinet hardware like a professional cabinetmaker/);
});
