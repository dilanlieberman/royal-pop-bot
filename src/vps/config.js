import 'dotenv/config';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __filename = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(__filename), '../..');

function bool(v, dflt) {
  if (v === undefined) return dflt;
  return v === 'true' || v === '1' || v === 'yes';
}

function num(v, dflt) {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : dflt;
}

export const config = {
  ROOT,
  DATA_DIR: path.join(ROOT, 'data'),
  LOG_DIR: path.join(ROOT, 'data', 'logs'),
  SEEN_PATH: path.join(ROOT, 'data', 'seen.json'),

  TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN || '',
  TELEGRAM_CHAT_ID: process.env.TELEGRAM_CHAT_ID || '',

  WS_PORT: num(process.env.WS_PORT, 8765),
  WS_SECRET: process.env.WS_SECRET || '',

  POLL_SWATCH_MS: num(process.env.POLL_SWATCH_MS, 30_000),
  POLL_RESELLERS_MS: num(process.env.POLL_RESELLERS_MS, 60_000),
  POLL_COMMUNITY_MS: num(process.env.POLL_COMMUNITY_MS, 90_000),
  ALARM_REPEAT_MS: num(process.env.ALARM_REPEAT_MS, 3_000),

  ENABLE_SWATCH: bool(process.env.ENABLE_SWATCH, true),
  ENABLE_RESELLERS: bool(process.env.ENABLE_RESELLERS, true),
  ENABLE_COMMUNITY: bool(process.env.ENABLE_COMMUNITY, true),

  SMOKE_FAKE_DETECTION_URL: process.env.SMOKE_FAKE_DETECTION_URL || '',
};

// ─────────────────────────────────────────────────────────────────────────────
// PRODUCT — the only block you need to change to watch for a different drop.
// See "Watch for a different product" in the README.
// ─────────────────────────────────────────────────────────────────────────────
export const PRODUCT = {
  // Shown in Telegram alerts.
  name: 'Royal Pop',

  // What you'd type into a shop's search box. Every shop and news site below
  // is searched for each of these (news sites use only the first).
  searchQueries: ['royal pop', 'swatch audemars'],

  // A Reddit post's title/body must match this to count as being about the product.
  postMatch: /royal\s*pop|swatch[^a-z]+(ap|audemars)/i,

  // A news-site link must match this to count as an article about the product.
  articleLinkMatch: /royal[-+\s]pop/i,

  // Words that appear in the PATH of a real product page link (not a search query),
  // e.g. https://shop.com/products/royal-pop-blue. Used to spot product cards.
  productPathMatch: /royal[-_]pop|swatch[-_]audemars|audemars[-_]swatch/i,

  // The brand's product-code format. Swatch codes look like SSX03L101N, so any
  // code starting "SSX0" counts. Leave as '' if your product has no code.
  skuPrefix: 'SSX0',

  // Codes with this extra prefix are accessories (ACSSX0... = lanyards), not the product.
  skuExcludePrefix: 'AC',
};

// Turns 'royal pop' into 'royal+pop' for a search URL.
const q = (text) => text.trim().split(/\s+/).map(encodeURIComponent).join('+');
const [MAIN_QUERY] = PRODUCT.searchQueries;

// ─────────────────────────────────────────────────────────────────────────────
// BRAND SITE (Swatch.com) — this checker is built around Swatch's own URL layout.
// For another brand, set ENABLE_SWATCH=false and rely on the shops, news and
// community checks, or adapt src/vps/pollers/swatch.js to the new site.
// ─────────────────────────────────────────────────────────────────────────────

// Locales we watch. UK first (your primary), then global, US, and major EU/Asia
// markets — a region-specific online release could surface in any of them.
export const SWATCH_LOCALES = [
  'en-gb', 'en-en', 'en-us',
  'fr-fr', 'de-de', 'it-it', 'es-es',
  'ja-jp', 'zh-cn', 'zh-hk',
];

