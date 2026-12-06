import { WebSocketServer } from 'ws';
import { config } from './config.js';
import { log } from './log.js';

// Tiny WS server: VPS broadcasts {type:"open", url} when alarm first fires.
// Mac connects with ?token=WS_SECRET. Mismatched token -> connection refused.
// Last few open-events are queued so a reconnecting Mac doesn't miss them.

const QUEUE_MAX = 10;
const QUEUE_TTL_MS = 10 * 60 * 1000; // 10 min

export class WsBridge {
  constructor({ alarm }) {
    this.alarm = alarm;
    this.queue = []; // { ts, payload }
    this.clients = new Set();
    this.#wireAlarmEvents();
  }

  start() {
    this.wss = new WebSocketServer({ port: config.WS_PORT, host: '0.0.0.0' });
    log.info(`ws-server: listening on 0.0.0.0:${config.WS_PORT}`);

    this.wss.on('connection', (ws, req) => {
      const url = new URL(req.url, 'http://x');
      const token = url.searchParams.get('token');
      if (!token || token !== config.WS_SECRET) {
        log.warn(`ws-server: rejecting connection from ${req.socket.remoteAddress} (bad token)`);
        ws.close(4001, 'unauthorized');
        return;
      }
      log.info(`ws-server: client connected from ${req.socket.remoteAddress}`);
      this.clients.add(ws);
      // Flush queued events
      const now = Date.now();
      this.queue = this.queue.filter((q) => now - q.ts < QUEUE_TTL_MS);
      for (const q of this.queue) {
        try { ws.send(JSON.stringify(q.payload)); } catch {}
      }

      ws.on('close', () => {
        this.clients.delete(ws);
        log.info('ws-server: client disconnected');
      });
      ws.on('error', (e) => log.warn('ws-server: client error', e.message));
    });

    this.wss.on('error', (e) => log.error('ws-server: error', e));
  }

  broadcast(payload) {
    const msg = JSON.stringify(payload);
    this.queue.push({ ts: Date.now(), payload });
    while (this.queue.length > QUEUE_MAX) this.queue.shift();
    for (const c of this.clients) {
      try { c.send(msg); } catch {}
    }
  }

  #wireAlarmEvents() {
    this.alarm.on('first-detection', ({ url, source, reason }) => {
      this.broadcast({ type: 'open', url, source, reason, ts: Date.now() });
    });
    // Additional detections also push the URL — Mac may want to open subsequent tabs
    this.alarm.on('additional-detection', ({ url, source, reason }) => {
      this.broadcast({ type: 'open', url, source, reason, ts: Date.now() });
    });
  }
}
