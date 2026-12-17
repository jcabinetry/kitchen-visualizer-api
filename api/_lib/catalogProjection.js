import sharp from "sharp";
import {imageRef,selection} from "./cabinetRendering.js";
import {prepareCatalogPhotoTemplates} from "./catalogPhotoTemplates.js";

// The AI produces a locator image only. The actual manufacturer front is
// projected onto each identified face by this deterministic local renderer.
const PALETTE=[
  {name:"magenta",hex:"#FF00FF",hue:300},{name:"cyan",hex:"#00FFFF",hue:180},
  {name:"acid green",hex:"#00FF00",hue:120},{name:"electric blue",hex:"#0000FF",hue:240},
  {name:"yellow",hex:"#FFFF00",hue:60},{name:"red",hex:"#FF0000",hue:0}
];
const ROLES=["upper doors","base, island, and tall doors","upper drawer fronts","base and island drawer fronts"];
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const luma=(r,g,b)=>.2126*r+.7152*g+.0722*b;
const bytes=(url)=>imageRef(url)?Buffer.from(url.split(",")[1],"base64"):null;
const hexRgb=(hex)=>/^#[0-9a-f]{6}$/i.test(String(hex||""))?[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)):null;
function hueOf(r,g,b){
  const max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min;
  if(d<1)return [0,0,max];
  let h=max===r?(g-b)/d:max===g?2+(b-r)/d:4+(r-g)/d;
  if(h<0)h+=6;
  return [h*60,d/max,max];
}
function distance(a,b){const d=Math.abs(a-b);return Math.min(d,360-d);}
function classify(r,g,b,keys,minSat=.53){
  const [h,s,v]=hueOf(r,g,b);
  if(s<minSat||v<45||Math.max(r,g,b)-Math.min(r,g,b)<38)return -1;
  let best=-1,dist=22;
  for(let k=0;k<keys.length;k++){const d=distance(h,keys[k].hue);if(d<=dist){dist=d;best=k;}}
  return best;
}
async function readPixels(input,w,h){
  let p=sharp(input,{limitInputPixels:20_000_000}).rotate().flatten({background:"#fff"}).toColourspace("srgb").removeAlpha();
  if(w&&h)p=p.resize(w,h,{fit:"fill"});
  return p.raw().toBuffer({resolveWithObject:true});
}
function median(values){if(!values.length)return 128;values.sort((a,b)=>a-b);return values[Math.floor(values.length/2)];}
async function materialRgb(ref,hex,fallback){
  if(imageRef(ref)){
    try{
      const raw=await readPixels(bytes(ref));
      const {width:w,height:h,channels:c}=raw.info,values=[[],[],[]];
      for(let y=Math.floor(h*.25);y<Math.ceil(h*.75);y+=Math.max(1,Math.round(h/64))){
        for(let x=Math.floor(w*.25);x<Math.ceil(w*.75);x+=Math.max(1,Math.round(w/64))){
          const p=(y*w+x)*c;for(let j=0;j<3;j++)values[j].push(raw.data[p+j]);
        }
      }
      return values.map(median);
    }catch{}
  }
  return hexRgb(hex)||fallback;
}
async function prepareTexture(input){
  const raw=await readPixels(input);
  const {width:w,height:h,channels:c}=raw.info;
  if(w<12||h<12)throw new Error("The catalog face is too small to project.");
  const gray=new Float32Array(w*h);let values=[];
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
    const p=i*c;gray[i]=luma(raw.data[p],raw.data[p+1],raw.data[p+2]);
    if(x>w*.25&&x<w*.75&&y>h*.25&&y<h*.75&&(i%7===0))values.push(gray[i]);
  }
  const central=median(values);
  return {w,h,gray,central};
}
function bilinear(tex,u,v){
  const x=clamp(u,0,1)*(tex.w-1),y=clamp(v,0,1)*(tex.h-1);
  const x0=Math.floor(x),y0=Math.floor(y),x1=Math.min(x0+1,tex.w-1),y1=Math.min(y0+1,tex.h-1);
  const dx=x-x0,dy=y-y0,g=tex.gray;
  return (g[y0*tex.w+x0]*(1-dx)+g[y0*tex.w+x1]*dx)*(1-dy)+(g[y1*tex.w+x0]*(1-dx)+g[y1*tex.w+x1]*dx)*dy;
}
export async function prepareCatalogProjection(body,details,outputSize){
  const [w,h]=outputSize.split("x").map(Number);
  if(!w||!h||w*h>4_000_000)throw Error("Unsupported projection frame size.");
  const sources=await prepareCatalogPhotoTemplates(body.catalogDoorSourceReference,body.catalogDrawerSourceReference);
  const door=await prepareTexture(sources.door);
  let drawer;
  if(sources.drawer)drawer=await prepareTexture(sources.drawer);
  else {
    // No drawer reference: use a central material patch as a plain drawer.
    // The separate original catalog drawer, when present, always overrides it.
    const raw=await sharp(sources.door).metadata();
    const left=Math.floor(raw.width*.25),top=Math.floor(raw.height*.25);
    drawer=await prepareTexture(await sharp(sources.door).extract({left,top,width:Math.max(1,Math.floor(raw.width*.5)),height:Math.max(1,Math.floor(raw.height*.5))}).png().toBuffer());
  }
  const original=await readPixels(bytes(body.image),w,h);
  let upper=await materialRgb(body.catalogSwatchReference||body.mainCustomColorImage,details.upperHex,null);
  let base=await materialRgb(body.catalogBaseSwatchReference||body.islandCustomColorImage,details.baseHex,upper);
  if(!upper||!base)throw Error("Choose a finish with a readable catalog color sample before rendering.");
  const counts=PALETTE.map(()=>0);
  for(let i=0;i<w*h;i+=13){
    const p=i*original.info.channels;
    const k=classify(original.data[p],original.data[p+1],original.data[p+2],PALETTE,.58);
    if(k>=0)counts[k]++;
  }
  // Avoid a color already present in the actual kitchen or chosen finish.
  for(const rgb of [upper,base]){
    const k=classify(...rgb,PALETTE,.45);
    if(k>=0)counts[k]+=w*h;
  }
  const keys=PALETTE.map((p,i)=>({...p,score:counts[i]})).sort((a,b)=>a.score-b.score).slice(0,4).map(({name,hex,hue})=>({name,hex,hue}));
  return {door,drawer,upper,base,original,keys,split:sources.split,hasDrawer:!!sources.drawer};
}
export function locatorPrompt(body,details,prepared){
  const safe=v=>String(v||"").replace(/\s+/g," ").trim().slice(0,180);
  const edits=[["countertop","countertops"],["backsplash","backsplash"],["flooring","flooring"]].map(([k,l])=>selection(details[k])?l+": "+safe(details[k]):"").filter(Boolean).join("; ");
  return [
    "Create a photorealistic intermediate cabinet-refacing image from the uploaded kitchen photo. Preserve its exact dimensions, frame, camera angle, room layout, appliances, cabinet opening count and each original door/drawer location. Keep all unrelated pixels as unchanged as possible.",
    "The individual removable door and drawer faces will be replaced by real manufacturer photographs in software after this step. Do NOT design door panels, molding, frame grooves or profiles. Temporarily color every individual door/drawer face with the assigned saturated locator color below.",
    ...ROLES.map((r,i)=>r+": solid "+prepared.keys[i].name+" ("+prepared.keys[i].hex+")."),
    "Each locator color fills ONLY the complete flat rectangular front of each individual cabinet door or drawer, all the way to its edges, in correct perspective. Every front must be a distinct connected quadrilateral. Leave a thin dark reveal between EVERY adjacent front, including paired doors and stacked drawers. Never merge two fronts into one colored region. Preserve realistic slight ambient shading on the flat color, but keep its assigned saturated hue unmistakable. Do not add outlines or any labels.",
    "Leave visible cabinet hinges, knobs, pulls and handles in place over the locator surfaces, uncolored and realistic. Do not color glass panes, exposed shelving, cabinet sides, open interiors, appliances, countertop, walls, or floors with locator colors.",
    "Paint/stain the visible non-front upper cabinet frames, end panels and trim "+safe(details.upperName)+" (RGB "+prepared.upper.join(", ")+"); paint/stain the lower frames, base sides and island panels "+safe(details.baseName)+" (RGB "+prepared.base.join(", ")+"). The locator colors apply only to the fronts and override those finishes temporarily.",
    safe(body.hardware)?"Hardware: "+safe(body.hardware)+".":"",
    /extend.*ceiling/i.test(String(body.upperHeight||""))?"Extend existing upper cabinet boxes to the ceiling; mark their new fronts correctly.":"",
    edits?"Other selected edits: "+edits+".":"",
    "Return only the intermediate kitchen photograph, without any text, captions, color samples or border. The final panel profiles will be placed afterward by software."
  ].filter(Boolean).join("\n");
}

