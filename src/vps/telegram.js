import { Telegraf } from 'telegraf';
import { config, PRODUCT, RESELLERS } from './config.js';
import { log } from './log.js';

export class TelegramBridge {
  constructor({ alarm }) {
    this.alarm = alarm;
    this.bot = new Telegraf(config.TELEGRAM_BOT_TOKEN);
    this.chatId = config.TELEGRAM_CHAT_ID;
    this.#wireCommands();
    this.#wireAlarmEvents();
  }

  async start() {
    // Telegraf 4's bot.launch() promise only resolves when bot.stop() is called,
    // so we DO NOT await it — fire-and-forget, then push the online ping.
    this.bot.launch().catch((err) => log.error('telegram: launch errored', err));
    log.info('telegram: bot launched (polling mode)');
    // Give the long-poll a moment to wire up before sending the first message
    await new Promise((r) => setTimeout(r, 500));
    await this.send(`🟢 ${PRODUCT.name} bot online. Watching the brand site + ${RESELLERS.length} shops + news + community. Type /status anytime. Type stop to silence an alarm.`);
  }

  async send(text, opts = {}) {
    if (!this.chatId) {
      log.warn('telegram: TELEGRAM_CHAT_ID empty, dropping message');
      return;
    }
    try {
      await this.bot.telegram.sendMessage(this.chatId, text, {
        link_preview_options: { is_disabled: true },
        ...opts,
      });
    } catch (err) {
      log.error('telegram: send failed', err.message);
    }
  }

  #wireCommands() {
    // Accept /stop, stop, STOP, Stop, /STOP, etc.  Anything starting with 'stop'.
    this.bot.on('text', async (ctx) => {
      const text = (ctx.message?.text || '').trim();
      // Bind to operator chat only (ignore stray DMs from strangers)
      if (this.chatId && String(ctx.chat.id) !== String(this.chatId)) {
        log.warn(`telegram: ignoring message from non-operator chat ${ctx.chat.id}`);
        return;
      }

      if (/^\/?stop\b/i.test(text)) {
        const { acked } = this.alarm.handleStop();
        if (acked.length === 0) {
          await ctx.reply('🔕 No active alarm.');
        } else {
          await ctx.reply(`🔕 Stopped. Acked ${acked.length} URL(s). Bot stays armed for the next NEW detection.`);
        }
        return;
      }

      if (/^\/status\b/i.test(text)) {
        const s = this.alarm.status();
        if (s.state === 'IDLE') {
          await ctx.reply('🟢 IDLE. Watching for drops.');
        } else {
          await ctx.reply(`🚨 ALARMING since ${s.firstSeenAt?.toISOString()}\n${s.activeUrls.length} URL(s):\n${s.activeUrls.join('\n')}`);
        }
        return;
      }

      if (/^\/chatid\b/i.test(text)) {
        await ctx.reply(`This chat id: ${ctx.chat.id}`);
        return;
      }

      // Otherwise ignore
    });

    process.once('SIGINT', () => this.bot.stop('SIGINT'));
    process.once('SIGTERM', () => this.bot.stop('SIGTERM'));
  }

  #wireAlarmEvents() {
    this.alarm.on('first-detection', async ({ url, source, reason }) => {
      await this.send(
        `🚨 ${PRODUCT.name.toUpperCase()} DETECTED\n` +
        `Source: ${source}\n` +
        `URL: ${url}\n` +
        `Reason: ${reason}\n\n` +
        `→ Opening on your Mac.\n` +
        `Reply 'stop' to silence.`,
      );
    });

    this.alarm.on('additional-detection', async ({ url, source, reason }) => {
      await this.send(
        `➕ ADDITIONAL DETECTION\n` +
        `Source: ${source}\n` +
        `URL: ${url}\n` +
        `Reason: ${reason}`,
      );
    });

    this.alarm.on('repeat', async ({ activeUrls, firstSeenAt }) => {
      const ageSec = Math.round((Date.now() - firstSeenAt.getTime()) / 1000);
      const urlList = activeUrls.map((u, i) => `${i + 1}. ${u}`).join('\n');
      await this.send(
        `🚨 ${PRODUCT.name.toUpperCase()} — still active (${ageSec}s)\n${urlList}\n\nReply 'stop' to silence.`,
      );
    });
  }
}
