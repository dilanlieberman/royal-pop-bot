// Detection rules — given page HTML, decide whether a SKU is "purchasable online".
//
// Calibrated against the live Swatch SKU pages on 2026-05-16 (drop day).
// Key signals in the embedded data layer:
//   - `"product_availability":"out of stock"`  → NOT online
//   - `"outofstock":true`                       → NOT online
//   - `"availability":{"messages":["This item is currently not available"]}` → NOT online
//   - "This model is currently not available online, please check back soon." → in-store-only UI copy
//
// "Add to cart" copy IS already in the HTML (button is rendered but disabled), so we DON'T
// treat it as a buy signal on its own. We look for absence of the unavailability flags.

import { PRODUCT } from './config.js';

// Product-code pieces from config (e.g. 'SSX0' and the accessory prefix 'AC').
const P = PRODUCT.skuPrefix;
const X = PRODUCT.skuExcludePrefix;

// Strong unavailability flags. ALL of these are present today (drop day, in-store only).
// If ALL disappear, the SKU is purchasable online.
const UNAVAILABLE_SIGNALS = [
  /"product_availability"\s*:\s*"out\s*of\s*stock"/i,
  /"outofstock"\s*:\s*true/i,
  /"availability"\s*:\s*\{[^}]*"messages"\s*:\s*\[\s*"This item is currently not available"/i,
  /This model is currently not available online/i,
];

// Direct "available" / "in stock" flips. ANY of these = ONLINE.
const AVAILABLE_SIGNALS = [
  /"product_availability"\s*:\s*"in\s*stock"/i,
  /"outofstock"\s*:\s*false/i,
  /"availability"\s*:\s*"http:\/\/schema\.org\/InStock"/i,
  /"availability"\s*:\s*"InStock"/i,
  /itemprop="availability"[^>]*content="http:\/\/schema\.org\/InStock"/i,
];

export function classifySkuPage({ url, body, status }) {
  if (status !== 200 || !body) {
    return { status: 'unknown', reason: `non-200 (${status}) or empty body`, url };
  }

  const availHit = AVAILABLE_SIGNALS.find((rx) => rx.test(body));
  if (availHit) {
    return { status: 'online', reason: `available signal: ${availHit.source}`, url };
  }

  // Check that AT LEAST ONE unavailable flag is present. If NONE are present
  // on a 200 page that previously had them → suspicious (something changed
  // even if not the explicit "in stock" flag) — fire as suspect.
  const unavailHits = UNAVAILABLE_SIGNALS.filter((rx) => rx.test(body));
  if (unavailHits.length === 0) {
    return {
      status: 'suspect',
      reason: 'no unavailable flags found AND no explicit available flag — page state changed',
      url,
    };
  }

  return { status: 'in_store_only', reason: `${unavailHits.length} unavailable flag(s)`, url };
}

// Extract WATCH SKU URLs from arbitrary HTML.
// Match the SSX0... pattern (NOT ACSSX0... which are lanyard accessories).
// Path forms observed:
//   /blaue-acht-ssx03l101n/SSX03L101N.html              (relative)
//   /en-gb/blaue-acht-ssx03l101n/SSX03L101N.html        (locale-prefixed)
// The "ssx0" before the slash must NOT be preceded by "ac" (filters out ACSSX0...).
const WATCH_SKU_URL_REGEX = new RegExp(`\\/(?:[a-z]{2}-[a-z]{2}\\/)?[a-z0-9-]+-${P.toLowerCase()}[a-z0-9]+\\/${P}[A-Z0-9]+\\.html`, 'g');
const HOST = 'https://www.swatch.com';
const DEFAULT_LOCALE_PATH = '/en-gb';

export function extractSkuUrls(body, { locale = 'en-gb' } = {}) {
  if (!body) return [];
  const matches = body.match(WATCH_SKU_URL_REGEX) || [];
  const excluded = new RegExp(`${X}${P}`, 'i');
  const filtered = X ? matches.filter((m) => !excluded.test(m)) : matches;
  // Dedupe by SKU code (last "SSX0...." filename); prefer the locale we care about.
  const bySku = new Map();
  for (const path of filtered) {
    const skuMatch = path.match(new RegExp(`\\/(${P}[A-Z0-9]+)\\.html$`));
    if (!skuMatch) continue;
    const sku = skuMatch[1];
    const localeMatch = path.match(/^\/([a-z]{2}-[a-z]{2})\//);
    const pathLocale = localeMatch ? localeMatch[1] : locale;
    // Keep the entry that matches the requested locale, otherwise the first seen.
    if (!bySku.has(sku) || pathLocale === locale) {
      const absolute = localeMatch
        ? HOST + path
        : HOST + `/${locale}` + path;
      // Only overwrite with a locale-matching URL.
      if (!bySku.has(sku) || pathLocale === locale) bySku.set(sku, absolute);
    }
  }
  return [...bySku.values()];
}

// Reseller search hit detection.
//
// The lesson from initial tuning: many search-results pages echo the query
// terms back ("0 results for 'royal pop'") so a naive substring match for
// "royal pop" fires on EVERY empty result page. We need signals that only
// appear when an ACTUAL product is listed:
//
//   1. The Royal Pop watch SKU code (SSX03X100N / ACSSX03X100N) anywhere
//      on the page — only Swatch and authorized resellers would carry these.
//   2. A product-href containing "royal-pop" or "swatch-audemars" as a PATH
//      segment (not a query-string value).
//
// Both signals only appear when the page is actually displaying a product card.
// No code configured (skuPrefix '') → never match on code, rely on product paths.
const SKU_CODE_REGEX = P ? new RegExp(`\\b(${X})?${P}[A-Z0-9]+\\b`) : /(?!)/;
const PRODUCT_PATH_REGEX = new RegExp(`href="[^"]*\\/[^"?]*(?:${PRODUCT.productPathMatch.source})[^"]*"`, 'i');

// Defensive: if the page contains strong "no results" copy, short-circuit.
const RESELLER_NO_RESULTS = [
  /0\s+results?\s*(?:found|for)/i,
  /no\s+results?\s+found/i,
  /no\s+products?\s+match/i,
  /your\s+search\s+returned\s+no\s+result/i,
  /sorry,\s+no\s+results/i,
  /we\s+couldn[''']t\s+find/i,
  /didn[''']t\s+match\s+any/i,
];

export function classifyResellerSearch({ url, body, status }) {
  if (status !== 200 || !body) {
    return { status: 'unknown', reason: `non-200 (${status})` };
  }
  if (RESELLER_NO_RESULTS.some((rx) => rx.test(body))) {
    return { status: 'no_results' };
  }
  if (SKU_CODE_REGEX.test(body)) {
    const m = body.match(SKU_CODE_REGEX);
    return { status: 'hit', reason: `SKU code present: ${m?.[0]}`, url };
  }
  if (PRODUCT_PATH_REGEX.test(body)) {
    const m = body.match(PRODUCT_PATH_REGEX);
    return { status: 'hit', reason: `product href in path: ${m?.[0].slice(0, 100)}`, url };
  }
  return { status: 'no_results' };
}
