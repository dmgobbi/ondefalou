/* The posts of @xandubugras on X inside the search (/ and /busca/) and /pergunte/. They never enter the passage list, its counts or the
   [#N] citations: they show in their own box, from /data/x-posts.json (posts, replies and quotes; reposts are other people's words).
   GC.X.find(q, n)          -> [{p, score}] best matches: every word of the question (stemmed) in the post, or most of them for long questions
   GC.X.box(el, q, o)       fills el with up to o.n cards (or hides it), o.title the heading */
(function(){
const GC=window.GC=window.GC||{};
let data=null;
const load=()=>data||(data=fetch('/data/x-posts.json').then(r=>{ if(!r.ok) throw new Error('x-posts '+r.status); return r.json(); }).then(d=>{
  d.posts=(d.posts||[]).filter(p=>p.type!=='repost'&&p.text&&p.text.length>=12);
  for(const p of d.posts){ const st=new Set(); for(const t of GC.tokenize(p.text+' '+(p.ctx&&p.type==='quote'?p.ctx.text:''))) if(t.length>1&&!GC.STOP.has(t)) st.add(GC.stem(t)); p._st=st; }
  return d; }));
const MES=['jan.','fev.','mar.','abr.','maio','jun.','jul.','ago.','set.','out.','nov.','dez.'];
const fdate=s=>{ const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(s||''); return m?(+m[3])+' '+MES[+m[2]-1]+' '+m[1]:''; };
const TYPE={post:'Post',reply:'Resposta',quote:'Quote'};
async function find(q, n){
  const d=await load(); const qs=GC.queryStems(q||'').filter(t=>t.length>2); if(!qs.length) return [];
  const need=qs.length<=2?qs.length:Math.ceil(qs.length*0.6); const out=[];
  for(const p of d.posts){ let k=0; for(const t of qs) if(p._st.has(t)) k++; if(k>=need) out.push({p, score:k/qs.length+(p.type==='post'?0.05:0)+Math.min(p.text.length,280)/28000}); }
  return out.sort((a,b)=>b.score-a.score||b.p.date.localeCompare(a.p.date)).slice(0,n||3);
}
function hl(text, qs){ return GC.esc(text).split(/(\s+)/).map(w=>{ const n=GC.norm(w).replace(/[^a-z0-9]/g,''); return n&&qs.includes(GC.stem(n))?'<mark>'+w+'</mark>':w; }).join(''); }
function card(p, qs){
  const t=p.text.length>320?p.text.slice(0,300).replace(/\s+\S*$/,'')+' …':p.text;
  return '<li class="xhit"><p class="xhm"><span class="xbadge xb-x" aria-label="Post no X">𝕏</span><b>@xandubugras</b><span class="xhk">'+GC.esc(TYPE[p.type]||'Post')+(p.type==='reply'&&p.ctx&&p.ctx.author&&!p.self?' a @'+GC.esc(p.ctx.author):'')+'</span><time datetime="'+GC.esc(p.date)+'">'+fdate(p.date)+'</time></p>'+
    '<p class="xht">'+hl(t.replace(/\s*\n+\s*/g,' '), qs)+'</p><p class="xha"><a href="/x/#'+p.id+'">Ver no arquivo do X</a><a href="'+GC.esc(p.url)+'" rel="noopener">Abrir no X ↗</a></p></li>';
}
/* phones (<=600px) show only the first 2 cards of the search box (site.css), so the heading counts the cards actually shown */
const MOBILE=window.matchMedia('(max-width:600px)');
const shown=(el, n)=>{ el._xn=n; return !el.classList.contains('xbox-ask')&&MOBILE.matches?Math.min(n,2):n; };
MOBILE.addEventListener('change', ()=>{ for(const el of document.querySelectorAll('.xbox')){ const n=el.querySelector('.xbh .num'); if(n&&el._xn) n.textContent=shown(el, el._xn); } });
async function box(el, q, o){
  if(!el) return; const my=el._xt=(el._xt||0)+1; o=o||{};
  if(!q||!q.trim()){ el.hidden=true; el.innerHTML=''; return; }
  let hits=[]; try{ hits=await find(q, o.n||3); }catch(e){ hits=[]; } if(my!==el._xt) return;
  if(!hits.length){ el.hidden=true; el.innerHTML=''; return; }
  const qs=GC.queryStems(q);
  el.innerHTML='<h3 class="xbh">'+GC.esc(o.title||'No X, @xandubugras escreveu')+' <span class="num">'+shown(el, hits.length)+'</span></h3><ul class="xhits">'+hits.map(h=>card(h.p, qs)).join('')+'</ul>';
  el.hidden=false;
}
GC.X={load, find, box};
})();
