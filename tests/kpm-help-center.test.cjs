const assert=require("node:assert/strict"),fs=require("fs"),vm=require("vm");
require("../public/kpm-help-content.js");require("../public/kpm-help-extra.js");require("../public/kpm-help-reference.js");require("../public/kpm-help-center.js");
const {articles,categories,routes,externals}=KPMHelpContent;
const {find,findControls,mount}=KPMHelpCenter;
const html=fs.readFileSync("public/kpm-admin.html","utf8"),css=fs.readFileSync("public/kpm-help.css","utf8");
assert(articles.length>=175);
assert.equal(new Set(articles.map(a=>a.id)).size,articles.length);
const catIds=new Set(categories.map(c=>c[0]));
const validRoutes=new Set([...Object.keys(routes),...Object.keys(externals)]);
for(const a of articles){
 assert(catIds.has(a.category),a.id);
 for(const field of ["title","summary","who","when","where","keywords"])assert(a[field],a.id+" missing "+field);
 assert(a.steps.length>=4,a.id);assert(a.actions.length>=1,a.id);
 for(const [id,label] of a.actions){assert(validRoutes.has(id),a.id+" invalid "+id);assert(label);}
}
// Check every internal destination is present in the real owner UI route or page map.
const maps=html.slice(html.indexOf("const routes="),html.indexOf("const routes=")+7000)+html.slice(html.indexOf("const hubPages="),html.indexOf("const hubPages=")+2000);
for(const id of Object.keys(routes))assert(new RegExp('(?:[" ]|^|[,{])'+id+'(?:"?\\s*:|"\\s*,)').test(maps),id+" absent from maps");
const cases=[
 ["how do I onboard a rep","invite"],["onboard an existing representative","existing-rep"],["delete a sales rep","offboard"],
 ["employee tier annual compensation","compensation"],["add preview pack","packs"],["Google Voice license","google-existing"],["copy customer iframe","access"],
 ["expired pin","demo-expiry"],["wrong metalic color","floor-trouble"],["how do i upload a picture from my iphone","qr"],
 ["email to spam","mail-delivery"],["how much money did i make","analytics"],["transfer customer unassigned","transfer"],["signed PDF","signed-docs"],
 ["search businesses","lead-finder"],["commission pay","commission-pay"],["cabinet door styles","cab-assign"],["hide metallic","floor-controls"],
 ["google account creation","google-provision"],["when does monthly usage reset","quota"],["connect stripe","stripe"],["qr scan","qr"],["what if a preview fails","quota"]
];
for(const [q,id] of cases){const r=find(q);assert.equal(r.results[0]?.id,id,q);}
// Every authored question is a precision contract, not merely a token hit.
let authoredQuestions=0;
for(const a of articles){
 assert(a.questions?.length>=1,a.id+" missing question variants");
 if(a.before){assert(a.before.length&&a.verify?.length&&a.troubles?.length);}
 for(const q of a.questions){assert.equal(find(q).results[0]?.id,a.id,"Question: "+q);authoredQuestions++;}
}
let checkedFields=0;
for(const a of articles)for(const [label,meaning] of a.fields||[]){assert(meaning);assert(findControls(label).some(f=>f.id===a.id),a.id+" "+label);checkedFields++;}
for(const path of KPMHelpContent.paths){assert(path.ids.length>=5);for(const id of path.ids)assert(articles.some(a=>a.id===id),"Invalid learning-path guide "+id);}
const paraphrases=require("./kpm-help-paraphrases.cjs");
for(const [query,id] of paraphrases)assert.equal(find(query).results[0]?.id,id,"Paraphrase: "+query);
assert(find("how do i add a new sales rep").results.every(a=>a.category==="reps"),"Do not mix prospect articles into new-rep results");
assert.deepEqual(find("gibberish blarghzy").results,[]);
assert.equal(find("onboard impossibleunknownword").results.length,0);
assert(find("","floor").results.every(a=>a.category==="floor"));
assert(find("","","communication-accounts").results.some(a=>a.id==="communications"));
assert(find("","","floor-catalog").results.some(a=>a.id==="floor-metallic"));
assert.equal(find().results.length,articles.length);
// Test rendering and click behaviors with a DOM fixture. Responsive CSS checked separately.
class E{
 constructor(tag="div"){this.tagName=tag;this.children=[];this.listeners={};this.attributes={};this.hidden=false;this.value="";this.dataset={};this._text="";this.ownerDocument=doc;}
 set textContent(s){this._text=s;this.children=[];}get textContent(){return this._text+this.children.map(x=>x.textContent).join("");}
 append(...xs){this.children.push(...xs);} replaceChildren(...xs){this._text="";this.children=xs;}
 setAttribute(k,v){this.attributes[k]=v;}addEventListener(k,f){this.listeners[k]=f;}
 querySelector(sel){return this.children.find(x=>x.tagName===sel)||null;}
 focus(){this.focused=true;}scrollIntoView(){this.scrolled=true;} click(){this.listeners.click?.();}
}
const doc={createElement:tag=>new E(tag)};
const selectors=["search","categories","results","detail","status","context","more","reset","paths","control-panel"];
const els=Object.fromEntries(selectors.map(s=>[s,new E()]));
const example=new E("button");example.dataset.helpExample="Google Voice license";
const root=new E();root.querySelector=k=>els[k.match(/data-help-([^\]]+)/)[1]];root.querySelectorAll=()=>[example];
const nav=[];
const api=mount(root,{navigate:view=>nav.push(view)});
api.open();assert.equal(els.results.children.length,12);assert.match(els.status.textContent,new RegExp(articles.length+" guides"));
assert.match(els.paths.textContent,/New to KPM/);assert.equal(els.paths.children[1].children.length,KPMHelpContent.paths.length);
els.paths.children[1].children[0].children[2].click();assert.match(els.detail.textContent,/New to KPM|First time|new operator|new to|first time/i);els.reset.click();
els.more.click();assert.equal(els.results.children.length,24);
els.search.value="how do i add a new sales rep";els.search.listeners.input();
assert.match(els.detail.textContent,/How to add a new sales rep/);
assert.match(els.detail.textContent,/Before you start/);assert.match(els.detail.textContent,/How to know it worked/);assert.match(els.detail.textContent,/If something goes wrong/);
assert.match(els.results.children[0].textContent,/Best match/);
assert.match(els.detail.textContent,/Preview completed agreement/);

