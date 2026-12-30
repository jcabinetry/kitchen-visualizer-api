const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const dir=path.join(__dirname,"../public");
const pages=fs.readdirSync(dir).filter(p=>/^(custom-)?lead-visualizer.*\.html$/.test(p));
class Node{
 constructor(tag){this.tagName=tag;this.childNodes=[];this.className="";this.parent=null;this.attrs={};this.classList={add:c=>{this.className+=(this.className?" ":"")+c}}}
 setAttribute(k,v){this.attrs[k]=v}
 appendChild(n){if(n.parent)n.parent.childNodes=n.parent.childNodes.filter(x=>x!==n);this.childNodes.push(n);n.parent=this;return n}
 querySelector(selector){for(const n of this.childNodes){if(selector===".kpm-disclosure"&&n.className.includes("kpm-disclosure")||selector==="#kpm_share_lead_photos"&&n.id==="kpm_share_lead_photos")return n;const found=n.querySelector(selector);if(found)return found}return null}
 closest(tag){return this.tagName===tag?this:this.parent?.closest(tag)}
}
for(const file of pages)test(file+" contact layout keeps fields and consent intact",()=>{
 const src=fs.readFileSync(path.join(dir,file),"utf8");
 assert.match(src,/.kpm-contact-panel .kpm-contact-grid\{display:grid/);
 assert.match(src,/@media\(max-width:620px\).*grid-template-columns:minmax\(0,1fr\)/);
 if(src.includes('const contactPanel=document.createElement("section")')){
  const body=src.slice(src.indexOf('const contactPanel=document.createElement("section")'),src.indexOf('reviewBody.appendChild(contactPanel);')+'reviewBody.appendChild(contactPanel);'.length);
  const cards=Array.from({length:4},()=>new Node("div")),fields=cards.map((c,i)=>c.appendChild(new Node(i===3?"textarea":"input")));
  const notice=new Node("p");notice.className="kpm-disclosure";cards[src.includes('id="kpm-lead-privacy"')?0:3].appendChild(notice);
  const label=cards[3].appendChild(new Node("label")),choice=label.appendChild(new Node("input"));choice.id="kpm_share_lead_photos";choice.checked=false;
  const review=new Node("div");
  vm.runInNewContext(body,{document:{createElement:tag=>new Node(tag)},leadCards:cards,reviewBody:review});
  const panel=review.childNodes[0],grid=panel.childNodes[1];
  assert.equal(panel.childNodes[0],notice);assert.equal(panel.childNodes[2],label);assert.deepEqual(grid.childNodes,cards);
  for(let i=0;i<4;i++){assert.equal(fields[i].parent,cards[i]);assert.equal(cards[i].className.includes("kpm-contact-full"),i>=2);}
  assert.equal(choice.parent,label);assert.equal(choice.checked,false);assert.equal(label.className,"kpm-contact-consent");
  // Old versions without those optional elements still render the four contact fields.
  const oldCards=Array.from({length:4},()=>new Node("div")),legacyReview=new Node("div");
  vm.runInNewContext(body,{document:{createElement:tag=>new Node(tag)},leadCards:oldCards,reviewBody:legacyReview});
  assert.equal(legacyReview.childNodes[0].childNodes.length,1);
 }
 if(src.includes('form.className="kv-floor-lead-capture kpm-contact-panel"')){
  assert.match(src,/<\/textarea><\/div><\/div><label class="kpm-contact-consent"><input type="checkbox" id="kpm_share_lead_photos">/);
  for(const field of ["name","phone","email","zip","notes"])assert.equal((src.match(new RegExp('id="floor_lead_'+field+'"','g'))||[]).length,1);
  assert.match(src,/sharePhotos:!!qs\("#kpm_share_lead_photos"\)\?\.checked/);
 }
 if(src.includes('section class="jcr-card kpm-contact-panel"')) {
  assert.match(src,/<section class="jcr-card kpm-contact-panel".*?<div class="kpm-contact-grid">/s);
  assert.match(src,/<\/div><label class="kpm-contact-consent"><input type="checkbox" id="kpm_share_lead_photos"/);
 }
 if(src.includes('id="kpm_share_lead_photos"'))assert.doesNotMatch(src,/<input[^>]+id="kpm_share_lead_photos"[^>]+checked/);
});
