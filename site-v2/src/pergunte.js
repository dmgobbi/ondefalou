/* /pergunte/: ask the archive. The question box comes first; provider, key, model and "Só o Alexandre" live in the Ajustes
   popover (llm.js keeps keys in this browser only). Each answer: the text with numbered citation chips, "Trechos citados" as
   /busca/ quote cards that play in the shared player, "Compartilhar", and a quiet "Detalhes da busca".
   "Conversar com" (left): every episode, or the one in ?ep=<videoId>. With an episode on, the search only reads that episode's
   passages (keyword and meaning, on the server or on this device), the box shows "1 episódio" and the suggestions are about it.
   Speed: "Direta" (default) searches with the question itself and asks the model once, with ~12 passages, as little thinking as the
   model allows and the answer streamed as it is written; it widens the search with model-written queries only when the first search is
   thin. "Aprofundada" always widens the search and reads up to 24 passages plus episode summaries. The data the search needs is
   fetched while the page is idle. Answers are kept in this browser (25, 7 days) and, for questions about the whole archive, in a
   shared cache (/api/qa-cache), so a repeated question answers at once, with "Resposta em cache" and "Gerar nova resposta".
   IA: "Grátis (sem chave)" asks /api/ask (Cloudflare Workers AI on this site: the page sends the question and the ids of the passages
   it found, the server writes the prompt and streams the answer), so anyone can ask at once; it is the default until a key is saved.
   "Minha chave (BYOK)" calls the visitor's own provider straight from this browser. The choice is kept in this browser. */
