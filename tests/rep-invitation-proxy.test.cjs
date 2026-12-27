const assert=require("node:assert/strict"),fs=require("fs"),{createHash}=require("crypto");
const src=fs.readFileSync("api/hub-session.js","utf8");
const part=src.slice(src.indexOf("const REP_INVITE_ACTIONS="),src.indexOf("function saleAccessReceipt("));
const sha=x=>createHash("sha256").update(x).digest("hex"),template=Buffer.from("%PDF-test fixture"),signed=Buffer.from("%PDF-signed fixture"),id="12345678-1234-1234-1234-123456789012",documentId="abcdefab-1234-1234-1234-123456789012";
const calls=[],files=[];let lock=false,failMark=false;
const deps={PREFIX:"owner:",SALES_API:"sales",ADMIN_BASE:"https://admin.kpmvisuals.com",sha,randomBytes:require("crypto").randomBytes,mint:()=>({access:{sales:"sales-token"}}),fetch:async(url,opt)=>{
 assert.equal(url,"https://admin.kpmvisuals.com/api/admin/legal-documents");assert.equal(opt.headers.Authorization,"Bearer owner-session");assert.deepEqual(JSON.parse(opt.body),{action:"download",id:"sales"});
 return {ok:true,headers:{get:()=>"application/pdf"},arrayBuffer:async()=>template}
},serviceJson:async(url,token,opt)=>{
 const b=opt.body;calls.push({url,token,b});if(url==="sales"){
  assert.equal(token,"sales-token");
  if(b.action==="repInviteCreate"){assert.equal(b.agreement,template.toString("base64"));assert.equal(b.username,"rep");assert.equal(b.untrusted,undefined);assert.equal(b.representativeName,"Test Rep");assert.equal(b.terms.pay,"Fixture pay");assert.equal(b.reviewProof,"proof");return {ok:true,url:"test"}}
  if(b.action==="repSignedAgreement")return {ok:true,account:{kind:"sales",id,name:"Rep",createdAt:"2026-12-27T00:00:00Z"},file:{filename:"signed.pdf",data:signed.toString("base64"),sha:sha(signed)}};
  if(b.action==="repAgreementArchived"){assert.equal(b.sha,sha(signed));assert.equal(b.documentId,documentId);if(failMark)throw Error("Network error");return {ok:true}}
 }
 assert.equal(url,"https://admin.kpmvisuals.com/api/admin/legal-documents");assert.equal(token,"owner-session");assert.equal(opt.origin,"https://admin.kpmvisuals.com");assert.equal(b.account.id,id);
 if(b.action==="profileList")return {files};
 if(b.action==="profileUpload"){assert.equal(b.data,signed.toString("base64"));const file={id:documentId,sha:sha(signed)};files.push(file);return {file}}
 throw Error("Unexpected request: "+b.action)
}};
const run=new Function(...Object.keys(deps),part+";return salesInviteAction;")(...Object.values(deps));
const db={set:async()=>{if(lock)return null;lock=true;return "OK"},eval:async()=>{lock=false;return 1}};
(async()=>{await run(db,{},"owner-session",{action:"repInviteCreate",username:"rep",representativeName:"Test Rep",terms:{pay:"Fixture pay"},reviewProof:"proof",untrusted:"injected",agreement:"bad"});
 failMark=true;await assert.rejects(run(db,{},"owner-session",{action:"repInviteArchive",id}),/Network error/);assert.equal(files.length,1);assert.equal(lock,false);
 failMark=false;const result=await run(db,{},"owner-session",{action:"repInviteArchive",id});assert.equal(result.documentId,documentId);assert.equal(files.length,1);assert.equal(calls.filter(c=>c.b.action==="profileUpload").length,1);
 assert.match(src,/if\(REP_INVITE_ACTIONS.has\(action\)\)\{[\s\S]*?record.expiresAt<=Date.now\(\)/);
 console.log("Owner proxy tests passed: current Contracts template, restricted forwarding, same representative Documents identity, digest verification, retry without duplicate attachment, owner session gate.");
})().catch(e=>{console.error(e);process.exitCode=1})
