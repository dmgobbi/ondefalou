// Speakers: who is talking at a given second, shown with neutral labels only.
// Raw diarization codes (Speaker S0, SA, p4_S1, Guest 2, Unknown...) never reach a page: they become "Voz A", "Convidado",
// "Voz não identificada" and so on; named people keep their names. Attribution of a quote names a person only when the voice
// at that second was identified, and a quote counts as Alexandre's own words only when his voice is there AND the words are in his segments.
//
//   createSpeakers(videos, vids) -> {display, ofSeg, at, attr, isAlexAt, alexSaid}
//   ALEX, isHost(name)
//   checkSpeakerLabels(outDir) -> {pages, labels, bad}   (build guard over the written site)
import fs from 'node:fs'; import path from 'node:path';
import { esc, norm } from './text.mjs';

export const ALEX = 'Alexandre Dubugras';
export const isHost = n => /^(alexandre|ale)(\s+dubugras)?$|\balexandre\s+dubugras\b/i.test((n||'').trim());
const LET = n => { let t=''; n++; while (n>0) { const r=(n-1)%26; t=String.fromCharCode(65+r)+t; n=Math.floor((n-1)/26); } return t; };

export function createSpeakers(videos, vids) {
  /* Generic diarization labels (Speaker SA, Guest 2, Unknown...) become neutral: "Voz A", "Convidado" or "Voz não identificada".
     Named people keep their names, with their role (host/guest/cohost) so quotes are only attributed to Alexandre when the label is Alexandre.
     Letters are assigned per video, ordered by speech time; a speaker first seen later gets the next free letter (so call order matters). */
  const roleOfSpk = {}; const letterOf = {}, letterN = {};
  for (const id of vids) { const sps = (videos[id].speakers||[]).filter(sp=>sp && sp.id);
    for (const sp of sps) roleOfSpk[id+'|'+sp.id] = {role: sp.role||'', confidence: sp.confidence||'', name: sp.name||''};
    /* raw diarization codes (Speaker S0, SA, p4_S1...) become Voz A, B, C... per video, ordered by speech time, so no raw code ever reaches a page */
    const gen = sps.filter(sp=>/^speaker\b/i.test((sp.name||'').trim())).sort((a,b)=>(b.speech_seconds||0)-(a.speech_seconds||0) || String(a.id).localeCompare(String(b.id)));
    gen.forEach((sp,i)=>{ letterOf[id+'|'+sp.id] = LET(i); }); letterN[id] = gen.length; }
  function spkDisplay(id, spkId, name){
    const meta = roleOfSpk[id+'|'+spkId] || {}; const n = (name||meta.name||'').trim(); const role = (meta.role||'').toLowerCase();
    if (/^(video being watched|v[ií]deo)/i.test(n) || role==='video') return {label:'Vídeo reproduzido', kind:'other', generic:true};
    if (/tts|donation|doa[cç][aã]o/i.test(n) || role==='tts') return {label:'Voz de doação (TTS)', kind:'other', generic:true};
    if (/audience|plateia|plat[eé]ia/i.test(n) || role==='audience') return {label:'Plateia', kind:'other', generic:true};
    if (!n || /^(unknown|desconhecid)/i.test(n)) return {label:'Voz não identificada', kind:'unknown', generic:true};
    if (/^speaker\b/i.test(n)) { const k = id+'|'+spkId; if (!letterOf[k]) { const i = letterN[id]||0; letterN[id] = i+1; letterOf[k] = LET(i); } return {label:'Voz '+letterOf[k], kind:'unknown', generic:true}; }
    { const g = n.match(/^(?:guest|convidado)\s*(\d+)?$/i); if (g) return {label:'Convidado'+(g[1]&&+g[1]>1?' '+(+g[1]):''), kind:'guest', generic:true}; }
    if (/^(spk\b|\?+$)/i.test(n)) return {label:'Voz não identificada', kind:'unknown', generic:true};
    const isAlex = /alexandre\s+dubugras|\bale\s+dubugras/i.test(n);
    return {label:isAlex?ALEX:n, kind: isAlex ? 'host' : (role==='host'||role==='cohost' ? 'host' : 'guest'), generic:false, alex:isAlex};
  }
  function spkOfSeg(id, s){ return s && s.speaker ? spkDisplay(id, s.speaker, s.speaker_name) : null; }
  /* who said the words at time t in a video: {label, kind, alex} or null when the video has no speaker labels */
  function speakerAt(id, t){ const v = videos[id]; if (!v || !v.speaker_labeled) return null; const segs = v.segments; let lo=0, hi=segs.length-1, a=-1;
    while (lo<=hi) { const m=(lo+hi)>>1; if (segs[m].start<=t+0.75) { a=m; lo=m+1; } else hi=m-1; }
    if (a<0) return null; return spkOfSeg(id, segs[a]); }
  const noEp = id => (videos[id]?.type==='live' ? 'na live' : 'no episódio');
  /* Attribution for a quote or lesson: the named speaker when known, otherwise "no episódio" / "na live". */
  function attr(id, t){ const sp = speakerAt(id, t);
    if (sp && !sp.generic && sp.kind!=='other') return '<span class="attr'+(sp.alex?' alex':'')+'">'+esc(sp.label)+'</span>';
    return '<span class="attr ep-of">'+noEp(id)+'</span>'; }
  const isAlexAt = (id, t) => { const sp = speakerAt(id, t); return !!(sp && sp.alex); };
  /* Alexandre's identified speech between t0 and t1 (used to confirm that an AI quote's words are really in his own segments around that second) */
  const alexText = (id, t0, t1) => { const v = videos[id]; if (!v?.speaker_labeled) return ''; const segs = v.segments; let lo=0, hi=segs.length-1, a=0;
    while (lo<=hi) { const m=(lo+hi)>>1; if (segs[m].end<t0) { lo=m+1; } else { a=m; hi=m-1; } } let s='';
    for (let i=lo; i<segs.length && segs[i].start<=t1; i++) { const sp = spkOfSeg(id, segs[i]); if (sp && sp.alex) s += ' '+segs[i].text; } return s; };
  const cWords = s => norm(s).split(/[^a-z0-9]+/).filter(w=>w.length>=4);
  /* a quote counts as Alexandre's own words only if (1) the voice at its second (and at the floored second used in the link) is identified as him, and
     (2) at least 60% of its content words appear in his identified segments from 20 s before to 60 s after that second */
  const alexSaid = (id, t, text) => { if (!isAlexAt(id, t) || !isAlexAt(id, Math.floor(t))) return false; const have = new Set(cWords(alexText(id, t-20, t+60))); const ws = cWords(text); return ws.length>0 && ws.filter(x=>have.has(x)).length/ws.length >= 0.6; };
  return {display: spkDisplay, ofSeg: spkOfSeg, at: speakerAt, attr, isAlexAt, alexSaid};
}

