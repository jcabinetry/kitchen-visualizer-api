// KPM new-sale package catalog. Existing records keep their agreed terms unless changed explicitly.
export const PACKAGE_VERSION="kpm-standard-v1";
export const STANDARD_PLANS=Object.freeze([
 Object.freeze({key:"showroom",name:"Showroom & Sales",price:149,limit:50,edition:"showroom"}),
 Object.freeze({key:"lead",name:"Lead Generation",price:199,limit:100,edition:"lead"}),
 Object.freeze({key:"complete",name:"Complete Package",price:299,limit:250,edition:"both"})
]);
export const setupFee=product=>product==="cabinet"?225:product==="floor"?299:null;
export function standardPlan(value){
 const name=String(value||"").trim().toLowerCase().replace(/\s+/g," ");
 return STANDARD_PLANS.find(p=>name===p.key||name===p.name.toLowerCase()||(p.key==="showroom"&&name==="showroom and sales"))||null;
}
export function editionAccess(product,plan,version){
 const p=standardPlan(plan);
 if(p&&version===PACKAGE_VERSION)return p.edition==="both"?["showroom","lead"]:[p.edition];
 if(product==="floor"){const v=String(plan||"").trim().toLowerCase();if(v==="showroom & sales"||v==="showroom and sales")return ["showroom"];if(v==="lead generation")return ["lead"];if(v==="complete package"||v==="complete")return ["showroom","lead"];return [];}
 // Legacy Cabinet plans retain their previously delivered portal entitlements.
 return product==="cabinet"?["showroom","lead"]:[];
}
export function standardSaleTerms(product,plan){
 const p=standardPlan(plan),setup=setupFee(product);
 return p&&setup!==null?{plan:p.name,monthly:p.price,setup,limit:p.limit,edition:p.edition,packageVersion:PACKAGE_VERSION}:null;
}
// Old signed/draft orders can finish on stored terms; do not quietly reprice them.
export function onboardingTerms(product,plan,old){
 const existing=old?.fields;
 if(existing&&existing.packageVersion!==PACKAGE_VERSION&&String(existing.plan)===String(plan))return {plan:existing.plan,monthly:existing.monthly,setup:existing.setup,limit:existing.limit,edition:existing.edition||"both",packageVersion:existing.packageVersion||""};
 return standardSaleTerms(product,plan);
}
export function restrictedEdition(customer,edition){
 return customer?.packageVersion===PACKAGE_VERSION&&!editionAccess("",customer.plan,customer.packageVersion).includes(edition);
}

