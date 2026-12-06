import { EventEmitter } from 'node:events';
import { config } from './config.js';
import { seenStore } from './seen-store.js';
import { log } from './log.js';

// Alarm state machine:
//   IDLE       — no active alarm
//   ALARMING   — at least one active detection, re-firing every ALARM_REPEAT_MS
//
// Transitions:
//   IDLE -> ALARMING        on detection of a URL not in seenStore
//   ALARMING -> ALARMING    on detection of an additional URL (appended)
//   ALARMING -> IDLE        on user "stop" (acks all active URLs into seenStore)
//
// /stop semantics: silences CURRENT alarm; bot stays armed.
// A new URL not in seenStore triggers a fresh alarm.

export class AlarmStateMachine extends EventEmitter {
  constructor() {
    super();
    this.state = 'IDLE';
    this.activeUrls = [];        // URLs currently alarming
    this.firstSeenAt = null;
    this.repeatTimer = null;
  }

  handleDetection({ source, url, reason }) {
    if (!url) {
      log.warn('alarm: detection without url, dropping', { source, reason });
      return;
    }
    if (seenStore.has(url)) {
      log.info(`alarm: detection on already-acked URL, ignoring: ${url}`);
      return;
    }
    if (this.activeUrls.includes(url)) {
      log.info(`alarm: duplicate detection of already-active URL: ${url}`);
      return;
    }

    const wasIdle = this.state === 'IDLE';
    this.activeUrls.push(url);
    log.info(`alarm: NEW DETECTION (${source}) ${url} :: ${reason}`);

    if (wasIdle) {
      this.state = 'ALARMING';
      this.firstSeenAt = new Date();
      this.emit('first-detection', { url, source, reason, activeUrls: [...this.activeUrls] });
      this.#startRepeat();
    } else {
      this.emit('additional-detection', { url, source, reason, activeUrls: [...this.activeUrls] });
    }
  }

  handleStop() {
    if (this.state !== 'ALARMING') {
      log.info('alarm: /stop received while IDLE — no-op');
      return { acked: [] };
    }
    const acked = [...this.activeUrls];
    for (const u of acked) seenStore.add(u);
    this.activeUrls = [];
    this.state = 'IDLE';
    this.firstSeenAt = null;
    this.#stopRepeat();
    log.info(`alarm: STOPPED — acked ${acked.length} URL(s)`);
    this.emit('stopped', { acked });
    return { acked };
  }

  status() {
    return {
      state: this.state,
      activeUrls: [...this.activeUrls],
      firstSeenAt: this.firstSeenAt,
    };
  }

  #startRepeat() {
    this.#stopRepeat();
    this.repeatTimer = setInterval(() => {
      if (this.state !== 'ALARMING') return;
      this.emit('repeat', { activeUrls: [...this.activeUrls], firstSeenAt: this.firstSeenAt });
    }, config.ALARM_REPEAT_MS);
  }

  #stopRepeat() {
    if (this.repeatTimer) {
      clearInterval(this.repeatTimer);
      this.repeatTimer = null;
    }
  }
}
