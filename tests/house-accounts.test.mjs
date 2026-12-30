import test from "node:test";
import assert from "node:assert/strict";
import {saveCustomer} from "../api/_lib/customerStore.js";
import {editionAccess} from "../api/_lib/kpmPlans.js";
const fake=(existing=null)=>({redis:{},read:async()=>existing,write:async(_db,c)=>c});
test("house account: no subscription, both versions, adjustable limit, protected account type",async()=>{
 const c=await saveCustomer({companyKey:"house-test",companyName:"House Test",accountType:"internal",plan:"Lead Generation",monthlyPrice:900},fake());
 assert.equal(c.accountType,"internal");assert.equal(c.monthlyPrice,0);assert.equal(c.monthlyLimit,250);
 assert.deepEqual(editionAccess("cabinet",c.plan,c.packageVersion),["showroom","lead"]);
 assert.deepEqual(editionAccess("floor",c.plan,c.packageVersion),["showroom","lead"]);
 const updated=await saveCustomer({companyKey:c.companyKey,monthlyLimit:425,monthlyPrice:299},fake(c));
 assert.equal(updated.accountType,"internal");assert.equal(updated.monthlyPrice,0);assert.equal(updated.monthlyLimit,425);
 await assert.rejects(saveCustomer({companyKey:c.companyKey,accountType:"customer"},fake(c)),/billing and commission review/);
 await assert.rejects(saveCustomer({companyKey:"sales-fake",accountType:"internal"},fake()),/reserved sales prefix/);
});
test("normal existing and new customer terms remain intact",async()=>{
 const c=await saveCustomer({companyKey:"regular",companyName:"Real Customer",plan:"Complete Package"},fake());
 assert.equal(c.accountType,"customer");assert.equal(c.monthlyPrice,299);assert.equal(c.monthlyLimit,250);
 await assert.rejects(saveCustomer({companyKey:c.companyKey,accountType:"internal"},fake(c)),/billing and commission review/);
 const legacy={...c,plan:"Professional",packageVersion:"",monthlyPrice:249,monthlyLimit:200};
 const updated=await saveCustomer({companyKey:c.companyKey,companyName:"Same customer"},fake(legacy));
 assert.equal(updated.monthlyPrice,249);assert.equal(updated.monthlyLimit,200);
});
