# Royal Pop Bot

Get a Telegram alarm the second a limited drop goes live online.

Built in a day on 16 May 2026, the day the Audemars Piguet x Swatch Royal Pop launched in stores only. The bot watched every place it could show up online and was ready to scream the moment it did.

## It worked

<img src="docs/it-worked.jpg" alt="Royal Pop on my wrist" width="420">

## What it does

- Checks the brand site (Swatch.com, 10 countries, every known model page), 10 shops, 9 watch-news sites, 8 subreddits and X.
- Only counts real supply: a Reddit post or tweet fires only if it links to the brand site or one of the shops. Resale sites are ignored.
- When something goes live, Telegram alarms you **every 3 seconds** until you reply `stop`.
- At the same moment it opens the product page in Chrome on your Mac, so you're one click from checkout.
- It does **not** buy anything. You do.

## Watch for a different product

Everything product-specific lives in one block at the top of [`src/vps/config.js`](src/vps/config.js):

```js
export const PRODUCT = {
  name: 'Royal Pop',                                   // shown in alerts
  searchQueries: ['royal pop', 'swatch audemars'],     // typed into every shop's search
  postMatch: /royal\s*pop|swatch[^a-z]+(ap|audemars)/i, // what a Reddit post must mention
  articleLinkMatch: /royal[-+\s]pop/i,                 // what a news article link must mention
  productPathMatch: /royal[-_]pop|swatch[-_]audemars|audemars[-_]swatch/i, // words in a product page URL
  skuPrefix: 'SSX0',                                   // brand's product-code format ('' if none)
  skuExcludePrefix: 'AC',                              // codes to ignore (accessories)
};
```

1. Change the `PRODUCT` block to your product.
2. Edit the `SHOPS`, `NEWS` and `COMMUNITY_SOURCES` lists in the same file: add or remove sites, each with its search link.
3. The brand-site checker is built around Swatch.com's page layout. For any other brand, set `ENABLE_SWATCH=false` in `.env` (shops, news and community still run), or adapt [`src/vps/pollers/swatch.js`](src/vps/pollers/swatch.js) to your brand's site.
4. Run `npm run targets` to print every page the bot will check, without touching the network.

## Setup

You need a small always-on server (any Linux VPS with Node 18+) and a Mac. The server does the watching; the Mac opens the page.

### 1. Make a Telegram bot

1. In Telegram, message **@BotFather**, send `/newbot` and copy the token.
2. Open your new bot, press Start and send it any message.
3. Get your chat id:

```bash
npm install
TELEGRAM_BOT_TOKEN=<token> node test/get-chat-id.js
```

### 2. Fill in `.env`

Copy `env.example` to `.env` on both the server and the Mac:

```
TELEGRAM_BOT_TOKEN=<from BotFather>
TELEGRAM_CHAT_ID=<from step 1>
WS_SECRET=<run: openssl rand -hex 32>   # same on both machines
WS_URL=ws://YOUR_SERVER_IP:8765         # Mac only
```

Check the alarm logic works (no network needed):

```bash
npm run smoke:alarm   # should print ✅ PASS
```

### 3. Run it on the server

```bash
rsync -avz --exclude node_modules --exclude .env --exclude data/ ./ root@YOUR_SERVER_IP:/root/royal-pop-bot/
ssh root@YOUR_SERVER_IP
cd /root/royal-pop-bot && npm install
pm2 start src/vps/index.js --name royal-pop-bot && pm2 save
ufw allow 8765/tcp
```

Telegram should say the bot is online.

### 4. Run it on the Mac

```bash
caffeinate -dimsu node src/mac/index.js
```

`caffeinate` stops the Mac sleeping. Keep the terminal open.

### 5. Test the whole chain

On the server, fake a detection:

```bash
pm2 stop royal-pop-bot
SMOKE_FAKE_DETECTION_URL=https://www.swatch.com/en-gb/blaue-acht-ssx03l101n/SSX03L101N.html \
  pm2 start src/vps/index.js --name royal-pop-bot --update-env
```

Within seconds: Telegram alarm, Chrome opens on the Mac, alarm repeats every 3s. Reply `stop`. Then restart without the fake URL:

```bash
pm2 stop royal-pop-bot && pm2 start src/vps/index.js --name royal-pop-bot --update-env && pm2 save
```

## Telegram commands

- `stop` silences the current alarm. The bot stays armed: a new page going live fires a fresh alarm. The same page won't alarm twice unless you delete `data/seen.json`.
- `/status` shows whether it's idle or alarming.
- `/chatid` prints the chat id.

## How it works

```
Server (pm2)
  ├─ Brand site checker (30s) ─┐
  ├─ Shops checker (60s)       ├─→ detector → alarm ─→ Telegram (repeats every 3s)
  ├─ News + community (90s)  ──┘                  └─→ WebSocket :8765 ─→ Mac
Mac
  └─ WebSocket client → Playwright opens the product page in Chrome
```

How it spots a real drop on the brand site: product pages carry "out of stock" / "not available online" flags in their data. When those flip to "in stock", or all disappear, it fires. Shop search pages often repeat your search words back ("0 results for royal pop"), so a shop only counts as a hit if a real product code or product-page link appears.

## Anti-Cloudflare

- 5 real-browser User-Agents, rotated per request
- ±15% jitter on every check interval
- A cookie jar per site
- After 3 Cloudflare challenges in a row, Telegram tells you: "🛑 Cloudflare is blocking us"

## After the drop

```bash
pm2 delete royal-pop-bot && pm2 save   # on the server
```

Ctrl-C the Mac terminal.

---

Built with [Claude Code](https://claude.com/claude-code). MIT licensed, see [LICENSE](LICENSE).
