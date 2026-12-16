/* Arquivo GigaCast v2: shared client code (search engine, Gemini BYOK helpers). No keys are ever shipped; the user's key lives in localStorage only. */
(function(){
const GC = window.GC = {};
GC.KEY_NAME = 'gc_gemini_key';
GC.getKey = () => { try { return localStorage.getItem(GC.KEY_NAME) || ''; } catch(e){ return ''; } };
GC.setKey = k => { try { k ? localStorage.setItem(GC.KEY_NAME, k.trim()) : localStorage.removeItem(GC.KEY_NAME); } catch(e){} };
GC.EMB_MODEL = 'gemini-embedding-2';
document.addEventListener('keydown',e=>{ if(e.key==='/' && !/INPUT|TEXTAREA|SELECT/.test((document.activeElement||{}).tagName||'')){ const i=[document.getElementById('q'),document.getElementById('hq'),document.getElementById('mq')].find(x=>x&&x.getClientRects().length); if(i){ e.preventDefault(); i.focus(); } } });
/* header "Mais"/"Menu" panel (a <details>, so it works without this): Escape or a click outside closes it, and focus goes back to its button */
(function(){ const d=document.getElementById('mmore'); if(!d) return; const b=d.querySelector('summary');
  document.addEventListener('keydown',e=>{ if(e.key==='Escape' && d.open){ d.open=false; b.focus(); } });
  document.addEventListener('click',e=>{ if(d.open && !d.contains(e.target)) d.open=false; });
  addEventListener('pageshow',()=>{ d.open=false; }); })();
GC.hms = s => { s=Math.floor(s); const h=Math.floor(s/3600), m=Math.floor(s%3600/60), x=s%60; return (h?h+':'+String(m).padStart(2,'0'):m)+':'+String(x).padStart(2,'0'); };
GC.esc = s => String(s).replace(/[&<>"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
GC.norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
GC.tokenize = s => GC.norm(s).split(/[^a-z0-9]+/).filter(Boolean);
const STOP = new Set('de a o que e do da em um para com nao uma os no se na por mais as dos como mas ao ele das tem seu sua ou ser quando muito ha nos ja esta eu tambem so pelo pela ate isso ela entre era depois sem mesmo aos ter seus quem nas me esse eles estao voce tinha foram essa num nem suas meu as minha tem numa pelos elas havia seja qual sera nos tenho lhe deles essas esses pelas este fosse dele tu te voces vos lhes meus minhas teu tua teus tuas nosso nossa nossos nossas dela delas esta estes estas aquele aquela aqueles aquelas isto aquilo estou esta estamos estao estive esteve estivemos estiveram estava estavamos estavam estivera estiveramos esteja estejamos estejam estivesse estivessemos estivessem estiver estivermos estiverem hei ha havemos hao houve houvemos houveram houvera houvermos haja hajamos hajam houvesse houvessemos houvessem houver houvermos houverem houverei houvera sou somos sao era eramos eram fui foi fomos foram fora foramos seja sejamos sejam fosse fossemos fossem for formos forem serei sera seremos serao seria seriamos seriam tenho tem temos tem tinha tinhamos tinham tive teve tivemos tiveram tivera tiveramos tenha tenhamos tenham tivesse tivessemos tivessem tiver tivermos tiverem terei tera teremos terao teria teriamos teriam ne ta ai pra pro la ca ta to'.split(' '));
GC.STOP = STOP;
/* light pt-BR stemmer (plural + gender endings) on folded tokens; build.mjs reads this exact function to build the index */
GC.stem = /*stem*/function(w){ if(w.length<4||/^\d+$/.test(w)) return w;
  if(/(oes|aes)$/.test(w)) w=w.slice(0,-3)+'ao'; else if(/ais$/.test(w)&&w.length>4) w=w.slice(0,-3)+'al'; else if(/eis$/.test(w)&&w.length>5) w=w.slice(0,-3)+'el'; else if(/ois$/.test(w)) w=w.slice(0,-3)+'ol'; else if(/ns$/.test(w)) w=w.slice(0,-2)+'m'; else if(/[rz]es$/.test(w)&&w.length>5) w=w.slice(0,-2); else if(/s$/.test(w)&&!/(ss|us|is)$/.test(w)) w=w.slice(0,-1);
  if(w.length>4&&/[aoe]$/.test(w)) w=w.slice(0,-1); return w; }/*/stem*/;
/* One name, many spellings: the ASR writes the chat regular "Capivarafy" as Capivarafy, Capivarify, CapivaraFi, Capivara Fai... (never plain
   "capivara", which is also a nickname and an animal). A query that holds any of them is searched as all of them (see kwSearch); the server
   (backend/core.mjs ftsQuery) does the same from its own copy of this block, which test/api.mjs keeps identical. */
GC.alias = /*alias*/(function(){
  const canon='capivarafy', terms=['capivarafy','capivarafi','capivarify','capivarifi','capivarafai','capivarfy','capevarfy','capify'], pairs=[['capivara','fai'],['capivara','fay'],['capivara','fy']], T=new Set(terms);
  return {canon, terms, pairs, tokens:toks=>{ const o=[]; for(let i=0;i<toks.length;i++){ const t=toks[i], pr=pairs.some(p=>p[0]===t&&p[1]===toks[i+1]);
    if(T.has(t)||pr){ if(pr) i++; if(o[o.length-1]!==canon) o.push(canon); } else o.push(t); } return o; }};
})()/*/alias*/;
/* the index stems of every spelling: [[stem], ...] for one-word spellings, [[stem, stem], ...] for two-word ones (both words in the passage) */
GC.aliasAlts = () => [...GC.alias.terms.map(t=>[GC.stem(t)]), ...GC.alias.pairs.map(p=>p.map(GC.stem))];
GC.expandStems = stems => [...new Set(stems.flatMap(t=>t===GC.alias.canon?GC.aliasAlts().flat():[t]))];
const cache = new Map();
GC.json = (u) => { if(!cache.has(u)) cache.set(u, fetch(u).then(r=>{ if(!r.ok) throw new Error(u+' '+r.status); return r.json(); })); return cache.get(u); };
GC.bin = (u) => { if(!cache.has(u)) cache.set(u, fetch(u).then(r=>r.arrayBuffer())); return cache.get(u); };
GC.meta = () => GC.json('/data/search/meta.json');
GC.catalog = () => GC.json('/data/catalog.json');
/* ---------- keyword search over sharded inverted index ---------- */
GC.alexSet = async function(){ const m=await GC.meta(); if(!GC._alex){ let p=0; GC._alex=new Set(m.alex.ids.map(d=>p+=d)); } return GC._alex; };
GC.ALEX = 'Alexandre Dubugras';
/* Ranking was chosen by a judged benchmark (research/search-bench/RESULTS.md): BM25 over stemmed words (no strict AND: passages with
   more of the words simply rank higher), a light "header" field (video title, guest names, chapter title) and a small boost for chunks
   of the videos/chapters the query names. Parameters live in ctx.json (cfg), written by build.mjs. */
GC.ctx = () => GC.json('/data/search/ctx.json');
GC.queryStems = q => [...new Set(GC.alias.tokens(GC.tokenize(q)).filter(t=>!STOP.has(t)&&t.length>1).map(GC.stem))];
GC.ctxBoost = async function(q){ // -> id => boost in [0,1]
  const [meta, cx] = await Promise.all([GC.meta(), GC.ctx()]); const qn=' '+GC.tokenize(q).join(' ')+' '; const qs=GC.queryStems(q);
  const vb=new Map(); for(const p in cx.e){ if(qn.includes(' '+p+' ')){ const w=p.includes(' ')?1:.6; for(const vi of cx.e[p]) vb.set(vi,Math.max(vb.get(vi)||0,w)); } }
  const nch=cx.c.length/2, chs=[]; if(qs.length){ const sc=new Map(); let tot=0;
    for(const t of qs){ const p=cx.ct[t]||[]; const idf=Math.log(1+nch/(p.length+1)); tot+=idf; let c=0; for(const d of p){ c+=d; sc.set(c,(sc.get(c)||0)+idf); } }
    for(const [c,s] of sc) if(s/tot>=.5 && cx.c[2*c]<=cx.c[2*c+1]) chs.push([cx.c[2*c],cx.c[2*c+1],s/tot]); }
  if(!vb.size && !chs.length) return null;
  return id=>{ let b=.5*(vb.get(meta.cv[id])||0); for(const [a,z,s] of chs) if(id>=a&&id<=z&&s>b) b=s; return b; };
};
GC.applyBoost = function(list, boost, beta){ if(!boost) return list; return list.map(h=>({...h, score:h.score*(1+beta*boost(h.id))})).sort((a,b)=>b.score-a.score); };
GC.kwSearch = async function(q, {type=null, limit=300, only=null, pool=false}={}){ // pool: the FULL candidate pool (every chunk with all the words), for chronological order; default ranking is untouched
  const [meta, cx] = await Promise.all([GC.meta(), GC.ctx()]); const cfg=cx.cfg;
  const phrases = [], quoted = []; q = q.replace(/"([^"]+)"/g,(m,p)=>{ const n=GC.norm(p).replace(/[^a-z0-9]+/g,' ').trim(); phrases.push(n); if(n) quoted.push(p.trim()); return ' '+p+' ';});
  let toks = GC.alias.tokens(GC.tokenize(q)); const all = toks.slice();
  let t2 = toks.filter(t=>!STOP.has(t)&&t.length>1); if(t2.length) toks=t2;
  toks = [...new Set(toks)].slice(0,8);
  if(!toks.length) return {hits:[], toks:[], mode:'none'};
  const endsPartial = !/\s$/.test(q) && toks[toks.length-1].length>=3 && all[all.length-1]===toks[toks.length-1] && toks[toks.length-1]!==GC.alias.canon;
  const stems = [...new Set(toks.map(GC.stem))];
  const AC = GC.alias.canon, ALTS = stems.includes(AC) ? GC.aliasAlts() : [];
  const shardKeys = [...new Set([...stems, ...ALTS.flat()].map(t=>t.slice(0,2)))];
  const [shards, boost] = await Promise.all([(async()=>{ const s={}; await Promise.all(shardKeys.map(async k=>{ try{ s[k]=await GC.json('/data/search/kw/'+k+'.json'); }catch(e){ s[k]={}; } })); return s; })(), GC.ctxBoost(q)]);
  const sc=new Map(), cnt=new Map(), bcnt=new Map();
  stems.forEach((t,i)=>{ const sh=shards[t.slice(0,2)]||{}; const m=new Map();
    const add=(term,w)=>{ const p=sh[term]; if(!p) return; let id=0; for(const x of p){ id+=Math.floor(x/8); const f=(x%8+1)*w; if(f>(m.get(id)||0)) m.set(id,f); } };
    const post=term=>{ const r=new Map(), p=(shards[term.slice(0,2)]||{})[term]; if(p){ let id=0; for(const x of p){ id+=Math.floor(x/8); r.set(id,x%8+1); } } return r; };
    if(t===AC){ /* the alias group counts as ONE word: a passage with any spelling (or both words of a two-word spelling) has it */
      for(const alt of ALTS){ const [a,...rest]=alt.map(post); for(const [id,f] of a) if(rest.every(r=>r.has(id))){ const g=Math.min(f,...rest.map(r=>r.get(id))); if(g>(m.get(id)||0)) m.set(id,g); } } }
    else { add(t,1); if(endsPartial && i===stems.length-1 && m.size<25){ for(const term in sh) if(term!==t && term.startsWith(t)) add(term,.5); } }
    if(pool) for(const id of m.keys()) bcnt.set(id,(bcnt.get(id)||0)+1);
    const h=cx.h[t]; if(h){ let a=0; for(let j=0;j<h.length;j+=2){ a+=h[j]; for(let id=a;id<a+h[j+1];id++) m.set(id,(m.get(id)||0)+cfg.hdrW); a+=h[j+1]; } }
    const idf=Math.log(1+(meta.N-m.size+.5)/(m.size+.5));
    for(const [id,f] of m){ sc.set(id,(sc.get(id)||0)+idf*f*(cfg.k1+1)/(f+cfg.k1)); cnt.set(id,(cnt.get(id)||0)+1); } });
  let cand=[...sc.entries()];
  if(type){ cand = cand.filter(([id])=>meta.vtype[meta.cv[id]]===type); }
  if(only){ cand = cand.filter(([id])=>only.has(id)); }
  const mode = cand.some(([id])=>cnt.get(id)===stems.length) ? 'all' : 'any';
  cand.sort((a,b)=>b[1]-a[1]);
  if(pool){ limit=Infinity; /* only chunks whose own text has the words (not title/chapter matches); all the words if any chunk has them */ cand=cand.filter(([id])=>bcnt.has(id)); const full=cand.filter(([id])=>bcnt.get(id)===stems.length); if(full.length) cand=full; }
  let hits = cand.slice(0, pool? cand.length : phrases.length? 2000 : limit).map(([id,score])=>({id,score}));
  if(phrases.length){ // verify phrases on chunk text
    const out=[]; const blocks = await Promise.all([...new Set(hits.map(h=>Math.floor(h.id/meta.B)))].map(b=>GC.json('/data/chunks/'+b+'.json').then(d=>[b,d])));
    const bm=new Map(blocks);
    for(const h of hits){ const rec=bm.get(Math.floor(h.id/meta.B))[h.id%meta.B]; const txt=GC.norm(rec[1].map(s=>s[1]).join(' ')).replace(/[^a-z0-9]+/g,' '); if(phrases.every(p=>txt.includes(p))) out.push(h); if(out.length>=limit) break; }
    hits=out;
  }
  /* cov(id): share of the query's words this chunk (or its header) has; /pergunte/ uses it to judge whether a search was enough. Ranking does not use it. */
  return {hits, toks:GC.expandStems(stems), mode, partial:endsPartial, boost, cfg, quoted, cov:id=>(cnt.get(id)||0)/stems.length};
};
/* a search with "quoted phrases" and no passage that has them word for word: the notice for the page (plain text; callers escape it), or '' when there is nothing to say.
   tail: what is said next about the passages shown instead (found by meaning, which ignores the quotes), or '' */
GC.phraseMiss = function(kw, tail=''){ const qs=kw&&kw.quoted; if(!qs||!qs.length||kw.hits.length) return '';
  const L=qs.slice(0,3).map(p=>'“'+(p.length>80?p.slice(0,79)+'…':p)+'”');   return (L.length>1?'Nenhum trecho tem todas estas frases exatas: '+L.join(', ')+'.':'Nenhum trecho tem a frase exata '+L[0]+'.')+(tail?' '+tail:''); };
/* chronological order over a candidate pool: dir 'oldest' | 'newest'. Sorts by video date, then by position in the video (chunk ids run in time order inside a video); videos without a date go last. */
GC.chronoSort = async function(list, dir){
  const [meta, cat] = await Promise.all([GC.meta(), GC.catalog()]); const sgn = dir==='newest'?-1:1;
  const key = h => { const v=meta.cv[h.id]; const d=(cat.byId[meta.vids[v]]||{}).date||''; return [d, v, h.id]; };
  const ks=new Map(list.map(h=>[h.id,key(h)]));
  return list.slice().sort((a,b)=>{ const x=ks.get(a.id), y=ks.get(b.id); if(!x[0]!==!y[0]) return x[0]?-1:1; for(let i=0;i<3;i++){ if(x[i]!==y[i]) return (x[i]<y[i]?-1:1)*sgn; } return 0; });
};
/* keyword-only ranking: BM25 + context boost */
GC.kwRank = kw => GC.applyBoost(kw.hits, kw.boost, (kw.cfg||{}).boost||0);
/* hybrid ranking used by Busca: weighted reciprocal-rank fusion of the keyword list and the semantic list(s), then the context boost */
GC.hybridRank = function(kw, sems){ const c=kw.cfg||{wLex:1,k:60,boost:0}; const L=kw.hits.slice(); L.name='keyword'; L.w=c.wLex;
  return GC.applyBoost(GC.rrf([L, ...sems], c.k), kw.boost, c.boost); };
/* does word w (as written in the transcript) match one of the query terms (stems)? */
GC.wordMatch = function(w, toks, partial){ const n=GC.norm(w).replace(/[^a-z0-9]/g,''); if(!n) return false; const s=GC.stem(n); return toks.some((t,i)=>s===t||n===t||(partial&&i===toks.length-1&&t.length>=3&&n.startsWith(t))); };
/* fetch chunk records */
GC.chunk = async function(id){ const meta=await GC.meta(); const b=await GC.json('/data/chunks/'+Math.floor(id/meta.B)+'.json'); const r=b[id%meta.B]; return {id, vi:r[0], segs:r[1], vid:meta.vids[r[0]]}; };
GC.snippet = function(c, toks, partial){
  const match = w => GC.wordMatch(w, toks, partial);
  let best = 0; for(let i=0;i<c.segs.length;i++){ if(c.segs[i][1].split(/\s+/).some(match)){ best=i; break; } }
  const txt = [c.segs[best-1]?.[1], c.segs[best][1], c.segs[best+1]?.[1]].filter(Boolean).join(' ');
  let words = txt.split(/\s+/); if(words.length>55){ const mi=words.findIndex(match); const a=Math.max(0,(mi<0?0:mi)-20); words=words.slice(a,a+55); }
  const html = words.map(w=> match(w)?'<mark>'+GC.esc(w)+'</mark>':GC.esc(w)).join(' ');
  return {html, t: c.segs[best][0]};
};
/* ---------- semantic search ----------
   1) on-device: multilingual-e5-small (ONNX int8) runs in the browser via transformers.js, no key, full coverage.
   2) Gemini: precomputed gemini-embedding-2 vectors (partial coverage, grows daily), query embedded with the user's own key. */
GC.LOCAL_MODEL = 'Xenova/multilingual-e5-small';
GC.TJS_URL = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/+esm';
GC.vecSet = async function(kind){ // kind: 'vec' (on-device) | 'gvec' (gemini)
  GC._vs = GC._vs || {}; if(GC._vs[kind]) return GC._vs[kind]; const meta=await GC.meta(); const m=meta[kind];
  GC._vs[kind] = (async()=>{ const parts = await Promise.all(Array.from({length:m.shards},(_,i)=>GC.bin('/data/'+kind+'/'+i+'.bin').then(b=>new Int8Array(b)))); return {parts, per:m.per, dim:m.dim, has:m.has}; })();
  return GC._vs[kind];
};
GC.localEmbed = async function(text, onStatus){
  if(!GC._pipe){ GC._pipe = (async()=>{ onStatus&&onStatus('Loading the on-device model (about 118 MB, downloaded once and cached by your browser)…');
    const tjs = await import(GC.TJS_URL); tjs.env.allowLocalModels=false;
    return tjs.pipeline('feature-extraction', GC.LOCAL_MODEL, {dtype:'q8', progress_callback: p=>{ if(onStatus && p.status==='progress' && p.file && /onnx$/.test(p.file)) onStatus('Downloading on-device model… '+Math.round(p.progress||0)+'%'); }}); })().catch(e=>{ GC._pipe=null; throw e; }); }
  const pipe = await GC._pipe; const out = await pipe('query: '+text, {pooling:'mean', normalize:true}); return Float32Array.from(out.data);
};
GC.embedQuery = async function(text){
  const key = GC.getKey(); if(!key) throw new Error('no key');
  const body = {model:'models/'+GC.EMB_MODEL, content:{parts:[{text}]}, outputDimensionality:256};
  const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+GC.EMB_MODEL+':embedContent', {method:'POST', headers:{'Content-Type':'application/json','x-goog-api-key':key}, body:JSON.stringify(body)});
  if(!r.ok){ const t=await r.text(); throw new Error('Gemini '+r.status+': '+t.slice(0,200)); }
  const v=(await r.json()).embedding.values; let n=Math.hypot(...v)||1; return Float32Array.from(v,x=>x/n);
};
GC.scoreVecs = async function(kind, qv, {type=null, limit=100, only=null}={}){
  const [V, meta] = await Promise.all([GC.vecSet(kind), GC.meta()]);
  const N=meta.N, D=V.dim, sc=new Float32Array(N);
  for(let id=0;id<N;id++){ if(!V.has[id]) continue; if(type && meta.vtype[meta.cv[id]]!==type) continue; if(only && !only.has(id)) continue; const part=V.parts[Math.floor(id/V.per)]; const o=(id%V.per)*D; let s=0; for(let k=0;k<D;k++) s+=part[o+k]*qv[k]; sc[id]=s/127; }
  const idx=[]; for(let id=0;id<N;id++) if(V.has[id] && !(type && meta.vtype[meta.cv[id]]!==type) && !(only && !only.has(id))) idx.push(id);
  idx.sort((a,b)=>sc[b]-sc[a]); return idx.slice(0,limit).map(id=>({id,score:sc[id]}));
};
GC.semLocal = async (q,o={}) => GC.scoreVecs('vec', await GC.localEmbed(q,o.onStatus), o);
GC.semGemini = async (q,o={}) => GC.scoreVecs('gvec', await GC.embedQuery(q), o);
GC.rrf = function(lists, k=60){ const m=new Map(); lists.forEach(l=>l.forEach((h,i)=>{ const e=m.get(h.id)||{id:h.id,score:0,via:[]}; e.score+=(l.w||1)/(k+i+1); e.via.push(l.name||''); m.set(h.id,e); })); return [...m.values()].sort((a,b)=>b.score-a.score); };
GC.gemini = async function(model, body){
  const key=GC.getKey(); if(!key) throw new Error('Add your Gemini key first');
  const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},body:JSON.stringify(body)});
  if(!r.ok){ const t=await r.text(); throw new Error('Gemini '+r.status+': '+t.slice(0,300)); }
  return r.json();
};
GC.thumb = id => 'https://i.ytimg.com/vi/'+id+'/mqdefault.jpg';
})();

