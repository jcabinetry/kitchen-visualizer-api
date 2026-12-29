// Demo presentation is configuration, never a saved customer or subscription.
export const LEGACY_DEMO_KEY = "demo";
export const PRODUCT = "cabinet";
export function isLegacyDemoKey(key) { return key === LEGACY_DEMO_KEY; }
export function isReservedDemoKey(key) { return typeof key === "string" && (isLegacyDemoKey(key) || key === "kpm-rep-demo" || key.startsWith("kpm-demo-")); }
const template = {
  "companyName": "ABC Cabinets",
  "status": "active",
  "monthlyLimit": 200,
  "logoUrl": "https://primary.jwwb.nl/public/m/q/r/temp-wfofpuxetbifsbcnmmvn/chatgpt-image-jul-3-2026-02_15_09-pm-high.png?enable-io=true&width=816",
  "primaryColor": "#c80713",
  "secondaryColor": "#64748b",
  "accentColor": "#ca7578",
  "backgroundColor": "#c80713",
  "cardColor": "#ffffff",
  "ctaText": "Request an Estimate",
  "catalogSelections": [
    {
      "catalogId": "kpm-demo-cabinet-samples-v1",
      "manufacturerId": "kpm-demo-cabinet-samples-v1",
      "lineIds": []
    },
    {
      "catalogId": "cusom-manufacture-here-custom-catalog-here",
      "manufacturerId": "cusom-manufacture-here",
      "lineIds": [
        "catalog-line"
      ],
      "autoUpdate": true,
      "lockedVersion": ""
    },
    {
      "catalogId": "ggggg",
      "manufacturerId": "ggggg",
      "lineIds": [
        "gggg"
      ],
      "autoUpdate": true,
      "lockedVersion": ""
    },
    {
      "catalogId": "test-man",
      "manufacturerId": "test-man",
      "lineIds": [
        "test-cat-2"
      ],
      "autoUpdate": true,
      "lockedVersion": ""
    },
    {
      "catalogId": "testttt-testttttt",
      "manufacturerId": "testttt",
      "lineIds": [
        "catalog-line"
      ],
      "autoUpdate": true,
      "lockedVersion": ""
    }
  ],
  "selectedCatalogs": [
    "cusom-manufacture-here-custom-catalog-here",
    "ggggg",
    "test-man",
    "testttt-testttttt"
  ],
  "branding": {
    "logoUrl": "https://primary.jwwb.nl/public/m/q/r/temp-wfofpuxetbifsbcnmmvn/chatgpt-image-jul-3-2026-02_15_09-pm-high.png?enable-io=true&width=816",
    "primaryColor": "#c80713",
    "secondaryColor": "#64748b",
    "accentColor": "#ca7578",
    "backgroundColor": "#c80713",
    "cardColor": "#ffffff",
    "ctaText": "Request an Estimate"
  }
};
export function demoTemplate(key) { return {...structuredClone(template),companyKey:key,isDemo:true}; }
// Preserve exact legacy records in a dedicated backup namespace before removing customer index membership.
// Original record values also remain untouched for rollback. The customer API never reads them again.
const BACKUP_AND_UNINDEX = `local a=redis.call('GET',KEYS[1]); local b=redis.call('GET',KEYS[2]); if a then redis.call('SET',KEYS[3],a,'NX') end; if b then redis.call('SET',KEYS[4],b,'NX') end; if (a and redis.call('GET',KEYS[3])~=a) or (b and redis.call('GET',KEYS[4])~=b) then return 0 end; for i=5,6 do redis.call('SREM',KEYS[i],ARGV[1],KEYS[1],KEYS[2]) end; return 1`;
export async function backupAndUnindexDemoTemplate(redis) { const key=LEGACY_DEMO_KEY; const backup="kpm:demo:legacy-backup:"+PRODUCT+":"+key; return Number(await redis.eval(BACKUP_AND_UNINDEX,["customer:"+key,"visualizer:customer:"+key,backup+":v1",backup+":v2","customers","visualizer:customers:index"],[key])) === 1; }
