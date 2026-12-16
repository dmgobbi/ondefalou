(function(){
const el=document.getElementById('player'); if(!el) return; const id=el.dataset.vid;
/* No black box while YouTube loads: the thumbnail (.ppost) and a spinner (.pspin) sit over #player (siblings of it, because
   YT.Player replaces #player with the iframe). "ready" fades them out once the player reports in; "stalled" (the YouTube script was
   blocked) only stops the spinner and keeps the thumbnail. Timers make sure neither can stay up for good. Written without inline handlers (CSP). */
const box=el.parentNode, poster=box.querySelector('.ppost'); let boxT=0;
const boxReady=()=>{ clearTimeout(boxT); box.classList.add('ready'); };
const boxStalled=()=>{ clearTimeout(boxT); if(!box.classList.contains('ready')) box.classList.add('stalled'); };
if(poster){ const drop=()=>poster.remove(); poster.addEventListener('error',drop); if(poster.complete && poster.naturalWidth===0) drop(); }
boxT=setTimeout(boxReady,15000); /* from page load, in case the iframe never gets created */
const qs=new URLSearchParams(location.search); const parseT = raw => { if (raw==null) return 0; raw = String(raw).trim().toLowerCase(); let m;
  if ((m = raw.match(/^(\d+(?:\.\d+)?)$/))) return +m[1];
  if ((m = raw.match(/^(?:(\d+)h)?(?:(\d+)m(?:in)?)?(?:(\d+(?:\.\d+)?)s?)?$/)) && (m[1]||m[2]||m[3])) return (+(m[1]||0))*3600 + (+(m[2]||0))*60 + (+(m[3]||0));
  if ((m = raw.match(/^(?:(\d+):)?(\d{1,2}):(\d{1,2}(?:\.\d+)?)$/))) return (+(m[1]||0))*3600 + (+m[2])*60 + (+m[3]);
  if ((m = raw.match(/^(\d+):(\d{1,2})$/))) return (+m[1])*60 + (+m[2]);
  return 0; };
let startT = parseT(qs.get('t'));
const shareUrl = t => location.origin+location.pathname+'?t='+Math.floor(t);
if (startT>0 && qs.get('t')!==String(Math.floor(startT))) history.replaceState(null,'',shareUrl(startT));
function fixHash(){ if(!startT && /^#t=/.test(location.hash)){ startT = parseT(location.hash.slice(3)); if (startT>0) history.replaceState(null,'',shareUrl(startT)); } } fixHash();
window.addEventListener('hashchange',()=>{ if(/^#t=/.test(location.hash)){ const t=parseT(location.hash.slice(3)); history.replaceState(null,'',shareUrl(t)); seek(t); } });
const art=document.querySelector('article.ep'), dur=+art.dataset.dur, T=document.getElementById('transcript');
const segEls=[...T.querySelectorAll('.s')], starts=segEls.map(s=>+s.dataset.t);
const toc=document.getElementById('toc'), tocLinks=toc?[...toc.querySelectorAll('a')]:[], chStarts=tocLinks.map(a=>+a.dataset.t);
const followC=document.getElementById('follow'); let follow=true, player=null, ready=false, lastI=-2, curP=null, lastCh=-2, quietUntil=0, played=false;
followC.addEventListener('change',()=>{ follow=followC.checked; if(follow) quietUntil=0; });
['wheel','touchmove'].forEach(ev=>window.addEventListener(ev,()=>{ quietUntil=Date.now()+6000; },{passive:true}));
window.addEventListener('keydown',e=>{ if(['PageDown','PageUp','ArrowDown','ArrowUp','Home','End'].includes(e.key)) quietUntil=Date.now()+6000; });
const find=t=>{ let lo=0,hi=starts.length-1,a=-1; while(lo<=hi){ const m=(lo+hi)>>1; if(starts[m]<=t+0.05){a=m;lo=m+1;} else hi=m-1; } return a; };
const mobile=()=>matchMedia('(max-width: 899px)').matches;
/* Visible band of the transcript: below the sticky player + transcript bar on mobile, the whole viewport on desktop. */
function visBand(){ let top=0; if(mobile()){ const rail=document.querySelector('.rail'), tb=document.querySelector('.txbar');
    top=Math.max(rail?rail.getBoundingClientRect().bottom:0, tb?tb.getBoundingClientRect().bottom:0); } return {top:top+12, bottom:innerHeight-12}; }
function scrollToEl(node, smooth){ const r=node.getBoundingClientRect(); const v=visBand(); const band=v.bottom-v.top;
  if(r.height>band){ /* taller than the visible band: keep its start just below the sticky bars */
    if(Math.abs(r.top-v.top)>2) window.scrollTo({top:scrollY+r.top-v.top, behavior:smooth?'smooth':'auto'}); return; }
  if(r.top<v.top || r.bottom>v.bottom){ /* otherwise center the highlighted line in the visible band, so all of it is on screen */
    window.scrollTo({top:Math.max(0, scrollY+r.top-(v.top+(band-r.height)/2)), behavior:smooth?'smooth':'auto'}); } }
function setActive(t, jump){
  const i=find(t); if(i!==lastI){ if(lastI>=0) segEls[lastI].classList.remove('on'); lastI=i;
    if(i>=0){ const s=segEls[i]; s.classList.add('on'); const p=s.closest('.para'); if(p!==curP){ if(curP) curP.classList.remove('cur'); p.classList.add('cur'); curP=p; } if(jump || (follow && Date.now()>quietUntil)) scrollToEl(s, !jump); } }
  let ci=-1; for(let k=0;k<chStarts.length;k++) if(chStarts[k]<=t+0.5) ci=k;
  if(ci!==lastCh){ tocLinks.forEach((a,k)=>{ if(k===ci) a.setAttribute('aria-current','true'); else a.removeAttribute('aria-current'); }); lastCh=ci;
    const a=tocLinks[ci]; if(a && toc){ const ol=toc; const top=a.offsetTop-ol.offsetTop; if(top<ol.scrollTop || top>ol.scrollTop+ol.clientHeight-40) ol.scrollTo({top:top-60, behavior:'smooth'}); } }
  const f=document.getElementById('pfill'); if(f&&dur) f.style.width=Math.min(100,t/dur*100)+'%';
}
function seek(t, play=true){ t=Math.max(0,t); if(player&&ready){ player.seekTo(t,true); if(play) player.playVideo(); } else startT=t; history.replaceState(null,'',shareUrl(t)); quietUntil=0; setActive(t,true); loadWords(); wordAt(t); }
document.addEventListener('click',e=>{ const a=e.target.closest('[data-t]'); if(!a||!document.body.contains(a)||!(art.contains(a))) return; if((a.classList.contains('s')||a.classList.contains('w')) && String(getSelection()).length>0) return; e.preventDefault(); seek(+a.dataset.t); });
const pbar=document.getElementById('pbar'); if(pbar) pbar.addEventListener('click',e=>{ const r=pbar.getBoundingClientRect(); seek((e.clientX-r.left)/r.width*dur); });
setInterval(()=>{ if(!(player&&ready)) return; let t=player.getCurrentTime(); const st=player.getPlayerState?player.getPlayerState():-1; if(st===1) played=true; if(!played && startT>0 && (t<1 || Math.abs(t-startT)<1)) t=startT+0.99; setActive(t,false); if(played) wordAt(t); },250);
/* word-level highlight (issue #6): data/words/<id>.json (format in lib/words.mjs) is fetched only once the video plays or the visitor
   touches the transcript or a timestamp. Segments get one <span class="w" data-t> per word when they come near the screen, so a click on a word
   seeks there (the click handler above). Scrolling stays per line and follows "Acompanhar o vídeo"; words only change color. Pages without the
   file, or a file that doesn't match this page, keep the line highlight. */
const W={url:art.dataset.words||'', st:0 /* 0 idle, 1 loading, 2 ready, -1 off */, seg:null, spans:new Map(), on:null, raf:0, rep:-1, wall:0, io:null};
const segIx=new Map(segEls.map((s,i)=>[s,i]));
const decodeW=(t0,l)=>{ const S=[],E=[]; let e=Math.round(t0*10), gap=0; for(const n of l){ if(n<0){ gap-=n; continue; } const s=e+gap; e=s+n; gap=0; S.push(s); E.push(e); } return {S,E}; };
const countW=n=>{ let c=0; for(const x of n.childNodes){ if(x.nodeType===3) c+=(x.data.match(/\S+/g)||[]).length; else if(x.nodeType===1) c+=countW(x); } return c; };
function wrapHTML(node, S, k){ let h=''; for(const x of node.childNodes){
    if(x.nodeType===3) h+=x.data.split(/(\s+)/).map(p=>!p?'':/^\s+$/.test(p)?p:'<span class="w" data-t="'+(S[k.i++]/10)+'">'+GC.esc(p)+'</span>').join('');
    else if(x.nodeType===1){ x.innerHTML=wrapHTML(x, S, k); h+=x.outerHTML; } }
  return h; }
function wrapSeg(i){ const d=W.seg&&W.seg[i]; if(!d) return null; const s=segEls[i], have=W.spans.get(i);
  if(have && have.length && have[0].closest('.s')===s) return have;
  if(s.querySelector('mark')) return null; /* a search inside the transcript is showing its marks here */
  let q=[...s.querySelectorAll('.w')]; if(q.length!==d.S.length){ if(q.length || countW(s)!==d.S.length){ W.seg[i]=null; return null; } s.innerHTML=wrapHTML(s, d.S, {i:0}); q=[...s.querySelectorAll('.w')]; }
  W.spans.set(i,q); return q; }
const wrapPara=p=>{ for(const s of p.querySelectorAll('.s')) wrapSeg(segIx.get(s)); };
function wordAt(t){ if(W.st!==2) return; const i=find(t); let el=null;
  if(i>=0 && W.seg[i]){ const {S,E}=W.seg[i], x=t*10+0.5; let lo=0, hi=S.length-1, k=-1; while(lo<=hi){ const m=(lo+hi)>>1; if(S[m]<=x){ k=m; lo=m+1; } else hi=m-1; }
    if(k>=0 && x<E[k]+4){ const q=wrapSeg(i); el=q?q[k]:null; } }
  if(el!==W.on){ if(W.on) W.on.classList.remove('won'); if(el) el.classList.add('won'); W.on=el; } }
function tickW(){ W.raf=0; if(W.st!==2 || !(player&&ready)) return; const st=player.getPlayerState?player.getPlayerState():-1, now=performance.now(); let t=player.getCurrentTime();
  if(t!==W.rep){ W.rep=t; W.wall=now; } else if(st===1) t=W.rep+Math.min(1,(now-W.wall)/1000)*(player.getPlaybackRate?player.getPlaybackRate()||1:1); /* between the player's time reports */
  if(played || st===1) wordAt(t); if(st===1||st===3) W.raf=requestAnimationFrame(tickW); }
function startLoop(){ if(!W.raf && W.st===2 && typeof requestAnimationFrame==='function') W.raf=requestAnimationFrame(tickW); }
function loadWords(){ if(W.st || !W.url) return; W.st=1;
  fetch(W.url).then(r=>r.ok?r.json():null).then(d=>{ if(!d || d.v!==1 || !Array.isArray(d.seg) || d.seg.length!==segEls.length){ W.st=-1; return; }
    W.seg=d.seg.map((l,i)=>Array.isArray(l)&&l.length?decodeW(starts[i],l):null); W.st=2; T.classList.add('words');
    if(typeof IntersectionObserver==='function'){ W.io=new IntersectionObserver(es=>es.forEach(e=>{ if(e.isIntersecting){ wrapPara(e.target); if(!e.target.querySelector('mark')) W.io.unobserve(e.target); } }),{rootMargin:'800px 0px'}); T.querySelectorAll('.para').forEach(p=>W.io.observe(p)); }
    if(player&&ready){ wordAt(player.getCurrentTime()); startLoop(); } })
  .catch(()=>{ W.st=-1; }); }
T.addEventListener('pointerdown', loadWords);
T.addEventListener('pointerover', e=>{ const s=W.st===2 && e.target.closest && e.target.closest('.s'); if(s) wrapSeg(segIx.get(s)); });
/* search inside the transcript */
const tq=document.getElementById('tq'), tqn=document.getElementById('tqn'); const orig=new Map(); let hits=[], hi=-1;
function clearMarks(){ for(const [s,h] of orig) s.innerHTML=h; orig.clear(); }
function go(d){ if(!hits.length) return; hi=(hi+d+hits.length)%hits.length; const s=hits[hi]; followC.checked=false; follow=false; scrollToEl(s,true); s.querySelector('mark')?.classList.add('now'); hits.forEach((x,k)=>{ if(k!==hi) x.querySelector('mark.now')?.classList.remove('now'); }); tqn.textContent=(hi+1)+' de '+hits.length; }
tq.addEventListener('input',()=>{ clearMarks(); W.spans.clear(); W.on=null; hits=[]; hi=-1; const raw=tq.value.trim(); const q=GC.norm(raw); if(q.length<2){ tqn.textContent=''; return; }
  const esc=q.replace(/[.*+?^$\{\}()|[\]\\]/g,'\\$&');
  segEls.forEach(s=>{ const txt=s.textContent; const n=GC.norm(txt); if(!n.includes(q)) return; orig.set(s,s.innerHTML); let out='', i=0, k; const re=new RegExp(esc,'g'); let m; while((m=re.exec(n))){ out+=GC.esc(txt.slice(i,m.index))+'<mark>'+GC.esc(txt.slice(m.index,m.index+q.length))+'</mark>'; i=m.index+q.length; } s.innerHTML=out+GC.esc(txt.slice(i)); hits.push(s); });
  tqn.textContent=hits.length?hits.length+' ocorrências':'nenhuma ocorrência'; if(hits.length) go(1); });
tq.addEventListener('keydown',e=>{ if(e.key==='Enter'){ e.preventDefault(); go(e.shiftKey?-1:1); } });
document.getElementById('tqp').onclick=()=>go(-1); document.getElementById('tqx').onclick=()=>go(1);
const cur=()=>player&&ready?Math.floor(player.getCurrentTime()):Math.floor(startT);
const cl=document.getElementById('copylink'); cl.onclick=async()=>{ try{ await navigator.clipboard.writeText(location.origin+location.pathname+'?t='+cur()); cl.textContent='Link copiado'; }catch(e){ cl.textContent='Não deu para copiar'; } setTimeout(()=>cl.textContent='Copiar link deste segundo',2000); };
const sb=document.getElementById('sharelink'); if(sb && navigator.share){ sb.hidden=false; sb.onclick=async()=>{ try{ await navigator.share({title:document.title, url:location.origin+location.pathname+'?t='+cur()}); }catch(e){} }; }
document.getElementById('ytlink').addEventListener('click',e=>{ e.currentTarget.href='https://youtu.be/'+id+'?t='+cur(); });
window.onYouTubeIframeAPIReady=()=>{ player=new YT.Player('player',{videoId:id, host:'https://www.youtube-nocookie.com', playerVars:{start:Math.floor(startT),autoplay:startT>0?1:0,rel:0,playsinline:1}, events:{onError:e=>{ boxReady(); window.__gcErr=e.data; const pa=document.querySelector('.pact'); if(pa && !document.getElementById('perr')) pa.insertAdjacentHTML('afterbegin','<span id="perr" class="err">O vídeo não carregou aqui (erro '+e.data+'). Use “Abrir no YouTube”.</span>'); }, onStateChange:e=>{ window.__gcState=e.data; if(e.data===1||e.data===2||e.data===5) boxReady(); if(e.data===1||e.data===3){ loadWords(); startLoop(); } }, onReady:()=>{ boxReady(); ready=true; window.__gcPlayer=player; jumpStart(); if(startT>0){ try{ player.seekTo(startT,true); }catch(e){} } }}}); clearTimeout(boxT); boxT=setTimeout(boxReady,6000); /* 6 s after the iframe is created */ };
const sc=document.createElement('script'); sc.src='https://www.youtube.com/iframe_api'; sc.addEventListener('error',boxStalled); document.head.appendChild(sc);
const jumpStart=()=>{ if(startT>0 && !played){ lastI=-2; setActive(startT+0.99,true); /* ?t= is floored to whole seconds, so a line that starts within that second is the one linked */ } };
if(startT>0){ requestAnimationFrame(jumpStart); window.addEventListener('load',jumpStart); if(document.fonts) document.fonts.ready.then(jumpStart); }
})();
