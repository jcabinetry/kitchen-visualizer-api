import test from "node:test";
import assert from "node:assert/strict";
import {STANDARD_PLANS,PACKAGE_VERSION,editionAccess,standardSaleTerms,onboardingTerms,restrictedEdition} from "../api/_lib/kpmPlans.js";
for(const product of ["cabinet","floor"]){
 test(product+" current package terms and edition access",()=>{
  for(const [name,price,limit,edition] of [["Showroom & Sales",149,50,"showroom"],["Lead Generation",199,100,"lead"],["Complete Package",299,250,"both"]]){
   const terms=standardSaleTerms(product,name);
   assert.deepEqual(terms,{plan:name,monthly:price,setup:product==="cabinet"?225:299,limit,edition,packageVersion:PACKAGE_VERSION});
   assert.deepEqual(editionAccess(product,name,PACKAGE_VERSION),edition==="both"?["showroom","lead"]:[edition]);
   for(const candidate of ["showroom","lead"])assert.equal(restrictedEdition(terms,candidate),edition!=="both"&&edition!==candidate);
  }
 });
}
test("legacy terms preserve price, allowance, edition and access",()=>{
 const old={fields:{plan:"Professional",monthly:249,setup:125,limit:200,edition:"both"}};
 assert.deepEqual(onboardingTerms("cabinet","Professional",old),{...old.fields,packageVersion:""});
 assert.deepEqual(editionAccess("cabinet","Starter",""),["showroom","lead"]);
 assert.deepEqual(editionAccess("floor","Complete Package",""),["showroom","lead"]);
 assert.deepEqual(editionAccess("floor","Trial",""),[]);
 assert.equal(restrictedEdition({plan:"Starter"},"showroom"),false);
 assert.equal(standardSaleTerms("cabinet","Professional"),null);
});
test("changed legacy order adopts selected current terms",()=>{
 assert.deepEqual(onboardingTerms("cabinet","Lead Generation",{fields:{plan:"Professional",monthly:249}}),standardSaleTerms("cabinet","Lead Generation"));
});