els.search.value="add preview pack";els.search.listeners.input();
assert.match(els.detail.textContent,/add more previews to a customer/i);
assert.match(els.detail.textContent,/WhoOwner/);assert.match(els.detail.textContent,/Step-by-step instructions/);
const buttons=els.detail.children.find(x=>x.className==="kh-actions");buttons.children[0].click();assert.deepEqual(nav,["customers"]);
example.click();assert.match(els.detail.textContent,/Check an existing Google account/);
api.forScreen("floor-catalog");assert.match(els.context.textContent,/Floor catalogs/);
assert(els.results.children.some(x=>x.textContent.includes("Create metallic epoxy")));
els.search.value="how do i add a new sales rep";els.search.listeners.input();assert.match(els.detail.textContent,/How to add a new sales rep/);assert(els.context.hidden);
els.reset.click();assert.equal(els.search.value,"");assert(els.context.hidden);
els.categories.children.find(x=>x.textContent.startsWith("Sales team & onboarding")).click();
assert(els.results.children.every(x=>x.textContent.includes("Sales team & onboarding")));
els.search.value="zzzx unknownthing";els.search.listeners.input();assert.match(els.status.textContent,/No matching/);
assert.match(html,/data-view="help"/);assert.match(html,/location.hash==="#help"\?"help"/);assert.match(html,/helpCenter\.forScreen\(current\);show\("help"\)/);
assert.match(html,/\$\("hubHelpCenter"\)\.hidden=view!=="help"/);assert.match(css,/@media\(max-width:850px\).*grid-template-columns:1fr/);
const inline=html.slice(html.indexOf('<script>\n"use strict";')+8,html.lastIndexOf("</script>"));new vm.Script(inline);
console.log(articles.length+" guides, "+categories.length+" topics, "+authoredQuestions+" authored question rankings, "+paraphrases.length+" independent paraphrases, "+checkedFields+" control searches, all learning paths, all internal routes; UI mock search, filter, page, context, reset and navigation passed.");

