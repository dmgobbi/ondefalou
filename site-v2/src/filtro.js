/* Live filter for index pages (/temas/, /convidados/): an <input data-filter="#root" data-count="id"> hides every [data-s] item under #root
   whose normalised text does not contain the query, and hides [data-g] groups left empty. Closed <details> groups open while filtering. */
(function(){
document.querySelectorAll('input[data-filter]').forEach(inp=>{
  const root=document.querySelector(inp.dataset.filter); if(!root) return;
  const items=[...root.querySelectorAll('[data-s]')], groups=[...root.querySelectorAll('[data-g]')], out=document.getElementById(inp.dataset.count);
  const apply=()=>{ const q=GC.norm(inp.value.trim()); let n=0;
    items.forEach(li=>{ const ok=!q||li.dataset.s.includes(q); li.hidden=!ok; if(ok) n++; });
    groups.forEach(g=>{ const any=[...g.querySelectorAll('[data-s]')].some(x=>!x.hidden); g.hidden=!any; if(g.tagName==='DETAILS'){ if(q&&any){ g.dataset.wasOpen ??= g.open?'1':''; g.open=true; } else if(!q&&g.dataset.wasOpen!==undefined){ g.open=!!g.dataset.wasOpen; delete g.dataset.wasOpen; } } });
    if(out) out.textContent=q?(n?n+(n===1?' resultado':' resultados'):'Nada encontrado com esse filtro.'):''; };
  inp.addEventListener('input',apply);
  const pre=new URLSearchParams(location.search).get('f'); if(pre){ inp.value=pre; } if(inp.value) apply();
});
})();
