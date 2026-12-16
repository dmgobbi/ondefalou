(function(){
const af=document.getElementById('af'); if(!af) return; const ac=document.getElementById('ac');
const items=[...document.querySelectorAll('#archlist li')], yrs=[...document.querySelectorAll('#archlist .yr')];
function apply(){ const q=GC.norm(af.value.trim()); const k=(document.querySelector('input[name=ak]:checked')||{}).value||''; let n=0;
  items.forEach(li=>{ const ok=(!k||li.dataset.k===k)&&(!q||li.dataset.s.includes(q)); li.hidden=!ok; if(ok) n++; });
  yrs.forEach(y=>{ y.hidden=![...y.querySelectorAll('li')].some(l=>!l.hidden); });
  ac.textContent=(q||k)?(n?n+' de '+items.length+' vídeos':'Nenhum vídeo com esse filtro.'):''; }
af.addEventListener('input',apply); document.querySelectorAll('input[name=ak]').forEach(r=>r.addEventListener('change',apply));
})();
