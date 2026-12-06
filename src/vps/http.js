import { USER_AGENTS } from './config.js';
import { log } from './log.js';

// Uses the global `fetch` (undici under the hood in Node 18+) which DOES
// auto-decompress gzip/br/deflate based on accept-encoding. We avoid undici's
// raw `request()` because it returns the compressed body and would need
// manual decompression.

const cookieJars = new Map();

function pickUA() {
  return USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
}

function getJar(host) {
  if (!cookieJars.has(host)) cookieJars.set(host, new Map());
  return cookieJars.get(host);
}

function serializeJar(jar) {
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
}

function ingestSetCookie(jar, headers) {
  // Modern Node (>=19.7): Headers.getSetCookie() returns an array.
  // Older Node 18: Headers.get('set-cookie') joins them with a comma — we
  // best-effort split on ", " preceding "key=", which is the common pattern.
  let list = [];
  if (typeof headers.getSetCookie === 'function') {
    list = headers.getSetCookie();
  } else {
    const raw = headers.get?.('set-cookie');
    if (raw) {
      // Split on commas that precede a "key=" — avoids splitting on commas
      // inside Expires=Mon, 16-May-2026...
      list = raw.split(/,(?=\s*[A-Za-z0-9_-]+=)/);
    }
  }
  for (const h of list) {
    const [pair] = h.split(';');
    const eq = pair.indexOf('=');
    if (eq <= 0) continue;
    const name = pair.slice(0, eq).trim();
    const value = pair.slice(eq + 1).trim();
    if (name) jar.set(name, value);
  }
}

export async function fetchHtml(url, opts = {}) {
  const { timeoutMs = 15_000, extraHeaders = {} } = opts;
  const host = new URL(url).host;
  const jar = getJar(host);

  const headers = {
    'user-agent': pickUA(),
    'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'accept-language': 'en-GB,en;q=0.9',
    'sec-fetch-dest': 'document',
    'sec-fetch-mode': 'navigate',
    'sec-fetch-site': 'none',
    'upgrade-insecure-requests': '1',
    ...extraHeaders,
  };
  // accept-encoding deliberately omitted — global fetch auto-handles it AND
  // auto-decompresses. Setting it manually disables auto-decompression in some
  // runtimes and leaves us with binary garbage.

  const jarStr = serializeJar(jar);
  if (jarStr) headers.cookie = jarStr;

  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers,
      redirect: 'follow',
      signal: ctrl.signal,
    });

    ingestSetCookie(jar, res.headers);
    const body = await res.text();
    const blocked = detectCloudflareBlock(res.status, body);

    return {
      url: res.url || url,
      status: res.status,
      headers: res.headers,
      body,
      blocked,
    };
  } catch (err) {
    log.warn(`fetchHtml ${url}: ${err.message}`);
    return { url, status: 0, headers: {}, body: '', blocked: false, error: err };
  } finally {
    clearTimeout(t);
  }
}

export async function fetchJson(url, opts = {}) {
  const r = await fetchHtml(url, {
    ...opts,
    extraHeaders: { accept: 'application/json,text/plain,*/*', ...(opts.extraHeaders || {}) },
  });
  if (r.status === 0 || r.blocked) return { ...r, json: null };
  try {
    return { ...r, json: JSON.parse(r.body) };
  } catch {
    return { ...r, json: null };
  }
}

function detectCloudflareBlock(status, body) {
  if (status === 403 || status === 503) return true;
  if (!body) return false;
  return /cf-chl-|cf_chl_|Just a moment|Attention Required|<title>Access denied/i.test(body);
}
