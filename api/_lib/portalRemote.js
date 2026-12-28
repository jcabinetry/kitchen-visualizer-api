import {createPrivateKey,sign} from "node:crypto";
import {productAction,hash,isCustomerKey} from "./portalProduct.js";
export async function runProduct(ref,action,data={}){
 if(ref.product==="cabinet")return productAction(ref,action,data);
 if(ref.product!=="floor"||!isCustomerKey(ref.key))throw Error("Invalid visualizer account.");
 const body={ref,action,data},now=Math.floor(Date.now()/1000),claims={aud:"floor-portal",iat:now,exp:now+45,body:hash(JSON.stringify(body))};
 const unsigned="kpm-portal1."+Buffer.from(JSON.stringify(claims)).toString("base64url"),key=createPrivateKey({key:Buffer.from(process.env.KPM_HUB_SIGNING_PRIVATE_KEY||"","base64"),format:"der",type:"pkcs8"});
 const token=unsigned+"."+sign(null,Buffer.from(unsigned),key).toString("base64url");
 const r=await fetch("https://floor-coating-visualizer.vercel.app/api/portal-product",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify(body),signal:AbortSignal.timeout(9000)});
 if(!r.ok)throw Error("Floor visualizer account service unavailable or inactive.");return r.json();
}
