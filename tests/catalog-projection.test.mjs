import {test} from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import {prepareCatalogPhotoTemplates,detectDrawerDoorSplit,decodeReference,toPngData} from "../api/_lib/catalogPhotoTemplates.js";
import {prepareCatalogProjection,applyCatalogProjection,locatorPrompt,fitQuad,inverseQuad} from "../api/_lib/catalogProjection.js";
const svg=async(w,h,content)=>sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'">'+content+'</svg>')).png().toBuffer();
const photo=await svg(200,410,
  '<rect width="200" height="410" fill="#d0abd0"/>'+
  '<rect x="0" y="6" width="200" height="86" fill="#d1ad87"/><rect x="8" y="13" width="184" height="72" fill="#dfb88d"/>'+
  '<rect x="0" y="94" width="200" height="8" fill="#533c25"/>'+
  '<rect x="0" y="106" width="200" height="304" fill="#d0ac84"/>'+
  '<rect x="24" y="139" width="152" height="234" fill="#7c5636"/>'+
  '<rect x="30" y="145" width="140" height="222" fill="#edc9a0"/>'+
  '<rect x="37" y="152" width="126" height="208" fill="#d7ae84"/>');
const single=await svg(200,310,'<rect width="200" height="310" fill="#caa57b"/><rect x="22" y="32" width="156" height="246" fill="#6d4b2f"/><rect x="30" y="40" width="140" height="230" fill="#e4c39d"/>');
const blank=await svg(420,320,'<rect width="420" height="320" fill="#dedad5"/><rect x="160" y="130" width="110" height="48" fill="#333"/>');
const body={image:toPngData(blank),catalogDoorSourceReference:toPngData(photo),upperSwatchHex:"#778372",baseSwatchHex:"#8a6648"};
const details={upperName:"Sage",upperHex:"#778372",baseName:"Walnut",baseHex:"#8a6648"};
test("automatic combined image separation detects an actual full-width reveal but not an inner panel groove",async()=>{
  const combined=await prepareCatalogPhotoTemplates(toPngData(photo),null);
  assert.equal(combined.split,true);
  const d=await sharp(combined.door).metadata(),dr=await sharp(combined.drawer).metadata();
  assert.ok(d.height>295&&d.height<315);assert.ok(dr.height>85&&dr.height<102);
  assert.ok(combined.splitY>=94&&combined.splitY<=102);
  const one=await prepareCatalogPhotoTemplates(toPngData(single),null);assert.equal(one.split,false);assert.equal(one.drawer,null);
});
test("an explicit uploaded drawer takes precedence over the automatically split drawer",async()=>{
  const drawer=await svg(190,60,'<rect width="190" height="60" fill="#9a754f"/>');
  const t=await prepareCatalogPhotoTemplates(toPngData(photo),toPngData(drawer));
  const m=await sharp(t.drawer).metadata();assert.equal(m.width,190);assert.equal(m.height,60);assert.equal(t.split,true);
});
test("a quadrilateral is mapped in perspective with no style-specific geometry",()=>{
  const q=fitQuad([{x:25,y:52},{x:147,y:31},{x:144,y:173},{x:24,y:139},{x:90,y:43},{x:80,y:156}]);
  assert.ok(q);const f=inverseQuad(q);
  const expected=[[0,0],[1,0],[1,1],[0,1]];
  for(let i=0;i<4;i++){const uv=f(q[i].x,q[i].y);for(let j=0;j<2;j++)assert.ok(Math.abs(uv[j]-expected[i][j])<1e-5);}
});
test("same actual catalog panel is projected onto upper and lower faces with independent finishes and preserved hardware",async()=>{
  const prepared=await prepareCatalogProjection(body,details,"420x320");
  const k=prepared.keys.map(x=>x.hex);
  const intermediate=await svg(420,320,'<rect width="420" height="320" fill="#dedad5"/>'+
    '<polygon points="35,35 150,26 148,145 35,150" fill="'+k[0]+'"/>'+
    '<polygon points="220,195 340,190 345,296 218,302" fill="'+k[1]+'"/>'+
    '<polygon points="220,160 340,155 340,186 220,191" fill="'+k[3]+'"/>'+
    '<rect x="132" y="92" width="5" height="30" fill="#222"/>');
  const projected=await applyCatalogProjection(intermediate,prepared);
  assert.deepEqual([projected.summary.upperDoors,projected.summary.baseDoors,projected.summary.baseDrawers],[1,1,1]);
  assert.equal(projected.summary.sourceWasSplit,true);assert.equal(projected.summary.originalDrawer,true);
  const {data,info}=await sharp(projected.image).raw().toBuffer({resolveWithObject:true});
  const pixel=(x,y)=>[...data.subarray((y*info.width+x)*3,(y*info.width+x)*3+3)];
  assert.deepEqual(pixel(134,100),[34,34,34]); // unchanged handle
  assert.deepEqual(pixel(5,5),[222,218,213]); // untouched wall
  const upper=pixel(92,92),lower=pixel(280,245);
  assert.ok(upper[1]>upper[0]&&lower[0]>lower[1]);
  assert.ok(Math.abs(upper[0]-pixel(49,92)[0])>=8); // real profile contrast
  assert.ok(projected.summary.coveredPixels>15000);
});
test("no marked faces or a substantially incomplete non-rectangular region is rejected",async()=>{
  const prepared=await prepareCatalogProjection(body,details,"420x320");
  await assert.rejects(()=>applyCatalogProjection(blank,prepared),/detection/);
  const k=prepared.keys[0].hex;
  const plate=await svg(420,320,'<rect width="420" height="320" fill="#ccc"/><circle cx="210" cy="160" r="100" fill="'+k+'"/>');
  await assert.rejects(()=>applyCatalogProjection(plate,prepared),/incomplete/);
});
test("locator request needs only one image-generation call and a role for each face group",async()=>{
  const prepared=await prepareCatalogProjection(body,details,"420x320");const prompt=locatorPrompt(body,details,prepared);
  assert.ok(prompt.includes("Do NOT design door panels"));
  assert.equal(prepared.keys.length,4);
  for(const k of prepared.keys)assert.ok(prompt.includes(k.hex));
  assert.match(prompt,/thin dark reveal between EVERY adjacent front/);
});
test("full-face matte repairs muted pinholes and removes chroma spill on warm cabinet edges and hardware",async()=>{
  const prepared=await prepareCatalogProjection(body,details,"420x320");
  const k=prepared.keys.map(x=>x.hex);
  // The generated locator may have antialiased, partly saturated edges even
  // if the filled regions are recognized. Mix a locator color with wood and
  // hardware instead of using ideal flat RGB shapes.
  const mix=(hex,back,a)=>{
    const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
    return "rgb("+rgb.map((x,i)=>Math.round(x*a+back[i]*(1-a))).join(",")+")";
  };
  const warm=[85,60,40],core=[34,34,34],halo=mix(k[1],warm,.25),handleHalo=mix(k[1],core,.25);
  const plate=await svg(420,320,'<rect width="420" height="320" fill="#dedad5"/>'+
    '<rect x="185" y="130" width="180" height="170" fill="#553c28"/>'+
    '<rect x="211" y="155" width="128" height="128" fill="'+halo+'"/>'+
    '<rect x="214" y="158" width="122" height="122" fill="'+k[1]+'"/>'+
    '<rect x="272" y="216" width="2" height="2" fill="#898583"/>'+
    '<rect x="310" y="209" width="10" height="36" fill="'+handleHalo+'"/>'+
    '<rect x="312" y="211" width="6" height="32" fill="#222"/>'+
    '<rect x="30" y="25" width="115" height="115" fill="'+k[0]+'"/>');
  const result=await applyCatalogProjection(plate,prepared);
  const {data,info}=await sharp(result.image).raw().toBuffer({resolveWithObject:true});
  const pixel=(x,y)=>Array.from(data.subarray((y*info.width+x)*3,(y*info.width+x)*3+3));
  assert.equal(result.summary.hardwareGroups,1);
  assert.deepEqual(pixel(315,228),core);
  // The original catalog surface replaces the pinhole, not just keyed pixels.
  assert.ok(pixel(272,216).every((v,i)=>Math.abs(v-pixel(269,216)[i])<8));
  for(const [x,y] of [[212,216],[213,217],[215,156],[310,228],[319,228]]){
    const [r,g,b]=pixel(x,y);
    assert.ok(r>=g-5&&g>=b-5,`unexpected colored edge at ${x},${y}: ${r},${g},${b}`);
  }
  assert.deepEqual(pixel(192,145),warm); // surrounding frame
  assert.deepEqual(pixel(10,10),[222,218,213]); // untouched wall
});
