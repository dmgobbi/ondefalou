/* Tap-to-play: every a.pm[data-yt] is a thumbnail that links to the archive page at that second. A plain tap swaps it for the
   YouTube embed from data-start to data-end, so YouTube only loads after a tap. One embed at a time: tapping another card puts the
   previous thumbnail back. Ctrl/Cmd/Shift-click and middle-click keep the normal link. */
(function(){
var cur=null;
function restore(){ if(!cur) return; cur.box.replaceWith(cur.a); cur=null; }
document.addEventListener('click',function(e){
  var a=e.target.closest&&e.target.closest('a.pm[data-yt]'); if(!a) return;
  if(e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey) return;
  e.preventDefault(); restore();
  var s=a.dataset.start||'0', en=a.dataset.end;
  var f=document.createElement('iframe');
  f.src='https://www.youtube-nocookie.com/embed/'+encodeURIComponent(a.dataset.yt)+'?start='+encodeURIComponent(s)+(en?'&end='+encodeURIComponent(en):'')+'&autoplay=1&playsinline=1&rel=0';
  f.title=a.getAttribute('aria-label')||'Vídeo do GigaCast';
  f.setAttribute('allow','autoplay; encrypted-media; picture-in-picture; fullscreen'); f.setAttribute('allowfullscreen','');
  f.referrerPolicy='strict-origin-when-cross-origin';
  var box=document.createElement('div'); box.className='pm pm-on'; box.appendChild(f);
  a.replaceWith(box); cur={box:box,a:a};
});
})();
