(function(root){
"use strict";
const content=root.KPMHelpContent;
if(!content)return;
const {articles,categories,routes,externals}=content;
const catName=new Map(categories);
const articleById=new Map(articles.map(a=>[a.id,a]));
const stop=new Set("a an the i me my we our you your is are was were be been can could should would will do does did to for of from on in at by it its this that and or what when where who why how about please need want with as get have has some someone something make much".split(" "));
function norm(s){return String(s||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g," ").trim()}
function canonical(s){
 return norm(s)
 .replace(/\b(sales\s*persons?|sales\s*people|sales\s*representa?tives?|sales\s*represta?tives?|sales\s*represenatives?|sales\s*reps?|representa?tives?|represta?tives?|represenatives?|salespersons?|salesmen|saleswomen|salesperson|reps?|employees?|callers?)\b/g," rep ")
 .replace(/\b(sales\s*portal)\b/g," rep portal ")
 .replace(/\b(on\s*board(?:ing|ed)?|onboard(?:ing|ed)?|hir(?:e|ing|ed)|recruit(?:ing|ed)?)\b/g," onboard ")
 .replace(/\b(visualisers?|visulizers?|visulaizers?)\b/g," visualizer ")
 .replace(/\b(metallic|metalic|metallics)\b/g," metallic ")
 .replace(/\b(web\s*site)\b/g," website ")
 .replace(/\b(pass\s*word|passwrod|passwork)\b/g," password ")
 .replace(/\b(follow\s*up)\b/g," followup ")
 .replace(/\b(preview\s*packs?)\b/g," preview pack ")
 .replace(/\b(ai\s*requests?|renders?|renderings?)\b/g," preview ")
 .replace(/\b(credits?)\b/g," credit ").replace(/\b(demos|previews|customers|leads|prospects|accounts|licenses|invitations|pins)\b/g,x=>x.slice(0,-1)).replace(/\s+/g," ").trim();
}
function stem(t){if(t.length>5&&t.endsWith("ies"))return t.slice(0,-3)+"y";if(t.length>5&&t.endsWith("ing"))return t.slice(0,-3).replace(/(.)\1$/,"$1");if(t.length>4&&t.endsWith("ed"))return t.slice(0,-2);if(t.length>3&&t.endsWith("s")&&!t.endsWith("ss"))return t.slice(0,-1);return t}
function tokens(s){return canonical(s).split(/\s+/).filter(x=>x&&!stop.has(x)).map(stem)}
function near(a,b){if(a===b)return true;if(a.length<4||b.length<4||Math.abs(a.length-b.length)>1)return false;if(a.length===b.length){let d=[];for(let i=0;i<a.length;i++)if(a[i]!==b[i])d.push(i);return d.length===1||(d.length===2&&d[1]===d[0]+1&&a[d[0]]===b[d[1]]&&a[d[1]]===b[d[0]])}if(a.length>b.length)[a,b]=[b,a];let i=0,j=0,changed=false;while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++}else{if(changed)return false;changed=true;j++}}return true}
const terms=s=>new Set(tokens(s)), signature=s=>tokens(s).join(" ");
const fieldEntries=articles.flatMap(a=>(a.fields||[]).map(([label,meaning])=>({id:a.id,category:a.category,label,meaning,where:a.where,article:a.title,labels:[label,...label.split(/\s+\/\s+/)],terms:terms(label),body:terms(meaning+" "+a.where+" "+a.title)})));
const indexed=articles.map((a,i)=>({a,i,title:terms(a.title),tags:terms(a.keywords+" "+catName.get(a.category)),fields:terms((a.fields||[]).map(x=>x[0]).join(" ")),meta:terms([a.summary,a.where,a.who,a.when,a.actions.map(x=>x[1]).join(" ")].join(" ")),body:terms([a.steps.join(" "),a.note,(a.before||[]).join(" "),(a.verify||[]).join(" "),(a.troubles||[]).flat().join(" "),(a.fields||[]).map(x=>x[1]).join(" ")].join(" ")),questions:(a.questions||[]).map(q=>({raw:norm(q),signature:signature(q),terms:terms(q)})),phrase:canonical(a.title+" "+a.summary+" "+a.keywords)}));
const freq=new Map();
for(const x of indexed)for(const t of new Set([...x.title,...x.tags,...x.fields,...x.meta,...x.body,...x.questions.flatMap(q=>[...q.terms])]))freq.set(t,(freq.get(t)||0)+1);
const weight=t=>1+Math.log((indexed.length+1)/((freq.get(t)||0)+1));
const only=(s,r)=>r.test(s);
// Precision routing for common multiword actions, independent of weak overlaps
// in article bodies. Explicit exact question matches are preferred.
function intent(raw){
 const s=canonical(raw), has=r=>only(s,r);
 const rep=has(/\brep\b/), customer=has(/\b(customer|company|client|subscriber|account)\b/);
 const add=has(/\b(add|create|new|register|set up|setup|onboard|invite|bring on|start|make)\b/);
 const issue=has(/\b(not|not working|can t|cant|cannot|fail|failed|missing|won t|wont|still|error|invalid)\b/);
 if(has(/\b(training|academy|lesson)\b/)&&rep&&has(/\b(progress|complete|completed|passed|status|track|check|view|see)\b/))return "sales-academy-owner";
 if(has(/\b(sales academy|sales training|rep training|training lesson|training course)\b/)&&has(/\b(start|resume|open|find|pass|where|practice|lesson)\b/))return "sales-academy";
 if(has(/\b(first time|brand new|never used|new to|new and|learn|training|train|teach)\b/)&&has(/\b(kpm|entire portal|everything|all of|whole system|admin hub|rep portal|visualizer|catalog)\b/)&&!has(/\b(demo|call|proposal)\b/)){
  if(has(/\b(admin hub|owner admin)\b/))return "start-owner-training";
  if(has(/\b(rep portal|rep)\b/))return "start-rep-training";
  if(has(/\b(catalog)\b/))return "start-catalog-training";
  if(has(/\b(visualizer)\b/)&&!has(/\b(everything|all of|whole system)\b/))return "start-visualizer-training";
  return "start-new-operator";
 }
 if(has(/\b(reset|clear|zero)\b/)&&customer&&has(/\b(used|usage|counter|manually)\b/)&&has(/\b(preview|usage|counter)\b/)&&!has(/\b(when|automatically|renew|credit|pack)\b/))return "product-reset-usage";
 if(has(/\b(pigment)\b/)&&has(/\b(role|primary|secondary|accent|available as)\b/))return "floor-pigment-fields";
 if(rep&&has(/\b(earn|earned|earnings|make|income|commission|revenue)\b/)&&has(/\b(selling|calculator|estimate|estimated|projected|projection|could|would|how much|how many|[0-9]+)\b/)&&!has(/\b(actual|already|paid|payment|change|rate)\b/))return "sales-estimator";
  if(has(/\b(practice|training|internal|private)\b/)&&has(/\b(demo|visualizer)\b/)&&!has(/\b(allowance|limit|budget|quota|increase|more)\b/))return "private-practice-demo";
 if(has(/\b(quote|proposal|estimate)\b/)&&has(/\b(make|create|generate|build|download|prepare|open|write|export)\b/)){
  if(has(/\b(floor|garage|epoxy|coating)\b/))return "floor-proposal-builder";
  if(has(/\b(cabinet|kitchen)\b/))return "cab-proposal-builder";
 }
 if(rep){
  if(has(/\b(iphone|android|ios|app store|phone app)\b/)&&has(/\b(voice|gmail|google)\b/))return "voice-ios";
  if(has(/\b(manual|manually|without signature)\b/)&&has(/\b(add|new|create|onboard)\b/))return "rep-manual";
  if(has(/\b(delete|remove)\b/)&&has(/\b(history|won t|wont|cannot|cant|can t|still|doesn t|doesnt|failed|customers)\b/))return "rep-delete-failure";
  if(has(/\b(password|credential|forgot|reset)\b/)&&!has(/\b(onboard|new|invitation|create)\b/))return "passwords";
  if(has(/\b(transfer|reassign|unassign)\b/)&&customer)return "transfer";
  if(has(/\b(block|unblock|suspend|disable|reactivate)\b/))return "rep-block";
  if(has(/\b(delete|remove|offboard|terminate|fire)\b/))return "offboard";
  if(has(/\b(demo|preview)\b/)&&has(/\b(limit|allowance|budget|more|increase|quota|request)\b/))return "rep-demo-budget";
  if(has(/\b(demo|pin)\b/)&&has(/\b(generate|activate|create|send)\b/))return "demo-rep";
  if(has(/\b(commission|percentage|rate|compensation)\b/)&&has(/\b(change|edit|update|raise|increase|reduce)\b/))return "rep-rate-change";
  if(has(/\b(commission|compensation|pay terms|tier)\b/)&&!has(/\b(onboard|new|invite|add)\b/))return "compensation";
  if(has(/\b(existing|already|previous|created before|old)\b/)&&has(/\b(onboard|invite|agreement|sign|account|add|create)\b/))return "existing-rep";
  if(has(/\b(signed|contract|agreement)\b/)&&has(/\b(find|where|view|open|download)\b/)&&!has(/\b(onboard|completion|completed|pending)\b/))return "documents-rep-vs-customer";
  if(has(/\b(complete|completed|finished|signed|ready)\b/)&&has(/\b(onboard|invitation|agreement)\b/))return "rep-completed";
  if(has(/\b(google|gmail|voice|email|phone)\b/)&&!has(/\b(new|onboard|create|add)\b/))return "communications";
  if(has(/\b(sign|signature|agreement|contract)\b/)&&!has(/\b(new|onboard|create|add)\b/))return "signing";
  if(has(/\b(edit|change|update)\b/))return "rep-edit";
  if(add&&!has(/\b(prospect|lead|contact|payment|customer|commission|catalog|door|floor|cabinet|phone|voice|email|demo|preview|task|template|question)\b/))return "invite";
  if(add&&has(/\b(new rep|rep account|rep onboard|onboard rep|add rep|create rep|create new rep|invite rep)\b/)&&!has(/\b(demo|preview|credit|prospect|lead|customer)\b/))return "invite";
 }
 if(has(/\b(preview|credit|pack)\b/)&&has(/\b(add|extra|additional|more|purchase|buy|bought|top up|rollover|roll over)\b/)&&!has(/\b(demo|rep budget)\b/))return "packs";
 if(has(/\b(paid|purchased|pack|extra)\b/)&&has(/\b(credit|preview|pack)\b/)&&has(/\b(month|monthly|renew|carry|roll)\b/))return "packs";
 if(customer&&has(/\b(monthly|subscription|plan)\b/)&&has(/\b(change|different|increase|decrease|upgrade|downgrade|edit)\b/)&&!has(/\b(pack|extra)\b/))return "customer-plan-edit";
 if(has(/\b(preview|credit|quota|allowance)\b/)&&has(/\b(monthly|reset|usage|renew|remaining|left|limit)\b/)&&!has(/\b(demo|rep)\b/))return "quota";
 if(has(/\b(dkim)\b/)&&has(/\b(txt|record|start|stop|key|propagat|activate|authentication)\b/))return "gmail-dkim";
 if(has(/\b(spf)\b/)&&!has(/\b(dkim)\b/))return "gmail-spf";
 if(has(/\b(spam|junk)\b/)&&has(/\b(mail|gmail|email)\b/))return "mail-delivery";
 if(has(/\b(voice)\b/)&&has(/\b(license|number|starter)\b/)&&issue)return "voice-license-number";
 if(has(/\b(onboard|invitation|invite)\b/)&&has(/\b(expired|expire|revoke|resend|lost|invalid|missing)\b/)&&!has(/\b(demo)\b/))return "rep-invite-expiry";
 if(has(/\b(demo|pin)\b/)&&has(/\b(expired|expire|invalid|renew|extend)\b/))return "demo-expiry";
 if(has(/\b(demo|pin)\b/)&&has(/\b(create|generate|send|give|new|activate|make)\b/)&&!rep)return has(/\b(prospect|lead|pipeline)\b/)&&has(/\b(from|within|on)\b/)?"demo-rep":"demo-owner";
 if(has(/\b(iframe|embed)\b/)&&has(/\b(webador|install|paste|website builder)\b/))return "embed";
 if(has(/\b(iframe|embed|hosted link|visualizer link|customer link)\b/)&&has(/\b(copy|send|share|find|get|give|download)\b/))return "access";
 if(has(/\b(qr)\b/))return "qr";
 if(has(/\b(prospect|lead|contact)\b/)&&add&&!has(/\b(demo|task|followup|sold|customer sale|sales rep)\b/))return "prospect";
 if(customer&&has(/\b(transfer|reassign|unassign)\b/))return "transfer";
 if(customer&&has(/\b(add|create|new|setup|set up)\b/)&&has(/\b(manual|manually)\b/))return "manual-customer";
 if(customer&&has(/\b(add|create|new)\b/)&&has(/\b(paid|sold|purchased)\b/)&&!has(/\b(pack|preview|credit)\b/))return "approval";
 if(has(/\b(log|record|enter|confirm)\b/)&&has(/\b(paid|payment|receipt|invoice|money)\b/)&&!has(/\b(commission|pack|preview)\b/))return "payment";
 if(has(/\b(wrong|incorrect|not showing)\b/)&&has(/\b(epoxy|floor|flake|metallic|undercoat)\b/)&&has(/\b(color|shade|blend|pattern|undercoat|pigment)\b/))return "floor-trouble";
 if(has(/\b(signed|signature)\b/)&&has(/\b(upload|attach|save|archive)\b/))return "signed-docs";
 if(has(/\b(pdf|template|form)\b/)&&has(/\b(change|replace|restore|update|revise)\b/)&&has(/\b(legal|contract|agreement|template)\b/))return "template-upload";
 if(has(/\b(money|revenue|profit|income|earnings|made)\b/)&&has(/\b(how much|actual|actually|total|see|find|show|check)\b/)&&!rep&&!has(/\b(payment|invoice|commission|stripe)\b/))return "analytics";
 if(customer&&has(/\b(approve|approval|activate)\b/)&&!has(/\b(demo)\b/))return issue?"approval-retry":"approval";
 if(customer&&has(/\b(add|create|new)\b/)&&!has(/\b(catalog|color|door|floor|cabinet|logo|preview|credit|payment|document|invoice|plan|second|product|rep)\b/))return "lifecycle";
 return "";
}
const contextCategories={overview:["start"],analytics:["money"],sales:["crm","reps","demos"],"sales-team":["reps"],"rep-invitations":["reps"],"sales-crm":["crm"],"sales-pipeline":["crm"],"sales-performance":["crm"],"sales-qa":["crm"],customers:["customers","portal"],profile:["customers","demos","portal"],onboarding:["customers","portal"],demos:["demos"],"cabinet-demo":["demos"],"floor-demo":["demos"],products:["cabinet","floor","demos"],cabinet:["cabinet"],"cabinet-catalog":["cabinet"],floor:["floor"],"floor-catalog":["floor"],payments:["money"],"sales-commissions":["money"],"workspace-home":["workspace","docs"],"communication-accounts":["workspace"],voice:["workspace"],gmail:["workspace"],drive:["workspace","docs"],documents:["docs"],google:["workspace"],links:["support"],settings:["support"],health:["support"],activity:["support"]};
function matchingContext(a,context){return !context||a.actions.some(x=>x[0]===(context==="profile"?"customers":context))||(contextCategories[context]||[]).includes(a.category)}
function findControls(query="",category="",context=""){
 const q=[...new Set(tokens(query))],sig=signature(query),phrase=canonical(query);
 const entries=fieldEntries.filter(f=>(!category||f.category===category)&&matchingContext(articleById.get(f.id),context));
 if(!q.length)return entries.slice().sort((a,b)=>a.label.localeCompare(b.label));
 return entries.map(f=>{
  const fs=[...f.terms],labelExact=f.labels.some(l=>signature(l)===sig);
  const overlap=q.filter(t=>f.terms.has(t)).length;
  const exactPhrase=f.labels.some(l=>{const v=canonical(l);return v.length>=5&&(" "+phrase+" ").includes(" "+v+" ")});
  const bodyOverlap=q.filter(t=>f.body.has(t)).length;
  const score=(labelExact?1000:exactPhrase?450:0)+100*overlap/Math.max(1,fs.length)+70*overlap/q.length+7*bodyOverlap;
  return {f,score,labelExact,exactPhrase,overlap};
 }).filter(x=>x.labelExact||x.exactPhrase||(x.overlap>=2&&x.overlap>=Math.min(q.length,x.f.terms.size)*.65)||(q.length===1&&x.overlap===1))
 .sort((a,b)=>b.score-a.score||a.f.label.localeCompare(b.f.label)).slice(0,45).map(x=>x.f);
}
function find(query="",category="",context=""){
 const q=[...new Set(tokens(query))],raw=norm(query),sig=signature(query),phrase=canonical(query);
 const pool=indexed.filter(x=>(!category||x.a.category===category)&&matchingContext(x.a,context));
 if(!q.length)return {results:pool.map(x=>x.a),partial:false,best:false};
 const total=q.reduce((n,t)=>n+weight(t),0), target=intent(query);
 const fieldMatches=findControls(query,category,context), directFieldIds=new Set(fieldMatches.filter(f=>f.labels.some(l=>signature(l)===sig)).map(f=>f.id));
 const scored=pool.map(x=>{
  let score=0,covered=0,strong=0,matched=0,matchedExact=0;
  const qTerms=new Set(x.questions.flatMap(o=>[...o.terms]));
  for(const t of q){
   const w=weight(t);
   let v=x.title.has(t)?9:qTerms.has(t)?8:x.fields.has(t)?7:x.tags.has(t)?6:x.meta.has(t)?3:x.body.has(t)?1.2:0;
   if(v){matchedExact++;if(v>=6)strong+=w;}
   if(!v&&t.length>=4){if([...x.title,...qTerms,...x.fields].some(k=>near(k,t)))v=3;else if([...x.tags].some(k=>near(k,t)))v=1.6;}
   if(v){matched++;covered+=w;score+=v*w;}
  }
  let bestQuestion=0, exact=0;
  for(const question of x.questions){
   if(question.raw===raw)exact=Math.max(exact,1200);
   else if(question.signature===sig)exact=Math.max(exact,950);
   const ow=q.filter(t=>question.terms.has(t)).reduce((n,t)=>n+weight(t),0);
   const qw=[...question.terms].reduce((n,t)=>n+weight(t),0);
   const similarity=ow?2*ow/(total+qw):0;
   if(ow&&similarity>.2)bestQuestion=Math.max(bestQuestion,similarity*similarity*100);
  }
  if(norm(x.a.title)===raw)exact=Math.max(exact,1100);
  const routed=x.a.id===target?650:0;
  const fieldExact=directFieldIds.has(x.a.id);
  const confidence=covered/total;
  const titlePhrase=phrase.length>3&&canonical(x.a.title).includes(phrase)?24:0;
  const ranking=(exact?exact*10:routed?6000:fieldExact?1300:0)+bestQuestion+score/(Math.sqrt(total)||1)+confidence*20+titlePhrase;
  return {...x,ranking,confidence,strong,matched,matchedExact,exact,routed,bestQuestion,fieldExact};
 }).filter(x=>{
  if(x.exact||x.routed||x.fieldExact)return true;
  if(!x.matched)return false;
  return x.confidence>=.55&&(x.strong>0||x.matchedExact>=2)||x.bestQuestion>=25;
 }).sort((a,b)=>b.ranking-a.ranking||a.i-b.i);
 if(!scored.length)return {results:[],partial:false,best:false};
 const best=scored[0], confident=!!(best.exact||best.routed||best.fieldExact||best.bestQuestion>=55||(best.confidence>=.85&&best.strong>0));
 // Retain close results and the focused article's curated related guides. Broad body-only
 // matches must not outrank a precise task or crowd out the correct answer.
 const precise=!!(best.exact||best.routed);
 const filtered=scored.filter((x,i)=>i===0||x.exact||x.fieldExact||(x.routed&&!best.exact)||
 (precise?(x.a.category===best.a.category||best.a.related?.includes(x.a.id))&&x.bestQuestion>=35:
 x.ranking>=best.ranking*.57&&x.confidence>=.6)).slice(0,60);
 if((best.exact||best.routed)&&filtered.length<8){
  const linked=[...(best.a.related||[]),...articles.filter(a=>a.category===best.a.category&&a.actions.some(([id])=>best.a.actions.some(t=>t[0]===id))).map(a=>a.id)];
  for(const id of linked){if(filtered.length>=8)break;const x=pool.find(z=>z.a.id===id);if(x&&!filtered.some(z=>z.a.id===id))filtered.push(x);}
 }
 return {results:filtered.map(x=>x.a),partial:!confident,best:confident};
}
function mount(el,{navigate}){
 const doc=el.ownerDocument, $=s=>el.querySelector(s);
 const input=$("[data-help-search]"), browse=$("[data-help-categories]"), results=$("[data-help-results]"), detail=$("[data-help-detail]"), status=$("[data-help-status]"), contextLabel=$("[data-help-context]"), more=$("[data-help-more]");
 let category="",context="",selected="",limit=12,controlLimit=12,controlBrowse=null;
 const pathways=$("[data-help-paths]"),controlPanel=$("[data-help-control-panel]");
 const node=(tag,text,cls)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n};
 const btn=(label,fn,cls="")=>{const b=node("button",label,cls);b.type="button";b.addEventListener("click",fn);return b};
 function action(id,label){const ext=externals[id];if(ext){const a=node("a",label+" ↗","kh-action");a.href=ext.url;a.target="_blank";a.rel="noopener noreferrer";return a}return btn(label+" →",()=>navigate(id),"kh-action")}
 function renderFilters(){
 browse.replaceChildren(...[["","All topics"],...categories].map(([id,label])=>{
 const count=articles.filter(a=>(!id||a.category===id)&&matchingContext(a,context)).length;
 const b=btn(label+" ("+count+")",()=>{category=id;selected="";limit=12;controlLimit=12;controlBrowse=null;render()},"kh-topic");
 b.setAttribute("aria-pressed",String(category===id));return b;
 }));
 contextLabel.replaceChildren();
 if(context){contextLabel.hidden=false;contextLabel.append(node("span","Help for "+(routes[context]||(context==="profile"?"Customer profile":"this screen"))),btn("Search all topics",()=>{context="";limit=12;selected="";render()},"kh-clear"))}else contextLabel.hidden=true;
 }
 function choose(a,scroll=false){selected=a.id;render();if(scroll&&root.matchMedia?.("(max-width: 850px)").matches){detail.scrollIntoView?.({block:"start",behavior:"smooth"});detail.querySelector("h2")?.focus({preventScroll:true})}}
 function openGuide(id,scroll=true){
 const a=articleById.get(id);if(!a)return;input.value="";category=a.category;context="";selected=id;limit=12;controlBrowse=null;render();
 if(scroll){detail.scrollIntoView?.({block:"start",behavior:"smooth"});detail.querySelector("h2")?.focus({preventScroll:true});}
 }
 function renderPaths(){
 if(!pathways)return;
 pathways.hidden=!!(input.value.trim()||category||context);
 if(pathways.hidden)return;
 const heading=node("h2","New to KPM? Choose your learning path"),grid=node("div","","kh-path-grid");
 for(const path of content.paths||[]){
 const box=node("div","","kh-path");box.append(node("h3",path.title),node("p",path.description),btn("Start here →",()=>openGuide(path.ids[0]),"kh-action"));
 const d=node("details");d.append(node("summary","Training checklist ("+path.ids.length+" guides)"));
 const list=node("div","","kh-path-list");for(const id of path.ids){const a=articleById.get(id);if(a)list.append(btn(a.title+" →",()=>openGuide(id),"kh-related-link"));}d.append(list);box.append(d);grid.append(box);
 }
 pathways.replaceChildren(heading,grid);
 }
 function renderControls(){
 if(!controlPanel)return;
 const matches=findControls(input.value,category,context),query=!!input.value.trim();
 const direct=query&&matches.some(f=>f.labels.some(l=>signature(l)===signature(input.value)));
 const show=controlBrowse===null?direct:controlBrowse;
 const head=node("div","","kh-control-heading");head.append(node("div",query?(matches.length?matches.length+" matching controls found":"No matching button or field labels"):"Button & setting reference ("+matches.length+")","kh-control-title"),btn(show?"Hide reference":"Browse reference",()=>{controlBrowse=!show;controlLimit=12;renderControls()},"kh-clear"));
 controlPanel.replaceChildren(head);
 if(!show)return;
 if(!matches.length){controlPanel.append(node("p","No exact control name was found. Try a distinctive part of the button or setting label."));return;}
 const list=node("div","","kh-control-list");
 for(const f of matches.slice(0,controlLimit)){
 const item=node("div","","kh-control-item");item.append(node("strong",f.label),node("p",f.meaning),node("small",f.where,"kh-muted"),btn("Open step-by-step guide →",()=>openGuide(f.id),"kh-related-link"));list.append(item);}
 controlPanel.append(list);
 if(matches.length>controlLimit)controlPanel.append(btn("Show more controls ("+(matches.length-controlLimit)+" remaining)",()=>{controlLimit+=20;renderControls()},"kh-more"));
 }
 function renderDetail(a){
 detail.replaceChildren();
 if(!a){detail.append(node("h2","Find the answer you need"),node("p","No reliable match was found. Try the exact button name, error, or task; specify whether it involves a rep, prospect, paying customer, demo or product. Clear a topic filter to search everything."),btn("Return to training paths",()=>{category="";context="";selected="";input.value="";limit=12;controlBrowse=null;render()},"kh-action"),btn("Browse all buttons and settings",()=>{category="";context="";selected="";input.value="";limit=12;controlBrowse=true;render();controlPanel?.scrollIntoView?.({block:"start",behavior:"smooth"})},"kh-action"));return}
 const head=node("div","","kh-article-head");head.append(node("span",catName.get(a.category),"kh-eyebrow"));
 const title=node("h2",a.title);title.tabIndex=-1;head.append(title,node("p",a.summary,"kh-summary"));detail.append(head);
 const dl=node("dl","","kh-facts");for(const [k,v] of [["What",a.summary],["Who",a.who],["Where",a.where],["When",a.when]]){const div=node("div");div.append(node("dt",k),node("dd",v));dl.append(div)}detail.append(dl);
 const actions=node("div","","kh-actions");actions.append(...a.actions.map(([id,label])=>action(id,label)));detail.append(node("h3","Open the correct screen"),actions);
 if(a.before?.length){const ul=node("ul","","kh-checklist");a.before.forEach(t=>ul.append(node("li",t)));detail.append(node("h3","Before you start"),ul);}
 if(a.fields?.length){const refs=node("dl","","kh-field-list");for(const [label,meaning] of a.fields){const r=node("div");r.append(node("dt",label),node("dd",meaning));refs.append(r);}detail.append(node("h3","Buttons & fields — what they do"),refs);}
 detail.append(node("h3","Step-by-step instructions"));const ol=node("ol","","kh-steps");a.steps.forEach(t=>ol.append(node("li",t)));detail.append(ol);
 if(a.verify?.length){const ul=node("ul","","kh-checklist kh-verification");a.verify.forEach(t=>ul.append(node("li",t)));detail.append(node("h3","How to know it worked"),ul);}
 if(a.troubles?.length){const box=node("div","","kh-troubles");for(const [q,answer] of a.troubles){const d=node("details");d.open=true;d.append(node("summary",q),node("p",answer));box.append(d);}detail.append(node("h3","If something goes wrong"),box);}
 if(a.note){const note=node("aside","","kh-note");note.append(node("strong","Important"),node("p",a.note));detail.append(note)}
 const related=articles.filter(b=>b.id!==a.id&&(b.category===a.category||a.related?.includes(b.id))).map(b=>({b,n:(a.related?.includes(b.id)?100-a.related.indexOf(b.id):0)+b.actions.filter(x=>a.actions.some(y=>y[0]===x[0])).length})).sort((x,y)=>y.n-x.n).slice(0,8);
 if(related.length){const list=node("div","","kh-related");detail.append(node("h3","Related guides"));related.forEach(({b})=>list.append(btn(b.title+" →",()=>{category="";context="";input.value="";limit=Math.max(12,articles.indexOf(b)+1);choose(b,true)},"kh-related-link")));detail.append(list)}
 }
 function render(){
 renderFilters();renderPaths();renderControls();
 const {results:found,partial,best}=find(input.value,category,context);
 if(!found.some(a=>a.id===selected))selected=found[0]?.id||"";
 const index=found.findIndex(a=>a.id===selected);if(index>=limit)limit=index+1;
 status.textContent=found.length?(partial?"Possible matches — check the guide: ":best?"Best answer and related guides: ":"")+found.length+" "+(found.length===1?"guide":"guides")+(input.value.trim()?" found":""):"No matching guides. Try a different word or clear filters.";
 results.replaceChildren(...found.slice(0,limit).map((a,i)=>{
 const b=btn("",()=>choose(a,true),"kh-result");b.setAttribute("aria-pressed",String(a.id===selected));
 b.append(node("span",(i===0&&best&&input.value.trim()?"Best match · ":"")+catName.get(a.category),"kh-result-category"),node("strong",a.title),node("span",a.summary,"kh-result-summary"));return b
 }));
 more.hidden=found.length<=limit;more.textContent="Show more guides ("+Math.min(12,Math.max(0,found.length-limit))+" more)";
 renderDetail(found.find(a=>a.id===selected));
 }
 input.addEventListener("input",()=>{if(input.value.trim()&&context){context="";category="";}selected="";limit=12;controlLimit=12;controlBrowse=null;render()});
 el.querySelector("[data-help-reset]").addEventListener("click",()=>{input.value="";category="";context="";selected="";limit=12;controlLimit=12;controlBrowse=null;render();input.focus()});
 more.addEventListener("click",()=>{limit+=12;render()});
 el.querySelectorAll("[data-help-example]").forEach(b=>b.addEventListener("click",()=>{input.value=b.dataset.helpExample;category="";context="";selected="";limit=12;controlBrowse=null;controlLimit=12;render();input.focus()}));
 const api={open(){render()},openGuide(id){openGuide(id,false)},forScreen(view){context=view==="help"?"":view;category="";input.value="";selected="";limit=12;controlLimit=12;controlBrowse=null;render()},reset(){context="";category="";input.value="";selected="";limit=12;controlLimit=12;controlBrowse=null;render()}};
 return api;
}
root.KPMHelpCenter={find,findControls,mount};
})(typeof window==="undefined"?globalThis:window);
