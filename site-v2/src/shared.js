/* A shared answer: /pergunte/s/<id> (the snapshot comes inlined by functions/pergunte/s/[id].js, or from /api/share/<id>)
   or /pergunte/s/#z=… (the snapshot travels in the link). Anyone can read it and play the cited clips; no key needed. */
(async function(){
const A=GC.Answer, sv=document.getElementById('sv');
const MES=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const when=iso=>{ const d=new Date(iso); return isNaN(d)?'':d.getDate()+' de '+MES[d.getMonth()]+' de '+d.getFullYear(); };
const idm=location.pathname.match(/^\/pergunte\/s\/([A-Za-z0-9]{10})\/?$/), id=idm&&idm[1];
async function load(){
  const el=document.getElementById('snap');
  if(el){ try{ return A.clean(JSON.parse(el.textContent)); }catch(e){} }
  if(id){ try{ const r=await fetch('/api/share/'+id); if(r.ok) return A.clean(await r.json()); }catch(e){} return null; }
  return A.unpack(location.hash);
}
const snap=await load();
if(!snap){ sv.innerHTML='<h1 class="tq">Não encontrei essa resposta</h1><p class="small">O link pode estar incompleto ou ter sido copiado pela metade. Peça o link de novo a quem compartilhou, ou faça a sua própria pergunta.</p>'; return; }
document.title=snap.question.slice(0,110)+' · ondefalou';
const pfx='sc', meta=[snap.created_at?'Respondido em '+when(snap.created_at):'', snap.only_alex?'só trechos do Alexandre':'', snap.model?'por '+snap.model:''].filter(Boolean).join(' · ');
sv.innerHTML='<article class="turn"><h1 class="tq">'+GC.esc(snap.question)+'</h1>'+(meta?'<p class="tmeta">'+GC.esc(meta)+'</p>':'')+
  '<div class="answer">'+A.md(snap.answer_markdown, snap.cited_clips, pfx)+'</div>'+
  (snap.cited_clips.length?'<section class="cited" aria-labelledby="'+pfx+'h"><h2 class="ch3" id="'+pfx+'h">Trechos citados</h2><ol class="quotes">'+A.cardsHTML(snap.cited_clips, pfx)+'</ol></section>':'')+
  '<div class="tact"><button type="button" class="shareb"><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 10V2M5 5l3-3 3 3M3 9v4h10V9" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>Compartilhar</button><p class="shbox" id="svsh" hidden></p></div>'+
  '<p class="small">Resposta gerada por IA a partir das transcrições. Ouça os trechos para conferir o que foi dito.</p></article>';
/* the link to pass on is this page's own address */
const btn=sv.querySelector('.shareb'), box=document.getElementById('svsh');
btn.addEventListener('click',async()=>{ btn.disabled=true; try{ await A.deliver(location.href, snap.question, box); } finally{ btn.disabled=false; } });
A.wire(sv);
})();
