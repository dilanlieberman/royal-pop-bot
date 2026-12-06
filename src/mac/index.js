import 'dotenv/config';
import { startWsClient } from './ws-client.js';
import { openProductInBrowser } from './playwright-open.js';

const WS_URL = process.env.WS_URL || 'ws://YOUR_SERVER_IP:8765';
const WS_SECRET = process.env.WS_SECRET || '';

if (!WS_SECRET) {
  console.error('ERROR: WS_SECRET not set in env');
  process.exit(1);
}

console.log(`[royal-pop-mac] connecting to ${WS_URL}`);

const openedUrls = new Set(); // dedupe within this Mac session

startWsClient({
  url: WS_URL,
  token: WS_SECRET,
  onMessage: async (msg) => {
    if (msg.type !== 'open' || !msg.url) return;
    if (openedUrls.has(msg.url)) {
      console.log(`[royal-pop-mac] already opened ${msg.url}, skipping`);
      return;
    }
    openedUrls.add(msg.url);
    console.log(`[royal-pop-mac] OPENING ${msg.url} (source: ${msg.source})`);
    try {
      await openProductInBrowser(msg.url);
    } catch (err) {
      console.error('[royal-pop-mac] playwright open failed:', err.message);
    }
  },
});

process.on('SIGINT', () => { console.log('bye'); process.exit(0); });
