// Prints every page the bot will check, built from the PRODUCT block in
// src/vps/config.js. Run after customising: `npm run targets`. No network calls.
import { PRODUCT, SWATCH_URLS, RESELLERS, NEWS_SITES, COMMUNITY_SOURCES, config } from '../src/vps/config.js';

console.log(`Product: ${PRODUCT.name}`);
console.log(`Search words: ${PRODUCT.searchQueries.join(' | ')}\n`);

if (config.ENABLE_SWATCH) {
  console.log(`Brand site: ${SWATCH_URLS.categories.length} category pages, ${SWATCH_URLS.searches.length} searches, ${SWATCH_URLS.knownSeedSkus.length} product pages`);
  console.log(`  e.g. ${SWATCH_URLS.categories[0]}\n`);
}
console.log(`Shops (${RESELLERS.length}):`);
for (const r of RESELLERS) for (const u of r.searchUrls) console.log(`  ${r.name.padEnd(24)} ${u}`);
console.log(`\nNews (${NEWS_SITES.length}):`);
for (const n of NEWS_SITES) console.log(`  ${n.name.padEnd(24)} ${n.url}`);
console.log(`\nReddit (${COMMUNITY_SOURCES.reddit.length}) + X via Nitter (${COMMUNITY_SOURCES.nitterSearch.length} mirrors)`);
