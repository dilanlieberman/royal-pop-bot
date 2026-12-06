# Royal Pop Bot

Watches Swatch.com + 4 authorized UK resellers + Reddit/X for the AP × Swatch Royal Pop drop. Telegram-alerts every 3s until you reply `stop`, and auto-opens the product page in a Playwright Chrome on your Mac.

## Setup — fast path (~5 min)

### 1. Create the Telegram bot (60 sec)

1. In Telegram, message **@BotFather**.
2. Send `/newbot`. Name it anything (e.g. `Royal Pop Alerts`). Username must end in `bot`, e.g. `dl_royalpop_bot`.
3. Copy the **HTTP API token** it gives you.
4. Search for your new bot, hit Start, and send it any message.

### 2. Discover your chat id

```bash
cd ~/royal-pop-bot
npm install
TELEGRAM_BOT_TOKEN=<paste-token> node test/get-chat-id.js
```

It prints `chat_id=...`. Copy it.

### 3. Local `.env` (Mac side)

Copy `env.example` to `.env`, fill in:

```
TELEGRAM_BOT_TOKEN=<from BotFather>
TELEGRAM_CHAT_ID=<from step 2>
WS_SECRET=<openssl rand -hex 32>
WS_URL=ws://YOUR_SERVER_IP:8765
```

### 4. Smoke-test the alarm state machine (no network)

```bash
npm run smoke:alarm
```

Should print `✅ PASS`.

### 5. Deploy to VPS

```bash
# From Mac, push to VPS:
rsync -avz --exclude node_modules --exclude .env --exclude data/seen.json \
  ~/royal-pop-bot/ \
  root@YOUR_SERVER_IP:/root/royal-pop-bot/

# SSH in:
ssh root@YOUR_SERVER_IP
cd /root/royal-pop-bot
npm install
# Create .env with SAME token, chat id, WS_SECRET as Mac
# Then start under PM2:
pm2 start src/vps/index.js --name royal-pop-bot
pm2 save
pm2 logs royal-pop-bot --lines 30 --nostream

# Open firewall port:
ufw allow 8765/tcp
```

You should get a Telegram message: `🟢 Royal Pop bot online`.

### 6. Start the Mac trigger

In a foreground terminal you don't close:

```bash
cd ~/royal-pop-bot
caffeinate -dimsu node src/mac/index.js
```

`caffeinate -dimsu` prevents your Mac from sleeping while it runs. Closing the terminal kills the bot.

### 7. End-to-end test (force a fake detection)

On the VPS:

```bash
pm2 stop royal-pop-bot
SMOKE_FAKE_DETECTION_URL=https://www.swatch.com/en-gb/blaue-acht-ssx03l101n/SSX03L101N.html \
  pm2 start src/vps/index.js --name royal-pop-bot --update-env
pm2 logs royal-pop-bot --lines 50
```

Expected within 8 seconds:
- 🚨 Telegram alarm fires
- Chrome window opens on your Mac to the Blaue Acht page
- TG message repeats every 3s

Reply `stop` in Telegram → repeats stop.

Then unset:

```bash
pm2 stop royal-pop-bot
pm2 start src/vps/index.js --name royal-pop-bot --update-env
pm2 save
```

## Bot commands

- `stop` (any case) — silence current alarm
- `/status` — show whether IDLE or ALARMING
- `/chatid` — print this chat id (debug)

## Architecture

```
VPS (PM2: royal-pop-bot)
  ├─ Swatch poller (30s)     ─┐
  ├─ Resellers poller (60s)  ─┼─→ detector → alarm SM ─→ Telegram (repeat every 3s)
  ├─ Community poller (90s)  ─┘                       └→ WS server :8765 (→ Mac)
Mac (foreground: caffeinate node src/mac/index.js)
  └─ WS client → Playwright opens product URL in persistent Chrome profile
```

## Sources monitored

- **Swatch** — global landing, UK Royal Pop category, all known `SSX0…` SKU pages, search endpoint. Buy-button signal + new-SKU appearance.
- **Resellers** — Watches of Switzerland, Selfridges, Harrods, Goldsmiths. Site-search for "royal pop" / "swatch audemars".
- **Community** — r/Watches, r/Swatch, r/AudemarsPiguet (new posts, last 30 min), Nitter search for "Royal Pop". Filtered to legitimate-supply only — alerts fire only if the post links to `swatch.com` or one of the 4 reseller domains. Grey-market (Chrono24, eBay, StockX) is logged but suppressed.

## Stop semantics

`stop` silences the **current** alarm and adds those URLs to `data/seen.json`. The bot stays armed — a new detection on a DIFFERENT URL re-triggers a fresh alarm. The same URL won't re-alarm unless you delete `data/seen.json`.

## Anti-Cloudflare

- 5 real-browser User-Agents, rotated per request
- ±15% jitter on poll interval
- Persistent cookie jar per host
- On 3 consecutive Cloudflare challenges: Telegram alert "🛑 Swatch blocking us"

If we get hard-blocked, a future iteration can fall back to Playwright stealth — currently fail-loud so you know.

## After the drop

Once you've bought one (or the day's over):

```bash
ssh root@YOUR_SERVER_IP
pm2 stop royal-pop-bot
pm2 delete royal-pop-bot
pm2 save
```

On Mac: Ctrl-C the foreground process.