// Swatch category page for the collection: swatch.com/<locale>/<slug>.html
const SWATCH_CATEGORY_SLUG = 'royal-pop';
// Extra UK-only accessories page.
const SWATCH_UK_ACCESSORIES_PATH = 'accessories/royal-pop-accessories/';

// Watch SKU slugs (locale-independent path component before the SKU code).
export const SKU_SLUGS = [
  ['blaue-acht', 'SSX03L101N'],
  ['green-eight', 'SSX03G100N'],
  ['huit-blanc', 'SSX03W100N'],
  ['lan-ba', 'SSX03L100N'],
  ['ocho-negro', 'SSX03W101N'],
  ['orenji-hachi', 'SSX03L103N'],
  ['otg-roz', 'SSX03J100N'],
  ['otto-rosso', 'SSX03R100N'],
];

function buildSwatchUrls() {
  const skus = [];
  const categories = [];
  const searches = [];
  for (const loc of SWATCH_LOCALES) {
    categories.push(`https://www.swatch.com/${loc}/${SWATCH_CATEGORY_SLUG}.html`);
    if (loc === 'en-gb') {
      categories.push(`https://www.swatch.com/${loc}/${SWATCH_UK_ACCESSORIES_PATH}`);
    }
    searches.push(`https://www.swatch.com/${loc}/search?text=${q(MAIN_QUERY)}`);
    for (const [slug, code] of SKU_SLUGS) {
      skus.push(`https://www.swatch.com/${loc}/${slug}-${code.toLowerCase()}/${code}.html`);
    }
  }
  return { skus, categories, searches };
}

const _swatch = buildSwatchUrls();

export const SWATCH_URLS = {
  categories: _swatch.categories,    // 11 category landing pages (10 locale + UK accessories)
  searches: _swatch.searches,        // 10 locale search endpoints
  knownSeedSkus: _swatch.skus,       // 80 SKU pages (10 locales x 8 SKUs)
  // Legacy compatibility (older code may still read these)
  categoryGlobal: `https://www.swatch.com/en-en/${SWATCH_CATEGORY_SLUG}.html`,
  categoryUK: `https://www.swatch.com/en-gb/${SWATCH_UK_ACCESSORIES_PATH}`,
  search: `https://www.swatch.com/en-gb/search?text=${q(MAIN_QUERY)}`,
};

// ─────────────────────────────────────────────────────────────────────────────
// SHOPS — authorised resellers. `search` turns a query into that shop's search URL.
// Add or remove shops freely; each one is searched for every PRODUCT.searchQueries.
// ─────────────────────────────────────────────────────────────────────────────
const SHOPS = [
  { name: 'Watches of Switzerland', domain: 'watches-of-switzerland.co.uk', search: (s) => `https://www.watches-of-switzerland.co.uk/search?q=${s}` },
  { name: 'Selfridges',             domain: 'selfridges.com',               search: (s) => `https://www.selfridges.com/GB/en/cat/?q=${s}` },
  { name: 'Harrods',                domain: 'harrods.com',                  search: (s) => `https://www.harrods.com/en-gb/search?q=${s}` },
  { name: 'Goldsmiths',             domain: 'goldsmiths.co.uk',             search: (s) => `https://www.goldsmiths.co.uk/search?q=${s}` },
  { name: 'Mappin & Webb',          domain: 'mappinandwebb.com',            search: (s) => `https://www.mappinandwebb.com/search?q=${s}` },
  { name: 'Beaverbrooks',           domain: 'beaverbrooks.co.uk',           search: (s) => `https://www.beaverbrooks.co.uk/search?q=${s}` },
  { name: 'Ernest Jones',           domain: 'ernestjones.co.uk',            search: (s) => `https://www.ernestjones.co.uk/search?q=${s}` },
  { name: 'John Lewis',             domain: 'johnlewis.com',                search: (s) => `https://www.johnlewis.com/search?search-term=${s}` },
  { name: 'Liberty London',         domain: 'libertylondon.com',            search: (s) => `https://www.libertylondon.com/uk/search?q=${s}` },
  { name: 'Hodinkee Shop',          domain: 'hodinkee.com',                 search: (s) => `https://shop.hodinkee.com/search?q=${s}` },
];

