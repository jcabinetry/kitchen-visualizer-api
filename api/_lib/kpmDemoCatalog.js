import { isLegacyDemoKey } from "./demoTemplate.js";
import { deflateSync } from "node:zlib";
import { demoDoorPhotos } from "./kpmDemoDoorPhotos.js";
// Original illustrative demo swatches (not supplier photographs or calibrated material samples).
const crcTable=Array.from({length:256},(_,n)=>{let c=n;for(let i=0;i<8;i++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0});
function pngChunk(type,data){const name=Buffer.from(type),len=Buffer.alloc(4),crc=Buffer.alloc(4);len.writeUInt32BE(data.length);let c=0xffffffff;for(const b of Buffer.concat([name,data]))c=crcTable[(c^b)&255]^(c>>>8);crc.writeUInt32BE((c^0xffffffff)>>>0);return Buffer.concat([len,name,data,crc])}
function png(w,h,pixels){const header=Buffer.alloc(13);header.writeUInt32BE(w,0);header.writeUInt32BE(h,4);header[8]=8;header[9]=2;const raw=Buffer.alloc((w*3+1)*h);for(let y=0;y<h;y++)pixels.copy(raw,y*(w*3+1)+1,y*w*3,(y+1)*w*3);return "data:image/png;base64,"+Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),pngChunk("IHDR",header),pngChunk("IDAT",deflateSync(raw,{level:8})),pngChunk("IEND",Buffer.alloc(0))]).toString("base64")}
const rgb=hex=>[0,2,4].map(i=>parseInt(hex.replace("#","").slice(i,i+2),16));
const clamp=v=>Math.max(0,Math.min(255,Math.round(v)));
function put(p,w,x,y,c){if(x<0||y<0||x>=w||y>=p.length/(w*3))return;let i=(y*w+x)*3;p[i]=clamp(c[0]);p[i+1]=clamp(c[1]);p[i+2]=clamp(c[2])}
function seeded(seed){let s=seed>>>0;return()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296}}
function solid(hex,wood=false,seed=1){const w=100,h=100,p=Buffer.alloc(w*h*3),c=rgb(hex),rnd=seeded(seed),bands=Array.from({length:w},()=>rnd()*10-5);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const grain=wood?Math.sin(x*.27+Math.sin(y*.07)*1.6)*8+Math.sin(x*.91+y*.014)*3+bands[x]+(rnd()-.5)*3:0;put(p,w,x,y,c.map(v=>v+grain));}return png(w,h,p)}
const slug=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
const sample=(name,hex,wood=false,i=1)=>({id:slug(name),name,label:name,value:name,hex,colorHex:hex,swatch:solid(hex,wood,i)});
export function withDemoCatalogSelection(customer,id){
 const selections=Array.isArray(customer.catalogSelections)?customer.catalogSelections:[];
 // Only configured demo aliases or validated demo access returned by getCustomer.
 if(!isLegacyDemoKey(customer.companyKey)&&customer.companyKey!=="kpm-rep-demo"&&!(/^kpm-demo-[0-9a-f]{48}$/.test(customer.companyKey)&&customer.expiresAt&&Date.parse(customer.expiresAt)>Date.now()))return selections;
 const existing=selections.length?selections:(Array.isArray(customer.selectedCatalogs)?customer.selectedCatalogs.map(c=>typeof c==="string"?{catalogId:c,lineIds:[]}:c).filter(c=>c?.catalogId):[]);
 return [{catalogId:id,manufacturerId:id,lineIds:[]},...existing.filter(s=>s?.catalogId!==id)];
}

