// One-shot helper: prints YOUR Telegram chat id.
// 1. Create the bot via @BotFather, get TELEGRAM_BOT_TOKEN.
// 2. Send any message to your new bot (search its @username in Telegram, /start it).
// 3. Run: TELEGRAM_BOT_TOKEN=xxx node test/get-chat-id.js

import { request } from 'undici';

const token = process.env.TELEGRAM_BOT_TOKEN;
if (!token) {
  console.error('TELEGRAM_BOT_TOKEN env var required');
  process.exit(1);
}

const r = await request(`https://api.telegram.org/bot${token}/getUpdates`);
const data = JSON.parse(await r.body.text());

if (!data.ok || !data.result?.length) {
  console.error('No updates yet. Send a message to your bot first, then re-run.');
  console.error('Raw response:', JSON.stringify(data, null, 2));
  process.exit(1);
}

const seen = new Set();
for (const upd of data.result) {
  const chat = upd.message?.chat || upd.edited_message?.chat;
  if (!chat) continue;
  const id = chat.id;
  if (seen.has(id)) continue;
  seen.add(id);
  console.log(`chat_id=${id}   type=${chat.type}   name=${chat.username || chat.title || chat.first_name || '?'}`);
}
console.log('\nAdd TELEGRAM_CHAT_ID=<id> to your .env');
