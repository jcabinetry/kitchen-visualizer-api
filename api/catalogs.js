import { DEMO_CATALOG_ID, getDemoCatalog } from "./_lib/kpmDemoCatalog.js";
import { requireAdmin as sharedAdmin } from "./_lib/adminAuth.js";
import { setCorsHeaders } from "./_lib/cors.js";
import { archiveCatalog, getCatalog, listCatalogs, listCatalogVersions, saveCatalog } from "./_lib/catalogStore.js";
import { enqueueMissingCatalogAiReferenceJobs, getCatalogAiReferenceStatus } from "./_lib/catalogAiReferenceQueue.js";

export const config = {
  api: {
    bodyParser: {
      sizeLimit: "50mb"
    }
  }
};

function setNoStore(res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
}

function requireAdmin(req,res){return sharedAdmin(req,res)}

async function attachAiReferenceStatus(catalog) {
  if (!catalog) return catalog;
  const aiReferenceStatus = await getCatalogAiReferenceStatus(catalog).catch(function(error) {
    return { error: error?.message || "AI reference status unavailable." };
  });
  return { ...catalog, aiReferenceStatus };
}

export default async function handler(req, res) {
  if (setCorsHeaders(req, res, "GET, POST, PATCH, DELETE, OPTIONS")) return;
  setNoStore(res);

  try {
    if (req.method === "GET") {
      const catalogId = req.query.catalogId || req.query.id;
      if (catalogId) {
        // Read-only, original sample material library. Kept separate from editable customer catalogs.
        if (catalogId === DEMO_CATALOG_ID) return res.status(200).json(getDemoCatalog());
        const catalog = await getCatalog(catalogId);
        if (!catalog || catalog.status === "archived") return res.status(404).json({ error: "Catalog not found." });

        const includeVersions = String(req.query.versions || "") === "1";
        if (!includeVersions) return res.status(200).json(await attachAiReferenceStatus(catalog));

        const versions = await listCatalogVersions(catalog.catalogId, 20);
        return res.status(200).json({ ...(await attachAiReferenceStatus(catalog)), versions });
      }

      const catalogs = (await listCatalogs()).filter(function(catalog) {
        return catalog && catalog.status !== "archived";
      });
      return res.status(200).json({ catalogs: await Promise.all(catalogs.map(attachAiReferenceStatus)) });
    }

    if (!requireAdmin(req, res)) return;

    if (req.method === "POST" || req.method === "PATCH") {
      const catalog = await saveCatalog(req.body || {});
      const aiReferenceJobs = await enqueueMissingCatalogAiReferenceJobs(catalog).catch(function(error) {
        return { queued: 0, pending: 0, error: error?.message || "AI reference queue failed." };
      });
      return res.status(200).json({ catalog, aiReferenceJobs });
    }

    if (req.method === "DELETE") {
      const catalogId = req.query.catalogId || req.query.id || req.body?.catalogId || req.body?.id;
      const catalog = await archiveCatalog(catalogId);
      return res.status(200).json({ catalog });
    }

    return res.status(405).json({ error: "Method not allowed." });
  } catch (error) {
    return res.status(400).json({ error: error?.message || "Catalog request failed." });
  }
}
