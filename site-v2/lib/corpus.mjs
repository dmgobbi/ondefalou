// Corpus: every video of the archive, merged from the inventory, the YouTube captions and the speaker-labeled ASR transcripts,
// plus the X posts. Read-only: this module never writes, because build.mjs loads it in the part that emb-hash/dump_chunks.mjs also runs.
//
//   loadCorpus(root)           -> {invRows, videos, vids, txOk, capChunks, chaptersOf(id), chapterAt(id, t)}
//                                 chapters come from the AI enrichment first, YouTube chapters as fallback, sorted by start
//   chunkTranscript(id, segs)  -> the search chunks (30-60 s) of a speaker-labeled transcript
//   loadXPosts(root)           -> {raw, timeline}
import fs from 'node:fs';
import { readJSONL } from './text.mjs';

export function loadCorpus(ROOT) {
  const CAP = ROOT+'/youtube-captions';
  const capIndex = JSON.parse(fs.readFileSync(CAP+'/index.json'));
  const invRows = fs.readFileSync(ROOT+'/inventory/inventory.csv','utf8').trim().split('\n').slice(1).map(l=>{
    const m = []; let cur='', q=false; for(const ch of l){ if(ch==='"') q=!q; else if(ch===','&&!q){m.push(cur);cur='';} else cur+=ch; } m.push(cur);
    return {id:m[0], type:m[2]==='yes'?'live':'episode', title:m[3], date:m[4], dur:+m[5], url:m[7], dup:m[8]||null, uniq:m[9]==='yes'}; });

  /* Transcript sources: speaker-labeled ASR transcripts (../transcripts, produced by another pipeline) win over YouTube captions. */
  const TX = ROOT+'/transcripts';
  const txIndex = fs.existsSync(TX+'/index.json') ? (()=>{ try { return JSON.parse(fs.readFileSync(TX+'/index.json')); } catch(e) { return []; } })() : [];
  const txChunksAll = fs.existsSync(TX+'/chunks.jsonl') ? (()=>{ try { return readJSONL(TX+'/chunks.jsonl'); } catch(e) { return []; } })() : [];
  const txChunks = {}; for (const c of txChunksAll) (txChunks[c.video_id] ??= []).push(c);
  const txOk = new Set();
  for (const x of txIndex) { const f = TX+'/videos/'+x.video_id+'.json'; if (!fs.existsSync(f)) continue;
    try { const d = JSON.parse(fs.readFileSync(f)); const inv = invRows.find(r=>r.id===x.video_id); const segs = d.segments||[];
      // only full-length transcripts (partial/test records are skipped)
      if (inv && segs.length && segs[segs.length-1].end >= 0.85*inv.dur && segs.some(s=>s.speaker)) txOk.add(x.video_id); } catch(e) {} }
  const capVideos = {}; for (const x of capIndex) capVideos[x.video_id] = JSON.parse(fs.readFileSync(CAP+'/videos/'+x.video_id+'.json'));
  const videos = {};
  for (const r of invRows) {
    const cap = capVideos[r.id];
    if (txOk.has(r.id)) {
      const d = JSON.parse(fs.readFileSync(TX+'/videos/'+r.id+'.json'));
      const speakers = d.speakers || d.transcription?.speakers || [];
      videos[r.id] = {...(cap||{}), ...d, title: r.title, type: r.type, date: r.date, duration_seconds: r.dur, url: r.url,
        speaker_labeled: true, speakers, transcript_source: d.source, youtube_caption_source: cap?.source || null,
        segments: d.segments.map((s,i)=>({i, start:s.start, end:s.end, text:s.text, speaker:s.speaker||null, speaker_name:s.speaker_name||null})),
        enrichment: cap?.enrichment, description: cap?.description || d.description || '', chapters_from_youtube: cap?.chapters_from_youtube || []};
      delete videos[r.id].words;
    } else if (cap) videos[r.id] = {...cap, speaker_labeled: false, transcript_source: cap.source};
  }
  const vids = invRows.filter(r=>videos[r.id]).sort((a,b)=> (a.type!=='live') - (b.type!=='live') || a.date.localeCompare(b.date)).map(r=>r.id);
  const capChunks = {}; for (const c of readJSONL(CAP+'/chunks.jsonl')) (capChunks[c.video_id] ??= []).push(c);
  const chaptersOf = id => chaptersOfVideo(videos[id]);
  const chapterAt = (id, t) => { let r=null; for (const c of chaptersOf(id)) if (c.start<=t+1) r=c; return r; };
  return {invRows, videos, vids, txOk, capChunks, chaptersOf, chapterAt};
}

/* Chunks of a speaker-labeled transcript: consecutive segments, cut at 52 s (or before a segment that would pass 60 s). */
export function chunkTranscript(id, segs){ const out = []; let cur = [];
    const flush = () => { if (!cur.length) return; const text = cur.map(s=>s.text).join(' '); /* plain words only: the text is hashed for vectors and indexed for keywords, so speaker labels stay out of it */
      out.push({video_id:id, start:cur[0].start, end:cur[cur.length-1].end, text, seg_first:cur[0].i, seg_last:cur[cur.length-1].i, speakers:[...new Set(cur.map(s=>s.speaker_name).filter(Boolean))]}); cur = []; };
    for (const s of segs) { if (cur.length && s.end-cur[0].start > 60) flush(); cur.push(s); if (s.end-cur[0].start >= 52) flush(); } flush(); return out; }

const chaptersOfVideo = v => { const en = v?.enrichment; const ch = en?.chapters?.length ? en.chapters.map(c=>({start:c.start_seconds, title:c.title, sum:c.summary||''})) : (v?.chapters_from_youtube||[]).map(c=>({start:c.start, title:c.title, sum:''})); return ch.filter(c=>c.title).sort((a,b)=>a.start-b.start); };

/* X posts of @xandubugras: raw records in file order, and the site's timeline (newest first, with the post it answers or quotes as context). */
export function loadXPosts(ROOT) {
  const raw = readJSONL(ROOT+'/x/posts.jsonl');
  const timeline = [...raw].sort((a,b)=>b.created_at.localeCompare(a.created_at)).map(p=>{
    const ref = p.in_reply_to || p.quoted_post || p.reposted_post;
    const context = ref ? {author: ref.author ? '@'+(ref.author.username||'') : '', text: ref.text||'', url: ref.url||''} : null;
    return {id:p.id,url:p.url,type:p.type,created_at:p.created_at,created_at_brt:p.created_at_brt,content_text:p.content_text||p.text,metrics:p.metrics||null,context, source:'x'}; });
  return {raw, timeline};
}