(async function(){
const $=id=>document.getElementById(id); const L=GC.LLM, A=GC.Answer; const chat=$('chat'); const hist=[]; let turns=0, busy=false;
/* ---------- Ajustes ---------- */
const OTHER='__outro'; let modelOther=false; /* "Outro modelo…" chosen, waiting for an ID */
$('prov').innerHTML=L.ORDER.map(p=>'<option value="'+p+'">'+GC.esc(L.PROVIDERS[p].label)+'</option>').join('');
/* ---------- IA: free (/api/ask, no key) or the visitor's own key; the default is free until a key is saved ---------- */
const ACC_KEY='gc_ask_access';
function access(){ let v=''; try{ v=localStorage.getItem(ACC_KEY)||''; }catch(e){} return v==='free'||v==='byok'?v:(L.ready()?'byok':'free'); }
const isFree=()=>access()==='free', canAsk=()=>isFree()||L.ready();
function setAccess(v){ try{ localStorage.setItem(ACC_KEY, v); }catch(e){} setUI(); }
/* touching the key settings while in BYOK keeps BYOK (switching provider must not drop to free because that provider has no key yet) */
function keepByok(){ if(!isFree()){ try{ localStorage.setItem(ACC_KEY, 'byok'); }catch(e){} } }
function setUI(){
  const p=L.provider(), P=L.PROVIDERS[p], k=L.getKey(p), free=isFree(), ready=free||L.ready(p);
  document.querySelectorAll('#access button').forEach(b=>b.setAttribute('aria-pressed', String(b.dataset.acc===(free?'free':'byok'))));
  $('acch').textContent=free?'Sem chave e sem cadastro. Até 10 perguntas por hora.':(L.ready(p)?'Com '+P.label+', direto deste navegador.':'Salve a sua chave em Ajustes.');
  $('byokf').hidden=free; $('freef').hidden=!free; $('aq').maxLength=free?L.FREE.maxQ:500;
  $('prov').value=p; $('basef').hidden=p!=='custom'; if(document.activeElement!==$('base')) $('base').value=L.getBase();
  $('keyl').textContent=P.keyOptional?'Chave da API (opcional)':'Chave da API do '+P.short; $('keyin').placeholder=P.placeholder;
  $('keyform').hidden=!!k;
  $('keystate').innerHTML=k?'Chave salva neste navegador (••••'+GC.esc(k.slice(-4))+'). <button type="button" class="linkbtn" id="keyclear">Remover</button>':'';
  const c=$('keyclear'); if(c) c.onclick=()=>{ L.setKey(p,''); setUI(); $('keyin').focus(); };
  $('keyhint').innerHTML=GC.esc(P.keyHint)+(P.keyUrl?' <a href="'+P.keyUrl+'" target="_blank" rel="noopener">'+(p==='gemini'?'Pegar uma chave grátis':'Criar uma chave')+'</a>':'');
  /* Modelo: a real list of the provider's curated models plus "Outro modelo…", which opens a field for any model ID */
  const m=L.getModel(p), listed=P.models.includes(m), other=!P.models.length||!listed||modelOther;
  $('models').innerHTML=P.models.map(x=>'<option value="'+GC.esc(x)+'">'+GC.esc(L.modelName(x))+'</option>').join('')+'<option value="'+OTHER+'">Outro modelo…</option>';
  $('models').value=other?OTHER:m; $('models').hidden=!P.models.length;
  $('model').hidden=!other; if(document.activeElement!==$('model')) $('model').value=other&&listed&&modelOther?'':m;
  $('model').placeholder=p==='custom'?'nome do modelo, ex.: qwen3':'ID exato do modelo';
  $('modh').textContent=other?(P.models.length?'Digite o ID como o provedor escreve.':'O nome que o seu servidor usa para o modelo.'):'ID: '+m;
  $('sets').classList.toggle('on',ready); $('setl').textContent=free?'Grátis · sem chave':ready?P.short:'Conectar uma chave';
  $('sets').setAttribute('aria-label','Ajustes: '+(free?'modo grátis, sem chave':ready?P.label+' conectado':'nenhuma chave salva')+'. Chave, modelo e filtro');
}
$('prov').onchange=()=>{ modelOther=false; keepByok(); L.setProvider($('prov').value); $('basee').textContent=''; setUI(); };
$('keysave').onclick=()=>{ const v=$('keyin').value.trim(); if(!v) return $('keyin').focus(); keepByok(); L.setKey(L.provider(),v); $('keyin').value=''; setUI(); preconnect(); };
$('keyin').addEventListener('keydown',e=>{ if(e.key==='Enter'){ e.preventDefault(); $('keysave').onclick(); } });
$('models').onchange=()=>{ const v=$('models').value; if(v===OTHER){ modelOther=true; setUI(); $('model').focus(); return; } modelOther=false; L.setModel(L.provider(), v); setUI(); };
$('model').onchange=()=>{ const v=$('model').value.trim().slice(0,80); if(!v) return; L.setModel(L.provider(), v); modelOther=false; setUI(); };
$('base').onchange=()=>{ const v=$('base').value.trim(), bad=v?L.checkBase(v, location.origin):''; $('basee').textContent=bad; if(!bad) L.setBase(v); setUI(); };
const setd=$('setd');
function openSettings(focus){ setd.open=true; const el=focus||(isFree()?$('onlyalex'):!L.getKey()&&L.provider()!=='custom'?$('keyin'):$('prov')); setTimeout(()=>el.focus(),0); }
document.querySelectorAll('#access button').forEach(b=>b.onclick=ev=>{ ev.stopPropagation(); setAccess(b.dataset.acc); if(b.dataset.acc==='byok'){ if(!L.ready()) openSettings(); else preconnect(); } });
document.addEventListener('keydown',e=>{ if(e.key==='Escape' && setd.open && !GC.miniOpen()){ setd.open=false; $('sets').focus(); } });
document.addEventListener('click',e=>{ if(setd.open && e.target && e.target.closest && !e.target.closest('#setd')) setd.open=false; });
setUI();
const pre=new URLSearchParams(location.search).get('q'); if(pre) $('aq').value=pre.slice(0,$('aq').maxLength>0?$('aq').maxLength:500);
/* ---------- Conversar com: all episodes or one ---------- */
const EP={vid:'', title:'', on:false};
function epUI(){
  $('conv-all').setAttribute('aria-pressed', String(!EP.on)); const c=$('conv-ep'); c.hidden=!EP.vid; c.setAttribute('aria-pressed', String(EP.on));
  $('eppill').hidden=!EP.on; if(!turns){ $('sug').hidden=EP.on; $('sugep').hidden=!EP.on; }
  $('aq').placeholder=EP.on?'Pergunte sobre este episódio…':'Pergunte sobre qualquer live ou episódio…';
  const u=new URL(location.href); if(EP.on) u.searchParams.set('ep',EP.vid); else u.searchParams.delete('ep'); history.replaceState(null,'',u.pathname+u.search+u.hash);
}
{ const v=new URLSearchParams(location.search).get('ep')||'';
  if(/^[A-Za-z0-9_-]{11}$/.test(v)){ const [meta, cat]=await Promise.all([GC.meta(), GC.catalog()]); const vi=meta.vids.indexOf(v);
    if(vi>=0){ const c=cat.byId[v]||{}, n=meta.cv.reduce((a,x)=>a+(x===vi),0); EP.vid=v; EP.title=c.title||v; EP.on=true;
      $('conv-t').textContent=EP.title; $('conv-s').textContent=[c.date?GC.fmtDate(c.date):'', n.toLocaleString('pt-BR')+' trechos'].filter(Boolean).join(' · '); } }
  epUI(); }
$('conv-all').onclick=()=>{ EP.on=false; epUI(); };
$('conv-ep').onclick=()=>{ EP.on=!EP.on; epUI(); };
/* ---------- Modo: Direta (default) or Aprofundada, saved in this browser ---------- */
const MODE_KEY='gc_ask_mode';
function getMode(){ try{ return localStorage.getItem(MODE_KEY)==='aprofundada'?'aprofundada':'direta'; }catch(e){ return 'direta'; } }
function modeUI(){ const m=getMode(); document.querySelectorAll('#modes button').forEach(b=>b.setAttribute('aria-pressed', String(b.dataset.mode===m)));
  $('modeh').textContent=m==='direta'?'Mais rápida: os trechos mais fortes, resposta em segundos.':'Busca mais ampla e mais trechos. Demora mais.'; }
document.querySelectorAll('#modes button').forEach(b=>b.onclick=ev=>{ ev.stopPropagation(); try{ b.dataset.mode==='direta'?localStorage.removeItem(MODE_KEY):localStorage.setItem(MODE_KEY, b.dataset.mode); }catch(e){} modeUI(); });
modeUI();
/* ---------- warm-up: what an answer needs is fetched while the visitor reads and types; the provider's connection is opened early ---------- */
function preconnect(){ if(isFree() || !L.ready()) return; const o=L.origin(); if(!o || /^http:/.test(o) || document.querySelector('link[rel="preconnect"][href="'+o+'"]')) return;
  const l=document.createElement('link'); l.rel='preconnect'; l.href=o; l.crossOrigin='anonymous'; document.head.appendChild(l); }
const idle=f=>(typeof requestIdleCallback==='function'?requestIdleCallback(f,{timeout:1200}):setTimeout(f,200));
idle(()=>{ const q=x=>x.catch(()=>{}); q(GC.meta()); q(GC.catalog()); q(GC.json('/data/search/chapters.json')); q(GC.ctx()); preconnect(); });
/* ---------- retrieval: the question (plus, when widened, the model's search queries), keyword + by meaning, fused ---------- */
/* ep: one video id, or ''. Across the archive at most `cap` passages come from one video; inside one episode there is no such cap, and
   when the searches find fewer than k passages the rest is filled with passages spread evenly through the episode, so "resuma
   esta conversa" reads the whole conversation and not only where the words matched. Returns {chunks, strong}: strong counts the
   picked passages that keyword and meaning search both found, or that hold at least 60% of the question's own words: the sign that
   the question alone was enough. */
async function retrieve(question, queries, only, ep, o={}){
  const K=o.k||24, CAP=o.cap||4;
  const all=[question,...queries].slice(0,4); const lists=[]; const M0=await GC.meta(); const gem=M0.gvec.coverage>0 && !!GC.getKey();
  let epIds=null; if(ep){ const vi=M0.vids.indexOf(ep); epIds=[]; for(let id=0;id<M0.N;id++) if(M0.cv[id]===vi && (!only||only.has(id))) epIds.push(id); only=new Set(epIds); }
  const who=$('onlyalex').checked?'alex':'';
  let cov=()=>0, miss='';
  await Promise.all(all.map(async (q,qi)=>{ try{ const [k,s,g]=await Promise.all([GC.kwSearch(q,{limit:40,only}), GC.semLocal(q,{limit:40,only,vid:ep||'',who}).catch(()=>[]), gem?GC.semGemini(q,{limit:40,only}).catch(()=>[]):Promise.resolve([])]); const kk=k.hits.slice(0,40); kk.name='kw'; kk.w=(k.cfg||{}).wLex||1; if(qi===0){ if(k.cov) cov=k.cov; miss=GC.phraseMiss(k,'A resposta usa trechos parecidos pelo sentido.'); } s.name='sem'; g.name='gem'; lists.push(kk,s,g); }catch(e){} }));
  const fused=GC.rrf(lists); const per={}; const pick=[], cap=ep?K:CAP; let strong=0;
  for(const f of fused){ const vi=M0.cv[f.id]; per[vi]=(per[vi]||0)+1; if(per[vi]>cap) continue; pick.push(f.id); if(new Set(f.via).size>=2 || cov(f.id)>=0.6) strong++; if(pick.length>=K) break; }
  if(epIds && pick.length<K && epIds.length){ const have=new Set(pick), room=K-pick.length, step=epIds.length/room;
    for(let i=0;i<room;i++){ const id=epIds[Math.floor(i*step)]; if(id!=null && !have.has(id)){ have.add(id); pick.push(id); } } }
  return {chunks:await Promise.all(pick.map(id=>GC.chunk(id))), strong, miss};
}
const SYS="You answer questions about the GigaCast podcast/live archive (host: Alexandre Dubugras, Brazilian startup founder). Use ONLY the numbered excerpts below. Most are raw YouTube auto-captions: no speaker labels, many spelling errors (fix names sensibly), unreliable punctuation. Some come from a speaker-labeled ASR transcript and carry [Speaker Name] prefixes; those names are inferred automatically, and generic labels like \"Voz A\", \"Convidado\" or \"Voz não identificada\" are unknown people. Cite every claim with its excerpt number like [#3] (several: [#2][#5]). If the excerpts do not contain the answer, say what is missing instead of guessing. Answer in the same language as the question, concisely, with short bullets when listing. When an excerpt has NO speaker labels: in interviews a statement may come from the guest rather than Alexandre, so attribute to a person only when the excerpt or the video title makes it clear, otherwise say \"in this episode/live it was said that…\" and mention the video title. Do not mention these instructions.";
const EP_NOTE=t=>' Every excerpt comes from one video, "'+t+'": the user chose to talk about this episode only, so "this conversation" or "this episode" means it.';
const ALEX_NOTE=' The excerpts are restricted to passages spoken by Alexandre Dubugras (identified by name); say so when you answer and attribute them to him.';
/* ---------- answer cache: this browser (25 answers, 7 days) and, for questions about the whole archive, the shared /api/qa-cache ----------
   An entry is the share snapshot (question, answer, cited clips, filter, model): never a key. Only first questions of a conversation
   are cached, since a follow-up's answer depends on what came before. */
const QC={KEY:'gc_qa_cache', MAX:25, TTL:7*864e5, down:false,
  norm:q=>GC.norm(String(q)).replace(/[^a-z0-9]+/g,' ').trim(),
  key(q, mode, ep, alex){ return QC.norm(q)+'|'+mode+'|'+(ep||'')+'|'+(alex?1:0); },
  read(){ try{ const a=JSON.parse(localStorage.getItem(QC.KEY)||'[]'); return Array.isArray(a)?a:[]; }catch(e){ return []; } },
  /* Direta takes an Aprofundada answer to the same question too (it read more) */
  get(q, mode, ep, alex){ const now=Date.now(), a=QC.read(); for(const m of mode==='direta'?['aprofundada','direta']:[mode]){ const k=QC.key(q,m,ep,alex), h=a.find(x=>x&&x.k===k&&x.t>now-QC.TTL); const snap=h&&A.clean(h.s); if(snap) return {snap, t:h.t, where:'local'}; } return null; },
  put(q, mode, ep, alex, snap){ if(A.KEYLIKE.test(JSON.stringify(snap))) return; const k=QC.key(q,mode,ep,alex), now=Date.now();
    const a=[{k, t:now, s:snap}, ...QC.read().filter(x=>x&&x.k!==k&&x.t>now-QC.TTL)].slice(0,QC.MAX);
    try{ localStorage.setItem(QC.KEY, JSON.stringify(a)); }catch(e){ try{ localStorage.setItem(QC.KEY, JSON.stringify(a.slice(0,5))); }catch(_){} } },
  /* the shared cache answers in well under a second or is skipped; a plain static server (404) turns it off for this visit */
  async remote(q, mode){ if(QC.down) return null; const ac=typeof AbortController!=='undefined'?new AbortController():null; const tm=setTimeout(()=>ac&&ac.abort(), QC.TIMEOUT||1500);
    try{ const r=await fetch('/api/qa-cache?'+new URLSearchParams({q:QC.norm(q), mode}),{signal:ac&&ac.signal, headers:{accept:'application/json'}});
      if(!r.ok){ if(r.status===404||r.status===503) QC.down=true; return null; } const j=await r.json(); const snap=j&&j.hit&&A.clean(j.snap);
      return snap?{snap, t:Date.parse(j.created_at)||0, where:'shared'}:null; }
    catch(e){ return null; } finally{ clearTimeout(tm); } },
  publish(q, mode, snap){ if(QC.down || A.KEYLIKE.test(JSON.stringify(snap)+q)) return;
    fetch('/api/qa-cache',{method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({q:QC.norm(q), mode, snap})}).then(r=>{ if(r.status===404||r.status===503) QC.down=true; }).catch(()=>{}); }
};
/* a question goes to the shared cache only when it is about the whole archive and has nothing personal-looking in it */
const shareable=(q, ep, alex)=>!ep && !alex && q.length<=200 && !/@|https?:|www\.|\d{6,}/i.test(q) && !A.KEYLIKE.test(q);
async function cached(question, mode, ep, alex){
  if(hist.length) return null;
  return QC.get(question, mode, ep, alex) || (shareable(question, ep, alex) ? await QC.remote(question, mode) : null);
}
const HIT=Symbol('hit');
/* ---------- one turn ---------- */
function newTurn(question){
  const n=++turns, el=document.createElement('article'); el.className='turn'; el.id='t'+n;
  el.innerHTML='<h2 class="tq">'+GC.esc(question)+'</h2><p class="tstat" role="status">Procurando no arquivo…</p><div class="tbody"></div>';
  chat.appendChild(el); el.scrollIntoView({block:'start',behavior:'smooth'}); return el;
}
function fail(el, e){
  const st=el.querySelector('.tstat'); st.classList.add('err'); st.textContent=e.message||String(e);
  if(e.byok){ const b=document.createElement('button'); b.type='button'; b.className='linkbtn'; b.textContent='Usar minha chave'; b.onclick=ev=>{ ev.stopPropagation(); setAccess('byok'); openSettings(); }; st.append(' ',b); }
  else if(e.setup){ const b=document.createElement('button'); b.type='button'; b.className='linkbtn'; b.textContent='Abrir ajustes'; b.onclick=ev=>{ ev.stopPropagation(); openSettings(); }; st.append(' ',b); }
}
/* the model writes the search queries (JSON) with as little thinking as it allows */
async function expand(s, question){
  try{ const r=await L.generate(s,{system:'You write search queries for a transcript archive. Reply with JSON only.', messages:[{role:'user',text:'Generate 3 diverse search queries (short keyword-style phrases, Brazilian Portuguese, include likely names/terms and English jargon variants) to find passages in a Brazilian startup podcast transcript archive that answer this question. Return JSON {"queries":[...]}.\nQuestion: '+question}], json:true, fast:true});
    const j=L.looseJSON(r.text); return (j&&Array.isArray(j.queries)?j.queries:[]).filter(q=>typeof q==='string'&&q.trim()).map(q=>q.trim().slice(0,120)).slice(0,3); }
  catch(e){ if(e.setup || [400,401,403].includes(e.status)) throw e; return []; }
}
const raf=f=>(typeof requestAnimationFrame==='function'?requestAnimationFrame(f):setTimeout(f,16));
async function ask(question, opt={}){
  const mode=getMode(), onlyAlex=$('onlyalex').checked, ep=EP.on?EP.vid:'', free=isFree(), s=free?{provider:'free', model:''}:L.settings(), first=!hist.length;
  const widen=q=>free?L.freeQueries(q):expand(s, q), KD=free?16:24; /* free: at most 16 passages in Aprofundada (the server's cap) */
  const el=newTurn(question), st=el.querySelector('.tstat');
  /* the cache first: this browser at once, the shared one while the search already runs */
  const local=opt.fresh?null:(first?QC.get(question, mode, ep, onlyAlex):null); if(local) return showCached(el, local, {question});
  const remote=!opt.fresh && first && shareable(question, ep, onlyAlex) ? QC.remote(question, mode) : Promise.resolve(null);
  const hitOr=async p=>{ const [h, v]=await Promise.all([remote, p]); if(h){ showCached(el, h, {question}); throw HIT; } return v; };
  try{
    const only=onlyAlex?await GC.alexSet():null; const direta=mode==='direta';
    const ctxP=Promise.all([GC.catalog(), GC.json('/data/search/chapters.json').catch(()=>({}))]);
    let queries=[], R;
    if(direta){ R=await hitOr(retrieve(question,[],only,ep,{k:12,cap:3}));
      if(R.strong<6 && !ep){ st.textContent='Ampliando a busca…'; queries=await widen(question); if(queries.length) R=await retrieve(question,queries,only,ep,{k:12,cap:3}); } }
    else { await hitOr(null); queries=await widen(question); R=await retrieve(question,queries,only,ep,{k:KD,cap:4}); }
    let chunks=R.chunks; const [cat, chs]=await ctxP;
    if(onlyAlex){ chunks=chunks.map(c=>({...c,segs:c.segs.filter(x=>x[2]===GC.ALEX)})).filter(c=>c.segs.length); if(!chunks.length){ st.classList.add('err'); st.textContent='Não achei trechos do Alexandre sobre isso. O filtro só alcança os vídeos em que a voz dele já foi identificada pelo nome. Desligue “Só o Alexandre” em Ajustes para buscar em tudo.'; return; } }
    const srcs=chunks.map(c=>({c, vid:c.vid, t:c.segs[0][0], title:(cat.byId[c.vid]||{}).title||c.vid, date:(cat.byId[c.vid]||{}).date, text:(()=>{let p=null;return c.segs.map(x=>{const pre=(x[2]&&x[2]!==p)?'['+x[2]+'] ':'';p=x[2];return pre+x[1];}).join(' ');})()}));
    const ctx=srcs.map((x,i)=>'[#'+(i+1)+'] "'+x.title+'" ('+x.date+') at '+GC.hms(x.t)+':\n'+x.text).join('\n\n');
    const vsum=direta?'':[...new Set(srcs.map(x=>x.vid))].slice(0,5).map(v=>{const c=cat.byId[v]; return c&&c.summary?'- "'+c.title+'": '+c.summary:'';}).filter(Boolean).join('\n');
    st.textContent='Lendo '+srcs.length+' trechos…';
    const messages=[...hist.slice(-6), {role:'user', text:'EXCERPTS:\n'+ctx+(vsum?'\n\nVIDEO SUMMARIES (AI-generated, for orientation only):\n'+vsum:'')+'\n\nQUESTION: '+question}];
    /* the answer appears as it is written: escaped light markdown, chips for the citations so far */
    const pfx=el.id+'c', body=el.querySelector('.tbody'); let acc='', live=null, queued=false, done=false;
    const paint=()=>{ queued=false; if(done) return; if(!live){ live=document.createElement('div'); live.className='answer streaming'; body.appendChild(live); st.textContent='Escrevendo…'; }
      const RR=A.renumber(acc.replace(/\[#?[\d\s,#]*$/,''), srcs.length); live.innerHTML=A.md(RR.text, RR.order.map((i,k)=>A.clipFrom(k+1, srcs[i].c, cat, chs, onlyAlex)), pfx); };
    const onDelta=(d,full)=>{ acc=full; if(!queued){ queued=true; raf(paint); } };
    /* free: the server reads the same passages by id and writes the same prompt; only earlier questions travel, never answers */
    const r=free?await L.freeAnswer({q:question, mode, ids:srcs.map(x=>x.c.id), alex:onlyAlex, ep, prev:hist.filter(m=>m.role==='user').slice(-3).map(m=>m.text.slice(0,L.FREE.maxQ))},{onDelta})
      :await L.generate(s,{system:SYS+(ep?EP_NOTE(EP.title):'')+(onlyAlex?ALEX_NOTE:''), messages, fast:direta},{onDelta});
    if(free) s.model=r.model;
    done=true; hist.push({role:'user',text:question},{role:'assistant',text:r.text});
    const snap=render(el, {miss:R.miss, question, ans:r.text, srcs, queries, onlyAlex, model:r.model, asked:s.model, provider:s.provider, cat, chs, mode, ep});
    if(first){ QC.put(question, mode, ep, onlyAlex, snap); if(shareable(question, ep, onlyAlex) && snap.cited_clips.length) QC.publish(question, mode, snap); }
  }catch(e){ if(e!==HIT) fail(el, e); }
}
function snapOf(o, R, clips){ return {question:o.question.slice(0,500), answer_markdown:R.text.slice(0,8000), cited_clips:clips, only_alex:!!o.onlyAlex, model:String(o.model).slice(0,80)}; }
const MODE_NAME={direta:'Direta', aprofundada:'Aprofundada'};
function render(el, o){
  const pfx=el.id+'c', R=A.renumber(o.ans, o.srcs.length);
  const clips=R.order.map((i,k)=>A.clipFrom(k+1, o.srcs[i].c, o.cat, o.chs, o.onlyAlex));
  const cited=new Set(R.order), rest=o.srcs.filter((x,i)=>!cited.has(i));
  const P=o.provider==='free'?L.FREE:L.PROVIDERS[o.provider];
  const st=el.querySelector('.tstat'); if(st) st.remove();
  el.querySelector('.tbody').innerHTML=(o.miss?'<p class="small pmiss" role="note">'+GC.esc(o.miss)+'</p>':'')+'<div class="answer">'+A.md(R.text, clips, pfx)+'</div>'+citedHTML(clips, pfx)+actHTML(el)+
    '<details class="dets"><summary>Detalhes da busca</summary><div class="dets-in">'+
      '<p><span class="dl">Buscas feitas</span> '+[o.question,...o.queries].slice(0,4).map(q=>'<a href="/busca/?q='+encodeURIComponent(q)+'">'+GC.esc(q)+'</a>').join('<span class="sep" aria-hidden="true"> · </span>')+'</p>'+
      '<p><span class="dl">Modelo</span> '+GC.esc(o.model)+' ('+GC.esc(P.label)+')'+(o.model!==o.asked?'. O modelo escolhido estava sem cota, então usei outro':'')+(o.onlyAlex?'. Só trechos do Alexandre':'')+'. Modo '+(MODE_NAME[o.mode]||'Direta')+'.</p>'+
      (rest.length?'<p class="dl">Outros '+rest.length+' trechos consultados, não citados</p><ol class="rest">'+rest.map(x=>'<li><a class="tc" href="/v/'+x.vid+'/?t='+Math.floor(x.t)+'">'+GC.hms(x.t)+'</a> <b>'+GC.esc(x.title)+'</b><br><span>'+GC.esc(x.text.slice(0,200))+'…</span></li>').join('')+'</ol>':'')+
    '</div></details>';
  const snap=snapOf(o, R, clips);
  A.shareButton(el.querySelector('.shareb'), ()=>snap, el.querySelector('.shbox'));
  A.wire(el); xAside(el, o.question, o.ep); return snap;
}
const citedHTML=(clips, pfx)=>clips.length?'<section class="cited" aria-labelledby="'+pfx+'h"><h3 class="ch3" id="'+pfx+'h">Trechos citados</h3><ol class="quotes">'+A.cardsHTML(clips, pfx)+'</ol></section>':'<p class="small">A resposta não citou nenhum trecho.</p>';
const actHTML=el=>'<div class="tact"><button type="button" class="shareb"><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 10V2M5 5l3-3 3 3M3 9v4h10V9" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>Compartilhar</button><p class="shbox" id="'+el.id+'sh" hidden></p></div>';
/* a cached answer: the same answer, cards and Compartilhar, with "Resposta em cache" and "Gerar nova resposta" (asks again, free or with the visitor's own key) */
const MES=['jan.','fev.','mar.','abr.','maio','jun.','jul.','ago.','set.','out.','nov.','dez.'];
function showCached(el, hit, o){
  const snap=hit.snap, pfx=el.id+'c', d=new Date(hit.t);
  const st=el.querySelector('.tstat'); if(st) st.remove();
  el.querySelector('.tbody').innerHTML='<p class="cbadge"><span class="cpill">Resposta em cache</span><span class="cwhen">'+(hit.t?GC.esc(d.getDate()+' '+MES[d.getMonth()]+(snap.model?' · '+snap.model:'')):GC.esc(snap.model||''))+'</span><button type="button" class="linkbtn regen">Gerar nova resposta</button></p>'+
    '<div class="answer">'+A.md(snap.answer_markdown, snap.cited_clips, pfx)+'</div>'+citedHTML(snap.cited_clips, pfx)+actHTML(el);
  const hi=hist.length; hist.push({role:'user',text:o.question},{role:'assistant',text:snap.answer_markdown});
  A.shareButton(el.querySelector('.shareb'), ()=>snap, el.querySelector('.shbox'));
  el.querySelector('.regen').onclick=ev=>{ ev.stopPropagation(); if(busy) return; if(!canAsk()){ openSettings(); return; }
    if(hist.length===hi+2) hist.splice(hi,2); el.remove(); busy=true; $('ask').disabled=true; ask(o.question,{fresh:true}).finally(()=>{ busy=false; $('ask').disabled=false; }); };
  A.wire(el); xAside(el, o.question, EP.on?EP.vid:'');
}
/* posts of @xandubugras on X about the question (src/xsearch.js), under the cited passages: shown, never sent to the model, so the [#N] citations stay passages only */
function xAside(el, question, ep){ if(!GC.X || ep) return; const b=document.createElement('aside'); b.className='xbox xbox-ask'; b.hidden=true; b.setAttribute('aria-label','Posts de @xandubugras no X');
  try{ const at=el.querySelector('.tact'); if(at&&at.before) at.before(b); else el.querySelector('.tbody').appendChild(b); GC.X.box(b, question, {n:3, title:'Também no X, @xandubugras escreveu'}).catch(()=>{}); }catch(e){} }
/* ---------- the form ---------- */
function submit(){ const q=$('aq').value.trim(); if(!q||busy) return;
  /* Minha chave without a key yet: a cached answer still shows; otherwise Ajustes opens and the question stays in the box */
  if(!canAsk()){ busy=true; cached(q, getMode(), EP.on?EP.vid:'', $('onlyalex').checked).then(hit=>{ if(!hit){ openSettings(); return; } $('aq').value=''; $('sug').hidden=true; $('sugep').hidden=true; showCached(newTurn(q), hit, {question:q}); }).finally(()=>{ busy=false; }); return; }
  if(isFree() && q.length>L.FREE.maxQ){ A.toast('No modo grátis a pergunta vai até '+L.FREE.maxQ+' caracteres.'); return; }
  $('aq').value=''; $('sug').hidden=true; $('sugep').hidden=true; busy=true; $('ask').disabled=true; setd.open=false;
  ask(q).finally(()=>{ busy=false; $('ask').disabled=false; }); }
$('askf').addEventListener('submit',e=>{ e.preventDefault(); submit(); });
$('aq').addEventListener('keydown',e=>{ if(e.key==='Enter'&&!e.shiftKey){ e.preventDefault(); submit(); } });
document.querySelectorAll('#sug button,#sugep button').forEach(b=>b.onclick=ev=>{ ev.stopPropagation(); $('aq').value=b.dataset.q; submit(); });
GC._ask={ask, render, retrieve, setUI, EP, QC, getMode, access, setAccess};
})();
