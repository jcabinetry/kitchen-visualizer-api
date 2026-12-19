import {createPublicKey,verify} from "node:crypto";
// Public verification key only. Private signing key is stored in the owner hub's production environment.
const KEY=createPublicKey({key:Buffer.from("MCowBQYDK2VwAyEAjHtMuLrfViMqGCidzocxc6xJ6XCWMilnbPRTz+DiQZE=","base64"),format:"der",type:"spki"});
export function isHubAccess(value, now=Math.floor(Date.now()/1000)){
  if(typeof value!=="string"||value.length>2048)return false;
  const parts=value.split(".");
  if(parts.length!==3||parts[0]!=="kpm1"||!parts.slice(1).every(p=>/^[A-Za-z0-9_-]+$/.test(p)))return false;
  try {
    const [prefix,payload,sig]=parts;
    if(!verify(null,Buffer.from(prefix+"."+payload),KEY,Buffer.from(sig,"base64url")))return false;
    const claims=JSON.parse(Buffer.from(payload,"base64url").toString("utf8"));
    return claims.iss==="kpm-owner-hub"&&claims.typ==="workspace"&&claims.aud==="cabinet"&&typeof claims.sid==="string"&&/^[a-f0-9]{32}$/.test(claims.sid)&&Number.isInteger(claims.iat)&&Number.isInteger(claims.exp)&&claims.iat<=now+10&&claims.exp>now&&claims.exp-claims.iat<=300;
  }catch{return false}
}
