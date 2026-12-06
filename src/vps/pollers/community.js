import { fetchJson, fetchHtml } from '../http.js';
import { COMMUNITY_SOURCES, LEGIT_DOMAINS } from '../config.js';
import { log } from '../log.js';

const seenRedditIds = new Set();
const seenNitterIds = new Set();
const MAX_AGE_MS = 30 * 60 * 1000; // 30 min

function pointsToLegit(text) {
  if (!text) return null;
  for (const domain of LEGIT_DOMAINS) {
    const rx = new RegExp(`https?://[^\\s)"']*${domain.replace(/\./g, '\\.')}[^\\s)"']*`, 'i');
    const m = text.match(rx);
    if (m) return m[0];
  }
  return null;
}

async function pollReddit({ onDetection }) {
  const detections = [];
  for (const url of COMMUNITY_SOURCES.reddit) {
    const r = await fetchJson(url);
    if (!r.json?.data?.children) continue;
    for (const child of r.json.data.children) {
      const post = child.data;
      if (!post?.id || seenRedditIds.has(post.id)) continue;
      seenRedditIds.add(post.id);
      const ageMs = Date.now() - (post.created_utc * 1000);
      if (ageMs > MAX_AGE_MS) continue;
      const title = (post.title || '') + ' ' + (post.selftext || '');
      if (!/royal\s*pop/i.test(title) && !/swatch[^a-z]+(ap|audemars)/i.test(title)) continue;
      const haystack = title + ' ' + (post.url || '');
      const legitUrl = pointsToLegit(haystack);
      if (legitUrl) {
        detections.push({
          source: 'community-reddit',
          url: legitUrl,
          reason: `Reddit ${post.subreddit}: "${(post.title || '').slice(0, 80)}"`,
        });
      } else {
        log.info(`reddit hit (suppressed, no legit link): ${post.title?.slice(0, 80)}`);
      }
    }
  }
  for (const d of detections) onDetection?.(d);
  return detections;
}

async function pollNitter({ onDetection }) {
  const detections = [];
  for (const url of COMMUNITY_SOURCES.nitterSearch) {
    const r = await fetchHtml(url);
    if (r.status !== 200 || !r.body) continue;
    // Crude tweet extraction — Nitter wraps tweets in .timeline-item with .tweet-link
    const tweetBlocks = r.body.split(/class="timeline-item"/).slice(1);
    for (const block of tweetBlocks) {
      const idMatch = block.match(/class="tweet-link"\s+href="\/[^/]+\/status\/(\d+)"/);
      if (!idMatch) continue;
      const tweetId = idMatch[1];
      if (seenNitterIds.has(tweetId)) continue;
      seenNitterIds.add(tweetId);
      const legitUrl = pointsToLegit(block);
      if (legitUrl) {
        detections.push({
          source: 'community-x',
          url: legitUrl,
          reason: `X/Twitter post id ${tweetId}`,
        });
      }
    }
    break; // first working Nitter mirror is enough
  }
  for (const d of detections) onDetection?.(d);
  return detections;
}

export async function pollCommunity({ onDetection }) {
  const reddit = await pollReddit({ onDetection }).catch((e) => {
    log.warn('reddit poll failed', e.message); return [];
  });
  const nitter = await pollNitter({ onDetection }).catch((e) => {
    log.warn('nitter poll failed', e.message); return [];
  });
  return [...reddit, ...nitter];
}
