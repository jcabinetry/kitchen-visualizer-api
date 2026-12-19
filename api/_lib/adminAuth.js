import { timingSafeEqual } from "node:crypto";
import { isHubAccess } from "./hubAccess.js";
export function legacyTokenMatches(provided, expected=process.env.ADMIN_API_TOKEN || process.env.ADMIN_TOKEN){
  if(typeof provided!=="string"||typeof expected!=="string"||!expected)return false;
  const a=Buffer.from(provided),b=Buffer.from(expected);
  return a.length===b.length&&timingSafeEqual(a,b);
}
export function adminToken(req){const header=req.headers.authorization;const bearer=typeof header==="string"&&header.startsWith("Bearer ")?header.slice(7).trim():"";return bearer||req.headers["x-admin-token"]||""}
export function requireAdmin(req,res) {
  const provided=adminToken(req);
  if(legacyTokenMatches(provided)||isHubAccess(provided)) return true;
  if(!process.env.ADMIN_API_TOKEN&&!process.env.ADMIN_TOKEN){res.status(500).json({error:"Admin API token is not configured."});return false}
  res.status(401).json({error:"Unauthorized"});return false;
}
