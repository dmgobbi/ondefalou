/* The search view on / and /busca/ (lib/pages/search-view.mjs). Every choice lives in the URL, so a shared link opens the same search:
     q       the words ("frase exata" in quotes)
     who     '' anyone | 'alex' Alexandre Dubugras | 'guest' a guest's voice   (older links: who=1 → alex)
     guest   a guest of the episode, repeatable                                    (older links: g=)
     sort    'relevance' (default, words + meaning) | 'newest' | 'oldest'
     period  '' | '1m' | '6m' | '1y' (counted back from today) | a year such as '2025'
     type    '' | 'live' | 'episode'
     one     '1': one passage per episode (the best one in the chosen order)
     mode    'hybrid' (default) | 'keyword' | 'semantic', kept for older links and tests, not shown
   Pipeline: the search (or, with no words, every passage, so the page opens full) → type and period → counts for "Quem falou" and
   the guest checklist → the visible list (who and guests applied) → the chosen order → one per episode if asked → cards, 20 at a time. */
(async function(){
const $=id=>document.getElementById(id); const sv=$('sv'); if(!sv) return;
const inp=$('q'), out=$('out'), info=$('info'), form=$('form'), moreB=$('more'), selPeriod=$('period'), selType=$('type'), gq=$('gq'), gf=$('gf'), oneB=$('one'), lat=$('lat'), rnote=$('rnote');
const PER=20, GENERIC=/^(Voz\b|Convidado$|Participante)/, TITLE0=document.title;
const optOk=(sel,v)=>[...sel.options].some(o=>o.value===v);
const whoVal=()=>(document.querySelector('input[name="who"]:checked')||{}).value||'';
const setWho=v=>{ const r=document.querySelector('input[name="who"][value="'+v+'"]'); if(r) r.checked=true; };
/* Ordenar is a segmented control (three radios); selSort keeps the old select-like value for the code below and for tests */
const sortR=[...document.querySelectorAll('input[name="sort"]')];
const selSort={ get value(){ return (sortR.find(r=>r.checked)||{}).value||'relevance'; }, set value(v){ const r=sortR.find(x=>x.value===v)||sortR[0]; r.checked=true; } };
let mode='hybrid'; const guests=new Set();
/* the URL into the controls */
function fromURL(){
  const qs=new URLSearchParams(location.search);
  inp.value=qs.get('q')||'';
  const w=qs.get('who')||''; setWho(w==='guest'?'guest':w?'alex':'');
  guests.clear(); for(const g of [...qs.getAll('guest'),...qs.getAll('g')]) if(g) guests.add(g);
  const s=qs.get('sort')||'relevance'; selSort.value=sortR.some(r=>r.value===s)?s:'relevance'; oneB.checked=qs.get('one')==='1';
  const p=qs.get('period')||''; selPeriod.value=optOk(selPeriod,p)?p:'';
  const t=qs.get('type')||''; selType.value=optOk(selType,t)?t:'';
  const m=qs.get('mode'); mode=['keyword','semantic'].includes(m)?m:'hybrid';
  gf.querySelectorAll('input[type=checkbox]').forEach(b=>{ b.checked=guests.has(b.value); });
}
/* the state as a query string, defaults left out */
function params(){ const p=new URLSearchParams(); const q=inp.value.trim(); if(q) p.set('q',q); if(whoVal()) p.set('who',whoVal()); for(const g of guests) p.append('guest',g);
  if(selSort.value!=='relevance') p.set('sort',selSort.value); if(oneB.checked) p.set('one','1'); if(selPeriod.value) p.set('period',selPeriod.value); if(selType.value) p.set('type',selType.value); if(mode!=='hybrid') p.set('mode',mode); return p.toString(); }
const syncURL=()=>{ const s=params(); history.replaceState(null,'',location.pathname+(s?'?'+s:'')); };
/* "Último mês" and friends count back from today; a year is that calendar year. [from, to] as YYYY-MM-DD ('' = open) */
GC.periodRange=function(p, now){ if(!p) return null; if(/^\d{4}$/.test(p)) return [p+'-01-01', p+'-12-31'];
  const n={'1m':1,'6m':6,'1y':12}[p]; if(!n) return null; const d=new Date(now||Date.now()); d.setMonth(d.getMonth()-n); return [d.toISOString().slice(0,10), '']; };

/* ---------- data ---------- */
let D=null;
async function data(){ if(D) return D; const [meta, cat]=await Promise.all([GC.meta(), GC.catalog()]);
  const vdate=meta.vids.map(id=>(cat.byId[id]||{}).date||''); let p=0; const guestSet=new Set(((meta.guest||{}).ids||[]).map(d=>p+=d));
  const gv=new Map(cat.videos.map(v=>[v.id,[...new Set((v.guests||[]).map(g=>g.name).filter(n=>n&&n!==GC.ALEX))]]));
  D={meta, cat, vdate, alexSet:await GC.alexSet(), guestSet, vguests:meta.vids.map(id=>gv.get(id)||[]), glabels:new Set((meta.guest||{}).labels||[])}; return D; }
const whoSet=w=>w==='alex'?D.alexSet:w==='guest'?D.guestSet:null;
const hasGuest=id=>{ for(const g of D.vguests[D.meta.cv[id]]) if(guests.has(g)) return true; return false; };

/* ---------- cards ---------- */
const chapters=()=>GC.json('/data/search/chapters.json').catch(()=>({}));
const chapterAt=(chs,t)=>{ let r=''; for(const c of chs||[]) if(c[0]<=t+1) r=c[1]; return r; };
let ctx={toks:[], partial:false, who:'', mode:'hybrid'};
/* A long passage shows about 40 words around the match. When that window starts inside the passage (a > 0), it moves to the start of
   the nearest sentence, so the card does not open mid-phrase: a sentence starts after a word ending in . ? or ! (a closing quote or
   bracket may follow). Only starts within SNAP words of a are considered, never past the matched word, and never so far back that the
   matched word would leave the 40 words. */
const SNIP=40, SNAP=8, LEAD=2, SENT_END=/[.?!]["')\]\u201d\u2019]*$/;
function snapSentence(words, a, mi){
  let best=a, dist=Infinity;
  for(let d=0; d<=SNAP; d++) for(const s of d?[a-d, a+d]:[a]){
    if(s<=0 || s>mi || s>=words.length || mi>=s+SNIP) continue;
    if(SENT_END.test(words[s-1]) && d<dist){ best=s; dist=d; }
  }
  return best;
}
/* Where word k of the window is said, by linear interpolation: the window joins segments of one voice, so k is placed inside its own
   segment, whose end is the next segment's start (the passage's segments, before any voice filter). Then LEAD seconds earlier, so the
   first word is not cut off, kept inside [start, end]. Without a usable end (the last segment of a passage), the segment start. */
function wordTime(segs, spans, k){
  const sp=spans.find(x=>k>=x.from && k<x.to); if(!sp || sp.i<0) return segs[0][0];
  const start=segs[sp.i][0], next=segs[sp.i+1], end=next?next[0]:NaN;
  if(!(end>start)) return start;
  const at=start+((k-sp.from)/(sp.to-sp.from))*(end-start)-LEAD;
  return Math.max(start, Math.min(Math.floor(end)-1, Math.floor(at)));
}
function snip(segs, toks, partial, all){
  const match=w=>GC.wordMatch(w, toks, partial);
  let best=-1; if(toks.length) for(let i=0;i<segs.length;i++){ if(segs[i][1].split(/\s+/).some(match)){ best=i; break; } }
  const hit=best>=0; if(!hit) best=0;
  const win=[segs[best-1],segs[best],segs[best+1],hit?null:segs[best+2]].filter(Boolean).filter(s=>!segs[best][2]||s[2]===segs[best][2]);
  let words=[], spans=[];
  for(const s of win){ const ws=s[1].replace(/>>/g,'—').split(/\s+/).filter(Boolean); spans.push({i:(all||segs).indexOf(s), from:words.length, to:words.length+ws.length}); words=words.concat(ws); }
  let pre=false, post=false, t=segs[best][0];
  if(words.length>SNIP){ const mi=Math.max(0,hit?words.findIndex(match):0); let a=Math.max(0,mi-12);
    if(a>0){ a=snapSentence(words, a, mi); t=wordTime(all||segs, spans, a); }
    pre=a>0; post=a+SNIP<words.length; words=words.slice(a,a+SNIP); } else { pre=win[0]!==segs[0]; post=true; }
  const html=(pre?'… ':'')+words.map(w=>match(w)?'<mark>'+GC.esc(w)+'</mark>':GC.esc(w)).join(' ')+(post?' …':'');
  return {html, t, spk:segs[best][2]||''};
}
/* one quote card: ▶ time, who said it, episode and chapter, the relevance badge; the words; date, Contexto, Conversar com este
   episódio and YouTube. With "Quem falou" on, the words come from that voice's own lines in the passage. */
async function moment(h){
  const [c, cat, chs]=await Promise.all([GC.chunk(h.id), GC.catalog(), chapters()]); let segs=c.segs;
  if(ctx.who==='alex') segs=segs.filter(s=>s[2]===GC.ALEX); else if(ctx.who==='guest') segs=segs.filter(s=>D.glabels.has(s[2]));
  if(!segs.length) return null;
  const sn=snip(segs, ctx.toks, ctx.partial, c.segs), t=Math.floor(sn.t), v=cat.byId[c.vid]||{title:c.vid}, ch=chapterAt(chs[c.vid], t);
  const sem=ctx.mode==='hybrid' && h.via && !/keyword/.test(h.via);
  const li=document.createElement('li'); li.className='mom'+(sem?' sem':''); li.dataset.id=h.id;
  li.innerHTML=GC.momentHTML({vid:c.vid, t, who:sn.spk, unk:GENERIC.test(sn.spk), chapter:ch, via:sem?'pelo sentido':'', quoteHtml:sn.html, title:v.title, date:v.date, ctx:true, chat:true, score:h.rel});
  return li;
}
/* "Contexto": the passage before, this one and the one after (same video), every line with its second */
async function openCtx(li, btn){
  const box=li.querySelector('.ctx'); const open=btn.getAttribute('aria-expanded')==='true';
  btn.setAttribute('aria-expanded', open?'false':'true'); box.hidden=open; if(open||box.firstChild) return;
  const id=+li.dataset.id, meta=await GC.meta(), me=await GC.chunk(id), vid=me.vid;
  const near=await Promise.all([id-1,id+1].map(i=>i>=0&&i<meta.N?GC.chunk(i).catch(()=>null):null));
  const parts=[[near[0],0,-4],[me,1,0],[near[1],0,4]].filter(([c])=>c&&c.vid===vid).map(([c,cur,k])=>[{segs:k<0?c.segs.slice(k):k>0?c.segs.slice(0,k):c.segs},cur]); let last='', html='';
  for(const [c,cur] of parts) for(const s of c.segs){ const who=s[2]&&s[2]!==last?'<span class="cs">'+GC.esc(s[2])+'</span> ':''; last=s[2]||last;
    html+='<p class="cl'+(cur?' in':'')+'"><button type="button" class="tl" data-vid="'+vid+'" data-t="'+Math.floor(s[0])+'" aria-label="Ouvir a partir de '+GC.hms(s[0])+'">'+GC.hms(s[0])+'</button> '+who+GC.esc(s[1].replace(/>>/g,'—'))+'</p>'; }
  box.innerHTML=html+'<p class="cx-o"><a href="/v/'+vid+'/?t='+Math.floor(me.segs[0][0])+'">Abrir a transcrição completa</a></p>';
}
out.addEventListener('click',e=>{
  const p=e.target.closest('button.play,button.tl'); if(p){ const li=p.closest('.mom'); const who=li&&li.querySelector('.who'); GC.mini(p.dataset.vid, +p.dataset.t, who?who.textContent:'', out); p.classList.add('on'); p.setAttribute('aria-pressed','true'); return; }
  const c=e.target.closest('button.ctxb'); if(c){ openCtx(c.closest('.mom'), c); return; }
  /* a tap on the quote itself plays it too (not when text is being selected) */
  const q=e.target.closest('.mom blockquote'); if(q && !(window.getSelection && String(window.getSelection()))){ const b=q.closest('.mom').querySelector('button.play'); if(b) b.click(); }
});

/* ---------- counts: "Quem falou" and the guest checklist ---------- */
const fmt=n=>n.toLocaleString('pt-BR');
const whoN=[...document.querySelectorAll('.fwho .n[data-who]')], whoN0=whoN.map(b=>b.textContent);
const rows=[...gf.querySelectorAll('li')], rowN0=rows.map(li=>li.querySelector('.n').textContent), ul=gf.querySelector('.grows');
const gnone=gf.querySelector('.gnone');
/* the count beside "Convidado" and, on narrower screens, on the "Filtros" button: who, guests, Período and Tipo */
const nFilt=()=>(whoVal()?1:0)+(guests.size?1:0)+(selPeriod.value?1:0)+(selType.value?1:0);
/* the counts, the active-filter chips and Limpar follow every change of a filter */
const gfCount=()=>{ $('gfc').textContent=guests.size?String(guests.size):''; const n=nFilt(), fn=$('fn'); if(fn) fn.textContent=n?String(n):''; renderChips(); const c=$('fclear'); if(c) c.disabled=!n; };
/* rows with passages (all of them at rest), ticked first, then by count; the name box narrows the list */
let lastCounts=null;
function showRows(){
  const counts=lastCounts, nq=GC.norm(gq.value.trim()); let shown=0;
  const order=rows.map((li,i)=>{ const b=li.querySelector('input'); return {li, b, i, n:counts?(counts.get(b.value)||0):0}; });
  if(counts) order.sort((a,b)=>(b.b.checked-a.b.checked)||(b.n-a.n)||(a.i-b.i));
  for(const o of order){ ul.appendChild(o.li); o.li.querySelector('.n').textContent=counts?fmt(o.n):rowN0[o.i];
    const vis=(!counts||o.n>0||o.b.checked) && (!nq||GC.norm(o.b.value).includes(nq)); o.li.hidden=!vis; if(vis) shown++; }
  gnone.textContent=nq?'Nenhum convidado com esse nome.':'Nenhum convidado nestes trechos.'; gnone.hidden=shown>0;
}
/* who counts: the list after type, period and guests; guest counts: after type, period and who */
function setCounts(ids){
  if(!ids){ whoN.forEach((b,i)=>{ b.textContent=whoN0[i]; }); lastCounts=null; showRows(); return; }
  const ws=whoSet(whoVal()); let a=0, g=0; const gc=new Map();
  for(const id of ids){ if(!guests.size||hasGuest(id)){ if(D.alexSet.has(id)) a++; if(D.guestSet.has(id)) g++; }
    if(!ws||ws.has(id)) for(const n of D.vguests[D.meta.cv[id]]) gc.set(n,(gc.get(n)||0)+1); }
  for(const b of whoN) b.textContent=fmt(b.dataset.who==='alex'?a:g);
  lastCounts=gc; showRows();
}
gq.addEventListener('input',showRows);

/* ---------- running ---------- */
let token=0, rtok=0, all=null, view=[], shown=0, lastKw=null, lastNotes=[], t0=0, apiDown=false;
const chrono=()=>selSort.value==='oldest'||selSort.value==='newest';
const active=()=>!!(inp.value.trim()||whoVal()||guests.size);
async function more(){ moreB.hidden=true; const my=token; const batch=view.slice(shown, shown+PER); shown+=batch.length; const els=await Promise.all(batch.map(h=>moment(h).catch(()=>null))); if(my!==token) return; els.forEach(e=>{ if(e) out.appendChild(e); }); moreB.hidden=shown>=view.length; }
moreB.onclick=more;
/* type and period, counts, then who and guests, then the order (no words: newest first unless "Mais antigos") */
async function refilter(){
  const my=++token; if(!all) return; const w=whoVal(), ws=whoSet(w), r=GC.periodRange(selPeriod.value), ty=selType.value;
  const base=all.filter(h=>{ const vi=D.meta.cv[h.id]; if(ty && D.meta.vtype[vi]!==ty) return false; if(r){ const d=D.vdate[vi]; if(!d||d<r[0]||(r[1]&&d>r[1])) return false; } return true; });
  setCounts(base.map(h=>h.id));
  let L=base.filter(h=>(!ws||ws.has(h.id))&&(!guests.size||hasGuest(h.id)));
  const dir=chrono()?selSort.value:(!inp.value.trim()?'newest':'');
  /* with no words there is nothing to rank by, so "Relevância" means newest first and "Mais recentes" shows as the order in use */
  const sc=document.querySelector('.sortc'); if(sc) sc.classList.toggle('auto', !inp.value.trim() && selSort.value==='relevance');
  if(dir) L=await GC.chronoSort(L, dir); if(my!==token) return;
  if(oneB.checked){ const seen=new Set(); L=L.filter(h=>{ const vi=D.meta.cv[h.id]; if(seen.has(vi)) return false; seen.add(vi); return true; }); }
  /* the relevance badge: each passage's fused score against the first one's, only when the order is by relevance to words */
  const top=!dir&&L.length&&L[0].score>0?L[0].score:0; for(const h of L) h.rel=top&&h.score>0?h.score/top:null;
  ctx.who=w; view=L; shown=0; out.innerHTML=''; info2(); await more();
}
function info2(){
  const nv=new Set(view.map(h=>D.meta.cv[h.id])).size, q=inp.value.trim(), w=whoVal(), al=D.meta.alex;
  const filt=w||guests.size||selPeriod.value||selType.value;
  if(view.length) info.innerHTML='<b>'+fmt(view.length)+'</b> trecho'+(view.length===1?'':'s')+' em <b>'+nv+'</b> vídeo'+(nv===1?'':'s');
  else info.innerHTML=w?'Nenhum trecho '+(w==='alex'?'do Alexandre':'de convidado')+' com essa busca.':filt?'Nada encontrado com esses filtros.':'Nada encontrado.';
  const notes=[]; if(!view.length) notes.push(w?'O filtro “Quem falou” só alcança os '+al.namedVideos+' vídeos em que quem fala já tem nome. Escolha “Qualquer” para buscar em tudo.':filt?'':'Tente menos palavras ou outra forma de dizer.');
  const pm=q&&mode!=='semantic'&&lastKw?GC.phraseMiss(lastKw, view.length&&ctx.mode!=='keyword'?'Mostrando trechos parecidos pelo sentido.':''):'';
  if(pm) notes.unshift(pm);
  else if(view.length&&lastKw&&lastKw.mode==='any'&&mode!=='semantic'&&q) notes.push('Nenhum trecho tem todas as palavras; mostrando os que têm parte delas.');
  const n=notes.filter(Boolean).map(GC.esc).join(' ')+(lastNotes.length?' <span class="err">'+lastNotes.map(GC.esc).join(' ')+'</span>':'');
  rnote.innerHTML=n; rnote.hidden=!n;
  /* posts of @xandubugras on X that match the words (src/xsearch.js), only with no filter: they are his words, outside the passages */
  if(GC.X) GC.X.box($('xbox'), !filt?q:'', {n:3});
  if(q){ lat.textContent=Math.max(1,Math.round(performance.now()-t0))+' ms'; lat.hidden=false; } else lat.hidden=true;
  seeLabel();
}
/* nothing typed and no filter: every passage, newest first, so the page opens with passages already on it */
function idle(){ rtok++; document.title=TITLE0; sv.classList.remove('on'); ctx={toks:[], partial:false, who:'', mode:'keyword'}; lastKw=null; lastNotes=[]; all=[]; for(let id=0;id<D.meta.N;id++) all.push({id}); return refilter(); }
async function run(opts={}){
  const q=inp.value.trim(), live=!!opts.live;
  if(active()){ sv.classList.add('on'); info.textContent='Buscando…'; seeLabel(); } await data();
  if(!active()) return idle();
  const my=++rtok; sv.classList.add('on'); moreB.hidden=true; info.textContent='Buscando…'; seeLabel(); lastNotes=[]; lastKw=null; t0=performance.now();
  document.title=q?q+' · Busca · ondefalou':TITLE0;
  /* no words: every passage, for the "Quem falou" or guest choice */
  if(!q){ ctx={toks:[], partial:false, who:whoVal(), mode:'keyword'}; all=[]; for(let id=0;id<D.meta.N;id++) all.push({id}); return refilter(); }
  const type=selType.value||null, notes=[]; const useG=!live && !!GC.getKey() && D.meta.gvec.coverage>0;
  try{
    if(chrono()){ const kw=await GC.kwSearch(q,{type,pool:true}); if(my!==rtok) return; lastKw=kw; ctx={toks:kw.toks||[], partial:kw.partial, who:whoVal(), mode:'keyword'}; all=kw.hits.map(h=>({id:h.id,via:'keyword',score:h.score})); return refilter(); }
    let kw={hits:[],toks:[]}; const sems=[], jobs=[]; const status=m=>{ if(my===rtok && !out.children.length) info.textContent=m; };
    const kwP = mode!=='semantic' ? GC.kwSearch(q,{type,limit:1000}).then(r=>{ kw=r; }) : Promise.resolve();
    if(mode!=='keyword'){
      /* while typing, meaning comes only from the server; the on-device model (about 118 MB) waits for Enter or a chip */
      if(live){ if(GC.semApi && !apiDown) jobs.push(GC.semApi(q,{type,limit:200,period:selPeriod.value}).then(r=>{ r.name='semantic'; sems.push(r); GC.semVia='server'; }).catch(()=>{ apiDown=true; })); }
      else jobs.push(GC.semLocal(q,{type,onStatus:status,limit:200,period:selPeriod.value}).then(r=>{ r.name='semantic'; sems.push(r); }).catch(e=>notes.push('A busca por sentido não carregou neste navegador ('+String(e.message).slice(0,80)+').')));
      if(useG) jobs.push(GC.semGemini(q,{type,limit:100}).then(r=>{ r.name='gemini'; sems.push(r); }).catch(e=>notes.push('Gemini: '+String(e.message).slice(0,100))));
    }
    const semP=Promise.all(jobs); await kwP; if(my!==rtok) return; lastKw=kw;
    if(mode==='semantic') kw.toks=GC.expandStems(GC.queryStems(q)).filter(t=>t.length>2);
    ctx={toks:kw.toks||[], partial:kw.partial, who:whoVal(), mode};
    const show=async (list, m, extra=[])=>{ ctx.mode=m; all=list; lastNotes=notes.concat(extra); await refilter(); };
    const kwList=()=>GC.kwRank(kw).map(h=>({id:h.id,via:'keyword',score:h.score}));
    if(mode==='keyword') return show(kwList(),'keyword');
    const quick=await Promise.race([semP.then(()=>true), new Promise(r=>setTimeout(()=>r(false),1500))]); if(my!==rtok) return;
    if(!quick && mode==='hybrid'){
      await show(kwList(),'keyword',['Carregando a busca por sentido; a lista vai se completar sozinha.']);
      await semP; if(my!==rtok) return;
      if(GC.miniOpen() || out.querySelector('.ctx:not([hidden])')){ rnote.innerHTML='Busca por sentido pronta: <button type="button" class="linkbtn" id="rerun">atualizar resultados</button>'; rnote.hidden=false; const rr=$('rerun'); if(rr) rr.onclick=()=>run(); return; }
    } else if(!quick){ await semP; if(my!==rtok) return; }
    if(!sems.length && mode==='hybrid'){ await show(kwList(),'keyword'); semNote(); return; }
    const fused=mode==='semantic'?GC.rrf(sems):GC.hybridRank(kw, sems);
    await show(fused.map(x=>({id:x.id,via:[...new Set(x.via)].join(' '),score:x.score})), mode); semNote();
  }catch(e){ if(my===rtok){ rnote.innerHTML='<span class="err">'+GC.esc(e.message)+'</span>'; rnote.hidden=false; } }
}

/* ---------- controls ---------- */
let deb=null;
form.addEventListener('submit',e=>{ e.preventDefault(); clearTimeout(deb); syncURL(); run(); if(typeof matchMedia==='function' && matchMedia('(pointer:coarse)').matches && inp.blur) inp.blur(); });
/* typing searches as you go */
inp.addEventListener('input',()=>{ clearTimeout(deb); deb=setTimeout(()=>{ syncURL(); run({live:true}); }, 300); });
const filterChanged=()=>{ gfCount(); syncURL(); if(!active()) { if(sv.classList.contains('on')||!all) idle(); else refilter(); } else if(all) refilter(); else run(); };
document.querySelectorAll('input[name="who"]').forEach(r=>r.addEventListener('change',filterChanged));
gf.addEventListener('change',e=>{ const b=e.target; if(!b||b.type!=='checkbox') return; if(b.checked) guests.add(b.value); else guests.delete(b.value); gfCount(); filterChanged(); });
/* ---------- Filtros: a bottom sheet under 1024px (the left column from 1024px) and the active filters as chips ----------
   The sheet is a modal dialog while open: the page behind is dimmed and does not scroll, Tab stays inside, and the close button,
   a tap on the dim backdrop, Escape and "Ver N trechos" close it and give the focus back to "Filtros". Limpar clears Quem falou,
   Período, Tipo and the guests (not the words, the order or "Um por episódio"). */
const filt=$('filt');
/* the sheet's header, footer and backdrop only work with this script, so it adds them here (the home page HTML stays small) */
if(filt){ filt.setAttribute('aria-label','Filtros'); const h=document.createElement('div'); h.className='fsh-h'; h.innerHTML='<h2 class="fsh-t" id="fsh-t">Filtros</h2><button type="button" id="fclose" class="fsh-x" aria-label="Fechar filtros"><span aria-hidden="true">×</span></button>'; filt.prepend(h);
  const f=document.createElement('div'); f.className='fsh-f'; f.innerHTML='<button type="button" id="fclear" class="fsh-clr" disabled>Limpar</button><button type="button" id="fsee" class="fsh-go">Ver resultados</button>'; filt.append(f);
  const k=document.createElement('div'); k.className='fback'; k.id='fback'; k.hidden=true; sv.append(k); }
const ftog=$('ftog'), fback=$('fback'), fclose=$('fclose'), fclear=$('fclear'), fsee=$('fsee'), fchips=$('fchips'); if(fchips) fchips.setAttribute('aria-label','Filtros ativos');
const narrowQ=typeof matchMedia==='function'?matchMedia('(max-width:1023px)'):null, narrow=()=>!!(narrowQ&&narrowQ.matches);
const sheetOpen=()=>sv.classList.contains('fopen');
function seeLabel(){ if(!fsee) return; const n=D&&!/Buscando/.test(info.textContent)?view.length:0; fsee.textContent=n?'Ver '+fmt(n)+' trecho'+(n===1?'':'s'):'Ver resultados'; }
function openSheet(){ if(!filt||!narrow()) return; sv.classList.add('fopen'); ftog.setAttribute('aria-expanded','true');
  filt.setAttribute('role','dialog'); filt.setAttribute('aria-modal','true'); filt.setAttribute('aria-labelledby','fsh-t');
  if(fback) fback.hidden=false; document.documentElement.classList.add('fsheet-lock'); seeLabel(); if(fclose) fclose.focus(); }
function closeSheet(refocus=true){ if(!filt) return; const was=sheetOpen(); sv.classList.remove('fopen'); if(ftog) ftog.setAttribute('aria-expanded','false');
  ['role','aria-modal','aria-labelledby'].forEach(a=>filt.removeAttribute(a)); if(fback) fback.hidden=true; document.documentElement.classList.remove('fsheet-lock');
  if(was&&refocus&&narrow()&&ftog) ftog.focus(); }
if(ftog) ftog.addEventListener('click',()=>{ if(sheetOpen()) closeSheet(); else openSheet(); });
if(fclose) fclose.addEventListener('click',()=>closeSheet());
if(fback) fback.addEventListener('click',()=>closeSheet());
if(fsee) fsee.addEventListener('click',()=>closeSheet());
document.addEventListener('keydown',e=>{ if(!sheetOpen()) return;
  if(e.key==='Escape'){ if(e.preventDefault) e.preventDefault(); closeSheet(); return; }
  if(e.key!=='Tab') return;
  const f=[...filt.querySelectorAll('button,input,select,a[href]')].filter(el=>!el.disabled&&el.getClientRects&&el.getClientRects().length); if(!f.length) return;
  const a=document.activeElement, inside=!!(a&&a.closest&&a.closest('#filt'));
  if(e.shiftKey&&(a===f[0]||!inside)){ e.preventDefault(); f[f.length-1].focus(); } else if(!e.shiftKey&&(a===f[f.length-1]||!inside)){ e.preventDefault(); f[0].focus(); } });
/* opened on a phone, then the window grows past 1024px: the left column is back, so no backdrop and no scroll lock */
if(narrowQ&&narrowQ.addEventListener) narrowQ.addEventListener('change',()=>{ if(!narrow()&&sheetOpen()) closeSheet(false); });
const optText=sel=>{ const o=[...sel.options].find(x=>x.value===sel.value); return o?o.textContent:sel.value; };
function renderChips(){ if(!fchips) return; const L=[], w=whoVal();
  if(w) L.push(['who','',w==='alex'?'Só Alexandre':'Só convidados']);
  if(selPeriod.value) L.push(['period','',optText(selPeriod)]);
  if(selType.value) L.push(['type','',optText(selType)]);
  for(const g of guests) L.push(['guest',g,g]);
  fchips.innerHTML=L.map(([k,v,l])=>'<li><button type="button" class="fchip" data-k="'+k+'" data-v="'+GC.esc(v)+'" aria-label="Remover filtro: '+GC.esc(l)+'"><span class="fchip-l">'+GC.esc(l)+'</span><span class="fchip-x" aria-hidden="true">×</span></button></li>').join('')+
    (L.length>1?'<li><button type="button" class="fchip fchip-all" data-k="all">Limpar filtros</button></li>':'');
  fchips.hidden=!L.length; }
/* one filter off (k = who | period | type | guest, v = the guest), or all of them (k = all) */
function clearFilter(k, v){ let pool=false;
  if(k==='who'||k==='all') setWho('');
  if(k==='guest'||k==='all'){ if(k==='all') guests.clear(); else guests.delete(v); gf.querySelectorAll('input[type=checkbox]').forEach(b=>{ b.checked=guests.has(b.value); }); }
  if((k==='period'||k==='all')&&selPeriod.value){ selPeriod.value=''; pool=true; }
  if((k==='type'||k==='all')&&selType.value){ selType.value=''; pool=true; }
  if(k==='all') gq.value='';
  /* Período and Tipo change the pool of a search with words, so that runs it again; the rest only re-filters */
  if(pool&&inp.value.trim()){ gfCount(); syncURL(); run(); } else filterChanged(); }
if(fclear) fclear.addEventListener('click',()=>{ clearFilter('all'); if(fsee) fsee.focus(); });
if(fchips) fchips.addEventListener('click',e=>{ const b=e.target.closest&&e.target.closest('button.fchip'); if(!b) return;
  const i=[...fchips.querySelectorAll('button.fchip')].indexOf(b); clearFilter(b.dataset.k, b.dataset.v||'');
  /* the focus goes to the chip that took its place, else to "Filtros" (phones) or the search field */
  const left=[...fchips.querySelectorAll('button.fchip')], nx=left[Math.min(i,left.length-1)];
  if(nx) nx.focus(); else if(narrow()&&ftog) ftog.focus(); else inp.focus(); });
/* sort, period and type change the search itself when there are words (a different pool), else only the list */
selPeriod.addEventListener('change',()=>{ if(inp.value.trim()){ gfCount(); syncURL(); run(); } else filterChanged(); });
sortR.forEach(r=>r.addEventListener('change',()=>{ if(inp.value.trim()){ syncURL(); run(); } else filterChanged(); }));
oneB.addEventListener('change',()=>{ syncURL(); refilter(); });
selType.addEventListener('change',()=>{ if(inp.value.trim()){ gfCount(); syncURL(); run(); } else filterChanged(); });
/* "Experimente:" chips run in place, from a clean slate: their own words, sort and type; anyone, no guest, any time */
document.querySelectorAll('a.try-chip').forEach(a=>a.addEventListener('click',e=>{
  if(e.metaKey||e.ctrlKey||e.shiftKey||e.button) return; e.preventDefault();
  const p=new URL(a.href, location.href).searchParams; inp.value=p.get('q')||''; setWho(''); guests.clear(); gf.querySelectorAll('input[type=checkbox]').forEach(b=>{ b.checked=false; }); gfCount(); gq.value='';
  selSort.value=p.get('sort')||'relevance'; oneB.checked=false; selPeriod.value=''; selType.value=p.get('type')||''; gfCount(); mode='hybrid'; syncURL(); run();
}));
/* Compartilhar: the share sheet on phones, else copy the link to this exact search */
function toast(msg){ let t=$('toast'); if(!t){ t=document.createElement('div'); t.id='toast'; t.className='toast'; t.setAttribute('role','status'); t.setAttribute('aria-live','polite'); document.body.appendChild(t); }
  t.textContent=msg; t.hidden=false; clearTimeout(toast._t); toast._t=setTimeout(()=>{ t.hidden=true; },3200); }
$('share').addEventListener('click',async()=>{
  const s=params(), url=location.origin+'/'+(s?'?'+s:''), q=inp.value.trim();
  const coarse=typeof matchMedia==='function'&&matchMedia('(pointer:coarse)').matches;
  if(coarse&&navigator.share){ try{ await navigator.share({title:'Arquivo GigaCast', text:q?'“'+q+'” no GigaCast':'Busca no GigaCast', url}); return; }catch(e){ if(e&&e.name==='AbortError') return; } }
  try{ await navigator.clipboard.writeText(url); toast('Link copiado'); }catch(e){ toast('Não deu para copiar. O link está na barra de endereço.'); }
});
function keyUI(){ if(!$('keystate')) return; const k=GC.getKey(); $('keystate').innerHTML=k?'Chave do Gemini salva neste navegador (••••'+GC.esc(k.slice(-4))+'). <button type="button" class="linkbtn" id="keyclear">Remover</button>':''; $('keyform').hidden=!!k; const c=$('keyclear'); if(c) c.onclick=()=>{GC.setKey('');keyUI();}; }
keyUI(); if($('keysave')) $('keysave').onclick=()=>{ const k=$('keyin').value.trim(); if(k){ GC.setKey(k); $('keyin').value=''; keyUI(); if(inp.value.trim()) run(); } };
/* where the search by meaning ran: on the server (functions/api/search.js) or on this device as the fallback */
function semNote(){ const el=$('semnote'); if(!el) return; GC.meta().then(m=>{
  if(GC.semVia==='server') el.textContent='A busca por sentido roda no servidor, nos '+m.N.toLocaleString('pt-BR')+' trechos.';
  else if(GC.semVia==='device') el.textContent='A busca por sentido roda no seu aparelho (multilingual-e5-small; '+m.vec.coverage.toLocaleString('pt-BR')+' de '+m.N.toLocaleString('pt-BR')+' trechos). Na primeira vez o modelo, de uns 118 MB, é baixado e fica guardado no navegador.';
  else el.textContent=''; }); }
window.addEventListener('popstate',()=>{ fromURL(); gfCount(); run(); });
fromURL(); gfCount(); GC.searchView={run, params, view:()=>view, counts:()=>lastCounts};
await data(); if(active()) run(); else idle();
})();
/* cache buster: ondefalou.com.br kept an older /assets/busca.js?v= under this version in its edge cache */
