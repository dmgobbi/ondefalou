/* One rule for less text (guias, evolução, trilhas): lists marked .less show their first 3 items and a "mais N" button; text marked
   .clamp shows one line and opens on tap anywhere on its item (links and players inside keep working). The collapsed look comes from
   CSS under html.js, which the head sets before first paint, so nothing jumps. A link to #anchor inside a folded part opens it. */
(function(){
const SHOW=3;
const fit=root=>root.querySelectorAll('.clamp').forEach(el=>{ if(el.dataset.c) return; if(!el.offsetParent) return;
  el.dataset.c='1'; if(el.scrollHeight<=el.clientHeight+2) return;
  el.setAttribute('role','button'); el.tabIndex=0; el.setAttribute('aria-expanded','false'); el.closest('li,.why')?.classList.add('clamp-host'); });
const toggle=el=>{ const on=el.classList.toggle('open'); el.setAttribute('aria-expanded',on?'true':'false'); };
document.querySelectorAll('.less').forEach(list=>{
  const n=list.children.length-SHOW; if(n<=0) return;
  const b=document.createElement('button'); b.type='button'; b.className='lessbtn'; b.setAttribute('aria-expanded','false');
  const label=()=>{ const open=list.classList.contains('open'); b.textContent=open?'menos':'mais '+n; b.setAttribute('aria-label',open?'Mostrar menos':'Mostrar mais '+n); b.setAttribute('aria-expanded',open?'true':'false'); };
  b.addEventListener('click',()=>{ list.classList.toggle('open'); label(); fit(list); if(!list.classList.contains('open')) list.children[SHOW-1]?.scrollIntoView({block:'nearest'}); });
  label(); list.after(b); });
fit(document);
document.addEventListener('click',e=>{ const host=e.target.closest('.clamp-host'); if(!host || e.target.closest('a,button,iframe,input,summary')) return;
  const el=host.querySelector('.clamp[role=button]'); if(el && !(getSelection()+'')) toggle(el); });
document.addEventListener('keydown',e=>{ const el=e.target; if((e.key==='Enter'||e.key===' ') && el.matches?.('.clamp[role=button]')){ e.preventDefault(); toggle(el); } });
const reveal=()=>{ const id=decodeURIComponent(location.hash.slice(1)); const t=id&&document.getElementById(id); if(!t) return;
  for(let p=t; p; p=p.parentElement) if(p.classList?.contains('less') && !p.classList.contains('open')){ const b=p.nextElementSibling; if(b?.classList.contains('lessbtn')) b.click(); }
  t.scrollIntoView(); };
addEventListener('hashchange',reveal); if(location.hash) reveal();
})();
