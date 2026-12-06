import { fetchHtml } from '../src/vps/http.js';
import fs from 'node:fs';
const cat = await fetchHtml('https://www.swatch.com/en-gb/accessories/royal-pop-accessories/');
const sku = await fetchHtml('https://www.swatch.com/en-gb/blaue-acht-ssx03l101n/SSX03L101N.html');
fs.writeFileSync('/tmp/swatch-cat.html', cat.body);
fs.writeFileSync('/tmp/swatch-sku.html', sku.body);
console.log('cat saved:', cat.body.length, 'sku saved:', sku.body.length);
