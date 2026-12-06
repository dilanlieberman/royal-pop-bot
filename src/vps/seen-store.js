import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { log } from './log.js';

// Persists URLs that have been alarmed AND acked (/stop received).
// A URL in this set will NOT re-trigger an alarm.
// A NEW URL not in this set always triggers an alarm.

class SeenStore {
  constructor() {
    this.seen = new Set();
    this.load();
  }

  load() {
    try {
      if (fs.existsSync(config.SEEN_PATH)) {
        const data = JSON.parse(fs.readFileSync(config.SEEN_PATH, 'utf8'));
        if (Array.isArray(data.seen)) {
          this.seen = new Set(data.seen);
          log.info(`seen-store: loaded ${this.seen.size} URLs from ${config.SEEN_PATH}`);
        }
      }
    } catch (err) {
      log.error('seen-store: failed to load, starting empty', err);
    }
  }

  save() {
    try {
      fs.mkdirSync(path.dirname(config.SEEN_PATH), { recursive: true });
      fs.writeFileSync(
        config.SEEN_PATH,
        JSON.stringify({ seen: [...this.seen], updatedAt: new Date().toISOString() }, null, 2),
      );
    } catch (err) {
      log.error('seen-store: save failed', err);
    }
  }

  has(url) { return this.seen.has(url); }

  add(url) {
    this.seen.add(url);
    this.save();
  }

  clear() {
    this.seen.clear();
    this.save();
  }
}

export const seenStore = new SeenStore();