export const RESELLERS = SHOPS.map(({ name, domain, search }) => ({
  name,
  domain,
  searchUrls: PRODUCT.searchQueries.map((query) => search(q(query))),
}));

// ─────────────────────────────────────────────────────────────────────────────
// NEWS — watch-news / editorial sites. If any of these publishes a "now available
// online" story with a link to the brand site or a shop above, fire the alarm.
// ─────────────────────────────────────────────────────────────────────────────
const NEWS = [
  { name: 'Hodinkee',       search: (s) => `https://www.hodinkee.com/articles?search=${s}` },
  { name: 'WatchTime',      search: (s) => `https://www.watchtime.com/?s=${s}` },
  { name: 'Monochrome',     search: (s) => `https://monochrome-watches.com/?s=${s}` },
  { name: 'Fratello',       search: (s) => `https://www.fratellowatches.com/?s=${s}` },
  { name: 'Oracle of Time', search: (s) => `https://oracleoftime.com/?s=${s}` },
  { name: 'Sole Retriever', search: (s) => `https://www.soleretriever.com/search?query=${s}` },
  { name: 'House of Heat',  search: (s) => `https://houseofheat.co/?s=${s}` },
  { name: 'WatchesOff5th',  search: (s) => `https://watchesoff5th.com/search?q=${s}` },
  { name: 'aBlogtoWatch',   search: (s) => `https://www.ablogtowatch.com/?s=${s}` },
];

export const NEWS_SITES = NEWS.map(({ name, search }) => ({ name, url: search(q(MAIN_QUERY)) }));

// Legitimate-supply allowlist — community signal only fires if the URL points
// to one of these domains.
export const LEGIT_DOMAINS = [
  'swatch.com',
  ...RESELLERS.map((r) => r.domain),
];

// ─────────────────────────────────────────────────────────────────────────────
// COMMUNITY — subreddits (new posts) and X/Twitter search via Nitter mirrors.
// ─────────────────────────────────────────────────────────────────────────────
const NITTER_MIRRORS = [
  'https://nitter.net',
  'https://nitter.privacydev.net',
  'https://nitter.poast.org',
  'https://nitter.lucabased.xyz',
  'https://nitter.kavin.rocks',
];

export const COMMUNITY_SOURCES = {
  reddit: [
    'https://www.reddit.com/r/Watches/new.json?limit=25',
    'https://www.reddit.com/r/Swatch/new.json?limit=25',
    'https://www.reddit.com/r/AudemarsPiguet/new.json?limit=25',
    'https://www.reddit.com/r/Hodinkee/new.json?limit=25',
    'https://www.reddit.com/r/Watchexchange/new.json?limit=25',
    'https://www.reddit.com/r/WatchUSeek/new.json?limit=25',
    'https://www.reddit.com/r/HighEndWatches/new.json?limit=25',
    'https://www.reddit.com/r/Sneakers/new.json?limit=25', // sneaker crossover hype crowd
  ],
  // Exact-phrase search; the bot falls back through the mirrors if one is down.
  nitterSearch: NITTER_MIRRORS.map((m) => `${m}/search?f=tweets&q=%22${q(MAIN_QUERY)}%22`),
};

// Real-browser UA pool for rotation
export const USER_AGENTS = [
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:125.0) Gecko/20100101 Firefox/125.0',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
];

export function validateConfig() {
  const missing = [];
  if (!config.TELEGRAM_BOT_TOKEN) missing.push('TELEGRAM_BOT_TOKEN');
  if (!config.TELEGRAM_CHAT_ID) missing.push('TELEGRAM_CHAT_ID');
  if (!config.WS_SECRET || config.WS_SECRET === 'change-me-to-a-long-random-string') {
    missing.push('WS_SECRET (must be set to a real value)');
  }
  if (missing.length) {
    throw new Error(`Missing required env vars: ${missing.join(', ')}`);
  }
}
