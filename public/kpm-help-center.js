(function(root){
"use strict";
const content=root.KPMHelpContent;
if(!content)return;
const {articles,categories,routes,externals}=content;
const catName=new Map(categories);
const stop=new Set("a an the i me my we our you your is are was were be been can could should would will do does did to for of from on in at by it its this that and or what when where who why how about please need want with as get have has not".split(" "));
function norm(s){return String(s||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g," ").trim()}
function stem(t){if(t.length>5&&t.endsWith("ies"))return t.slice(0,-3)+"y";if(t.length>5&&t.endsWith("ing"))return t.slice(0,-3).replace(/(.)\1$/,"$1");if(t.length>4&&t.endsWith("ed"))return t.slice(0,-2);if(t.length>3&&t.endsWith("s")&&!t.endsWith("ss"))return t.slice(0,-1);return t}
function tokens(s){return norm(s).split(/\s+/).filter(x=>x&&!stop.has(x)).map(stem)}
function near(a,b){if(a===b)return true;if(a.length<4||b.length<4||Math.abs(a.length-b.length)>1)return false;if(a.length===b.length){let d=[];for(let i=0;i<a.length;i++)if(a[i]!==b[i])d.push(i);return d.length===1||(d.length===2&&d[1]===d[0]+1&&a[d[0]]===b[d[1]]&&a[d[1]]===b[d[0]])}if(a.length>b.length)[a,b]=[b,a];let i=0,j=0,changed=false;while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++}else{if(changed)return false;changed=true;j++}}return true}
const indexed=articles.map((a,i)=>({a,i,title:new Set(tokens(a.title)),tags:new Set(tokens(a.keywords+" "+catName.get(a.category))),meta:new Set(tokens([a.summary,a.where,a.who,a.when,a.actions.map(x=>x[1]).join(" ")].join(" "))),body:new Set(tokens(a.steps.join(" ")+" "+a.note)),phrase:norm(a.title+" "+a.summary+" "+a.keywords)}));
const contextCategories={overview:["start"],analytics:["money"],sales:["crm","reps","demos"],"sales-team":["reps"],"rep-invitations":["reps"],"sales-crm":["crm"],"sales-pipeline":["crm"],"sales-performance":["crm"],"sales-qa":["crm"],customers:["customers"],profile:["customers","demos"],onboarding:["customers"],demos:["demos"],"cabinet-demo":["demos"],"floor-demo":["demos"],products:["cabinet","floor","demos"],cabinet:["cabinet"],"cabinet-catalog":["cabinet"],floor:["floor"],"floor-catalog":["floor"],payments:["money"],"sales-commissions":["money"],"workspace-home":["workspace","docs"],"communication-accounts":["workspace"],voice:["workspace"],gmail:["workspace"],drive:["workspace","docs"],documents:["docs"],google:["workspace"],links:["support"],settings:["support"],health:["support"],activity:["support"]};
function matchingContext(a,context){return !context||a.actions.some(x=>x[0]===(context==="profile"?"customers":context))||(contextCategories[context]||[]).includes(a.category)}
function find(query="",category="",context=""){
 const q=[...new Set(tokens(query))],phrase=norm(query);
 const pool=indexed.filter(x=>(!category||x.a.category===category)&&matchingContext(x.a,context));
 if(!q.length)return {results:pool.map(x=>x.a),partial:false};
 const scored=pool.map(x=>{
 let score=0,matched=0;
 for(const t of q){
 let v=x.title.has(t)?13:x.tags.has(t)?10:x.meta.has(t)?6:x.body.has(t)?3:0;
 if(!v&&t.length>=4){if([...x.title].some(k=>near(k,t)))v=6;else if([...x.tags].some(k=>near(k,t)))v=4;else if([...x.meta].some(k=>near(k,t)))v=2}
 if(v){matched++;score+=v}
 }
 if(phrase.length>3&&x.phrase.includes(phrase))score+=12;
 if(norm(x.a.title).includes(phrase))score+=9;
 return {...x,score,matched};
 }).filter(x=>x.matched>0).sort((a,b)=>b.matched-a.matched||b.score-a.score||a.i-b.i);
 const full=scored.filter(x=>x.matched===q.length);
 if(full.length)return {results:full.map(x=>x.a),partial:false};
 const best=scored[0]?.matched||0;
 return {results:scored.filter(x=>x.matched===best).map(x=>x.a),partial:best>0};
}
function mount(el,{navigate}){
 const doc=el.ownerDocument, $=s=>el.querySelector(s);
 const input=$("[data-help-search]"), browse=$("[data-help-categories]"), results=$("[data-help-results]"), detail=$("[data-help-detail]"), status=$("[data-help-status]"), contextLabel=$("[data-help-context]"), more=$("[data-help-more]");
 let category="",context="",selected="",limit=12;
 const node=(tag,text,cls)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n};
 const btn=(label,fn,cls="")=>{const b=node("button",label,cls);b.type="button";b.addEventListener("click",fn);return b};
 function action(id,label){const ext=externals[id];if(ext){const a=node("a",label+" ↗","kh-action");a.href=ext.url;a.target="_blank";a.rel="noopener noreferrer";return a}return btn(label+" →",()=>navigate(id),"kh-action")}
 function renderFilters(){
 browse.replaceChildren(...[["","All topics"],...categories].map(([id,label])=>{
 const count=articles.filter(a=>(!id||a.category===id)&&matchingContext(a,context)).length;
 const b=btn(label+" ("+count+")",()=>{category=id;selected="";limit=12;render()},"kh-topic");
 b.setAttribute("aria-pressed",String(category===id));return b;
 }));
 contextLabel.replaceChildren();
 if(context){contextLabel.hidden=false;contextLabel.append(node("span","Help for "+(routes[context]||(context==="profile"?"Customer profile":"this screen"))),btn("Search all topics",()=>{context="";limit=12;selected="";render()},"kh-clear"))}else contextLabel.hidden=true;
 }
 function choose(a,scroll=false){selected=a.id;render();if(scroll&&root.matchMedia?.("(max-width: 850px)").matches){detail.scrollIntoView?.({block:"start",behavior:"smooth"});detail.querySelector("h2")?.focus({preventScroll:true})}}
 function renderDetail(a){
 detail.replaceChildren();
 if(!a){detail.append(node("h2","Find the answer you need"),node("p","Try a different search, clear a filter, or browse all topics. Search for a task, button name, error message or product."));return}
 const head=node("div","","kh-article-head");head.append(node("span",catName.get(a.category),"kh-eyebrow"));
 const title=node("h2",a.title);title.tabIndex=-1;head.append(title,node("p",a.summary,"kh-summary"));detail.append(head);
 const dl=node("dl","","kh-facts");for(const [k,v] of [["What",a.summary],["Who",a.who],["Where",a.where],["When",a.when]]){const div=node("div");div.append(node("dt",k),node("dd",v));dl.append(div)}detail.append(dl);
 const actions=node("div","","kh-actions");actions.append(...a.actions.map(([id,label])=>action(id,label)));detail.append(node("h3","Open the correct screen"),actions);
 detail.append(node("h3","Step-by-step instructions"));const ol=node("ol","","kh-steps");a.steps.forEach(t=>ol.append(node("li",t)));detail.append(ol);
 if(a.note){const note=node("aside","","kh-note");note.append(node("strong","Important"),node("p",a.note));detail.append(note)}
 const related=articles.filter(b=>b.id!==a.id&&b.category===a.category).map(b=>({b,n:b.actions.filter(x=>a.actions.some(y=>y[0]===x[0])).length})).sort((x,y)=>y.n-x.n).slice(0,4);
 if(related.length){const list=node("div","","kh-related");detail.append(node("h3","Related guides"));related.forEach(({b})=>list.append(btn(b.title+" →",()=>{category="";context="";input.value="";limit=Math.max(12,articles.indexOf(b)+1);choose(b,true)},"kh-related-link")));detail.append(list)}
 }
 function render(){
 renderFilters();
 const {results:found,partial}=find(input.value,category,context);
 if(!found.some(a=>a.id===selected))selected=found[0]?.id||"";
 const index=found.findIndex(a=>a.id===selected);if(index>=limit)limit=index+1;
 status.textContent=found.length?(partial?"Closest matches: ":"")+found.length+" "+(found.length===1?"guide":"guides")+(input.value.trim()?" found":""):"No matching guides. Try a different word or clear filters.";
 results.replaceChildren(...found.slice(0,limit).map(a=>{
 const b=btn("",()=>choose(a,true),"kh-result");b.setAttribute("aria-pressed",String(a.id===selected));
 b.append(node("span",catName.get(a.category),"kh-result-category"),node("strong",a.title),node("span",a.summary,"kh-result-summary"));return b
 }));
 more.hidden=found.length<=limit;more.textContent="Show more guides ("+Math.min(12,Math.max(0,found.length-limit))+" more)";
 renderDetail(found.find(a=>a.id===selected));
 }
 input.addEventListener("input",()=>{selected="";limit=12;render()});
 el.querySelector("[data-help-reset]").addEventListener("click",()=>{input.value="";category="";context="";selected="";limit=12;render();input.focus()});
 more.addEventListener("click",()=>{limit+=12;render()});
 el.querySelectorAll("[data-help-example]").forEach(b=>b.addEventListener("click",()=>{input.value=b.dataset.helpExample;category="";context="";selected="";limit=12;render();input.focus()}));
 const api={open(){render()},forScreen(view){context=view==="help"?"":view;category="";input.value="";selected="";limit=12;render()},reset(){context="";category="";input.value="";selected="";limit=12;render()}};
 return api;
}
root.KPMHelpCenter={find,mount};
})(typeof window==="undefined"?globalThis:window);
