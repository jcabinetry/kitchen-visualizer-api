const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
for(const p of ["kpm-help-content","kpm-help-extra","kpm-help-reference","kpm-help-center"])require("../public/"+p+".js");
const d=KPMHelpContent, {find,findControls}=KPMHelpCenter;
assert.equal(d.articles.filter(a=>a.category==="portal").length,10);
assert.equal(new Set(d.articles.map(a=>a.id)).size,d.articles.length);
for(const a of d.articles.filter(a=>a.category==="portal")){
 assert(a.steps.length>=4&&a.before.length&&a.verify.length&&a.troubles.length&&a.questions.length);
 for(const [id] of a.actions)assert(d.routes[id]||d.externals[id],id);
 for(const r of a.related||[])assert(d.articles.some(a=>a.id===r));
}
for(const [q,id] of Object.entries({
 "how do i test the whole system with a new customer":"portal-lifecycle","how do i enable the customer portal":"portal-enable","how do i link a second visualizer to a customer portal":"portal-link","customer forgot their portal password":"portal-access","where does customer see preview counts":"portal-usage","where do customers copy their iframe":"portal-delivery","where do homeowner leads go":"portal-inquiries","how do customers get hot lead notifications":"portal-notify","how do customers add employees to the customer portal":"portal-team","why isn't portal.kpmvisuals.com working":"portal-domain","how do i add a new sales rep":"invite","what do i do when a demo pin expires":"demo-expiry"
}))assert.equal(find(q).results[0]?.id,id,q);
for(const ctx of ["customers","profile","onboarding"])assert.equal(find("", "portal",ctx).results.length,10,ctx);
assert(findControls("Enable & send invitation").some(a=>a.id==="portal-enable"));assert(findControls("Enable alerts on this device").some(a=>a.id==="portal-notify"));
for(const id of ["lifecycle","approval","identity","access","payment"])assert(d.articles.find(a=>a.id===id).related.some(r=>r.startsWith("portal-")));
assert(d.paths.some(p=>p.ids.includes("portal-lifecycle")&&p.ids.includes("portal-notify")));
const html=fs.readFileSync("public/kpm-admin.html","utf8");assert(html.includes('helpCenter.openGuide("portal-enable")'));assert(html.includes("End-to-end customer test"));
for(const m of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))if(m[1].trim())new vm.Script(m[1]);
console.log("Admin Help: 10 detailed customer portal guides, 12 ranked queries, 3 screen contexts, actual controls, linked existing workflow and syntax passed.");
