/* Shared by /busca/, /pergunte/ and shared answers (/pergunte/s/): the quote card and the one floating player.
   GC.momentHTML(o) builds a quote card's inner HTML: ▶ time, who said it, episode · chapter and a relevance badge on one line; the
   words; the date on the left and Contexto / Conversar com este episódio / YouTube on the right. GC.mini(vid, t, label, scope) opens the single youtube-nocookie player at the
   bottom right (bottom of the screen on phones); GC.closeMini() closes it. Escape closes it too. */
(function(){
const PLAY='<svg width="10" height="12" viewBox="0 0 10 12" aria-hidden="true"><path d="M0 0l10 6-10 6z" fill="currentColor"/></svg>';
const MES=['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
GC.fmtDate=d=>{ if(!d) return ''; const [y,m,dd]=String(d).split('-'); if(!y||!m||!dd) return ''; return (+dd)+' '+MES[+m-1]+' '+y; };
GC.PLAY_ICON=PLAY;
const SEP='<span class="sep" aria-hidden="true">·</span>';
/* o: {vid, t, who, unk, chapter, via, quoteHtml (already escaped), title, date, ctx (Contexto button), num (citation number),
   chat (the "Conversar com este episódio" link), score (relevance against the first result, 0 to 1)}.
   Top line: ▶ time, who, episode · chapter, the score; then the words; then the date and the actions. */
GC.momentHTML=function(o){
  const t=Math.floor(o.t||0), vid=GC.esc(o.vid);
  const meta=[o.who?'<span class="who'+(o.unk?' unk':'')+'">'+GC.esc(o.who)+'</span>':'', '<a class="tc" href="/v/'+vid+'/?t='+t+'">'+GC.esc(o.title||o.vid)+'</a>', o.chapter?'<span class="chn">'+GC.esc(o.chapter)+'</span>':'', o.via?'<span class="via">'+GC.esc(o.via)+'</span>':''].filter(Boolean).join(SEP);
  const sc=typeof o.score==='number'&&o.score>0?'<span class="score" title="Relevância em relação ao primeiro trecho">'+o.score.toFixed(2).replace('.',',')+'</span>':'';
  return '<div class="mh">'+(o.num?'<span class="cnum" aria-label="Citação '+o.num+'">'+o.num+'</span>':'')+'<button type="button" class="play" data-vid="'+vid+'" data-t="'+t+'" aria-label="Ouvir a partir de '+GC.hms(t)+'"><span class="pp">'+PLAY+'<span class="pt">'+GC.hms(t)+'</span></span></button><p class="mm">'+meta+'</p>'+sc+'</div>'+
    '<blockquote><p>'+o.quoteHtml+'</p></blockquote>'+
    '<div class="mf"><time class="d" datetime="'+GC.esc(o.date||'')+'">'+GC.fmtDate(o.date)+'</time>'+
    '<p class="mact">'+(o.ctx?'<button type="button" class="ctxb" aria-expanded="false">Contexto</button>':'')+(o.chat?'<a class="chat" href="/pergunte/?ep='+encodeURIComponent(o.vid)+'">Conversar com este episódio</a>':'')+'<a class="yt" href="https://www.youtube.com/watch?v='+encodeURIComponent(o.vid)+'&amp;t='+t+'s" target="_blank" rel="noopener">YouTube <span aria-hidden="true">↗</span></a></p></div>'+(o.ctx?'<div class="ctx" hidden></div>':'');
};
/* one shared floating player (youtube-nocookie); any ▶ or timestamp plays there.
   No black box while YouTube loads: the video's thumbnail (i.ytimg.com) and a small spinner show at once and fade out when
   the player reports it is playing or cued (or a few seconds after the frame loads). The connection to YouTube is warmed up
   only when the visitor points at or focuses a ▶ (nothing goes to Google before that). A second ▶ in the same video, once
   the player is up, seeks in place through the IFrame API's postMessage commands instead of reloading the frame. */
const YT='https://www.youtube-nocookie.com';
let mp=null, scope=null, cur=null; /* cur: {vid, frame, loaded, ready, timer} */
const clearOn=()=>{ if(scope) scope.querySelectorAll('.play.on,.tl.on').forEach(b=>{ b.classList.remove('on'); b.removeAttribute('aria-pressed'); }); };
let warmed=false;
function warm(){ if(warmed||!document.head) return; warmed=true;
  [YT,'https://www.youtube.com','https://i.ytimg.com'].forEach(h=>{ const l=document.createElement('link'); l.rel='preconnect'; l.href=h; if(h!=='https://i.ytimg.com') l.setAttribute('crossorigin',''); document.head.appendChild(l); }); }
GC.warmPlayer=warm;
const onPlayIntent=e=>{ const t=e.target; if(t&&t.closest&&t.closest('button.play,button.tl')){ warm(); ['pointerover','focusin','touchstart'].forEach(ev=>document.removeEventListener(ev,onPlayIntent,true)); } };
['pointerover','focusin','touchstart'].forEach(ev=>document.addEventListener(ev,onPlayIntent,{capture:true,passive:true}));
const markReady=()=>{ if(!cur||cur.ready) return; cur.ready=true; clearTimeout(cur.timer); if(mp) mp.querySelector('.mp-v').classList.add('ready'); };
const send=(func,args)=>{ try{ cur.frame.contentWindow.postMessage(JSON.stringify({event:'command',func,args:args||[]}),YT); }catch(e){} };
/* the embed answers "listening" with infoDelivery/onStateChange messages: 1 playing, 2 paused, 5 cued */
if(typeof window!=='undefined' && typeof window.addEventListener==='function') window.addEventListener('message',e=>{
  if(!cur||e.origin!==YT||!cur.frame||e.source!==cur.frame.contentWindow) return; let d; try{ d=typeof e.data==='string'?JSON.parse(e.data):e.data; }catch(x){ return; }
  const st=d&&(d.event==='onStateChange'?d.info:d.info&&d.info.playerState); if(st===1||st===2||st===5) markReady(); });
GC.mini=function(vid, t, label, within){
  t=Math.floor(t||0); warm();
  if(!mp){ mp=document.createElement('aside'); mp.id='mp'; mp.className='mplayer'; mp.setAttribute('aria-label','Player');
    mp.innerHTML='<div class="mp-h"><p class="mp-t"></p><a class="mp-o">Transcrição</a><button type="button" class="mp-x" aria-label="Fechar o player"><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M1 1l12 12M13 1L1 13" stroke="currentColor" stroke-width="2"/></svg></button></div><div class="mp-v"></div>';
    document.body.appendChild(mp); mp.querySelector('.mp-x').onclick=GC.closeMini; }
  mp.querySelector('.mp-t').textContent=(label?label+' · ':'')+GC.hms(t); mp.querySelector('.mp-o').href='/v/'+vid+'/?t='+t;
  mp.dataset.vid=vid; mp.dataset.t=String(t);
  const open=!mp.hidden;
  if(open && cur && cur.vid===vid && cur.loaded){ send('seekTo',[t,true]); send('playVideo'); cur.frame.title='Vídeo a partir de '+GC.hms(t); }
  else {
    if(cur) clearTimeout(cur.timer);
    const v=mp.querySelector('.mp-v'); v.classList.remove('ready'); const ev=encodeURIComponent(vid);
    let origin=''; try{ origin=location.origin&&location.origin!=='null'?'&origin='+encodeURIComponent(location.origin):''; }catch(e){}
    v.innerHTML='<img class="mp-poster" src="https://i.ytimg.com/vi/'+ev+'/hqdefault.jpg" alt="" decoding="async"><span class="mp-spin" role="status"><span class="sr">Carregando o vídeo…</span></span>'+
      '<iframe src="'+YT+'/embed/'+ev+'?start='+t+'&autoplay=1&rel=0&playsinline=1&enablejsapi=1'+origin+'" title="Vídeo a partir de '+GC.hms(t)+'" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>';
    const frame=v.querySelector('iframe'), c={vid, frame, loaded:false, ready:false, timer:0}; cur=c;
    const poster=v.querySelector('.mp-poster'); if(poster) poster.addEventListener('error',()=>poster.remove());
    frame.addEventListener('load',()=>{ if(cur!==c) return; c.loaded=true;
      try{ frame.contentWindow.postMessage(JSON.stringify({event:'listening',id:'gcmini',channel:'widget'}),YT); }catch(e){}
      c.timer=setTimeout(markReady,3000); });
    c.timer=setTimeout(markReady,10000); /* never leave the spinner up for good */
  }
  mp.hidden=false; document.body.classList.add('mp-on');
  clearOn(); scope=within||null;
};
GC.closeMini=function(){ if(!mp) return; mp.hidden=true; if(cur) clearTimeout(cur.timer); cur=null; const v=mp.querySelector('.mp-v'); v.innerHTML=''; v.classList.remove('ready'); document.body.classList.remove('mp-on'); clearOn(); };
GC.miniOpen=()=>!!(mp && !mp.hidden);
document.addEventListener('keydown',e=>{ if(e.key==='Escape' && mp && !mp.hidden) GC.closeMini(); });
/* wire a list of quote cards: ▶ and timestamps play in the shared player and stay marked while it plays */
GC.wirePlay=function(list){ list.addEventListener('click',e=>{
  const p=e.target.closest('button.play,button.tl'); if(!p) return false; const li=p.closest('.mom'); const who=li&&li.querySelector('.who');
  GC.mini(p.dataset.vid, +p.dataset.t, who?who.textContent:'', list); p.classList.add('on'); p.setAttribute('aria-pressed','true'); return true; }); };
})();
