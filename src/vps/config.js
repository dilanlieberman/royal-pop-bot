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

// Locales we watch. UK first (your primary), then global, US, and major EU/Asia
// markets — a region-specific online release could surface in any of them.
export const SWATCH_LOCALES = [
  'en-gb', 'en-en', 'en-us',
  'fr-fr', 'de-de', 'it-it', 'es-es',
  'ja-jp', 'zh-cn', 'zh-hk',
];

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
    categories.push(`https://www.swatch.com/${loc}/royal-pop.html`);
    if (loc === 'en-gb') {
      categories.push(`https://www.swatch.com/${loc}/accessories/royal-pop-accessories/`);
    }
    searches.push(`https://www.swatch.com/${loc}/search?text=royal+pop`);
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
  categoryGlobal: 'https://www.swatch.com/en-en/royal-pop.html',
  categoryUK: 'https://www.swatch.com/en-gb/accessories/royal-pop-accessories/',
  search: 'https://www.swatch.com/en-gb/search?text=royal+pop',
};

export const RESELLERS = [
  {
    name: 'Watches of Switzerland',
    domain: 'watches-of-switzerland.co.uk',
    searchUrls: [
      'https://www.watches-of-switzerland.co.uk/search?q=royal+pop',
      'https://www.watches-of-switzerland.co.uk/search?q=swatch+audemars',
    ],
  },
  {
    name: 'Selfridges',
    domain: 'selfridges.com',
    searchUrls: [
      'https://www.selfridges.com/GB/en/cat/?q=royal+pop',
      'https://www.selfridges.com/GB/en/cat/?q=swatch+audemars',
    ],
  },
  {
    name: 'Harrods',
    domain: 'harrods.com',
    searchUrls: [
      'https://www.harrods.com/en-gb/search?q=royal+pop',
      'https://www.harrods.com/en-gb/search?q=swatch+audemars',
    ],
  },
  {
    name: 'Goldsmiths',
    domain: 'goldsmiths.co.uk',
    searchUrls: [
      'https://www.goldsmiths.co.uk/search?q=royal+pop',
      'https://www.goldsmiths.co.uk/search?q=swatch+audemars',
    ],
  },
  {
    name: 'Mappin & Webb',
    domain: 'mappinandwebb.com',
    searchUrls: [
      'https://www.mappinandwebb.com/search?q=royal+pop',
      'https://www.mappinandwebb.com/search?q=swatch+audemars',
    ],
  },
  {
    name: 'Beaverbrooks',
    domain: 'beaverbrooks.co.uk',
    searchUrls: [
      'https://www.beaverbrooks.co.uk/search?q=royal+pop',
      'https://www.beaverbrooks.co.uk/search?q=swatch+audemars',
    ],
  },
  {
    name: 'Ernest Jones',
    domain: 'ernestjones.co.uk',
    searchUrls: [
      'https://www.ernestjones.co.uk/search?q=royal+pop',
      'https://www.ernestjones.co.uk/search?q=swatch+audemars',
    ],
  },
  {
    name: 'John Lewis',
    domain: 'johnlewis.com',
    searchUrls: [
      'https://www.johnlewis.com/search?search-term=royal+pop+swatch',
      'https://www.johnlewis.com/search?search-term=swatch+audemars',
    ],
  },
  {
    name: 'Liberty London',
    domain: 'libertylondon.com',
    searchUrls: [
      'https://www.libertylondon.com/uk/search?q=swatch+royal+pop',
      'https://www.libertylondon.com/uk/search?q=swatch+audemars',
    ],
  },
  {
    name: 'Hodinkee Shop',
    domain: 'hodinkee.com',
    searchUrls: [
      'https://shop.hodinkee.com/search?q=royal+pop',
      'https://shop.hodinkee.com/search?q=swatch+audemars',
    ],
  },
];

// Watch-news / editorial sites — if any of these publishes a "now available
// online" story with a link to swatch.com or a reseller, fire alarm.
export const NEWS_SITES = [
  { name: 'Hodinkee',     url: 'https://www.hodinkee.com/articles?search=royal+pop' },
  { name: 'WatchTime',    url: 'https://www.watchtime.com/?s=royal+pop' },
  { name: 'Monochrome',   url: 'https://monochrome-watches.com/?s=royal+pop' },
  { name: 'Fratello',     url: 'https://www.fratellowatches.com/?s=royal+pop+swatch' },
  { name: 'Oracle of Time', url: 'https://oracleoftime.com/?s=royal+pop' },
  { name: 'Sole Retriever', url: 'https://www.soleretriever.com/search?query=royal+pop' },
  { name: 'House of Heat', url: 'https://houseofheat.co/?s=royal+pop' },
  { name: 'WatchesOff5th', url: 'https://watchesoff5th.com/search?q=royal+pop' },
  { name: 'aBlogtoWatch', url: 'https://www.ablogtowatch.com/?s=royal+pop+swatch' },
];

// Legitimate-supply allowlist — community signal only fires if the URL points
// to one of these domains.
export const LEGIT_DOMAINS = [
  'swatch.com',
  ...RESELLERS.map((r) => r.domain),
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
  // Nitter mirrors — fall back through the list if one is down.
  nitterSearch: [
    'https://nitter.net/search?f=tweets&q=%22royal+pop%22&since=&until=&near=',
    'https://nitter.privacydev.net/search?f=tweets&q=%22royal+pop%22',
    'https://nitter.poast.org/search?f=tweets&q=%22royal+pop%22',
    'https://nitter.lucabased.xyz/search?f=tweets&q=%22royal+pop%22',
    'https://nitter.kavin.rocks/search?f=tweets&q=%22royal+pop%22',
  ],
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
