/* /x/ (lib/pages/x.mjs): the search box and the filter pills over the server-rendered list. State in the URL: ?q=words&f=reply */
(function(){
const list=document.getElementById('xlist'); if(!list) return;
const q=document.getElementById('xq'), info=document.getElementById('xinfo'), pills=[...document.querySelectorAll('.xpill')], items=[...list.children];
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
let f='all';
function apply(push){
  const toks=norm(q.value).split(/[^a-z0-9@_]+/).filter(t=>t.length>1); let n=0;
  for(const li of items){ const okT=f==='all'||(f==='media'?li.dataset.media==='1':li.dataset.type===f); const s=' '+(li.dataset.s||''); const ok=okT&&toks.every(t=>s.includes(' '+t)); li.hidden=!ok; if(ok) n++; }
  pills.forEach(b=>b.setAttribute('aria-pressed', String(b.dataset.f===f)));
  const active=toks.length||f!=='all'; info.hidden=!active; info.textContent=n?n+(n===1?' item':' itens'):'Nada encontrado. Tente outra palavra ou “Todos”.';
  if(push){ const p=new URLSearchParams(); if(q.value.trim()) p.set('q',q.value.trim()); if(f!=='all') p.set('f',f); const s=p.toString(); history.replaceState(null,'',location.pathname+(s?'?'+s:'')+location.hash); }
}
const qs=new URLSearchParams(location.search); q.value=qs.get('q')||''; const f0=qs.get('f'); if(pills.some(b=>b.dataset.f===f0)) f=f0;
pills.forEach(b=>b.addEventListener('click',()=>{ f=b.dataset.f; apply(true); }));
let t=null; q.addEventListener('input',()=>{ clearTimeout(t); t=setTimeout(()=>apply(true),120); });
document.getElementById('xsf').addEventListener('submit',e=>{ e.preventDefault(); apply(true); if(q.blur) q.blur(); });
if(q.value||f!=='all') apply(false);
/* a link to /x/#<id> shows that post even when a filter would hide it */
if(location.hash){ const el=document.getElementById(location.hash.slice(1)); if(el&&el.hidden){ f='all'; q.value=''; apply(false); } }
})();
