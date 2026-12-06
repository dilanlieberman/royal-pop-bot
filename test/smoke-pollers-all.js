// Runs all three pollers once. Expect 0 detections today.

import { pollSwatch } from '../src/vps/pollers/swatch.js';
import { pollResellers } from '../src/vps/pollers/resellers.js';
import { pollCommunity } from '../src/vps/pollers/community.js';

const detections = [];
const onDetection = (d) => { detections.push(d); console.log('DETECTION:', d); };
const onCloudflareWall = (u) => console.log('CF WALL:', u);

console.log('--- swatch ---');
await pollSwatch({ onDetection, onCloudflareWall });

console.log('--- resellers ---');
await pollResellers({ onDetection });

console.log('--- community ---');
await pollCommunity({ onDetection });

console.log(`\nTotal detections: ${detections.length}`);
process.exit(detections.length === 0 ? 0 : 2);
