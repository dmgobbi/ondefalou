// Search index: everything the browser search (src/app.js) reads, written under data/.
//   data/chunks/<b>.json   blocks of B chunks: [video index, [[start, text, speaker label?]...]]
//   data/search/kw/<xx>.json  BM25 keyword shards (stemmed term -> delta-coded postings), sharded by the term's first 2 letters
//   data/search/ctx.json   context side-index (header terms, entities, chapters) and the ranking config SEARCH_CFG
//   data/vec, data/gvec    vector sets (see vectors.mjs)
//   data/search/meta.json  chunk -> video map, vector layout and the "Quem falou" chunk sets (Alexandre, convidado)
// Changing anything here changes search ranking: run test/search-eval.mjs and test/sort.mjs.
//
//   writeSearchIndex({root, chunks, videos, vids, txOk, speakers, analyzer}, out) -> {N, alex, guest, alexVidSet, vmeta, chunksPerVideo}
import { norm } from './text.mjs';
import { ALEX } from './speakers.mjs';
import { writeVectorSets } from './vectors.mjs';
import crypto from 'node:crypto';

const B = 100;
/* context side-index (data/search/ctx.json), all from real metadata:
   h  = header field: stemmed words of the video title, guest names and the AI chapter title -> chunk ranges [start, length, gap, length...]; adds HDR_W to the BM25 term frequency;
   e  = entity phrases (guests, people, companies, tags from the enrichment) -> video indexes; c/ct = chapters (chunk ranges) and their title+summary words.
   Chunks of a video whose entity the query names, or of a chapter that covers the query words, get a small score boost (BOOST). */
const SEARCH_CFG = {k1:1.2, hdrW:0.5, wLex:1.5, wSem:1, k:60, boost:0.25};

export function writeSearchIndex({root, chunks, videos, vids, txOk, speakers, analyzer}, out) {
  const have = new Map(vids.map((id,i)=>[id,i]));
  const {perVidIdx, cv, alexIds, alexVidSet, guestIds, guestVidSet, guestLabels} = writeBlocksAndKeywords({chunks, videos, have, speakers, analyzer}, out);
  writeContextIndex({chunks, videos, vids, have, analyzer}, out);
  const vmeta = writeVectorSets({root, chunks, vids, txOk, perVidIdx}, out);
  const N = chunks.length; const spkDisplay = speakers.display;
  /* "Só o Alexandre": chunks that contain speech from a speaker identified by name as Alexandre Dubugras. Only videos with named speakers can match. */
  const namedVids = new Set(); for (const id of vids) if (txOk.has(id) && (videos[id].speakers||[]).some(sp=>sp&&sp.id&&!spkDisplay(id, sp.id, sp.name).generic)) namedVids.add(id);
  const delta = ids => { const d = []; let p=0; for (const id of ids) { d.push(id-p); p=id; } return d; };
  const ALEXSTAT = {videos: alexVidSet.size, chunks: alexIds.length, namedVideos: namedVids.size, speakerLabeledVideos: txOk.size, totalChunks: N};
  /* "Convidado": chunks with speech from a guest voice (a named guest, or a voice labeled "Convidado"). labels lists those guest
     voice labels, so the browser can show a guest's own lines inside a chunk that also has the host talking. */
  const GUESTSTAT = {videos: guestVidSet.size, chunks: guestIds.length};
  /* dv: a short hash of the chunk -> video layout; /api/search keys its edge cache on it, so ids cached for an older build are never reused */
  const dv = crypto.createHash('sha1').update(N+'|'+vids.join(',')+'|'+cv.join(',')).digest('hex').slice(0,12);
  out.json('data/search/meta.json', {N, B, dv, vids, vtype: vids.map(id=>videos[id].type), cv, vec: vmeta.vec, gvec: vmeta.gvec, alex: {...ALEXSTAT, ids: delta(alexIds)}, guest: {...GUESTSTAT, labels: [...guestLabels].sort(), ids: delta(guestIds)}});
  const chunksPerVideo = {}; for (const vi of cv) chunksPerVideo[vids[vi]] = (chunksPerVideo[vids[vi]]||0)+1;
  return {N, alex: ALEXSTAT, guest: GUESTSTAT, alexVidSet, vmeta, chunksPerVideo};
}

