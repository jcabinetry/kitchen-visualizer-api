// Sales-only demo image allowance is centralized in Sales Portal Redis.
export const REP_DEMO_KEY="kpm-rep-demo";
export async function reserveRepDemo(proof){
 if(typeof proof!=="string"||!(/^[a-f0-9]{64}$/).test(proof))return {allowed:false,used:0,limit:0};
 const r=await fetch("https://sales.kpmvisuals.com/api/sales",{method:"POST",redirect:"error",cache:"no-store",headers:{"Content-Type":"application/json",Authorization:"Bearer "+proof},body:JSON.stringify({action:"repDemoReserve",product:"cabinet"}),signal:AbortSignal.timeout(10000)});
 const j=await r.json().catch(()=>({}));
 if(r.status===401||r.status===403||r.status===429)return {allowed:false,used:Number(j.used)||0,limit:Number(j.limit)||0};
 if(!r.ok||!Number.isSafeInteger(j.used)||!Number.isSafeInteger(j.limit)||j.allowed!==true)throw Error("Sales demo authorization unavailable.");
 return {allowed:true,used:j.used,limit:j.limit,repDemo:true};
}
