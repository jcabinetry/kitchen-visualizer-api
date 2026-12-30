import test from "node:test";
import assert from "node:assert/strict";
import { TIMELESS_CATALOG_ID, getTimelessCabinetCatalog } from "../api/_lib/timelessCabinetCatalog.js";
import { getCatalog, listCatalogs } from "../api/_lib/catalogStore.js";
import { withDemoCatalogSelection, DEMO_CATALOG_ID } from "../api/_lib/kpmDemoCatalog.js";
const expectedColors=["#ffffff","#d1d5db","#6b7280","#f5f0e6","#1e3a8a","#111827","#b7794b","#d6b47c","#c49a6c","#a66a3f","#d8bc8a","#cdbb9b","#7f3f2a"];
test("neutral collection contains original website options and usable reference data",()=>{
 const c=getTimelessCabinetCatalog(),m=c.manufacturers[0],line=m.lines[0];
 assert.equal(c.name,"Timeless Cabinet Collection");
 assert.doesNotMatch([c.name,m.name,line.name].join(" "),/KPM|Johnson/i);
 assert.deepEqual(line.doors.map(d=>d.name),["Shaker","Raised Panel","Flat Panel"]);
 assert.deepEqual(line.doors.map(d=>d.doorConstructionType),["inset","raised","slab"]);
 for(const door of line.doors){assert.equal(door.drawerConstructionType,door.doorConstructionType);assert.match(door.image,/^data:image\/webp;base64,/);const b=Buffer.from(door.image.split(",")[1],"base64");assert.equal(b.subarray(8,12).toString(),"WEBP");}
 assert.deepEqual(line.finishes.map(f=>f.hex),expectedColors);
 for(const f of line.finishes){assert.match(f.swatch,/^data:image\/png;base64,/);assert.equal(Buffer.from(f.swatch.split(",")[1],"base64").subarray(1,4).toString(),"PNG");}
 c.manufacturers[0].lines[0].doors=[];assert.equal(getTimelessCabinetCatalog().manufacturers[0].lines[0].doors.length,3);
});
test("appears in the actual reusable catalog library, stored overrides and archival are respected",async()=>{
 const stored=new Map();const redis={smembers:async()=>[],get:async key=>stored.get(key)||null};
 const list=await listCatalogs({redis});assert.equal(list.filter(c=>c.catalogId===TIMELESS_CATALOG_ID).length,1);
 assert(list.some(c=>c.catalogId===DEMO_CATALOG_ID));
 const original=await getCatalog(TIMELESS_CATALOG_ID,{redis});stored.set("visualizer:catalog:"+TIMELESS_CATALOG_ID,{...original,name:"Edited",status:"archived"});
 const edited=await getCatalog(TIMELESS_CATALOG_ID,{redis});assert.equal(edited.name,"Edited");assert.equal(edited.status,"archived");
 assert.equal(await getCatalog("missing",{redis}),null);
});
test("not automatically assigned to regular customers or demos",()=>{
 const selected=[{catalogId:TIMELESS_CATALOG_ID,manufacturerId:TIMELESS_CATALOG_ID,lineIds:[]}];
 assert.deepEqual(withDemoCatalogSelection({companyKey:"regular-company",catalogSelections:[]},DEMO_CATALOG_ID),[]);
 assert.deepEqual(withDemoCatalogSelection({companyKey:"regular-company",catalogSelections:selected},DEMO_CATALOG_ID),selected);
 assert.deepEqual(withDemoCatalogSelection({companyKey:"demo",catalogSelections:[]},DEMO_CATALOG_ID).map(x=>x.catalogId),[DEMO_CATALOG_ID]);
});
