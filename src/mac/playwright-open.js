import { chromium } from 'playwright';
import path from 'node:path';
import os from 'node:os';

const PROFILE_DIR = path.join(os.homedir(), 'chrome-royal-pop-profile');

let ctxPromise = null;
async function getContext() {
  if (!ctxPromise) {
    ctxPromise = chromium.launchPersistentContext(PROFILE_DIR, {
      headless: false,
      viewport: null, // use the window size, not a forced viewport
      args: [
        '--no-default-browser-check',
        '--no-first-run',
        '--start-maximized',
      ],
    });
  }
  return ctxPromise;
}

export async function openProductInBrowser(url) {
  const ctx = await getContext();
  const page = await ctx.newPage();
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30_000 }).catch((e) => {
    console.warn('[playwright] navigation slow/failed:', e.message);
  });
  // Bring window to front (best effort)
  try { await page.bringToFront(); } catch {}
  console.log('[playwright] opened tab for', url);
}
