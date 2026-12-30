const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const root=path.join(__dirname,"../public");
const ctx={URL};vm.runInNewContext(fs.readFileSync(path.join(root,"kpm-design-packet.js"),"utf8"),ctx);
const {formatPhone,companyContact,render}=ctx.KpmDesignPacket;
test("format phone and keep actual website distinct from estimate",()=>{
 assert.equal(formatPhone("9706520240"),"(970) 652-0240");
 assert.equal(formatPhone("+1 970.652.0240 ext 9"),"+1 (970) 652-0240 ext. 9");
 assert.equal(formatPhone("+44 20 7946 0958"),"+44 20 7946 0958");
 assert.equal(formatPhone(""),"");
 assert.equal(companyContact({websiteUrl:"https://example.com",estimateUrl:"https://example.com/estimate"}).website,"https://example.com");
 assert.equal(companyContact({estimateUrl:"https://example.com/estimate"}).website,"");
 assert.equal(companyContact({branding:{customerPageUrl:"example.com"}}).website,"https://example.com");
 assert.equal(companyContact({websiteUrl:"javascript:alert(1)"}).website,"");
});
class Doc{
 constructor(){this.internal={pageSize:{getWidth:()=>612,getHeight:()=>792}};this.page=1;this.entries=[];this.boxes=[];this.size=10;this.links=[];}
 setFont(){}setFontSize(s){this.size=s}setTextColor(){}setFillColor(){}setDrawColor(){}line(){}
 rect(x,y,w,h){assert.ok(y>=0&&y+h<=792)}roundedRect(x,y,w,h){assert.ok(y>=0&&y+h<=792);this.boxes.push({x,y,w,h,page:this.page})}
 getImageProperties(){return{width:800,height:600,fileType:"JPEG"}}addImage(src,type,x,y,w,h){assert.ok(y>=0&&y+h<=792&&x+w<=612)}
 getTextWidth(v){return String(v).length*this.size*.53}
 splitTextToSize(v,w){const max=Math.max(1,Math.floor(w/(this.size*.53))),s=String(v),out=[];for(const line of s.split("\n")){let current="";for(let word of line.split(" ")){while(word.length>max){if(current){out.push(current);current=""}out.push(word.slice(0,max));word=word.slice(max)}if(current&&current.length+1+word.length>max){out.push(current);current=word}else current+=(current?" ":"")+word}out.push(current)}return out}
 text(v,x,y,opts){const width=this.getTextWidth(v),left=opts?.align==="right"?x-width:x;assert.ok(y>=this.size&&y<=752,"text y "+y);assert.ok(left>=39&&left+width<=573,"text x "+v);this.entries.push({v,x,y,size:this.size,page:this.page});}
 link(x,y,w,h,opts){this.links.push({x,y,w,h,page:this.page,url:opts.url})}
 addPage(){this.page++}
}
const sample={company:{companyName:"Johnson Cabinetry & Refacing",phone:"9706520240",email:"contact@example.com",websiteUrl:"https://www.example.com",estimateUrl:"https://www.example.com/free-kitchen-estimate"},logo:"logo",clientRows:[[[ "Name","Sample Customer"],["Phone","3035550123"]],[["Email","sample@example.net"]],[["Notes","Review cabinet style and finish."]]],design:[["Upper Cabinet Color","White"],["Base Cabinet Color","Navy"],["Door Style","Shaker"],["Hardware","Matte Black"],["Countertops","Butcher Block"],["Backsplash","White Subway Tile"],["Flooring","Keep Existing"]],before:"before",after:"after"};
test("ordinary design packet fits letter page and bottom lines never intersect",()=>{
 const doc=new Doc();render(doc,sample);
 assert.equal(doc.page,1);
 assert.ok(doc.entries.some(e=>e.v==="Website: https://www.example.com"));
 assert.ok(doc.entries.some(e=>e.v.includes("(970) 652-0240")));
 assert.ok(doc.entries.some(e=>e.v.includes("(303) 555-0123")));
 assert.ok(doc.entries.some(e=>e.v.startsWith("Request an estimate:")));
 assert.deepEqual(doc.links.map(l=>l.url),["https://www.example.com","https://www.example.com/free-kitchen-estimate"]);
 const cta=doc.boxes.at(-1),rows=doc.entries.filter(e=>e.page===cta.page&&e.x>=cta.x+15&&e.y>cta.y&&e.y<=cta.y+cta.h);
 for(let i=1;i<rows.length;i++)assert.ok(rows[i].y-rows[i].size>=rows[i-1].y-1,"overlapping CTA line");
 assert.ok(rows.at(-1).y<=cta.y+cta.h-8);
});
test("long names, URLs, project notes and selections wrap and paginate",()=>{
 const doc=new Doc();const long="This is a long project note requiring several lines. ".repeat(120);
 render(doc,{...sample,company:{...sample.company,companyName:"An especially long cabinet and home remodeling company with multiple services",websiteUrl:"https://example.com/"+("long-path-".repeat(90)),estimateUrl:"https://example.com/"+("estimate-".repeat(100))},clientRows:[...sample.clientRows,[["Project notes",long]]],design:sample.design.map(([k,v])=>[k,v+" ".concat("Long material finish name ".repeat(8))])});
 assert.ok(doc.page>1);assert.ok(doc.entries.some(e=>e.v==="Before"));assert.ok(doc.entries.some(e=>e.v==="After"));
});
test("all jsPDF packet pages use the shared renderer and preserve before/after inputs",()=>{
 for(const name of fs.readdirSync(root).filter(n=>n.endsWith(".html"))){
  const s=fs.readFileSync(path.join(root,name),"utf8");if(!s.includes('const doc = new jsPDF("p", "pt", "letter");')||!s.includes("async function downloadDesignPacket("))continue;
  assert.match(s,/src="\/kpm-design-packet.js\?v=1"/,name);
  assert.match(s,/KpmDesignPacket\.render\(doc,\{company:KV_COMPANY/,name);
  assert.doesNotMatch(s,/doc\.text\("Website: " \+.*estimateUrl/,name);
 }
});
