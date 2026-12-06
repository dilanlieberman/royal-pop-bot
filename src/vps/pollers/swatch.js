import { fetchHtml } from '../http.js';
import { classifySkuPage, extractSkuUrls } from '../detector.js';
import { SWATCH_URLS, PRODUCT } from '../config.js';
import { log } from '../log.js';

// Track by SKU CODE — same product across many locales/URLs.
function skuCodeOf(url) {
  const m = url.match(new RegExp(`\\/(${PRODUCT.skuPrefix}[A-Z0-9]+)\\.html(?:\\?|$|#)`));
  return m ? m[1] : null;
}

const knownSkuCodes = new Set(
  SWATCH_URLS.knownSeedSkus.map(skuCodeOf).filter(Boolean),
);

let cfBlockStreak = 0;
const CF_BLOCK_THRESHOLD = 3;

// Light parallel fan-out so an 80-page cycle doesn't take forever.
// Conservative concurrency to keep us off Cloudflare's radar.
const CONCURRENCY = 6;
async function pmap(items, fn) {
  const results = [];
  for (let i = 0; i < items.length; i += CONCURRENCY) {
    const chunk = items.slice(i, i + CONCURRENCY);
    results.push(...await Promise.all(chunk.map(fn)));
  }
  return results;
}

export async function pollSwatch({ onDetection, onCloudflareWall }) {
  const detections = [];

  // 1. Category pages (10 locales + UK accessories) — discover net-new SKUs.
  await pmap(SWATCH_URLS.categories, async (catUrl) => {
    const r = await fetchHtml(catUrl);
    if (r.blocked) {
      cfBlockStreak++;
      log.warn(`swatch poller: Cloudflare block on ${catUrl} (streak ${cfBlockStreak})`);
      if (cfBlockStreak >= CF_BLOCK_THRESHOLD) onCloudflareWall?.(catUrl);
      return;
    }
    cfBlockStreak = 0;
    const skus = extractSkuUrls(r.body);
    for (const sku of skus) {
      const code = skuCodeOf(sku);
      if (code && !knownSkuCodes.has(code)) {
        knownSkuCodes.add(code);
        log.info(`swatch poller: discovered new SKU code ${code} (${sku})`);
        detections.push({
          source: 'swatch-category-new-sku',
          url: sku,
          reason: `new watch SKU code ${code} surfaced on ${catUrl}`,
        });
      }
    }
  });

  // 2. SKU pages — 80 URLs (10 locales x 8 SKUs). Classify each for purchase
  //    availability. If ANY locale flips to online, alarm.
  await pmap(SWATCH_URLS.knownSeedSkus, async (skuUrl) => {
    const r = await fetchHtml(skuUrl);
    if (r.blocked) {
      cfBlockStreak++;
      if (cfBlockStreak >= CF_BLOCK_THRESHOLD) onCloudflareWall?.(skuUrl);
      return;
    }
    cfBlockStreak = 0;

    const result = classifySkuPage(r);
    if (result.status === 'online') {
      detections.push({
        source: 'swatch-sku-online',
        url: skuUrl,
        reason: result.reason,
      });
    } else if (result.status === 'suspect') {
      detections.push({
        source: 'swatch-sku-suspect',
        url: skuUrl,
        reason: result.reason,
      });
    }
  });

  // 3. Locale search endpoints
  await pmap(SWATCH_URLS.searches, async (searchUrl) => {
    const sr = await fetchHtml(searchUrl);
    if (sr.blocked || sr.status !== 200) return;
    const fromSearch = extractSkuUrls(sr.body);
    for (const sku of fromSearch) {
      const code = skuCodeOf(sku);
      if (code && !knownSkuCodes.has(code)) {
        knownSkuCodes.add(code);
        log.info(`swatch poller: search surfaced new SKU code ${code}`);
        detections.push({
          source: 'swatch-search-new-sku',
          url: sku,
          reason: `new watch SKU ${code} in search results (${searchUrl})`,
        });
      }
    }
  });

  for (const d of detections) onDetection?.(d);
  return detections;
}

export function getKnownSkuCodes() { return [...knownSkuCodes]; }
