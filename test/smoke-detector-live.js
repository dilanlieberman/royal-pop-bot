// Live smoke test: fetch the real Swatch category page and a SKU page, run
// the detector, and confirm:
//   - SKU URLs are extracted from the category page
//   - The seed SKU page classifies as 'in_store_only' (since drop is in-store only)
// If either fails, the detector needs tuning before relying on it.

import { fetchHtml } from '../src/vps/http.js';
import { classifySkuPage, extractSkuUrls } from '../src/vps/detector.js';
import { SWATCH_URLS } from '../src/vps/config.js';

async function probe(url, label) {
  process.stdout.write(`\n--- ${label} ---\n${url}\n`);
  const r = await fetchHtml(url);
  console.log(`status=${r.status} blocked=${r.blocked} bytes=${r.body.length}`);
  if (r.error) console.log('error:', r.error.message);
  return r;
}

const cat = await probe(SWATCH_URLS.categoryUK, 'UK category page (lanyards only, watches unlikely here)');
const catSkus = extractSkuUrls(cat.body);
console.log(`Watch SKU URLs from category: ${catSkus.length} (expected 0 — category lists lanyards)`);

const seed = await probe(SWATCH_URLS.knownSeedSkus[0], 'seed SKU page (Blaue Acht)');
const seedSkus = extractSkuUrls(seed.body);
console.log(`Watch SKU URLs cross-referenced from seed: ${seedSkus.length} (expected 8)`);
seedSkus.forEach((s) => console.log('  ', s));
const cls = classifySkuPage(seed);
console.log('classification:', cls);

const inStoreCopy = (seed.body.match(/in[-\s]?store\s*only|available\s*in\s*selected|find\s*in\s*store|not\s*available\s*online/gi) || []).slice(0, 5);
console.log('in-store-only copy hits:', inStoreCopy);

const buyCopy = (seed.body.match(/add\s*to\s*(bag|cart|basket)|buy\s*now|buy\s*online/gi) || []).slice(0, 5);
console.log('buy-signal copy hits:', buyCopy);

console.log('\n=== Sanity check ===');
const skusOk = seedSkus.length === 8;
const classOk = cls.status === 'in_store_only';
console.log(`SKU extraction (8 watches from seed): ${skusOk ? '✅' : '❌'} (got ${seedSkus.length})`);
console.log(`Seed SKU classification: ${classOk ? '✅' : '❌'} (${cls.status})`);

if (cls.status === 'online') {
  console.log('⚠️  Seed SKU already classified ONLINE — would alarm immediately. Inspect page above.');
}
if (cls.status === 'suspect') {
  console.log('⚠️  Seed SKU classified SUSPECT — unavailable flags missing. Detector needs new signals.');
}

process.exit((skusOk && classOk) ? 0 : 1);