/* chunk blocks, keyword postings and the "Só o Alexandre" chunk ids, in one pass over the chunks */
function writeBlocksAndKeywords({chunks, videos, have, speakers, analyzer}, out) {
  const {STOP, stem} = analyzer; const spkDisplay = speakers.display; const wj = out.json;
  const N = chunks.length;
  const cv = new Array(N), perVidIdx = new Array(N);
  const counters = {}; const blocks = []; const post = new Map(); const alexIds = []; const alexVidSet = new Set(); const guestIds = []; const guestVidSet = new Set(); const guestLabels = new Set();
  chunks.forEach((c,i)=>{
    const vi = have.get(c.video_id); cv[i] = vi; perVidIdx[i] = counters[c.video_id] = (counters[c.video_id]??-1)+1;
    let guest = false;
    const segs = videos[c.video_id].segments.slice(c.seg_first, c.seg_last+1).map(s=> { if (!s.speaker) return [Math.round(s.start*10)/10, s.text];
      const d = spkDisplay(c.video_id, s.speaker, s.speaker_name); if (d.kind==='guest') { guest = true; guestLabels.add(d.label); }
      return [Math.round(s.start*10)/10, s.text, d.label]; });
    (blocks[Math.floor(i/B)] ??= []).push([vi, segs]);
    if (segs.some(x=>x[2]===ALEX)) { alexIds.push(i); alexVidSet.add(c.video_id); }
    if (guest) { guestIds.push(i); guestVidSet.add(c.video_id); }
    const tf = new Map();
    for (const t0 of norm(c.text).split(/[^a-z0-9]+/)) { if (t0.length<2 || STOP.has(t0)) continue; const t = stem(t0); tf.set(t, (tf.get(t)||0)+1); }
    for (const [t, f] of tf) { let a = post.get(t); if(!a) post.set(t, a=[]); a.push(i*8 + Math.min(f,8)-1); }
  });
  blocks.forEach((bl,i)=>wj('data/chunks/'+i+'.json', bl));
  /* keyword index for BM25 (see research/search-bench/RESULTS.md): stemmed terms, sharded by their first 2 letters.
     Each posting is delta(chunk id)*8 + min(term frequency, 8)-1. */
  const shards = {};
  for (const [t, ps] of post) { const k = t.slice(0,2); const d = []; let p = 0; for (const x of ps) { const id = x>>3; d.push((id-p)*8 + (x&7)); p = id; } (shards[k] ??= {})[t] = d; }
  for (const k in shards) wj('data/search/kw/'+k+'.json', shards[k]);
  return {perVidIdx, cv, alexIds, alexVidSet, guestIds, guestVidSet, guestLabels};
}

function writeContextIndex({chunks, videos, vids, have, analyzer}, out) {
  const {STOP, words} = analyzer; const wj = out.json;
  const titleClean = t => String(t||'').replace(/\s*[|]\s*giga ?cast\b.*$/i,'').replace(/\s*[|]\s*$/,'').trim();
    const hdr = new Map(); const addH = (t, i) => { let r = hdr.get(t); if (!r) hdr.set(t, r=[]); const l = r[r.length-1]; if (l && l[1]+1===i) l[1]=i; else if (!l || l[1]<i) r.push([i,i]); };
    const chapList = []; const ct = new Map(); const ent = new Map();
    const byVidChunks = {}; chunks.forEach((c,i)=>(byVidChunks[c.video_id] ??= []).push(i));
    for (const id of vids) { const en = videos[id].enrichment || {}; const ids = byVidChunks[id]||[]; const vi = have.get(id);
      const chs = (en.chapters||[]).filter(c=>c.title).slice().sort((a,b)=>(a.start_seconds??0)-(b.start_seconds??0));
      const gWords = words((en.guests||[]).map(g=>g.name).join(' ')), tWords = words(titleClean(videos[id].title));
      for (const i of ids) { const st = chunks[i].start; let ch = null; for (const x of chs) { if ((x.start_seconds??0) <= st+1) ch = x; else break; }
        for (const t of new Set([...tWords, ...gWords, ...words(ch?.title)])) addH(t, i); }
      chs.forEach((c,j)=>{ const s = c.start_seconds??0, e = chs[j+1]?.start_seconds ?? 1e9; const inC = ids.filter(i=>chunks[i].start>=s-1 && chunks[i].start<e);
        const ci = chapList.length; chapList.push(inC.length ? [inC[0], inC[inC.length-1]] : [0,-1]);
        for (const t of new Set(words(c.title+' '+(c.summary||'')))) { let a = ct.get(t); if (!a) ct.set(t, a=[]); a.push(ci); } });
      const addE = n => { const p = norm(n||'').split(/[^a-z0-9]+/).filter(Boolean).join(' '); if (p.length<3 || STOP.has(p) || /^(alexandre dubugras|gigacast|empreendedorismo|startups?)$/.test(p)) return; let a = ent.get(p); if (!a) ent.set(p, a=[]); if (!a.includes(vi)) a.push(vi); };
      for (const g of en.guests||[]) addE(g.name); for (const x of en.people||[]) addE(typeof x==='string'?x:x.name); for (const x of en.companies||[]) addE(typeof x==='string'?x:x.name); for (const x of en.tags||[]) addE(String(x).replace(/-/g,' ')); }
    const dl = a => { const d=[]; let p=0; for (const x of a) { d.push(x-p); p=x; } return d; };
    const h = {}; for (const [t, r] of hdr) { const o=[]; let p=0; for (const [a,b] of r) { o.push(a-p, b-a+1); p=b+1; } h[t]=o; }
    wj('data/search/ctx.json', {cfg:SEARCH_CFG, h, e:Object.fromEntries(ent), c:chapList.flat(), ct:Object.fromEntries([...ct].map(([t,a])=>[t,dl(a)]))});
  console.log('search ctx.json', Math.round(out.size('data/search/ctx.json')/1024)+' KB; header terms', hdr.size, 'entities', ent.size, 'chapters', chapList.length);
}
