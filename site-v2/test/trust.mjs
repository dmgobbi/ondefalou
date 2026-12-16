// Trust checks: neutral speaker labels everywhere, matching counts, license + owner, and the "Quem falou" filter. BASE=http://127.0.0.1:8765 node test/trust.mjs
import puppeteer from 'puppeteer-core';
const BASE=process.env.BASE||'http://127.0.0.1:8765'; const out=[]; const ok=(n,c,d='')=>console.log((c?'PASS ':'FAIL ')+n+(d?' — '+d:'')); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const txt=async u=>{ const r=await fetch(BASE+u); return {s:r.status, t:await r.text()}; };
const strip=h=>h.replace(/<script[\s\S]*?<\/script>/g,'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
// 1. no raw labels on any speaker-labeled episode page
const idx=JSON.parse((await txt('/data/segments-speaker-labeled/index.json')).t); const raw=/\bVoz\s+\d|\bSpeaker\s+(?:p\d+_)?S[A-Z0-9]+\b|\bGuest\s+\d\b|\bUnknown\b|\bSpk\s*\d/;
let bad=[]; for(const v of idx.videos){ const {t}=await txt('/v/'+v.video_id+'/'); const m=strip(t).match(raw); if(m) bad.push(v.video_id+': '+m[0]); }
ok('no raw speaker labels on '+idx.videos.length+' speaker-labeled episode pages', bad.length===0, bad.slice(0,5).join('; '));
const e100=(await txt('/v/oYymRO6A81I/')).t; ok('#100 (Henrique Dubugras) shows the voiceprint-identified names Henrique Dubugras and Alexandre Dubugras, no Voz 0 / Voz 1, no raw Speaker labels', /Henrique Dubugras/.test(e100)&&/Alexandre Dubugras/.test(e100)&&!/Voz [01]\b/.test(e100)&&!/Speaker/.test(strip(e100)));
// 2. counts
const home=strip((await txt('/')).t); const cat=JSON.parse((await txt('/data/catalog.json')).t);
const nAll=cat.videos.length, nTx=cat.videos.filter(v=>v.hasTranscript).length;
const metaH=JSON.parse((await txt('/data/search/meta.json')).t), nTr=metaH.N.toLocaleString('pt-BR');
ok('home says '+nAll+' lives e episódios and '+nTr+' trechos', home.includes(nAll+' lives e episódios') && home.includes(nTr+' trechos'), (home.match(/Busque em[^.]*\./)||[''])[0]);
const epH=(await txt('/episodios/')).t, epi=strip(epH);
ok('/episodios/ header says '+nAll+' vídeos and lists every one', epi.includes(nAll+' vídeos, do mais recente') && (epH.match(/class="at"/g)||[]).length===nAll, (epH.match(/class="at"/g)||[]).length+' rows');
ok('home links the full list at /episodios/ (nav and footer)', /<nav class="mnav"[^]*?href="\/episodios\/"/.test((await txt('/')).t) && /<footer[^]*?href="\/episodios\/"/.test((await txt('/')).t));
const sobre=strip((await txt('/sobre/')).t), dados=strip((await txt('/dados/')).t);
ok('/sobre/ explains '+nAll+' vídeos / '+nTx+' com transcrição', sobre.includes(nAll+' vídeos')&&sobre.includes(nTx+' têm transcrição'));
// 3. data page
const meta=JSON.parse((await txt('/data/search/meta.json')).t);
ok('/dados/ shows on-device vectors '+meta.vec.coverage.toLocaleString('pt-BR')+' and no "0 vetores"', dados.includes(meta.vec.coverage.toLocaleString('pt-BR')+' vetores') && !/(^|\s)0 vetores/.test(dados) && !dados.includes('gemini-embedding-2'));
// 4. license + owner
ok('/dados/ has CC BY 4.0 and MIT', /CC BY 4\.0/.test(dados)&&/MIT/.test(dados)); ok('/sobre/ has CC BY 4.0, MIT and Daniel Gobbi as builder/maintainer', /CC BY 4\.0/.test(sobre)&&/licença MIT/.test(sobre)&&/feito e é mantido por Daniel Gobbi/.test(sobre)&&/projeto independente de fã/.test(sobre));
ok('/data/LICENSE.txt is CC BY 4.0', /Attribution 4\.0 International/.test((await txt('/data/LICENSE.txt')).t));
// 4c. /estatisticas/: every number is counted from the archive. The page and data/estatisticas.json agree with the catalog, the search
// index, the guest directory and the topic pages; the years and months add up to the whole; every link opens a real page or search.
{ const {s:st, t:sh}=await txt('/estatisticas/'), S=JSON.parse((await txt('/data/estatisticas.json')).t), T=S.totals, sp=strip(sh), f=n=>Math.round(n).toLocaleString('pt-BR');
  const gdir=strip((await txt('/convidados/')).t);
  ok('/estatisticas/ 200, index, follow, and its totals match the catalog ('+T.videos+' vídeos, '+T.episodes+' episódios, '+T.lives+' lives, '+f(T.chunks)+' trechos)', st===200 && sh.includes('content="index, follow"') &&
    T.videos===nAll && T.episodes===cat.stats.episodes && T.lives===cat.stats.lives && T.chunks===metaH.N && T.withTranscript===nTx && sp.includes(f(T.videos)+' vídeos') && sp.includes(f(T.chunks)+' trechos buscáveis'));
  ok('/estatisticas/ video hours = sum of the catalog durations ('+f(T.videoHours)+' h)', Math.abs(T.videoHours - cat.videos.reduce((a,v)=>a+(v.dur||0),0)/3600)<0.01 && sp.includes(f(T.videoHours)+' horas de conversa') && sp.includes('horas de vídeo '+f(T.videoHours)));
  ok('/estatisticas/ years and months add up to every video ('+S.years.map(y=>y.year+':'+(y.episodes+y.lives)).join(' ')+')', S.years.reduce((a,y)=>a+y.episodes+y.lives,0)===nAll && S.months.reduce((a,m)=>a+m.videos,0)===nAll &&
    S.years.every(y=>y.episodes+y.lives===cat.videos.filter(v=>v.date.startsWith(y.year)).length) && S.years.every(y=>y.lives===cat.videos.filter(v=>v.date.startsWith(y.year)&&v.type==='live').length));
  ok('/estatisticas/ guest count = /convidados/ ('+T.guests+' pessoas, '+T.returningGuests+' voltaram)', gdir.includes(T.guests+' pessoas passaram pelo GigaCast, '+T.returningGuests+' delas') && S.guests.years.reduce((a,y)=>a+y.newGuests,0)===T.guests);
  /* every guest, theme and video link opens a page whose own count agrees */
  const bad=[];
  for (const g of S.guests.top) { const p=await txt('/convidados/'+g.k+'/'); if (p.s!==200 || !strip(p.t).includes(g.videos+' episódio')) bad.push('guest '+g.k); }
  for (const t of S.themes) { const p=await txt('/temas/'+t.tag+'/'); if (p.s!==200 || !strip(p.t).includes(t.videos+' vídeo')) bad.push('tema '+t.tag+' '+t.videos); }
  for (const r of (S.youtube?.top||[])) if (!cat.videos.some(v=>v.id===r.id)) bad.push('yt '+r.id);
  ok('/estatisticas/ guest, theme and video links open real pages with the same counts', bad.length===0, bad.slice(0,5).join('; '));
  const wl=[...sh.matchAll(/class="st-a" href="(\/busca\/\?[^"]+)"/g)].map(m=>m[1].replace(/&amp;/g,'&'));
  const words=[...S.alex.top,...S.alex.signature,...S.alex.phrases];
  ok('/estatisticas/ each of Alexandre\'s '+words.length+' words and phrases links to the search, his lines only', wl.length===words.length && wl.every(u=>{ const q=new URLSearchParams(u.split('?')[1]); return q.get('who')==='alex' && q.get('mode')==='keyword' && words.some(w=>q.get('q').replace(/"/g,'')===w.w); }));
  /* the word counts are real: a sample of words is re-counted in Alexandre's identified lines from the shipped chunk blocks */
  const nrm=x=>x.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
  const sm=JSON.parse((await txt('/data/search/meta.json')).t); const nb=Math.ceil(sm.N/sm.B); const probe=[S.alex.top[0], S.alex.top[3], S.alex.signature[0]].map(x=>({k:nrm(x.w), n:x.n, c:0})); let alexWords=0;
  for (let i=0;i<nb;i++) for (const [,segs] of JSON.parse((await txt('/data/chunks/'+i+'.json')).t)) for (const sg of segs) if (sg[2]==='Alexandre Dubugras') { const ws=nrm(sg[1]).split(/[^a-z0-9]+/).filter(Boolean); alexWords+=ws.length; for (const w of ws) for (const p of probe) if (p.k===w) p.c++; }
  /* the chunk blocks hold every segment once, so re-counting there must give the build's numbers (1% slack for tokenizer edge cases) */
  ok('/estatisticas/ Alexandre\'s word counts re-counted from the shipped chunk blocks ('+probe.map(p=>p.k+' '+p.c+' vs '+p.n).join(', ')+'; '+alexWords+' vs '+S.alex.words+' words)',
    probe.every(p=>Math.abs(p.c-p.n)<=p.n*0.01) && Math.abs(alexWords-S.alex.words)<=S.alex.words*0.01);
  ok('/estatisticas/ shows no raw speaker labels and no profanity in the word lists', !/\bVoz\s+\d|\bSpeaker\s+S|\bGuest\s+\d/.test(sp) && !words.some(x=>/porra|caralho|foda|merda|puta/.test(nrm(x.w)))); }
// 4b. Wave 1 pages (trilhas, convidados + profiles, temas hub): 200 + index, follow, no raw labels, real ?t= links, working internal links,
//     and every chapter / lesson / quote shown with data-k/data-v/data-t is verbatim from that video's enrichment at that second.
{ const durOf=Object.fromEntries(cat.videos.map(v=>[v.id,v.dur])); const dec=s=>s.replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
  const tr=(await txt('/trilhas/')).t; const trSlugs=[...new Set([...tr.matchAll(/href="\/trilhas\/([a-z0-9-]+)\/"/g)].map(m=>m[1]))];
  const gd=(await txt('/convidados/')).t; const gSlugs=[...new Set([...gd.matchAll(/href="\/convidados\/([a-z0-9-]+)\/"/g)].map(m=>m[1]))];
  const pages=['/trilhas/',...trSlugs.map(s=>'/trilhas/'+s+'/'),'/convidados/',...gSlugs.map(s=>'/convidados/'+s+'/'),'/temas/','/'];
  ok('trilhas: 4 to 5 paths listed', trSlugs.length>=4 && trSlugs.length<=5, trSlugs.join(', '));
  ok('convidados: a profile linked for every guest in the directory ('+gSlugs.length+')', gSlugs.length>=100 && gSlugs.every(s=>gd.includes('id="'+s+'"')));
  const enr={}; const vj=async id=>enr[id]??=(v=>({...(v.enrichment||{}), yt:v.chapters_from_youtube||[]}))(JSON.parse((await txt('/data/videos/'+id+'.json')).t));
  let nobad=[], labels=[], tbad=[], nT=0, links=new Set(), vbad=[], nV=0, stopsBad=[];
  for (const u of pages) { const {s,t}=await txt(u);
    if (s!==200 || !t.includes('content="index, follow"')) nobad.push(u+' '+s);
    const m=strip(t).match(raw); if(m) labels.push(u+': '+m[0]);
    for (const [,id,tt] of t.matchAll(/href="\/v\/([^/"]+)\/\?t=(\d+)"/g)) { nT++; if(!(id in durOf) || +tt<0 || +tt>durOf[id]) tbad.push(u+' '+id+'?t='+tt); }
    for (const [,h] of t.matchAll(/href="(\/[^"#?]*)[^"]*"/g)) if (!/^\/(data|assets|fonts|og)\//.test(h)) links.add(h);
    for (const [,h] of t.matchAll(/href="\/convidados\/#([^"]+)"/g)) if(!gd.includes('id="'+h+'"')) vbad.push(u+' anchor #'+h);
    for (const [,k,id,t0,body] of t.matchAll(/data-k="(ch|kt|q)" data-v="([^"]+)" data-t="(\d+)">([\s\S]*?)<\/li>/g)) { const vt=(body.match(/class="(?:[^"]* )?vt(?: [^"]*)?">([^<]*)</)||[])[1]; if(vt==null) continue; nV++; const en=await vj(id); const text=dec(vt);
      const list = k==='ch' ? [...(en.chapters||[]).map(c=>[c.start_seconds,c.title]), ...en.yt.map(c=>[c.start,c.title])] : k==='kt' ? (en.key_takeaways||[]).map(c=>[c.start_seconds,c.text]) : (en.quotes||[]).map(c=>[c.start_seconds,c.text.replace(/^["“]|["”]$/g,'')]);
      if(!list.some(([s0,x])=>Math.floor(s0)===+t0 && x===text)) vbad.push(u+' '+k+' '+id+'@'+t0+' "'+text.slice(0,50)+'"'); }
    if (/^\/trilhas\/[^/]+\/$/.test(u)) { const n=(t.match(/<li class="stop"/g)||[]).length; if(n<5||n>8) stopsBad.push(u+' '+n+' stops'); } }
  // "por que ouvir" blocks are <div>s: check them too
  for (const u of pages.filter(p=>p.startsWith('/trilhas/'))) { const t=(await txt(u)).t; for (const [,id,t0,vt] of t.matchAll(/class="why" data-k="kt" data-v="([^"]+)" data-t="(\d+)"><p class="why-l">[^<]*<\/p><p class="vt[^"]*">([^<]*)</g)) { nV++; const en=await vj(id); if(!(en.key_takeaways||[]).some(k=>Math.floor(k.start_seconds)===+t0 && k.text===dec(vt))) vbad.push(u+' why '+id+'@'+t0); } }
  let lbad=[]; for (const h of links) { const r=await fetch(BASE+h,{method:'HEAD'}); await r.arrayBuffer().catch(()=>{}); if(r.status!==200) lbad.push(h+' '+r.status); }
  ok('Wave 1 pages ('+pages.length+') answer 200 with meta index, follow', nobad.length===0, nobad.slice(0,5).join('; '));
  ok('Wave 1 pages have no raw speaker labels', labels.length===0, labels.slice(0,5).join('; '));
  ok('Wave 1 pages: all '+nT+' ?t= links point to a real video and 0 ≤ t ≤ duration', nT>50 && tbad.length===0, tbad.slice(0,5).join('; '));
  ok('Wave 1 pages: all '+links.size+' internal links answer 200', lbad.length===0, lbad.slice(0,5).join('; '));
  ok('Wave 1 pages: '+nV+' chapters, lessons and quotes are verbatim from the enrichment at that second', nV>200 && vbad.length===0, vbad.slice(0,5).join('; '));
  ok('each trilha has 5 to 8 stops', stopsBad.length===0 && trSlugs.length>0, stopsBad.join('; '));
  const hm=(await txt('/')).t; ok('home has "Por onde começar", nav and footer link to /trilhas/', /Por onde começar/.test(hm) && /<nav class="mnav"[^]*?href="\/trilhas\/"/.test(hm) && /<footer[^]*?href="\/trilhas\/"/.test(hm));
}
// 4c. Wave 2 pages (guias + evolução): 200 + index, follow + og, no raw labels, real ?t= links, working internal links, and every line
//     (data-k kt/q/ch/seg/x) is verbatim from the enrichment / transcript segment / x/posts.jsonl at that second, with the real video / post date.
//     Evolução lines must be Alexandre's own: identified voice at that second (quotes, segments) or his own X post.
{ const durOf=Object.fromEntries(cat.videos.map(v=>[v.id,v.dur])), dateOf=Object.fromEntries(cat.videos.map(v=>[v.id,v.date]));
  const dec=s=>s.replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
  const xp=Object.fromEntries((await txt('/data/x/posts.jsonl')).t.split('\n').filter(Boolean).map(l=>JSON.parse(l)).map(p=>[p.id,p]));
  const vd={}; const vjson=async id=>vd[id]??=JSON.parse((await txt('/data/videos/'+id+'.json')).t);
  const isA=n=>/alexandre\s+dubugras|\bale\s+dubugras/i.test(n||'');
  const segAlex=(v,s)=>isA(s.speaker_name||((v.speakers||[]).find(x=>x.id===s.speaker)||{}).name);
  const alexAt=(v,t)=>{ const sg=v.segments; let a=-1; for(let i=0;i<sg.length;i++){ if(sg[i].start<=t+0.75) a=i; else break; } return a>=0 && !!sg[a].speaker && segAlex(v,sg[a]); };
  const gi=(await txt('/guias/')).t, ei=(await txt('/evolucao/')).t;
  const gSl=[...new Set([...gi.matchAll(/href="\/guias\/([a-z0-9-]+)\/"/g)].map(m=>m[1]))], eSl=[...new Set([...ei.matchAll(/href="\/evolucao\/([a-z0-9-]+)\/"/g)].map(m=>m[1]))];
  ok('guias: 5 to 8 guides listed', gSl.length>=5 && gSl.length<=8, gSl.join(', '));
  ok('evolução: at least 3 topics listed', eSl.length>=3, eSl.join(', '));
  const pages=['/guias/',...gSl.map(s=>'/guias/'+s+'/'),'/evolucao/',...eSl.map(s=>'/evolucao/'+s+'/')];
  let nobad=[], labels=[], tbad=[], nT=0, links=new Set(), vbad=[], nV=0, dbad=[], abad=[], nA=0, shape=[], ogbad=[];
  for (const u of pages) { const {s,t}=await txt(u);
    if (s!==200 || !t.includes('content="index, follow"')) nobad.push(u+' '+s);
    if (!t.includes('<meta property="og:title"') || !t.includes('<meta property="og:url" content="https://ondefalou.com.br'+u+'"')) ogbad.push(u);
    const m=strip(t).match(raw); if(m) labels.push(u+': '+m[0]);
    for (const [,id,tt] of t.matchAll(/href="\/v\/([^/"]+)\/\?t=(\d+)"/g)) { nT++; if(!(id in durOf) || +tt<0 || +tt>durOf[id]) tbad.push(u+' '+id+'?t='+tt); }
    for (const [,h] of t.matchAll(/href="(\/[^"#?]*)[^"]*"/g)) if (!/^\/(data|assets|fonts|og)\//.test(h)) links.add(h);
    const evol=/^\/evolucao\/[^/]+\/$/.test(u), guia=/^\/guias\/[^/]+\/$/.test(u);
    for (const [,k,id,t0,d,body] of t.matchAll(/<li class="w2i[^"]*" data-k="(kt|q|ch|seg|x)" data-v="([^"]+)" data-t="(\d+)" data-d="([\d-]+)">([\s\S]*?)<\/li>/g)) { nV++;
      const vt=(body.match(/class="vt[^"]*">([^<]*)</)||[])[1]; if(vt==null){ vbad.push(u+' '+k+' '+id+' no .vt'); continue; } const text=dec(vt);
      if (!body.includes('datetime="'+d+'"')) dbad.push(u+' '+id+' date not shown');
      if (k==='x') { const p=xp[id]; if(!p || p.content_text!==text || (p.created_at_brt||p.created_at).slice(0,10)!==d || p.author?.username!=='xandubugras' || !['post','quote','reply'].includes(p.type) || !body.includes('href="'+p.url+'"')) vbad.push(u+' x '+id+' "'+text.slice(0,40)+'"'); if(evol) nA++; continue; }
      if (dateOf[id]!==d) dbad.push(u+' '+id+' '+d+' ≠ '+dateOf[id]);
      if (!(id in durOf) || +t0>durOf[id]) { tbad.push(u+' item '+id+'@'+t0); continue; }
      const v=await vjson(id), en=v.enrichment||{}; let found=false;
      if (k==='seg') { const sg=v.segments.find(s=>Math.floor(s.start)===+t0 && s.text===text); found=!!sg; if(evol){ nA++; if(!sg || !segAlex(v,sg)) abad.push(u+' seg '+id+'@'+t0); } }
      else { const list = k==='ch' ? [...(en.chapters||[]).map(c=>[c.start_seconds,c.title]), ...(v.chapters_from_youtube||[]).map(c=>[c.start,c.title])] : k==='kt' ? (en.key_takeaways||[]).map(c=>[c.start_seconds,c.text]) : (en.quotes||[]).map(c=>[c.start_seconds,c.text.replace(/^["“]|["”]$/g,'')]);
        found=list.some(([s0,x])=>Math.floor(s0)===+t0 && x===text);
        if (evol) { nA++; if (k!=='q' || !alexAt(v,+t0) || !/class="attr alex">Alexandre Dubugras</.test(body)) abad.push(u+' '+k+' '+id+'@'+t0); } }
      if(!found) vbad.push(u+' '+k+' '+id+'@'+t0+' "'+text.slice(0,50)+'"'); }
    if (guia) { const steps=[...t.matchAll(/<section class="gstep"[\s\S]*?<\/section>/g)].map(m=>(m[0].match(/<li class="w2i w2(?:kt|q)"/g)||[]).length); if(steps.length<4 || steps.some(n=>n<2||n>3)) shape.push(u+' steps '+steps.join(',')); }
    if (evol) { const yrs=[...t.matchAll(/<section class="evy" id="ano-(\d{4})"[\s\S]*?<\/section>/g)]; if (yrs.length<2) shape.push(u+' only '+yrs.length+' year(s)');
      for (const [sec,y] of yrs) for (const [,d] of sec.matchAll(/data-d="(\d{4})-/g)) if (d!==y) shape.push(u+' line of '+d+' under '+y); } }
  let lbad=[]; for (const h of links) { const r=await fetch(BASE+h,{method:'HEAD'}); await r.arrayBuffer().catch(()=>{}); if(r.status!==200) lbad.push(h+' '+r.status); }
  ok('Wave 2 pages ('+pages.length+') answer 200 with meta index, follow', nobad.length===0, nobad.slice(0,5).join('; '));
  ok('Wave 2 pages have og:title and the right og:url', ogbad.length===0, ogbad.slice(0,5).join('; '));
  ok('Wave 2 pages have no raw speaker labels', labels.length===0, labels.slice(0,5).join('; '));
  ok('Wave 2 pages: all '+nT+' ?t= links point to a real video and 0 ≤ t ≤ duration', nT>100 && tbad.length===0, tbad.slice(0,5).join('; '));
  ok('Wave 2 pages: all '+links.size+' internal links answer 200', lbad.length===0, lbad.slice(0,5).join('; '));
  ok('Wave 2 pages: '+nV+' lines are verbatim from the enrichment, the transcript segment or x/posts.jsonl at that second', nV>100 && vbad.length===0, vbad.slice(0,5).join('; '));
  ok('Wave 2 pages: every line shows the real video / post date', dbad.length===0, dbad.slice(0,5).join('; '));
  ok('evolução: all '+nA+' lines are Alexandre (identified voice at that second, or his own X post)', nA>20 && abad.length===0, abad.slice(0,5).join('; '));
  ok('guias have 4+ steps of 2-3 lines; evolução pages have 2+ years and each line sits under its own year', shape.length===0, shape.slice(0,5).join('; '));
  const hm=(await txt('/')).t, tf=(await txt('/temas/fundraising/')).t, th=(await txt('/temas/')).t;
  ok('home footer links to /guias/ and /evolucao/; /temas/ hub too', /<footer[^]*?href="\/guias\/"[^]*?href="\/evolucao\/"/.test(hm) && /href="\/guias\/"/.test(th) && /href="\/evolucao\/"/.test(th));
  ok('topic page /temas/fundraising/ links to "Como a visão mudou"', !eSl.includes('captacao') || /href="\/evolucao\/captacao\/"/.test(tf));
}
// 10. the home is the search: the BIP chip opens the oldest-first "bip" search in lives, and every clip card on /cortes/ fits its video
{ const hm=(await txt('/')).t, bh=(await txt('/busca/')).t;
  ok('home "Experimente:" starts with the BIP chip, linking the oldest-first "bip" search in lives', /<ul class="try-c"[^>]*><li><a class="try-chip" href="\/\?q=bip&amp;sort=oldest&amp;type=live">De onde veio o BIP\?<\/a>/.test(hm));
  ok('home "Experimente:" has no "otimizar para aprender" chip (the phrase is in no transcript)', !/otimizar/i.test(hm.match(/<ul class="try-c"[\s\S]*?<\/ul>/)[0]) && !/otimizar/i.test(bh.match(/<ul class="try-c"[\s\S]*?<\/ul>/)[0]));
  ok('home "Experimente:" chip #2 is "A pirâmide do GC Soares", linking "pirâmide GC Soares", oldest first, lives only', /De onde veio o BIP\?<\/a><\/li><li><a class="try-chip" href="\/\?q=pir%C3%A2mide%20GC%20Soares&amp;sort=oldest&amp;type=live">A pirâmide do GC Soares<\/a>/.test(hm) && /De onde veio o BIP\?<\/a><\/li><li><a class="try-chip" href="\/\?q=pir%C3%A2mide%20GC%20Soares&amp;sort=oldest&amp;type=live">A pirâmide do GC Soares<\/a>/.test(bh));
  ok('home "Experimente:" chip #3 is "Capivarafy", linking "capivarafy", oldest first, lives only (on / and /busca/)', [hm, bh].every(h => /A pirâmide do GC Soares<\/a><\/li><li><a class="try-chip" href="\/\?q=capivarafy&amp;sort=oldest&amp;type=live">Capivarafy<\/a><\/li><li><a class="try-chip" href="\/\?q=Y%20Combinator">/.test(h)));
  { const chips = h => [...h.match(/<ul class="try-c"[\s\S]*?<\/ul>/)[0].matchAll(/<a class="try-chip"[^>]*>([^<]*)<\/a>/g)].map(m => m[1]);
    const ch = chips(hm), cb = chips(bh), want = ['De onde veio o BIP?', 'A pirâmide do GC Soares', 'Capivarafy'];
    ok('home "Experimente:" chip order is exactly BIP, pirâmide, Capivarafy, then the rest (on / and /busca/)', [ch, cb].every(c => c.length > 3 && want.every((w, i) => c[i] === w) && !c.slice(3).some(t => want.includes(t))), ch.slice(0, 4).join(' | ')); }
  ok('/busca/ is the same search view, canonical to /', /id="sv"/.test(bh) && /<link rel="canonical" href="[^"]*\/">/.test(bh) && !/<link rel="canonical" href="[^"]*\/busca\/">/.test(bh));
  const vids=Object.fromEntries(cat.videos.map(v=>[v.id,v])); let badC=[]; let nC=0;
  for (const u of ['/cortes/']) for (const [,id,s,e] of (await txt(u)).t.matchAll(/class="pm" href="\/v\/([\w-]+)\/\?t=(\d+)" data-yt="[\w-]+" data-start="\d+"(?: data-end="(\d+)")?/g)) { nC++; const v=vids[id]; if(!v || +s<0 || (e && +e>Math.ceil(v.dur))) badC.push(u+' '+id+'@'+s); }
  ok('tap-to-play cards on /cortes/ ('+nC+') point at real videos inside their length', nC>10 && badC.length===0, badC.slice(0,5).join(', ')); }
// 5. the filter
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu','--mute-audio']});
const pg=await b.newPage(); await pg.setViewport({width:1440,height:960}); const errs=[]; pg.on('pageerror',e=>errs.push(String(e).slice(0,120)));
async function run(q,mode,alex){ await pg.goto(BASE+'/busca/?q='+encodeURIComponent(q)+(mode!=='hybrid'?'&mode='+mode:'')+(alex?'&who=alex':''),{waitUntil:'networkidle2',timeout:90000});
  try{ await pg.waitForFunction(()=>(document.querySelectorAll('#out .mom').length>0 || /Nenhum trecho|Nada encontrado/.test(document.getElementById('info').textContent)) && !/Carregando a busca por sentido|Buscando|Downloading|Loading/.test(document.getElementById('info').textContent),{timeout:240000}); }catch(e){}
  return pg.evaluate(()=>({info:document.getElementById('info').textContent, checked:document.querySelector('input[name=who][value=alex]').checked, who:[...document.querySelectorAll('#out .mom .who')].map(x=>x.textContent), moms:document.querySelectorAll('#out .mom').length, groups:[...new Set([...document.querySelectorAll('#out .mom a.tc')].map(a=>a.pathname))]})); }
const hint=await (async()=>{ await pg.goto(BASE+'/busca/',{waitUntil:'domcontentloaded'}); return pg.evaluate(()=>document.getElementById('whonote').textContent+' | '+document.querySelector('.fwho').textContent); })();
ok('"Quem falou" explains its coverage and counts', /Só trechos com a voz identificada/.test(hint)&&hint.includes(meta.alex.namedVideos+' dos '+cat.videos.length+' vídeos')&&hint.includes(meta.alex.chunks.toLocaleString('pt-BR')), hint.slice(0,230));
const allowed=new Set(); { for (const v of cat.videos) if (v.speakerLabeled) allowed.add('/v/'+v.id+'/'); }
for (const [q,mode] of [['empresa','keyword'],['como convencer investidores a apostar numa ideia','semantic'],['levantar investimento','hybrid']]) {
  const off=await run(q,mode,false), on=await run(q,mode,true);
  ok(mode+': "'+q+'" with the filter on has results, all labelled Alexandre Dubugras, only in named-voice videos', on.moms>0 && on.checked && on.who.length>0 && on.who.every(w=>w==='Alexandre Dubugras') && on.groups.length<=meta.alex.videos, on.info.slice(0,200)+' | groups '+on.groups.length+' | labels '+[...new Set(on.who)].join(','));
  const nv=i=>+((i.match(/em (\d+) v/)||[])[1]||0); ok(mode+': filter off reaches more videos ('+nv(off.info)+' vs '+nv(on.info)+')', mode==='keyword' ? nv(on.info)>0 : nv(off.info)>nv(on.info));
}
const none=await run('xyzzyqwerty','keyword',true); ok('no-result message with the filter explains coverage', /Alexandre|filtro/.test(none.info), none.info.slice(0,200));
await pg.goto(BASE+'/pergunte/',{waitUntil:'domcontentloaded'}); ok('/pergunte/ has the "Só o Alexandre" toggle with counts', await pg.evaluate(a=>!!document.getElementById('onlyalex')&&document.body.textContent.includes(a),String(meta.alex.videos)+' vídeos com vozes nomeadas'));
await b.close(); console.log('page errors:', JSON.stringify(errs));
