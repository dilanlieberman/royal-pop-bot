import { fetchHtml } from '../http.js';
import { NEWS_SITES, LEGIT_DOMAINS, PRODUCT, SKU_SLUGS } from '../config.js';
import { log } from '../log.js';

// Watch-news / editorial signal. If any of these sites publishes a "now available
// online" / "drop is live" story that links to swatch.com or one of our resellers,
// alarm with that legit link.
//
// We dedupe by article URL hash (first href in result). A site is considered a
// "hit" if its results page contains:
//   - "available online" / "now live" / "go cop" / "buy now" / "drops today"
//   AND a link to a legit-supply domain
//
// Otherwise just a "product article published" — informational, not alarmed.

const seenHrefs = new Set();

const HOT_PHRASES = [
  /available\s+online/i,
  /now\s+live/i,
  /drops?\s+today/i,
  /drops?\s+now/i,
  /shop\s+now/i,
  /buy\s+now/i,
  /go\s+cop/i,
  /has\s+launched/i,
  /now\s+on\s+sale/i,
  /now\s+available/i,
];

// Only count a legit link if it looks like a PRODUCT page, not a homepage or
// generic category. Must contain either a product code (e.g. SSX0...), a product
// path word (e.g. /royal-pop) or a known model slug (e.g. /blaue-acht).
const LEGIT_PRODUCT_HINTS = new RegExp('(' + [
  ...(PRODUCT.skuPrefix ? [`${PRODUCT.skuPrefix}[A-Z0-9]+`] : []),
  `\\/(?:${PRODUCT.productPathMatch.source})`,
  ...SKU_SLUGS.map(([slug]) => `\\/${slug}`),
].join('|') + ')', 'i');

function legitLinkIn(text) {
  if (!text) return null;
  for (const domain of LEGIT_DOMAINS) {
    const rx = new RegExp(`https?://[^\\s)"'<]*${domain.replace(/\./g, '\\.')}[^\\s)"'<]*`, 'gi');
    const matches = text.match(rx) || [];
    for (const m of matches) {
      if (LEGIT_PRODUCT_HINTS.test(m)) return m;
    }
  }
  return null;
}

function articleHrefs(body) {
  return [...new Set((body.match(/href="[^"]+"/g) || [])
    .map((h) => h.slice(6, -1))
    .filter((h) => PRODUCT.articleLinkMatch.test(h)))];
}

export async function pollNews({ onDetection }) {
  const detections = [];

  for (const site of NEWS_SITES) {
    const r = await fetchHtml(site.url);
    if (r.status !== 200 || !r.body) {
      log.warn(`news ${site.name}: ${r.status}`);
      continue;
    }

    // Quick scan: do any HOT_PHRASES appear on the results page?
    const hot = HOT_PHRASES.find((rx) => rx.test(r.body));
    const legit = legitLinkIn(r.body);
    if (hot && legit && !seenHrefs.has(legit)) {
      seenHrefs.add(legit);
      detections.push({
        source: `news-${site.name.toLowerCase().replace(/\s+/g, '-')}`,
        url: legit,
        reason: `${site.name} article has hot phrase ${hot.source} + legit link`,
      });
      log.info(`news HIT: ${site.name} -> ${legit}`);
      continue;
    }

    // Otherwise just log that the site has articles on the product (info only).
    const hrefs = articleHrefs(r.body);
    if (hrefs.length > 0) {
      log.info(`news scan: ${site.name} has ${hrefs.length} ${PRODUCT.name} article(s) (no hot phrase + legit link)`);
    }
  }

  for (const d of detections) onDetection?.(d);
  return detections;
}