function cross(o,a,b){return (a.x-o.x)*(b.y-o.y)-(a.y-o.y)*(b.x-o.x);}
export function polygonArea(p){let a=0;for(let i=0;i<p.length;i++){const j=(i+1)%p.length;a+=p[i].x*p[j].y-p[j].x*p[i].y;}return Math.abs(a)/2;}
function hull(points){
  const p=points.sort((a,b)=>a.x-b.x||a.y-b.y),low=[],up=[];
  for(const v of p){while(low.length>1&&cross(low.at(-2),low.at(-1),v)<=0)low.pop();low.push(v);}
  for(let i=p.length-1;i>=0;i--){const v=p[i];while(up.length>1&&cross(up.at(-2),up.at(-1),v)<=0)up.pop();up.push(v);}
  return low.slice(0,-1).concat(up.slice(0,-1));
}
export function fitQuad(points){
  let p=hull(points);
  if(p.length<4)return null;
  const area=polygonArea(p);
  // Remove tiny convex-hull corners until only the four primary corners remain.
  while(p.length>4){
    let best=-1,cost=Infinity;
    for(let i=0;i<p.length;i++){
      const a=p[(i+p.length-1)%p.length],b=p[i],c=p[(i+1)%p.length],loss=Math.abs(cross(a,b,c));
      if(loss<cost){cost=loss;best=i;}
    }
    p.splice(best,1);
  }
  if(polygonArea(p)<area*.84)return null;
  // Convex hull is clockwise in screen coordinates. Start with the top-left.
  let start=0;for(let i=1;i<4;i++)if(p[i].x+p[i].y<p[start].x+p[start].y)start=i;
  p=[...p.slice(start),...p.slice(0,start)];
  if(p[1].x<p[3].x)p=[p[0],p[3],p[2],p[1]];
  const lens=p.map((v,i)=>Math.hypot(v.x-p[(i+1)%4].x,v.y-p[(i+1)%4].y));
  if(Math.min(...lens)<10||Math.max(...lens)/Math.min(...lens)>13)return null;
  return p;
}
// Solve a homography from four image-plane corners to normalized texture UV.
export function inverseQuad(quad){
  const uv=[[0,0],[1,0],[1,1],[0,1]];
  const rows=[];
  for(let i=0;i<4;i++){
    const {x,y}=quad[i],[u,v]=uv[i];
    rows.push([x,y,1,0,0,0,-u*x,-u*y,u]);
    rows.push([0,0,0,x,y,1,-v*x,-v*y,v]);
  }
  for(let i=0;i<8;i++){
    let best=i;for(let r=i+1;r<8;r++)if(Math.abs(rows[r][i])>Math.abs(rows[best][i]))best=r;
    if(Math.abs(rows[best][i])<1e-9)return null;
    [rows[i],rows[best]]=[rows[best],rows[i]];
    const div=rows[i][i];for(let j=i;j<9;j++)rows[i][j]/=div;
    for(let r=0;r<8;r++)if(r!==i){const f=rows[r][i];for(let j=i;j<9;j++)rows[r][j]-=f*rows[i][j];}
  }
  const a=rows.map(r=>r[8]);
  return (x,y)=>{const d=a[6]*x+a[7]*y+1;return [(a[0]*x+a[1]*y+a[2])/d,(a[3]*x+a[4]*y+a[5])/d];};
}
function hueStrength(r,g,b,h){
  if(h===300)return Math.max(0,Math.min(r,b)-g);
  if(h===180)return Math.max(0,Math.min(g,b)-r);
  if(h===60)return Math.max(0,Math.min(r,g)-b);
  if(h===120)return Math.max(0,g-Math.max(r,b));
  if(h===240)return Math.max(0,b-Math.max(r,g));
  return Math.max(0,r-Math.max(g,b));
}
export async function applyCatalogProjection(plateBytes,prepared){
  const {original,keys,door,drawer,upper,base}=prepared;
  const {width:w,height:h,channels:c}=original.info,n=w*h;
  const plate=await readPixels(plateBytes);
  if(plate.info.width!==w||plate.info.height!==h||plate.info.channels!==3||c!==3)throw Error("Locator image did not preserve the original photo frame.");
  const data=plate.data,output=Buffer.from(data);
  const mask=new Int8Array(n);mask.fill(-1);
  // Match the deliberately unusual colors; ignore unchanged same-color objects
  // already present at the same image position in the customer's photo.
  let marked=0;
  const roleLight=[[],[],[],[]];
  for(let i=0;i<n;i++){
    const k=classify(data[i*3],data[i*3+1],data[i*3+2],keys);
    if(k<0)continue;
    const o=classify(original.data[i*3],original.data[i*3+1],original.data[i*3+2],keys,.50);
    if(o===k)continue;
    mask[i]=k;marked++;if(i%31===0)roleLight[k].push(Math.max(data[i*3],data[i*3+1],data[i*3+2]));
  }
  if(marked<n*.008||marked>n*.84)throw Error("Automatic cabinet-face detection returned too little or too much of the image.");
  const medByRole=roleLight.map(values=>Math.max(60,median(values)));
  const seen=new Uint8Array(n),queue=new Int32Array(n),rendered=new Int8Array(n);rendered.fill(-1);
  const summary={faces:0,upperDoors:0,baseDoors:0,upperDrawers:0,baseDrawers:0,coveredPixels:0,unresolvedPixels:0};
  const minArea=Math.max(60,Math.floor(n*.00010)),unresolved=[];
  for(let i=0;i<n;i++){
    if(mask[i]<0||seen[i])continue;
    const role=mask[i];let read=0,len=1;queue[0]=i;seen[i]=1;
    let minX=w,minY=h,maxX=0,maxY=0;
    const rowMin=new Int32Array(h);rowMin.fill(w);
    const rowMax=new Int32Array(h);rowMax.fill(-1);
    const intensity=[];
    const enqueue=j=>{if(j>=0&&j<n&&!seen[j]&&mask[j]===role){seen[j]=1;queue[len++]=j;}};
    while(read<len){
      const q=queue[read++],x=q%w,y=(q/w)|0;
      minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
      rowMin[y]=Math.min(rowMin[y],x);rowMax[y]=Math.max(rowMax[y],x);
      if(read%17===0)intensity.push(Math.max(data[q*3],data[q*3+1],data[q*3+2]));
      if(x>0)enqueue(q-1);if(x<w-1)enqueue(q+1);if(y>0)enqueue(q-w);if(y<h-1)enqueue(q+w);
    }
    const reject=()=>{summary.unresolvedPixels+=len;for(let j=0;j<len;j++)unresolved.push(queue[j]);};
    if(len<minArea||maxX-minX<10||maxY-minY<10){reject();continue;}
    const points=[];
    for(let y=minY;y<=maxY;y++)if(rowMax[y]>=0){points.push({x:rowMin[y],y},{x:rowMax[y],y});}
    const quad=fitQuad(points);
    if(!quad){reject();continue;}
    const area=polygonArea(quad);
    if(len/area<.70||len/area>1.14){reject();continue;}
    const mapped=inverseQuad(quad);
    if(!mapped){reject();continue;}
    const med=roleLight[role].length?medByRole[role]:Math.max(60,median(intensity)),texture=role<2?door:drawer,color=role%2===0?upper:base;
    // Each projected pixel preserves the actual photograph's local relief,
    // while the chosen finish and intermediate image contribute color/light.
    for(let j=0;j<len;j++){
      const q=queue[j],x=q%w,y=(q/w)|0,p=q*3;
      const [u,v]=mapped(x,y);
      const light=clamp(Math.max(data[p],data[p+1],data[p+2])/med,.50,1.32);
      const value=bilinear(texture,u,v);
      rendered[q]=role;
      const d=(value-texture.central)/255;
      const shade=Math.exp(d*2.15);
      for(let k=0;k<3;k++){
        const highlight=Math.max(0,d)*24;
        output[p+k]=Math.round(clamp((color[k]*shade+highlight)*light,0,255));
      }
    }
    summary.faces++;summary.coveredPixels+=len;
    summary[["upperDoors","baseDoors","upperDrawers","baseDrawers"][role]]++;
  }
  // Refuse to deliver a locator image with incomplete or non-rectangular marks.
  if(summary.upperDoors+summary.baseDoors<1||summary.coveredPixels<marked*.975||summary.unresolvedPixels>Math.max(120,marked*.02))
    throw Error("The automatic cabinet-face map was incomplete. No unfinished locator image was delivered.");
  // Remove only tiny isolated unresolved locator specks using the original
  // corresponding pixel; too many specks cause the entire preview to fail.
  for(const q of unresolved){const p=q*3;output[p]=original.data[p];output[p+1]=original.data[p+1];output[p+2]=original.data[p+2];}
  // Decontaminate the antialiased fringe around each face. Low-saturation
  // mixtures at the boundary are not new doors; preserve uncolored hardware.
  for(let i=0;i<n;i++){
    if(rendered[i]>=0)continue;
    const p=i*3,[hue,sat]=hueOf(data[p],data[p+1],data[p+2]);
    if(sat<.10)continue;
    const x=i%w,y=(i/w)|0;let near=-1,best=Infinity;
    for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
      if(!dx&&!dy||x+dx<0||x+dx>=w||y+dy<0||y+dy>=h)continue;
      const j=(y+dy)*w+x+dx,role=rendered[j],d2=dx*dx+dy*dy;
      if(role<0||d2>=best||distance(hue,keys[role].hue)>38)continue;
      near=j;best=d2;
    }
    if(near<0)continue;
    const role=rendered[near],key=keys[role].hue,q=near*3;
    const plateStrength=hueStrength(data[p],data[p+1],data[p+2],key);
    const oldStrength=hueStrength(original.data[p],original.data[p+1],original.data[p+2],key);
    if(plateStrength-oldStrength<8)continue;
    const whole=hueStrength(data[q],data[q+1],data[q+2],key);
    const a=clamp((plateStrength-oldStrength)/Math.max(40,whole-oldStrength),0,1);
    for(let j=0;j<3;j++)output[p+j]=Math.round(output[q+j]*a+original.data[p+j]*(1-a));
  }
  const image=await sharp(output,{raw:{width:w,height:h,channels:3}}).png().toBuffer();
  return {image,summary:{...summary,sourceWasSplit:prepared.split,originalDrawer:prepared.hasDrawer}};
}