/* Build-time guard: no raw diarization label may reach a page. Neutral labels are "Voz A", "Convidado", "Voz não identificada";
   anything like "Voz 0", "Speaker S0", "Guest 2" or "Unknown" in a page (scripts excluded) or in a chunk block's labels is reported. */
export function checkSpeakerLabels(OUT) {
  const RAWHTML = [/\bVoz\s+\d/, /\bSpeaker\s+(?:p\d+_)?S[A-Z0-9]+\b/, /\bGuest\s+\d\b/, />\s*Unknown\s*</, /\bSpk\s*\d/i, /\bVoz\s+[A-Z]{4,}\b/];
  const RAWLBL = /^(speaker\b|guest\b|unknown\b|spk\b|voz\s+\d|voz\s+[A-Z]{4,}$)/i; const bad = []; let pages = 0, labels = 0;
  const walk = d => { for (const e of fs.readdirSync(d, {withFileTypes:true})) { const p = path.join(d, e.name);
    if (e.isDirectory()) { if (p===path.join(OUT,'data') ) { const cd = path.join(p,'chunks'); for (const f of fs.readdirSync(cd)) { for (const rec of JSON.parse(fs.readFileSync(path.join(cd,f),'utf8'))) for (const sg of rec[1]) { if (sg[2]) { labels++; if (RAWLBL.test(sg[2])) bad.push('data/chunks/'+f+': '+sg[2]); } } } continue; } walk(p); }
    else if (e.name.endsWith('.html')) { pages++; const t = fs.readFileSync(p,'utf8').replace(/<script[\s\S]*?<\/script>/g,''); for (const re of RAWHTML) { const m = t.match(re); if (m) bad.push(path.relative(OUT,p)+': '+m[0]); } } } };
  walk(OUT);
  return {pages, labels, bad};
}
