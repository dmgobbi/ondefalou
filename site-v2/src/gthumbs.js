/* /convidados/: the directory opens as a compact list without the guest photos and episode thumbnails (html.g-compact is already in the
   static HTML, so the compact view is the default even before any script runs and without JS). button#gthumb ("Mostrar fotos") shows the
   photos; aria-pressed="true" means the photos are shown. The choice is kept in localStorage "gigacast-guest-thumbs" ("on" = photos shown),
   never in a cookie. Older visits only ever stored "off" (compact), which is now the default anyway, so everyone who did not explicitly ask
   for the photos gets the compact list. This file is loaded synchronously right after the button and before the list
   (lib/pages/convidados.mjs), so a saved "on" applies before the cards are drawn: no flash. External file only, so it runs under the strict CSP. */
(function(){
  var KEY='gigacast-guest-thumbs', de=document.documentElement, btn=document.getElementById('gthumb');
  var read=function(){ try{ return localStorage.getItem(KEY)==='on'; }catch(e){ return false; } };
  var set=function(on){ de.classList.toggle('g-compact',!on); if(btn){ btn.setAttribute('aria-pressed',on?'true':'false'); btn.title=on?'Esconder fotos':'Mostrar fotos'; btn.setAttribute('aria-label',btn.title); var t=btn.querySelector('.gt-t'); if(t) t.textContent=on?'Esconder fotos':'Mostrar fotos'; } };
  set(read());
  if(!btn) return;
  btn.addEventListener('click',function(){ var on=btn.getAttribute('aria-pressed')!=='true'; set(on); try{ if(on) localStorage.setItem(KEY,'on'); else localStorage.setItem(KEY,'off'); }catch(e){} });
  /* another tab changed it */
  window.addEventListener('storage',function(e){ if(e.key===KEY) set(read()); });
})();
