import test from "node:test";
import assert from "node:assert/strict";
import {getGenerationQuota} from "../api/_lib/generationQuota.js";
const clock=new Date("2026-12-18T12:00:00Z");
const redisFor=records=>({get:async k=>records[k]??null});
const check=(body,records={},now=clock)=>getGenerationQuota(body,{redis:redisFor(records),now});
test("missing and unregistered keys fail closed",async()=>{
  assert.equal((await check({})).ok,false);
  assert.equal((await check({companyKey:"unregistered",monthlyLimit:9999})).ok,false);
});
test("registered allowance takes precedence over client input",async()=>{
  const records={"customer:test":{companyKey:"test",status:"active",monthlyLimit:12}};
  const q=await check({companyKey:"TEST",monthlyLimit:9999},records);
  assert.equal(q.ok,true);assert.equal(q.limit,12);
  assert.equal(q.usedKey,"visualizer:test:2026-12:used");
  assert.equal(q.pendingKey,"visualizer:test:2026-12:pending");
  assert.equal((await check({companyKey:"test"},records,new Date("2027-01-01T00:00:00Z"))).usedKey,"visualizer:test:2027-01:used");
});
test("legacy customer namespace, stored limit and string serialization remain supported",async()=>{
  const q=await check({companyKey:"old"},{"visualizer:customer:old":JSON.stringify({companyKey:"old",limit:25})});
  assert.equal(q.ok,true);assert.equal(q.limit,25);
});
test("archive, invalid allowance and mismatched records are rejected",async()=>{
  for(const record of [{status:"archived",monthlyLimit:10},{status:"active"},{status:"active",monthlyLimit:-1},{status:"active",monthlyLimit:""},{companyKey:"another",status:"active",monthlyLimit:8}]){
    assert.equal((await check({companyKey:"test"},{"customer:test":record})).ok,false);
  }
  assert.equal((await check({companyKey:"test"},{"customer:test":{status:"active",monthlyLimit:0}})).limit,0);
});
