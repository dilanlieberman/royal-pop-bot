import WebSocket from 'ws';

// Long-lived WS client with exponential backoff reconnect.
export function startWsClient({ url, token, onMessage }) {
  let backoffMs = 1_000;
  const MAX_BACKOFF = 30_000;

  function connect() {
    const full = `${url}?token=${encodeURIComponent(token)}`;
    const ws = new WebSocket(full);

    ws.on('open', () => {
      console.log(`[ws] connected to ${url}`);
      backoffMs = 1_000;
    });

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        console.log('[ws] message', msg);
        onMessage(msg);
      } catch (err) {
        console.warn('[ws] malformed message', err.message);
      }
    });

    ws.on('close', (code, reason) => {
      console.warn(`[ws] closed code=${code} reason=${reason?.toString() || '?'} reconnecting in ${backoffMs}ms`);
      setTimeout(connect, backoffMs);
      backoffMs = Math.min(MAX_BACKOFF, backoffMs * 2);
    });

    ws.on('error', (err) => {
      console.warn('[ws] error', err.message);
      // close handler will schedule reconnect
    });
  }

  connect();
}
