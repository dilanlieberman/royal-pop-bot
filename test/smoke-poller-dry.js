// Runs ONE cycle of the swatch poller against the live site.
// Expectation TODAY (drop day, in-store only): zero detections fired.
// If anything fires, inspect the reason — could be a real drop OR a tuning miss.

import { pollSwatch } from '../src/vps/pollers/swatch.js';

const detections = [];
const cfHits = [];

await pollSwatch({
  onDetection: (d) => { detections.push(d); console.log('DETECTION:', d); },
  onCloudflareWall: (u) => { cfHits.push(u); console.log('CF WALL:', u); },
});

console.log(`\nCycle complete. Detections: ${detections.length}. CF blocks: ${cfHits.length}`);
if (detections.length === 0 && cfHits.length === 0) {
  console.log('✅ PASS — quiet cycle on in-store-only state');
  process.exit(0);
}
process.exit(detections.length > 0 ? 2 : 1);
