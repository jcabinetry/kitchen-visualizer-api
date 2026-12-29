import { isReservedDemoKey } from "./_lib/demoTemplate.js";
import { requireAdmin } from "./_lib/adminAuth.js";
import { getCustomer, saveCustomer, cleanCompanyKey } from "./_lib/customerStore.js";

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Admin-Token");
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  if (!requireAdmin(req, res)) return;
  try {
    const { name, id, limit, plan, email } = req.body || {};
    const companyKey = cleanCompanyKey(id);
    if (!name || !companyKey) return res.status(400).json({ error: "Missing customer name or ID" });
    if(isReservedDemoKey(companyKey))return res.status(400).json({error:"Demo templates are not customer accounts."});
    const existing = await getCustomer(companyKey);
    if (existing) return res.status(200).json({ success: true, skipped: true, customer: existing });
    const customer = await saveCustomer({ companyKey, companyName: name, monthlyLimit: Number(limit || 50), plan: plan || "Trial", email: email || "", status: "active" });
    return res.status(200).json({ success: true, customer });
  } catch (error) {
    return res.status(500).json({ error: error?.message || "Could not register customer" });
  }
}
