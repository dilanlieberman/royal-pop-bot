import { fetchHtml } from '../http.js';
import { classifyResellerSearch } from '../detector.js';
import { RESELLERS } from '../config.js';
import { log } from '../log.js';

export async function pollResellers({ onDetection }) {
  const detections = [];

  for (const reseller of RESELLERS) {
    for (const searchUrl of reseller.searchUrls) {
      const r = await fetchHtml(searchUrl);
      if (r.blocked || r.status !== 200) {
        log.warn(`reseller ${reseller.name}: ${r.status} on ${searchUrl}`);
        continue;
      }
      const result = classifyResellerSearch(r);
      if (result.status === 'hit') {
        detections.push({
          source: `reseller-${reseller.domain}`,
          url: searchUrl, // The search-results page itself; operator clicks through.
          reason: `${reseller.name} search hit: ${result.reason}`,
        });
        log.info(`reseller HIT: ${reseller.name} -> ${searchUrl}`);
        // One hit per reseller per cycle is enough
        break;
      }
    }
  }

  for (const d of detections) onDetection?.(d);
  return detections;
}
