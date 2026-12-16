// Vector sets: the per-chunk embeddings the semantic search downloads, assembled into int8 shards of VPER chunks.
//   vec  = on-device multilingual-e5-small (384-d), from engine/emb_local_tx, engine/emb_local and the emb-hash content-hash store
//   gvec = gemini-embedding-2 (256-d), from engine/emb
// A video's vectors are used only if their chunk starts match the chunks shipped; anything else is left empty (has[i] = 0).
//
//   writeVectorSets({root, chunks, vids, txOk, perVidIdx}, out) -> {vec, gvec}, each {dim, per, shards, has, coverage, description}
import fs from 'node:fs'; import crypto from 'node:crypto';

const VPER = 2000;

export function writeVectorSets({root: ROOT, chunks, vids, txOk, perVidIdx}, out) {
  const ENG = ROOT+'/engine', N = chunks.length; const w = out.write;
  /* vectors: on-device (e5-small, 384-d) and Gemini (embedding-2, 256-d). A video's vectors are used only if their chunk starts match the chunks shipped. */
  const VSETS = [['vec', [ENG+'/emb_local_tx', ENG+'/emb_local'], 384, 'Xenova/multilingual-e5-small (model_quantized.onnx), mean-pooled, L2-normalised, int8'], ['gvec', [ENG+'/emb'], 256, 'gemini-embedding-2, outputDimensionality=256, L2-normalised, int8']];
  const vmeta = {};
  const byVid = {}; chunks.forEach(c=>(byVid[c.video_id] ??= []).push(c));
  for (const [kind, dirs, D, desc] of VSETS) {
    const buf = new Int8Array(N*D); const hasV = new Array(N).fill(0); let cnt = 0; const em = {};
    for (const id of vids) { if (txOk.has(id)) continue; /* speaker-labeled transcripts get corrected over time, so their vectors come only from the content-hash store below */ const want = byVid[id]||[]; for (const dir of dirs) { const mp = dir+'/'+id+'.meta.json', bp = dir+'/'+id+'.bin'; if (!fs.existsSync(mp)||!fs.existsSync(bp)) continue;
        const m = JSON.parse(fs.readFileSync(mp)); const bb = fs.readFileSync(bp);
        if (bb.length === m.n*D && m.n === want.length && want.every((c,j)=>Math.abs((m.starts[j]??-1)-c.start)<0.01)) { em[id] = {m, b:bb}; break; } } }
    chunks.forEach((c,i)=>{ const e = em[c.video_id]; if (!e) return; const j = perVidIdx[i]; buf.set(new Int8Array(e.b.buffer.slice(e.b.byteOffset+j*D, e.b.byteOffset+(j+1)*D)), i*D); hasV[i]=1; cnt++; });
    if (kind==='vec') { /* content-hash store: ../emb-hash/store_keys.json + store_vecs.bin (384 int8 per row). Fills chunks whose per-video vectors don't line up (e.g. after chunk boundaries changed). */
      const kd = ROOT+'/emb-hash';
      if (fs.existsSync(kd+'/store_keys.json') && fs.existsSync(kd+'/store_vecs.bin')) { const keys = JSON.parse(fs.readFileSync(kd+'/store_keys.json')); const vb = fs.readFileSync(kd+'/store_vecs.bin');
        if (vb.length === keys.length*D) { const kidx = new Map(keys.map((k,j)=>[k,j])); let filled = 0;
          chunks.forEach((c,i)=>{ if (hasV[i]) return; const j = kidx.get(crypto.createHash('sha1').update(c.text,'utf8').digest('hex').slice(0,20)); if (j===undefined) return; buf.set(new Int8Array(vb.buffer.slice(vb.byteOffset+j*D, vb.byteOffset+(j+1)*D)), i*D); hasV[i]=1; cnt++; filled++; });
          console.log('hash-store filled', filled, 'chunks'); } } }
    const ns = Math.ceil(N/VPER);
    if (cnt===0) { vmeta[kind] = {dim:D, per:VPER, shards:0, has:[], coverage:0, description:desc}; continue; } /* an empty set ships nothing */
    for (let s=0;s<ns;s++) w('data/'+kind+'/'+s+'.bin', Buffer.from(buf.buffer, s*VPER*D, Math.min(VPER, N-s*VPER)*D));
    vmeta[kind] = {dim:D, per:VPER, shards:ns, has:hasV, coverage:cnt, description:desc};
  }
  return vmeta;
}
