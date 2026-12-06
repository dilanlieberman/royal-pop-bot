import { config, validateConfig } from './config.js';
import { log } from './log.js';
import { AlarmStateMachine } from './alarm.js';
import { TelegramBridge } from './telegram.js';
import { WsBridge } from './ws-server.js';
import { pollSwatch } from './pollers/swatch.js';
import { pollResellers } from './pollers/resellers.js';
import { pollCommunity } from './pollers/community.js';
import { pollNews } from './pollers/news.js';

function jitter(baseMs) {
  // ±15% jitter
  const delta = baseMs * 0.15;
  return Math.round(baseMs - delta + Math.random() * 2 * delta);
}

async function main() {
  validateConfig();
  log.info('royal-pop-bot: starting (VPS)');
  log.info(`config: ENABLE_SWATCH=${config.ENABLE_SWATCH} ENABLE_RESELLERS=${config.ENABLE_RESELLERS} ENABLE_COMMUNITY=${config.ENABLE_COMMUNITY}`);

  const alarm = new AlarmStateMachine();
  const tg = new TelegramBridge({ alarm });
  const ws = new WsBridge({ alarm });

  const onDetection = (d) => alarm.handleDetection(d);
  let cfBlockWarned = false;
  const onCloudflareWall = async (url) => {
    if (cfBlockWarned) return;
    cfBlockWarned = true;
    await tg.send(`🛑 Cloudflare is blocking us on Swatch (${url}). Manual check needed. Will auto-retry.`);
    // reset warning after 5 min
    setTimeout(() => { cfBlockWarned = false; }, 5 * 60 * 1000);
  };

  // Smoke-test path
  if (config.SMOKE_FAKE_DETECTION_URL) {
    log.warn(`SMOKE: forcing fake detection on ${config.SMOKE_FAKE_DETECTION_URL}`);
    setTimeout(() => {
      alarm.handleDetection({
        source: 'smoke-test',
        url: config.SMOKE_FAKE_DETECTION_URL,
        reason: 'SMOKE_FAKE_DETECTION_URL was set',
      });
    }, 5_000);
  }

  ws.start();
  await tg.start();

  // Poller loops — each independent, fire-and-forget cycle with jitter
  async function loop(name, fn, baseMs, enabled) {
    if (!enabled) {
      log.info(`poller ${name}: disabled by config`);
      return;
    }
    while (true) {
      const t0 = Date.now();
      try {
        await fn({ onDetection, onCloudflareWall });
      } catch (err) {
        log.error(`poller ${name}: cycle failed`, err);
      }
      const elapsed = Date.now() - t0;
      const wait = Math.max(2_000, jitter(baseMs) - elapsed);
      await new Promise((r) => setTimeout(r, wait));
    }
  }

  loop('swatch', pollSwatch, config.POLL_SWATCH_MS, config.ENABLE_SWATCH);
  loop('resellers', pollResellers, config.POLL_RESELLERS_MS, config.ENABLE_RESELLERS);
  loop('community', pollCommunity, config.POLL_COMMUNITY_MS, config.ENABLE_COMMUNITY);
  loop('news', pollNews, config.POLL_COMMUNITY_MS, config.ENABLE_COMMUNITY);

  process.on('uncaughtException', (err) => log.error('uncaughtException', err));
  process.on('unhandledRejection', (err) => log.error('unhandledRejection', err));
}

main().catch((err) => {
  log.error('fatal', err);
  process.exit(1);
});
