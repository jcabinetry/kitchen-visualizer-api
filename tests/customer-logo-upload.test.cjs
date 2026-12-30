const fs=require("node:fs"),vm=require("node:vm"),path=require("node:path"),assert=require("node:assert/strict"),{test}=require("node:test");
const root=path.resolve(__dirname,"..");
const fixture=()=>{
 class Element{
   constructor(tag){this.tagName=tag;this.children=[];this.events={};this.value="";this.hidden=false;this.disabled=false;this.attributes={};this.classList={add(){}};this.error="";}
   append(...nodes){for(const n of nodes){n.parentElement=this;this.children.push(n);}}
   setAttribute(k,v){this.attributes[k]=v;}removeAttribute(k){delete this.attributes[k];if(k==="src")this.src="";}
   closest(){return this.parentElement;}addEventListener(k,fn){this.events[k]=fn;}setCustomValidity(s){this.error=s;}checkValidity(){return !this.error;}reportValidity(){this.reported=true;}
   async event(k){return this.events[k]?.({target:this});}
 }
 const host=new Element("div"),input=new Element("input");host.append(input);input.value="https://example.test/old.png";
 const head=new Element("head");const drawn=[],revoked=[];let nextDecode=null;
 const Image=function(){this.naturalWidth=1600;this.naturalHeight=800;Object.defineProperty(this,"src",{set:()=>{nextDecode=()=>this.onload();}})};
 const doc={readyState:"complete",head,getElementById:()=>input,createElement(tag){const e=new Element(tag);if(tag==="canvas"){e.getContext=()=>({clearRect(){},drawImage(img,x,y,w,h){drawn.push([w,h]);}});e.toDataURL=()=>"data:image/webp;base64,UklGRg=="}return e;}};
 const context={document:doc,location:{origin:"https://example.test"},Image,URL:class extends URL{static createObjectURL(){return "blob:fixture"}static revokeObjectURL(v){revoked.push(v)}},window:{},console};vm.runInNewContext(fs.readFileSync(path.join(root,"public/customer-logo-upload.js"),"utf8"),context);
 const api=context.window.kpmLogoUpload,flatten=e=>[e,...e.children.flatMap(flatten)];
 return{host,input,api,drawn,revoked,all:()=>flatten(host),complete:()=>nextDecode()};
};
test("logo file picker persists resized, transparent-capable image data with existing URL field",async()=>{
 const f=fixture(),file=f.all().find(e=>e.type==="file"),url=f.all().find(e=>e.type==="url");
 assert.equal(url.value,"https://example.test/old.png");assert.equal(f.input.value,url.value);
 file.files=[{type:"image/png",size:5000}];const pending=file.event("change");assert.equal(f.api.readyToSave(f.input),false);
 f.complete();await pending;
 assert.deepEqual(f.drawn,[[640,320]]);assert.equal(f.input.value,"data:image/webp;base64,UklGRg==");assert.equal(url.value,"");assert.equal(f.api.readyToSave(f.input),true);assert.deepEqual(f.revoked,["blob:fixture"]);
 url.value="not-a-url";await url.event("input");assert.equal(f.api.readyToSave(f.input),false);assert.match(f.input.value,/^data:image/);
 url.value="https://example.test/new.png";await url.event("input");assert.equal(f.api.readyToSave(f.input),true);assert.equal(f.input.value,url.value);
});
test("rejects incompatible files, restores current logo on form refresh and cancels stale image work",async()=>{
 const f=fixture(),file=f.all().find(e=>e.type==="file"),url=f.all().find(e=>e.type==="url");
 file.files=[{type:"image/svg+xml",size:5000}];await file.event("change");assert.equal(f.input.value,"https://example.test/old.png");
 await assert.rejects(f.api.encodeLogoFile({type:"image/png",size:11*1024*1024}),/10 MB/);
 file.files=[{type:"image/jpeg",size:5000}];const pending=file.event("change");
 f.input.value="https://example.test/other-customer.png";f.api.refresh(f.input);f.complete();await pending;
 assert.equal(f.input.value,"https://example.test/other-customer.png");assert.equal(url.value,f.input.value);
 f.input.value="";f.api.refresh(f.input);assert.equal(url.value,"");assert.equal(f.api.readyToSave(f.input),true);
});
test("both full and quick editors wire the logo control into existing customer writes",()=>{
 const html=fs.readFileSync(path.join(root,"public/admin.html"),"utf8"),js=fs.readFileSync(path.join(root,"public/admin-enhancements.js"),"utf8");
 assert.match(html,/data-kpm-logo-host><input id="logoUrl" name="logoUrl" type="hidden"/);
 assert.match(html,/customer-logo-upload\.js/);
 assert.match(html,/readyToSave\(field\("logoUrl"\)\)/);
 assert.match(html,/logoUrl=field\("logoUrl"\)\.value\.trim\(\)/);
 assert.match(js,/field\.type==="logo"/);assert.match(js,/kpmLogoUpload\?\.connect/);
 assert.match(js,/readWorkspaceField\("branding","logoUrl"\)/);assert.match(js,/readyToSave/);
});
