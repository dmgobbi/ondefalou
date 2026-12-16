// Clip picks for the home page's "Cortes" row, from the AI clip candidates (data/clips.json).
// Fixed rule, no hand curation: clips whose times fit the video, 20 to 120 seconds, of a speaking kind (no music, memes or "other"),
// newest video first, at most one per video, capped at n.
//
//   selectHomeClips({clips, videos}, n) -> [clip]
import { clipOk } from '../pages/common.mjs';

const HOME_KINDS = new Set(['hot_take','advice','story','insight','funny']);

export function selectHomeClips({clips, videos}, n = 10) {
  const seen = new Set(), out = [];
  const pool = clips.filter(c=>clipOk(c, videos) && HOME_KINDS.has(c.kind) && c.end_seconds-c.start_seconds>=20 && c.end_seconds-c.start_seconds<=120)
    .sort((a,b)=>videos[b.video_id].date.localeCompare(videos[a.video_id].date) || a.start_seconds-b.start_seconds);
  for (const c of pool) { if (seen.has(c.video_id)) continue; seen.add(c.video_id); out.push(c); if (out.length>=n) break; }
  return out;
}
