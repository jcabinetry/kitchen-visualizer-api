import { isReservedDemoKey } from "../_lib/demoTemplate.js";
import { addPreviewPack } from "../_lib/previewPacks.js";
import { requireAdmin } from "../_lib/adminAuth.js";
import { setCorsHeaders } from "../_lib/cors.js";
import {
  archiveCustomer,
  deleteCustomer,
  getCustomer,
  getCustomerUsage,
  getMonthKey,
  listCustomers,
  saveCustomer
} from "../_lib/customerStore.js";


function isPlainObject(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function deepMerge(base = {}, patch = {}) {
  const merged = { ...base };
  Object.entries(patch || {}).forEach(function([key, value]) {
    if (key === "action") return;
    if (isPlainObject(value) && isPlainObject(merged[key])) {
      merged[key] = deepMerge(merged[key], value);
    } else {
      merged[key] = value;
    }
  });
  return merged;
}
function setNoStore(res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
}

export default async function handler(req, res) {
  // Explicitly support authenticated PATCH preflight from the owner hub.
  const ownerOrigins = ["https://admin.kpmvisuals.com","https://showroom.kpmvisuals.com","https://kitchen-visualizer-api.vercel.app","https://floor-coating-visualizer.vercel.app"];
  if (ownerOrigins.includes(req.headers.origin)) {
    res.setHeader("Access-Control-Allow-Origin", req.headers.origin);
    res.setHeader("Access-Control-Allow-Methods","GET, POST, PATCH, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers","Content-Type, Authorization, X-Admin-Token");
    res.setHeader("Vary","Origin");
    if (req.method==="OPTIONS") return res.status(200).end();
  } else if (setCorsHeaders(req, res, "GET, POST, PATCH, OPTIONS")) return;
  setNoStore(res);
  if (!requireAdmin(req, res)) return;

  try {
    if (req.method === "GET") {
      if (req.query.companyKey !== undefined) {
        const key = req.query.companyKey;
        if(typeof key!=="string"||!/^[a-z0-9_-]{1,80}$/.test(key)) return res.status(400).json({error:"Invalid company key."});
        if(isReservedDemoKey(key))return res.status(404).json({error:"Demo templates are not customer accounts."});
        const customer=await getCustomer(key);
        const monthKey=getMonthKey();
        const usage=customer?await getCustomerUsage(customer.companyKey,monthKey):null;
        return res.status(200).json({customer:customer?{...customer,usage}:null,monthKey});
      }
      const monthKey = req.query.month || getMonthKey();
      const customers = await listCustomers();
      const usage = await Promise.all(
        customers.map(function(customer) {
          return getCustomerUsage(customer.companyKey, monthKey);
        })
      );
      const usageByCompany = Object.fromEntries(
        usage.map(function(item) {
          return [item.companyKey, item];
        })
      );
      const customerRows = customers.map(function(customer) {
        return {
          ...customer,
          usage: usageByCompany[customer.companyKey] || {
            companyKey: customer.companyKey,
            monthKey,
            used: 0
          }
        };
      });

      console.log("Admin customers returned", customerRows.length);

      return res.status(200).json({
        monthKey,
        customers: customerRows,
        debug: {
          customersReturned: customerRows.length
        }
      });
    }

    if (req.method === "POST") {
      const customer = await saveCustomer(req.body || {}, {createOnly: req.body?.createOnly === true});
      return res.status(200).json({ customer });
    }

    if (req.method === "PATCH") {
      const action = req.body?.action;
      const companyKey = req.body?.companyKey;
      if(isReservedDemoKey(String(companyKey||"").trim().toLowerCase()))return res.status(400).json({error:"Demo templates are not customer accounts."});

      if (action === "archive") {
  const customer = await archiveCustomer(companyKey);
  return res.status(200).json({ customer });
}

if (action === "delete") {
  const result = await deleteCustomer(companyKey);
  return res.status(200).json(result);
}

      const existing = await getCustomer(companyKey);
      if (!existing) return res.status(404).json({ error: "Customer not found." });

      if (action === "addPreviewPack") {
        if (!/^[a-z0-9_-]{1,80}$/.test(companyKey || "")) return res.status(400).json({error:"Invalid company key."});
        const result = await addPreviewPack(existing.companyKey,req.body.quantity,req.body.reference);
        return res.status(200).json({...result,usage:await getCustomerUsage(existing.companyKey)});
      }

      const customer = await saveCustomer(deepMerge(existing, req.body || {}));
      return res.status(200).json({ customer });
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (error) {
    return res.status(400).json({ error: error?.message || "Customer request failed." });
  }
}