/* ---------- theme toggle: Auto -> Claro -> Escuro -> Auto, saved in localStorage "gigacast-theme" ---------- */
(function(){
const KEY='gigacast-theme', ORDER=['auto','light','dark'], NAME={auto:'automático',light:'claro',dark:'escuro'}, LABEL={auto:'Auto',light:'Claro',dark:'Escuro'};
const root=document.documentElement, btn=document.getElementById('themebtn');
const read=()=>{ try{ const t=localStorage.getItem(KEY); return t==='light'||t==='dark'?t:'auto'; }catch(e){ return 'auto'; } };
function apply(t){
  if(t==='light'||t==='dark') root.setAttribute('data-theme',t); else root.removeAttribute('data-theme');
  if(!btn) return;
  const next=ORDER[(ORDER.indexOf(t)+1)%ORDER.length];
  btn.dataset.themePref=t;
  btn.querySelector('.themebtn-l').textContent=LABEL[t];
  const txt='Tema: '+NAME[t]+'. Mudar para '+NAME[next];
  btn.setAttribute('aria-label',txt); btn.setAttribute('title','Tema: '+NAME[t]);
}
apply(read());
if(btn) btn.addEventListener('click',()=>{ const t=ORDER[(ORDER.indexOf(read())+1)%ORDER.length]; try{ localStorage.setItem(KEY,t); }catch(e){} apply(t); });
window.addEventListener('storage',e=>{ if(e.key===KEY) apply(read()); });
})();
