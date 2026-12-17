import sharp from "sharp";
import {imageRef} from "./cabinetRendering.js";

const photoBytes=(value)=>imageRef(value)?Buffer.from(value.split(",")[1],"base64"):null;
export const toPngData=(buf)=>"data:image/png;base64,"+buf.toString("base64");
const luma=(r,g,b)=>.2126*r+.7152*g+.0722*b;
export async function decodeReference(reference){
  const bytes=photoBytes(reference);
  if(!bytes)throw new Error("Missing original catalog photo.");
  return sharp(bytes,{limitInputPixels:20_000_000}).rotate().flatten({background:"#ffffff"})
    .resize({width:1000,height:1000,fit:"inside",withoutEnlargement:true}).toColourspace("srgb").removeAlpha()
    .raw().toBuffer({resolveWithObject:true});
}

// Some manufacturer catalogs show a drawer above a door in the same photo.
// Require a full-width dark physical reveal, including the outer frame areas,
// not merely a horizontal groove in the center of a single door.
export function detectDrawerDoorSplit({data,info:{width:w,height:h,channels:c}}){
  if(w<50||h<100||h/w<1.55)return null;
  const stride=Math.max(1,Math.round(w/200)), x0=Math.floor(w*.07),x1=Math.ceil(w*.93);
  const k=Math.max(2,Math.round(w*.024)), half=Math.max(1,Math.round(w*.005));
  const gray=(x,y)=>{const i=(y*w+x)*c;return luma(data[i],data[i+1],data[i+2]);};
  const mean=(x,a,b)=>{let s=0;for(let y=a;y<=b;y++)s+=gray(x,y);return s/(b-a+1);};
  let best=null;
  for(let y=Math.ceil(Math.max(h*.12,w*.22,k*2+half));y<Math.floor(Math.min(h*.43,w*.82,h-w*.68,h-k*2-half));y++){
    let n=0,hit=0,left=0,right=0,nl=0,nr=0,total=0;
    for(let x=x0;x<x1;x+=stride){
      const center=mean(x,y-half,y+half);
      const upper=mean(x,y-k*2,y-k);
      const lower=mean(x,y+k,y+k*2);
      const delta=Math.min(upper-center,lower-center);
      const good=delta>12;n++;total+=Math.max(0,delta);
      if(good)hit++;
      if(x<x0+(x1-x0)*.15){nl++;if(good)left++;}
      if(x>x1-(x1-x0)*.15){nr++;if(good)right++;}
    }
    // A single cabinet's inner molding rarely reaches both outer edge strips.
    if(hit/n<.86||left/Math.max(1,nl)<.7||right/Math.max(1,nr)<.7||total/n<18)continue;
    const score=total/n*hit/n;
    if(!best||score>best.score)best={y,score};
  }
  if(!best)return null;
  return {splitY:best.y,drawerBottom:Math.max(1,best.y-half-1),doorTop:Math.min(h-1,best.y+k+half),confidence:best.score};
}
async function extract(raw,box){
  return sharp(raw.data,{raw:{width:raw.info.width,height:raw.info.height,channels:raw.info.channels}})
    .extract(box).png().toBuffer();
}
export async function prepareCatalogPhotoTemplates(doorReference,drawerReference){
  const raw=await decodeReference(doorReference);
  const {width:w,height:h}=raw.info;
  const split=detectDrawerDoorSplit(raw);
  let door,drawer=null;
  if(split){
    door=await extract(raw,{left:0,top:split.doorTop,width:w,height:h-split.doorTop});
    drawer=await extract(raw,{left:0,top:0,width:w,height:split.drawerBottom});
  }else door=await extract(raw,{left:0,top:0,width:w,height:h});
  // An explicit original drawer photo is more authoritative than a detected one.
  if(drawerReference){
    const dr=await decodeReference(drawerReference);
    drawer=await extract(dr,{left:0,top:0,width:dr.info.width,height:dr.info.height});
  }
  return {door,drawer,split:!!split,splitY:split?.splitY??null};
}
