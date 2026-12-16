/* An answer from /pergunte/, shared by the ask page and a shared answer (/pergunte/s/): numbered citation chips in the text,
   the "Trechos citados" quote cards (the /busca/ card and the one floating player, from player.js), and "Compartilhar".
   A shared answer is a snapshot {question, answer_markdown, cited_clips, only_alex, model}: never an API key. It is saved
   by /api/share (D1) for a short /pergunte/s/<id> link; when that backend is not there, the snapshot travels compressed
   in the link itself (#z=…), so sharing still works. */
(function(){
const A={};
const VID=/^[A-Za-z0-9_-]{11}$/, DATE=/^\d{4}-\d\d-\d\d$/;
A.KEYLIKE=/AIza[0-9A-Za-z_-]{20,}|\bsk-[A-Za-z0-9_-]{16,}|\bxai-[A-Za-z0-9_-]{16,}|\bgsk_[A-Za-z0-9]{16,}|\bBearer\s+[A-Za-z0-9._-]{20,}/;
const GENERIC=/^(Voz\b|Convidado$|Participante)/;
/* citations: the model writes [#3] or [#2, #5]; renumber them 1, 2, 3 in order of first use. Returns {text, order} where
   text uses [n] and order[n-1] is the index of the source behind [n]. Numbers outside the sources are dropped. */
A.renumber=function(txt, nsrc){
  const order=[], at=new Map();
  const text=String(txt).replace(/\[#?(\d+(?:\s*,\s*#?\d+)*)\]/g,(m,list)=>list.split(/\s*,\s*#?/).map(x=>{ const i=+x-1; if(!(i>=0&&i<nsrc)) return ''; if(!at.has(i)){ order.push(i); at.set(i,order.length); } return '['+at.get(i)+']'; }).join(''));
  return {text, order};
};
/* light markdown (bold, italics, bullet and numbered lists, paragraphs), escaped first; [n] becomes a chip to card n */
A.md=function(txt, clips, pfx){
  const byN=new Map((clips||[]).map(c=>[c.n,c]));
  let h=GC.esc(txt).replace(/\*\*([^*\n]+)\*\*/g,'<b>$1</b>').replace(/(^|[^*\w\n])\*(?!\s)([^*\n]+?)\*(?!\w)/g,'$1<i>$2</i>');
  const lines=h.split('\n'); let out='', list='';
  const close=()=>{ if(list){ out+='</'+list+'>'; list=''; } };
  for(const l of lines){ const b=l.match(/^\s*[-*•]\s+(.*)/), o=l.match(/^\s*\d+[.)]\s+(.*)/);
    if(b||o){ const tag=b?'ul':'ol'; if(list!==tag){ close(); out+='<'+tag+'>'; list=tag; } out+='<li>'+(b||o)[1]+'</li>'; }
    else { close(); if(l.trim()) out+='<p>'+l+'</p>'; } }
  close();
  return out.replace(/\[(\d+)\]/g,(m,n)=>{ const c=byN.get(+n); if(!c) return ''; return '<a class="cn" href="#'+pfx+'-'+c.n+'" data-n="'+c.n+'" aria-label="Trecho '+c.n+': '+GC.esc(c.title||'')+', '+GC.hms(c.start_s)+'" title="'+GC.esc(c.title||'')+' · '+GC.hms(c.start_s)+'">'+c.n+'</a>'; });
};
/* a cited clip from a retrieved chunk: who speaks first, the second it starts, about 45 words of what was said */
A.clipFrom=function(n, c, cat, chs, alexOnly){
  const segs=alexOnly?c.segs.filter(s=>s[2]===GC.ALEX):c.segs; const v=cat.byId[c.vid]||{};
  const t=Math.floor(segs[0][0]); let ch=''; for(const x of (chs&&chs[c.vid])||[]) if(x[0]<=t+1) ch=x[1];
  const words=segs.map(s=>s[1].replace(/>>/g,'—')).join(' ').split(/\s+/).filter(Boolean);
  return {n, video_id:c.vid, start_s:t, title:String(v.title||c.vid).slice(0,200), speaker:String(segs[0][2]||'').slice(0,80), chapter:String(ch).slice(0,120), date:DATE.test(v.date||'')?v.date:'', quote:(words.slice(0,45).join(' ')+(words.length>45?' …':'')).slice(0,600)};
};
A.cardsHTML=function(clips, pfx){
  return clips.map(c=>'<li class="mom" id="'+pfx+'-'+c.n+'">'+GC.momentHTML({vid:c.video_id, t:c.start_s, who:c.speaker, unk:GENERIC.test(c.speaker||''), chapter:c.chapter, quoteHtml:GC.esc(c.quote), title:c.title, date:c.date, num:c.n, chat:true})+'</li>').join('');
};
/* chips scroll to their card and light it up for a moment; ▶ plays in the shared player */
A.wire=function(root){
  root.addEventListener('click',e=>{ const a=e.target.closest('a.cn'); if(!a) return; const li=document.getElementById(a.getAttribute('href').slice(1)); if(!li) return; e.preventDefault();
    li.scrollIntoView({block:'center',behavior:'smooth'}); li.classList.remove('hit'); void li.offsetWidth; li.classList.add('hit'); const p=li.querySelector('button.play'); if(p) p.focus({preventScroll:true}); });
  GC.wirePlay(root);
};
/* the whitelist, also on the way in (a #z= link can hold anything) */
A.clean=function(o){
  if(!o||typeof o!=='object') return null; const str=(v,n)=>typeof v==='string'?v.slice(0,n):'';
  const q=str(o.question,500).trim(), a=str(o.answer_markdown,8000); if(!q||!a) return null;
  const clips=(Array.isArray(o.cited_clips)?o.cited_clips:[]).slice(0,24).filter(c=>c&&VID.test(c.video_id)&&Number.isInteger(c.start_s)&&c.start_s>=0&&Number.isInteger(c.n)&&c.n>0&&c.n<100)
    .map(c=>({n:c.n, video_id:c.video_id, start_s:c.start_s, title:str(c.title,200), speaker:str(c.speaker,80), chapter:str(c.chapter,120), date:DATE.test(c.date||'')?c.date:'', quote:str(c.quote,600)}));
  return {question:q, answer_markdown:a, cited_clips:clips, only_alex:o.only_alex===true, model:str(o.model,80).replace(/[^\w.:\/@+-]/g,''), created_at:typeof o.created_at==='string'&&!isNaN(Date.parse(o.created_at))?o.created_at:''};
};
/* #z= links: deflate-raw + base64url (or plain base64url JSON as #j= where the browser has no CompressionStream) */
const b64u=u8=>{ let s=''; for(let i=0;i<u8.length;i+=0x8000) s+=String.fromCharCode.apply(null,u8.subarray(i,i+0x8000)); return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''); };
const unb64u=s=>{ const b=atob(s.replace(/-/g,'+').replace(/_/g,'/')+'==='.slice((s.length+3)%4)); const u=new Uint8Array(b.length); for(let i=0;i<b.length;i++) u[i]=b.charCodeAt(i); return u; };
A.pack=async function(o){ const raw=new TextEncoder().encode(JSON.stringify(o));
  if(typeof CompressionStream!=='undefined'){ const s=new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw')); return 'z='+b64u(new Uint8Array(await new Response(s).arrayBuffer())); }
  return 'j='+b64u(raw); };
A.unpack=async function(h){ const m=/^#?([zj])=([A-Za-z0-9_-]+)$/.exec(h||''); if(!m) return null;
  try{ let u=unb64u(m[2]); if(m[1]==='z'){ const s=new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate-raw')); u=new Uint8Array(await new Response(s).arrayBuffer()); } return A.clean(JSON.parse(new TextDecoder().decode(u))); }catch(e){ return null; } };
/* a small message at the bottom of the screen, read out by screen readers */
A.toast=function(msg){ let t=document.getElementById('toast'); if(!t){ t=document.createElement('div'); t.id='toast'; t.className='toast'; t.setAttribute('role','status'); t.setAttribute('aria-live','polite'); document.body.appendChild(t); }
  t.textContent=msg; t.hidden=false; clearTimeout(A._tt); A._tt=setTimeout(()=>{ t.hidden=true; },3200); };
const ERR={400:'Não deu para compartilhar esta resposta.',403:'Não deu para compartilhar daqui.',413:'Esta resposta é grande demais para compartilhar.',415:'Não deu para compartilhar esta resposta.',429:'Muitos compartilhamentos em pouco tempo. Tente de novo daqui a pouco.'};
/* the link for a snapshot: /api/share when it answers, else a #z= link that carries the answer itself */
A.link=async function(snap){
  if(A.KEYLIKE.test(JSON.stringify(snap))) throw Object.assign(new Error('A resposta parece conter uma chave de API, então não foi compartilhada.'),{user:true});
  const ac=typeof AbortController!=='undefined'?new AbortController():null; const tm=setTimeout(()=>ac&&ac.abort(),A.TIMEOUT||4000); let r=null;
  try{ r=await fetch('/api/share',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(snap),signal:ac&&ac.signal}); }catch(e){ r=null; } finally{ clearTimeout(tm); }
  if(r&&r.ok){ const j=await r.json().catch(()=>null); if(j&&/^\/pergunte\/s\/[A-Za-z0-9]{10}$/.test(j.url)) return location.origin+j.url; }
  if(r&&ERR[r.status]){ let why=''; try{ why=(await r.json()).error||''; }catch(e){} throw Object.assign(new Error(/API key/.test(why)?'A resposta parece conter uma chave de API, então não foi compartilhada.':ERR[r.status]),{user:true,status:r.status}); }
  const h=await A.pack(snap); if(h.length>30000) throw Object.assign(new Error(ERR[413]),{user:true});
  return location.origin+'/pergunte/s/#'+h;
};
/* hand the link over: the share sheet on phones, else copy it (and show it, ready to copy, if the clipboard is closed) */
A.deliver=async function(url, title, box){
  const coarse=typeof matchMedia==='function'&&matchMedia('(pointer:coarse)').matches;
  if(coarse&&navigator.share){ try{ await navigator.share({title:'Arquivo GigaCast', text:title, url}); return 'shared'; }catch(e){ if(e&&e.name==='AbortError') return 'cancelled'; } }
  try{ await navigator.clipboard.writeText(url); A.toast('Link copiado.'); return 'copied'; }
  catch(e){ if(box){ box.innerHTML='<label class="sr" for="'+box.id+'-u">Link da resposta</label><input id="'+box.id+'-u" class="shu" type="text" readonly value="'+GC.esc(url)+'">'; box.hidden=false; const i=box.querySelector('input'); i.focus(); i.select(); } A.toast('Copie o link abaixo.'); return 'manual'; }
};
A.shareButton=function(btn, getSnap, box){
  let url=null; btn.addEventListener('click',async()=>{ if(btn.disabled) return; btn.disabled=true; const lab=btn.textContent;
    try{ if(!url) url=await A.link(getSnap()); btn.dataset.url=url; await A.deliver(url, getSnap().question, box); }
    catch(e){ A.toast(e&&e.user?e.message:'Não deu para compartilhar agora.'); }
    finally{ btn.disabled=false; btn.textContent=lab; } });
};
GC.Answer=A;
})();
