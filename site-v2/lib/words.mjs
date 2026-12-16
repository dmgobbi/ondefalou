// Word timings for the synced transcript on /v/<id>/ (issue #6): one small file per speaker-labeled video, data/words/<id>.json,
// fetched by src/episode.js only once the visitor plays the video or touches the transcript.
//
//   shownTokens(text)                         -> [[from, to], ...] character ranges of the words the episode page shows for a segment's text
//   encodeSegmentWords(seg, words)            -> number[] | 0   the compact timings of one segment's shown words, or 0 when they can't be matched
//   decodeSegmentWords(segStart, list)        -> [[start, end], ...] in seconds (the same decoding src/episode.js does)
//   writeWords({root, vids, txOk}, out)       -> {has: Set<id>, files, bytes, largest: [bytes, id], words}
//
// File format: {"v":1,"seg":[...]} with one entry per transcript segment, in page order. An entry is 0 (no word timings) or a flat list of
// integers in tenths of a second: each word adds its duration (>= 0); a negative number -g before it is a silence of g tenths since the
// previous word ended (or since the segment start, for the first word). Most words follow the last one with no gap, so they cost one
// number. Times are rounded to the 0.1 s grid and forced to never go back, so the client rebuilds exactly the same integers.
// The transcript text of every segment is its words joined by spaces (checked on all 127,551 segments), so each whitespace-separated token of
// the text is one entry of words[]. The page shows a few tokens differently (segText in lib/pages/episodes.mjs): ">>" becomes a dash and
// "[ __ ]" (3 tokens) becomes one "[…]" in its own <span class="bleep">, so punctuation right after it is a separate text node. shownTokens()
// cuts the text the way src/episode.js will count it in the page (\S+ per text node), and each shown token takes the time span of the
// words it overlaps. A segment whose text and words[] don't line up gets 0 and keeps the line highlight.
import fs from 'node:fs';

const BLEEP = /\[\s*__\s*\]/g;
export function shownTokens(text) {
  const out = []; let at = 0;
  const plain = (from, to) => { for (const m of text.slice(from, to).matchAll(/>>|(?:(?!>>)\S)+/g)) out.push([from + m.index, from + m.index + m[0].length]); };
  for (const m of text.matchAll(BLEEP)) { plain(at, m.index); out.push([m.index, m.index + m[0].length]); at = m.index + m[0].length; }
  plain(at, text.length); return out;
}

export function encodeSegmentWords(seg, words) {
  if (seg.word_first == null || seg.word_last == null || seg.word_last < seg.word_first) return 0;
  const ws = words.slice(seg.word_first, seg.word_last + 1);
  if (!ws.length || ws.some(w => !Number.isFinite(w?.start) || !Number.isFinite(w?.end))) return 0;
  const raw = [...seg.text.matchAll(/\S+/g)].map(m => [m.index, m.index + m[0].length]); if (raw.length !== ws.length) return 0;
  const out = []; let E = Math.round(seg.start * 10), k = 0;
  for (const [a, b] of shownTokens(seg.text)) {
    while (k < raw.length && raw[k][1] <= a) k++; /* first word that reaches into this shown token */
    let j = k, s0 = Infinity, e0 = -Infinity; for (; j < raw.length && raw[j][0] < b; j++) { s0 = Math.min(s0, ws[j].start); e0 = Math.max(e0, ws[j].end); }
    if (j === k) return 0;
    const S = Math.max(Math.round(s0 * 10), E), e = Math.max(Math.round(e0 * 10), S);
    if (S > E) out.push(E - S); out.push(e - S); E = e;
  }
  return out;
}

export function decodeSegmentWords(segStart, list) {
  const out = []; if (!Array.isArray(list)) return out; let E = Math.round(segStart * 10), gap = 0;
  for (const n of list) { if (n < 0) { gap -= n; continue; } const S = E + gap; E = S + n; gap = 0; out.push([S / 10, E / 10]); }
  return out;
}

export function writeWords({root, vids, txOk}, out) {
  const has = new Set(); let files = 0, bytes = 0, words = 0, largest = [0, ''];
  for (const id of vids) { if (!txOk.has(id)) continue;
    const f = root + '/transcripts/videos/' + id + '.json'; if (!fs.existsSync(f)) continue;
    const d = JSON.parse(fs.readFileSync(f)); if (!Array.isArray(d.words) || !d.words.length) continue;
    const seg = (d.segments || []).map(s => encodeSegmentWords(s, d.words));
    const n = seg.reduce((a, s) => a + (s ? s.filter(x => x >= 0).length : 0), 0); if (!n) continue;
    const body = JSON.stringify({v: 1, seg});
    out.write('data/words/' + id + '.json', body);
    has.add(id); files++; bytes += body.length; words += n; if (body.length > largest[0]) largest = [body.length, id];
  }
  return {has, files, bytes, largest, words};
}
