import test from "node:test";
import assert from "node:assert/strict";
import {issueDemoAccess,resolveDemoAccess} from "../api/_lib/demoAccess.js";
const now=Date.parse("2026-12-31T20:00:00Z");
const record={pin:"123456",createdAt:new Date(now).toISOString(),expiresAt:new Date(now+86400000).toISOString(),status:"active",previewLimit:5};
const values=new Map();
const redis={set:async(k,v,opts)=>{assert(opts.ex>0);values.set(k,v);},get:async k=>values.get(k)};
const issue=(r=record)=>issueDemoAccess(r,{redis,now,signingSecret:"test-secret"});
const resolve=(key,r=record,t=now)=>resolveDemoAccess(key,{redis,now:t,findPin:async()=>r});
test("opaque stable key shares a lifetime limit across both editions and month boundary",async()=>{
 const key=await issue();assert.match(key,/^kpm-demo-[0-9a-f]{48}$/);assert.equal(await issue(),key);
 const result=await resolve(key,record,now+5*3600000);assert.equal(result.monthlyLimit,5);assert.equal(result.demoQuotaMonth,"2026-12");
});
test("unknown, expired, revoked and reissued demo keys fail closed",async()=>{
 const key=await issue();assert.equal(await resolve("kpm-demo-"+"9".repeat(48)),null);assert.equal(await resolve(key,record,now+86400000),null);
 assert.equal(await resolve(key,{...record,status:"inactive"}),null);assert.equal(await resolve(key,{...record,createdAt:"2026-12-31T20:01:00Z"}),null);
 assert.equal(await resolve(key,null),null);
});
test("default is ten previews; invalid allowances are rejected",async()=>{
 const rec={...record,previewLimit:undefined};const key=await issue(rec);assert.equal((await resolve(key,rec)).monthlyLimit,10);
 await assert.rejects(()=>issue({...record,previewLimit:0}));await assert.rejects(()=>issue({...record,previewLimit:101}));
});

test("new demo PINs and issued keys cannot cross products",async()=>{const local={...record,productId:"cabinet"},wrong={...record,productId:"floor"};const key=await issue(local);assert.equal((await resolve(key,local)).monthlyLimit,5);await assert.rejects(()=>issue(wrong));assert.equal(await resolve(key,wrong),null);assert.equal(await resolve(key,{...record,productId:"unexpected"}),null);});
