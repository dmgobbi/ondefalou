// Catalog: the archive's public metadata files and headline numbers.
//   data/catalog.json  every inventory video (with or without transcript) + byId + stats
//   data/topics.json   AI tags, people, companies and terms, ranked by how many videos mention them
//   data/clips.json    AI clip candidates (the /cortes/ page)
//
//   writeCatalog({invRows, videos, vids, txOk, alex, N, vmeta}, out) -> {cat, catById, stats, topics, clips}
import { norm } from './text.mjs';

export function writeCatalog({invRows, videos, vids, txOk, alex: ALEXSTAT, N, vmeta}, out) {
  const wj = out.json;
  const cat = invRows.map(r=>{ const v = videos[r.id]; const en = v?.enrichment;
    return {id:r.id, title:r.title, date:r.date, type:r.type, dur:r.dur, url:r.url, hasTranscript:!!v, dup: !!r.dup, dupOf:r.dup,
      speakerLabeled: !!v?.speaker_labeled, summary: en?.summary||null, tags: en?.tags||[], topics: en?.topics||[], guests: en?.guests||[], chapters: en?.chapters?.length||0}; });
  const byId = Object.fromEntries(cat.map(v=>[v.id,{title:v.title,date:v.date,type:v.type,summary:v.summary,sl:v.speakerLabeled}]));
  const capHours = vids.reduce((s,id)=>s+videos[id].segments.reduce((a,x)=>a+Math.max(0,x.end-x.start),0),0)/3600;
  const nvec0 = vmeta.vec.coverage; const stats = {videos: cat.length, lives: cat.filter(v=>v.type==='live').length, episodes: cat.filter(v=>v.type!=='live').length, withTranscript: vids.length, withoutTranscript: cat.length-vids.length, alex: ALEXSTAT, speakerLabeled: txOk.size, hours: cat.reduce((s,v)=>s+(v.dur||0),0)/3600, speechHours: capHours, chunks: N, enriched: cat.filter(v=>v.summary).length, vectors: nvec0};
  wj('data/catalog.json', {videos: cat, byId, stats});

  /* topics */
  const agg = {tags:{}, people:{}, companies:{}, terms:{}}; const tagVideos = {};
  for (const id of vids) { const en = videos[id].enrichment; if(!en) continue;
    for (const t of en.tags||[]) { agg.tags[t]=(agg.tags[t]||0)+1; (tagVideos[t] ??= []).push(id); }
    const ent = (k, arr, f) => { for (const x of arr||[]) { const n = f(x); const key = norm(n).replace(/\s+/g,' ').trim(); if(!key) continue; (agg[k][key] ??= {n:{}, c:0}); agg[k][key].c++; agg[k][key].n[n]=(agg[k][key].n[n]||0)+1; } };
    ent('people', en.people, x=>x.name); ent('companies', en.companies, x=>x.name); ent('terms', en.terms, x=>x.term); }
  const topics = {tags:Object.entries(agg.tags).sort((a,b)=>b[1]-a[1])};
  for (const k of ['people','companies','terms']) topics[k] = Object.values(agg[k]).map(e=>[Object.entries(e.n).sort((a,b)=>b[1]-a[1])[0][0], e.c]).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,400);
  wj('data/topics.json', topics);
  const clips = []; for (const id of vids) { const en = videos[id].enrichment; if (!en) continue; for (const c of en.clip_candidates||[]) clips.push({video_id:id, video_title:videos[id].title, date:videos[id].date, type:videos[id].type, ...c}); }
  wj('data/clips.json', clips);
  const catById = Object.fromEntries(cat.map(c=>[c.id,c]));
  return {cat, catById, stats, topics, clips};
}
