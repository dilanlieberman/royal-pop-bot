// Offline smoke test for the alarm state machine — no network, no Telegram.
// Verifies: first-detection fires, repeat fires on the configured cadence,
// /stop transitions to IDLE, additional-detection on a new URL works.

import { AlarmStateMachine } from '../src/vps/alarm.js';
import { seenStore } from '../src/vps/seen-store.js';

// Reset seen-store for clean test
seenStore.clear();

const sm = new AlarmStateMachine();
const events = [];
sm.on('first-detection', (e) => events.push({ kind: 'first', url: e.url }));
sm.on('additional-detection', (e) => events.push({ kind: 'add', url: e.url }));
sm.on('repeat', (e) => events.push({ kind: 'repeat', n: e.activeUrls.length }));
sm.on('stopped', (e) => events.push({ kind: 'stop', acked: e.acked.length }));

console.log('1. fire first detection');
sm.handleDetection({ source: 'test', url: 'https://swatch.com/test/A', reason: 'fake' });

console.log('2. fire duplicate (should be ignored)');
sm.handleDetection({ source: 'test', url: 'https://swatch.com/test/A', reason: 'fake-dup' });

console.log('3. fire additional URL');
sm.handleDetection({ source: 'test', url: 'https://swatch.com/test/B', reason: 'fake-2' });

setTimeout(() => {
  console.log('4. waited 3.5s — expect at least one repeat event');
  console.log('5. fire /stop');
  sm.handleStop();
  console.log('6. fire same URL again (should be silenced — in seen-store)');
  sm.handleDetection({ source: 'test', url: 'https://swatch.com/test/A', reason: 'after-stop' });
  console.log('7. fire NEW URL (should fire fresh alarm)');
  sm.handleDetection({ source: 'test', url: 'https://swatch.com/test/C', reason: 'fresh' });

  setTimeout(() => {
    console.log('\n=== Events captured ===');
    for (const e of events) console.log(e);

    const expect = {
      first: events.filter((e) => e.kind === 'first').length,
      add: events.filter((e) => e.kind === 'add').length,
      repeat: events.filter((e) => e.kind === 'repeat').length,
      stop: events.filter((e) => e.kind === 'stop').length,
    };
    console.log('\n=== Summary ===');
    console.log(expect);

    // Sanity asserts
    const ok = expect.first >= 2 && expect.add >= 1 && expect.repeat >= 1 && expect.stop === 1;
    console.log(ok ? '\n✅ PASS' : '\n❌ FAIL');

    sm.handleStop(); // cleanup
    seenStore.clear();
    process.exit(ok ? 0 : 1);
  }, 200);
}, 3_500);