export const DEMO_CATALOG_ID="kpm-demo-cabinet-samples-v1";
const PAINT=[["Snow White","#F7F7F3"],["Soft White","#F0EDE5"],["Ivory","#E9DFC9"],["Cream Linen","#E0D4BF"],["Warm Greige","#B8ADA0"],["Dove Gray","#C7C7C4"],["Pebble Gray","#A8AAA5"],["Pewter","#828580"],["Charcoal","#45494D"],["Graphite","#33373B"],["Soft Black","#1D2023"],["Midnight Navy","#20334B"],["Denim Blue","#506780"],["Dusty Blue","#778C9D"],["Coastal Blue","#A5BBC3"],["Sage Green","#8D9B84"],["Olive Green","#687454"],["Forest Green","#344D3E"],["Eucalyptus","#A4B2A0"],["Moss","#65745A"],["Terracotta","#B36E58"],["Clay Beige","#C7A58F"],["Espresso","#4C3932"],["Mushroom","#A39688"]],WOOD=[["Natural White Oak","#C6AA7C"],["Honey Oak","#BF945F"],["Whitewashed Oak","#D7CDB5"],["Weathered Oak","#9E9381"],["Rift Oak Natural","#B59C79"],["Natural Maple","#D0AF82"],["Golden Maple","#B98A55"],["Warm Cherry","#A05E41"],["Alder Caramel","#AA7952"],["Walnut Natural","#806047"],["Dark Walnut","#5E453A"],["Smoked Oak","#77665A"]],MODERN=[["Matte Porcelain","#F3F2EF"],["Matte Sand","#CFC4B1"],["Matte Ash","#9C9C94"],["Matte Slate","#59626B"],["Matte Ink","#22282D"],["Matte Olive","#78806D"],["Natural Light Oak","#C4A87F",true],["Walnut Linear","#725341",true]];
function doorPreview(style,drawer=false){
 const w=160,h=drawer?86:208,p=Buffer.alloc(w*h*3),bg=[236,233,227],face=[203,193,176],rnd=seeded(732);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const left=17,right=w-18,top=12,bottom=h-13;const d=Math.min(x-left,right-x,y-top,bottom-y);
   let c=bg.map(v=>v+Math.round((x-y)*.012));
   if(d>=0){
     let v=0;
     if(d<2)v=-52;else if(d<5)v=d<3?18:-10;
     const inner=style==="slim"?13:style==="beaded"?23:style==="slab"||style==="flat-grain"||style==="fluted"?0:25;
     if(inner&&d>=inner){
       if(d<inner+2)v=-42;else if(d<inner+5)v=-20;else if(style==="raised"&&d<inner+9)v=21;else if(style==="raised")v=9;else if(style==="beveled"&&d<inner+9)v=(d-inner-5)*5-15;else v=-10;
     }
     if(style==="beaded"&&Math.abs(d-inner+4)<1.1)v=-33;
     if(style==="fluted"&&d>6)v=Math.sin((x-left)*Math.PI/5)*18;
     if(style==="flat-grain"&&d>5)v=Math.sin(x*.31+Math.sin(y*.05))*7+Math.sin(x*.97)*3;
     if(style==="arch"&&!drawer&&d>7){const dx=(x-w/2)/45;const arc=top+22+13*dx*dx;if(Math.abs(y-arc)<2&&Math.abs(dx)<1)v=-42;}
     const lit=(x-w/2)*-.045+(y-h/2)*-.025+(rnd()-.5)*1.2;
     c=face.map(z=>z+v+lit);
   }else if(d>-5)c=c.map(v=>v-(5+d)*3);
   put(p,w,x,y,c);
 }
 return png(w,h,p);
}
const STYLES=[
 ["Classic Shaker","shaker","Square five-piece frame with a recessed flat center panel.","inset"],
 ["Slim Shaker","slim","Narrow square perimeter frame with recessed flat panel.","inset"],
 ["Raised Panel","raised","Wide frame surrounding a raised beveled center panel.","raised"],
 ["Beaded Shaker","beaded","Square recessed-panel frame with a subtle inner bead.","inset"],
 ["Beveled Recessed","beveled","Wide frame with angled inner bevel into recessed flat panel.","inset"],
 ["Traditional Arch","arch","Traditional frame with gentle arched upper inner edge.","raised"],
 ["Modern Slab","slab","Uninterrupted flat slab, no frame or recessed panel.","slab"],
 ["Vertical Grain Slab","flat-grain","Flat slab with continuous vertical wood grain.","slab"],
 ["Fluted Slab","fluted","Flat slab with regular narrow vertical flutes.","slab"]
];
function door(row){const [label,kind,desc,construction]=row;const image=demoDoorPhotos[kind].door,drawerImage=demoDoorPhotos[kind].drawer;return{id:slug(label),label,name:label,value:label+" cabinet door",desc,description:desc,image,thumbnail:image,drawerImage,doorConstructionType:construction,drawerConstructionType:construction,doorProfileDescription:desc,drawerProfileDescription:kind==="arch"?"Rectangular raised-panel drawer front.":kind==="flat-grain"?"Flat slab drawer front with continuous horizontal natural wood grain.":desc.replace("door","drawer front"),doorProfileMustAvoid:"Do not invent different frame, panel or trim details.",drawerProfileMustAvoid:"Preserve the selected drawer-front construction."}}
let cache;
export function getDemoCatalog(){
 if(cache)return cache;
 const doors=STYLES.map(door);
 const finishes=(rows,wood=false)=>rows.map(([name,hex,grain],i)=>sample(name,hex,wood||!!grain,i+1));
 const lines=[
 {id:"painted-studio",name:"Painted Studio",doors:doors.filter(d=>!["vertical-grain-slab"].includes(d.id)),finishes:finishes(PAINT)},
 {id:"natural-wood",name:"Natural Wood",doors:doors.filter(d=>!["fluted-slab"].includes(d.id)),finishes:finishes(WOOD,true)},
 {id:"modern-surfaces",name:"Modern Surfaces",doors:doors.filter(d=>["modern-slab","vertical-grain-slab","fluted-slab","slim-shaker"].includes(d.id)),finishes:finishes(MODERN)}
 ];
 cache={catalogId:DEMO_CATALOG_ID,name:"KPM Cabinet Demo Collection",status:"active",sourceType:"illustrative-demo",version:"1.1",notes:"Original illustrative sample colors and photorealistic AI-generated cabinet door and drawer-front images; not manufacturer products. Confirm physical samples.",manufacturers:[{id:DEMO_CATALOG_ID,name:"KPM Demo Cabinet Collection",lines}]};return cache;
}

// Upgrade only untouched default profile sketches in saved copies. Never replace a custom upload or an AI reference.
let legacyPhotos;
export function refreshDemoDoorPhotos(catalog){
 if(catalog?.catalogId!==DEMO_CATALOG_ID)return catalog;
 legacyPhotos ||= Object.fromEntries(STYLES.map(([label,kind])=>[slug(label),{kind,door:doorPreview(kind),drawer:doorPreview(kind==="arch"?"raised":kind,true)}]));
 let changed=false;
 const manufacturers=(catalog.manufacturers||[]).map(m=>({...m,lines:(m.lines||[]).map(l=>({...l,doors:(l.doors||[]).map(d=>{
   const old=legacyPhotos[d.id];if(!old)return d;
   const photos=demoDoorPhotos[old.kind],next={...d};
   if((d.image||d.thumbnail)===old.door){next.image=photos.door;next.thumbnail=photos.door;changed=true;}
   if((d.drawerImage||d.drawerThumbnail)===old.drawer){next.drawerImage=photos.drawer;next.drawerThumbnail=photos.drawer;if(old.kind==="flat-grain")next.drawerProfileDescription="Flat slab drawer front with continuous horizontal natural wood grain.";changed=true;}
   return next;
 })}))}));
 return changed?{...catalog,manufacturers}:catalog;
}
