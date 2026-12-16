// Phone checks for the visual pages at 390x844 and 393x873: no sideways scroll, every control at least 44px with 8px between
// neighbours (the compact search and ask controls at least 24px, the WCAG 2.5.8 minimum, and 4px apart in both directions), the one-row header and its Menu panel, tap-to-play swaps in the
// YouTube player, and reduced motion turns the transitions off. Then 360px phones (header and no sideways scroll), the desktop header at three widths, and the 16:9 player on /v/. BASE=http://127.0.0.1:8765 node test/mobile.mjs
import puppeteer from 'puppeteer-core';
const BASE=process.env.BASE||'http://127.0.0.1:8765'; const out=[]; const ok=(n,c,d='')=>out.push((c?'PASS ':'FAIL ')+n+(d?' — '+d:''));
const firstHref=async(u,re)=>{ const t=await (await fetch(BASE+u)).text(); return (t.match(re)||[])[1]; };
const trilha=await firstHref('/trilhas/',/href="(\/trilhas\/[a-z0-9-]+\/)"/), guia=await firstHref('/guias/',/href="(\/guias\/[a-z0-9-]+\/)"/), guest=await firstHref('/convidados/',/class="gtop"[^]*?href="(\/convidados\/[a-z0-9-]+\/)"/);
const vid=await firstHref('/episodios/',/href="\/v\/([\w-]{11})\//);
/* a shared answer travels in the link (#j= is the uncompressed form that /pergunte/s/ also reads), so no backend is needed */
const SNAP={question:'O que ele acha de levantar investimento cedo demais?',answer_markdown:'Ele diz que **depende** do momento [1], e que muita gente levanta antes de saber o que vai construir [2].\n- teste o produto antes [1]\n- a rodada vem depois [2]',only_alex:false,model:'gemini-3.5-flash',created_at:'2026-12-12T15:00:00.000Z',
  cited_clips:[1,2].map(n=>({n,video_id:vid,start_s:60*n,title:'Um título de episódio comprido o bastante para quebrar em duas linhas no celular',speaker:n===1?'Alexandre Dubugras':'',chapter:n===1?'Rodadas':'',date:'2025-03-04',quote:'a gente levantou cedo demais e isso mudou tudo o que veio depois, porque o dinheiro chegou antes de a gente saber o que construir'}))};
const SHARED='/pergunte/s/#j='+Buffer.from(JSON.stringify(SNAP)).toString('base64url');
const PAGES=['/','/?q=investidor&mode=keyword','/pergunte/?ep='+vid,'/episodios/','/cortes/','/convidados/','/convidados/?compacta','/estatisticas/','/trilhas/','/guias/','/evolucao/',trilha,guia,guest,'/convidados/henrique-dubugras/','/busca/?q=investidor&mode=keyword','/pergunte/','/pergunte/?ajustes','/pergunte/?answer',SHARED];
/* /pergunte/ with an answer: Gemini is mocked in the page (no key, no call to Google) */
const mockGemini=async pg=>{ await pg.setRequestInterception(true); pg.on('request',r=>{ const u=r.url(); if(!u.includes('generativelanguage.googleapis.com')) return r.continue();
  const h={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'POST, OPTIONS'}; if(r.method()==='OPTIONS') return r.respond({status:204,headers:h});
  if(/embedContent/.test(u)) return r.respond({status:503,headers:h,body:'{}'}); const b=JSON.parse(r.postData()||'{}'); const q=/search queries/.test(JSON.stringify(b.systemInstruction||''));
  r.respond({status:200,contentType:'application/json',headers:h,body:JSON.stringify({candidates:[{content:{parts:[{text:q?'{"queries":["investimento cedo"]}':'Ele diz que **depende** [#1], e que testar antes ajuda [#2][#1].\n- primeiro ponto [#3]'}]}}]})}); }); };
/* the controls a thumb has to hit on these pages (inline links inside running text are left out, as WCAG 2.5.8 allows) */
const TAPS='.gthumb,a.st-a,.sets,.sugc button,.modes button,.cbadge .regen,.askgo,.sbtn,.shareb,.cta,.dets>summary,.keyst .linkbtn,.setp select,.setp input:not(.vh),.mnav a,.mmore-b,.mpan a,.themebtn,.msearch input,.chips a,.pill,.row-more,a.pm,.tcard,.gcard,.pc-e a,.w2more a,.go .btn,.foot-g a,.gsoc a,.lessbtn,.az a,details.how>summary,.mom .play,.ctxb,.mact a,.segc label,.tog,.gr,#more,.cl .tl,.cx-o a,#q,.try-chip,.ftog,.gq,.sel select,.tgl,.sortc label,.convo,.fchip,.fsh-x,.fsh-f button';
/* compact by design (Daniel, Dec 12 2026): the search toolbar, filters, chips and card actions, and the ask composer's controls (including Modo Direta/Aprofundada and "Gerar nova resposta") are
   24 to 32px tall with 12px text, at least 4px apart; so are the grouped footer links (26px rows, 4px apart) (WCAG 2.5.8 allows 24px targets with that spacing) */
const COMPACT='.modes button,.cbadge .regen,.foot-g a,.try-chip,.ftog,.tgl,.sortc label,.sel select,.rctl .shareb,.segc label,.gq,.gr,.mom .play,.ctxb,.mact a,.cl .tl,.cx-o a,.sets,.askgo,.sugc button,.tog,.fchip';
/* an open floating popover is opaque: the controls it covers can't be tapped, so they are not measured against it */
const POPS='.setp,#sv.fopen .filt';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu','--mute-audio']}); const errs=[];
for (const [vpn, vp] of [['390x844',{width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:3}],['393x873',{width:393,height:873,isMobile:true,hasTouch:true,deviceScaleFactor:3}]]) {
  const pg=await b.newPage(); await pg.setViewport(vp); pg.on('pageerror',e=>errs.push(String(e).slice(0,160))); await mockGemini(pg);
  const over=[], small=[], tight=[];
  for (const u of PAGES) { await pg.goto(BASE+u,{waitUntil:'networkidle2'});
    if(u==='/pergunte/?ajustes'){ await pg.evaluate(()=>{ localStorage.setItem('gc_gemini_key','AIzaFAKE'+'0'.repeat(32)); }); await pg.reload({waitUntil:'networkidle2'});
      /* the open popover covers what is under it, so only its own controls and the row above it are measured */
      await pg.evaluate(()=>{ document.getElementById('setd').open=true; document.getElementById('sug').style.display='none'; }); }
    if(u==='/pergunte/?answer'){ await pg.evaluate(()=>{ localStorage.setItem('gc_gemini_key','AIzaFAKE'+'0'.repeat(32)); }); await pg.reload({waitUntil:'networkidle2'});
      await pg.type('#aq','O que ele acha de levantar investimento cedo demais?'); await pg.click('#ask');
      await pg.waitForFunction(()=>document.querySelector('.turn .answer,.turn .tstat.err'),{timeout:120000}); await pg.evaluate(()=>{ const d=document.querySelector('.turn .dets'); if(d) d.open=true; }); }
    /* /convidados/ opens compact (no photos) by default; ?compacta is the same page with the photos shown via the button (src/gthumbs.js) */
    if(u==='/convidados/?compacta'){ await pg.click('#gthumb'); await new Promise(r=>setTimeout(r,200)); }
    if(u.startsWith('/pergunte/s/')) await pg.waitForFunction(()=>document.querySelector('#sv .answer'),{timeout:30000});
    if(u.startsWith('/busca/')){ await pg.waitForFunction(()=>document.querySelectorAll('#out .mom').length>0,{timeout:60000}); await pg.evaluate(()=>{ document.querySelector('#out .mom .ctxb').click(); const t=document.getElementById('ftog'); if(t && t.offsetParent) t.click(); }); await new Promise(r=>setTimeout(r,1200)); }
    if(u.startsWith('/?q=')) await pg.waitForFunction(()=>document.querySelectorAll('#out .mom').length>0,{timeout:60000});
    const r=await pg.evaluate((TAPS,COMPACT,POPS)=>{ const de=document.documentElement, W=de.clientWidth, res={over:[], small:[], tight:[]};
      if (de.scrollWidth>W) res.over.push('scrollWidth '+de.scrollWidth+' > clientWidth '+W);
      for (const el of document.querySelectorAll('main *')) { const bx=el.getBoundingClientRect(); if (bx.width && bx.right>W+1 && getComputedStyle(el).position!=='absolute' && !el.closest('.hrail,.mnav,.try-c,.st-jump')) { res.over.push(el.tagName.toLowerCase()+'.'+el.className+' right '+Math.round(bx.right)); break; } }
      const pops=[...document.querySelectorAll(POPS)].map(p=>({p, bx:p.getBoundingClientRect()})).filter(x=>x.bx.width>0 && x.bx.height>0);
      const under=(el,bx)=>pops.some(({p,bx:q})=>!p.contains(el) && bx.left<q.right && bx.right>q.left && bx.top<q.bottom && bx.bottom>q.top);
      /* the part of a control that shows: a row scrolled out of a scrolling list (the guest checklist, the "Experimente:" chips) is
         hidden by that list, so only what its scroll boxes leave visible is measured; a control cut at the edge is not held to the size */
      const shown=el=>{ let r=el.getBoundingClientRect(), cut=false; r={left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height};
        for (let a=el.parentElement; a && a!==document.documentElement; a=a.parentElement) { const o=getComputedStyle(a); if (!/auto|scroll|hidden|clip/.test(o.overflowX+' '+o.overflowY)) continue;
          const q=a.getBoundingClientRect(), n={left:Math.max(r.left,q.left), top:Math.max(r.top,q.top), right:Math.min(r.right,q.right), bottom:Math.min(r.bottom,q.bottom)};
          if (n.left>r.left+.5||n.top>r.top+.5||n.right<r.right-.5||n.bottom<r.bottom-.5) cut=true; r={...n, width:Math.max(0,n.right-n.left), height:Math.max(0,n.bottom-n.top)}; }
        return {bx:r, cut}; };
      const boxes=[...document.querySelectorAll(TAPS)].map(el=>({el, ...shown(el)})).filter(({el,bx})=>bx.width>1 && bx.height>1 && getComputedStyle(el).visibility!=='hidden' && !under(el,bx));
      /* a label must fit its own box, or it runs into the next control */
      for (const el of document.querySelectorAll('.mnav a')) if (el.scrollWidth>el.clientWidth+1) res.tight.push('nav link "'+el.textContent.trim()+'" overflows its box ('+el.scrollWidth+' > '+el.clientWidth+')');
      for (const {el,bx,cut} of boxes) if (!cut) if (el.matches(COMPACT) ? (bx.height<24-.5 || bx.width<24-.5) : (bx.height<44-.5 || bx.width<(el.matches('.az a')?32:44)-.5)) res.small.push((el.className||el.tagName)+' '+Math.round(bx.width)+'x'+Math.round(bx.height)+' "'+(el.textContent||el.placeholder||'').trim().slice(0,24)+'"');
      /* neighbours: two controls on the same row or column, not nested, closer than 8px. Segments of one segmented control, rows of
         one checklist, the header links and the rows of the Menu panel touch by design (each is still 44px tall and the whole box is the target), so they are
         not counted against each other; two compact controls need 4px between them, across or down */
      const grp=e=>e.closest('.segc,.sortc,.grows,.mnav,.mpan');
      for (let i=0;i<boxes.length;i++) for (let j=i+1;j<boxes.length;j++) { const a=boxes[i], c=boxes[j]; if (a.el.contains(c.el)||c.el.contains(a.el)) continue; if (grp(a.el) && grp(a.el)===grp(c.el)) continue;
        const gx=Math.max(c.bx.left-a.bx.right, a.bx.left-c.bx.right), gy=Math.max(c.bx.top-a.bx.bottom, a.bx.top-c.bx.bottom), need=(a.el.matches(COMPACT) && c.el.matches(COMPACT)) || (a.el.matches('.az a') && c.el.matches('.az a')) ? 4 : 8;
        if (gx<need-.5 && gy<need-.5 && (gx>=-.5||gy>=-.5)) res.tight.push((a.el.className||a.el.tagName)+' / '+(c.el.className||c.el.tagName)+' gap '+Math.round(Math.max(gx,gy)));
        else if (gx<-.5 && gy<-.5) res.tight.push((a.el.className||a.el.tagName)+' overlaps '+(c.el.className||c.el.tagName)); }
      /* the header: one row, wordmark on the left and the Menu button and theme toggle on the right, no section link inline (they are all in the panel) */
      const wm=document.querySelector('.wordmark'), mb=document.querySelector('.mmore-b'), th=document.querySelector('.themebtn'), mast=document.querySelector('.mast');
      const inl=[...document.querySelectorAll('.mnav a')].filter(a=>a.getBoundingClientRect().width>0).map(a=>a.textContent.trim());
      if (!wm || !mb || !th) res.tight.push('header is missing the wordmark, the Menu button or the theme toggle');
      else { const mid=e=>{ const q=e.getBoundingClientRect(); return (q.top+q.bottom)/2; }, h=mast.getBoundingClientRect().height, m=mb.getBoundingClientRect(), t=th.getBoundingClientRect();
        if (Math.abs(mid(wm)-mid(mb))>12 || Math.abs(mid(mb)-mid(th))>12 || h>72 || inl.length || m.right>W || t.right>W || !/Menu/.test(mb.textContent))
          res.tight.push('header is not one row of wordmark, Menu and theme: height '+Math.round(h)+', inline links '+inl.join(',')); }
      return res; }, TAPS, COMPACT, POPS);
    over.push(...r.over.map(x=>u+': '+x)); small.push(...r.small.map(x=>u+': '+x)); tight.push(...r.tight.map(x=>u+': '+x));
    if (u==='/') await pg.screenshot({path:'screenshots-review/home-'+vpn+'.png'});
    if (u.startsWith('/pergunte/')) await pg.screenshot({path:'screenshots-review/pergunte-'+(u.includes('/s/')?'shared':u.split('?')[1]||'start')+'-'+vpn+'.png',fullPage:true}); }
  /* the Menu panel lists every section, marks the current one, fits the screen and closes with Escape */
  await pg.goto(BASE+'/convidados/',{waitUntil:'networkidle2'}); await pg.tap('.mmore-b'); await new Promise(r=>setTimeout(r,150));
  const pan=await pg.evaluate(()=>{ const p=document.querySelector('.mpan'), b=p.getBoundingClientRect(), W=document.documentElement.clientWidth;
    const links=[...p.querySelectorAll('a')].filter(a=>a.getBoundingClientRect().height>=44-.5);
    return {open:document.getElementById('mmore').open, names:links.map(a=>a.textContent.trim()).join(','), cur:(p.querySelector('a[aria-current="page"]')||{}).textContent, inside:b.left>=0 && b.right<=W && b.bottom<=innerHeight}; });
  await pg.keyboard.press('Escape'); const shut=await pg.evaluate(()=>!document.getElementById('mmore').open);
  ok(vpn+': the Menu panel lists all sections, marks Convidados, fits the screen and closes with Escape', pan.open && pan.names==='Buscar,Pergunte,Episódios,Convidados,Estatísticas,Temas,Trilhas,Cortes,Posts no X,Dados,Sobre' && pan.cur==='Convidados' && pan.inside && shut, JSON.stringify(pan)+' closed '+shut);
  /* /convidados/: the first guest card starts inside the first screen */
  const card=await pg.evaluate(()=>{ const c=document.querySelector('.gtop .gcard,.gtop a'); return c ? Math.round(c.getBoundingClientRect().top) : -1; });
  ok(vpn+': on /convidados/ the first guest card starts in the top 60% of the first screen', card>0 && card<vp.height*.6, 'top '+card+' of '+vp.height);
  await pg.evaluate(()=>localStorage.clear());
  ok(vpn+': no sideways scroll on '+PAGES.map(x=>x.startsWith('/pergunte/s/')?'/pergunte/s/#j=…':x).join(' '), over.length===0, over.slice(0,4).join('; '));
  ok(vpn+': every control is at least 44x44 (the compact ones 24x24, the A to Z chips 32x44)', small.length===0, small.slice(0,6).join('; '));
  ok(vpn+': at least 8px between neighbouring controls, none overlap', tight.length===0, tight.slice(0,6).join('; '));
  // tap-to-play: the first clip card turns into a YouTube player at the clip's second, and the page does not navigate away
  await pg.goto(BASE+'/cortes/',{waitUntil:'networkidle2'}); const before=pg.url(); const want=await pg.$eval('a.pm',a=>a.dataset.start);
  await pg.tap('a.pm'); await new Promise(r=>setTimeout(r,400));
  const play=await pg.evaluate(()=>{ const f=document.querySelector('.pm-on iframe'); return f ? {src:f.src, w:Math.round(f.getBoundingClientRect().width)} : null; });
  ok(vpn+': tapping a clip card plays it in place from its second', !!play && pg.url()===before && /youtube-nocookie\.com\/embed\//.test(play.src) && play.src.includes('start='+want) && play.w>200, play?play.src.slice(0,90):'no iframe');
  await pg.close(); }
// reduced motion: no transitions on the search chips and controls, or on the clip cards
{ const pg=await b.newPage(); await pg.setViewport({width:390,height:844,isMobile:true,hasTouch:true}); await pg.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
  const dur=sel=>pg.evaluate(S=>S.map(s=>{ const el=document.querySelector(s); return el ? s+' '+getComputedStyle(el).transitionDuration : s+' missing'; }),sel);
  await pg.goto(BASE+'/',{waitUntil:'networkidle2'}); const t=await dur(['.try-chip','.segc span','.qrow','.sortc span','.tgl span']);
  await pg.goto(BASE+'/cortes/',{waitUntil:'networkidle2'}); t.push(...await dur(['a.pm img','.pm-play']));
  ok('prefers-reduced-motion turns the transitions off', t.every(x=>/ 0s$/.test(x)), t.join(', ')); await pg.close(); }
// 360px phones: the header stays one row and nothing scrolls sideways on the pages this change touched
{ const pg=await b.newPage(); await pg.setViewport({width:360,height:780,isMobile:true,hasTouch:true,deviceScaleFactor:3}); const bad=[];
  for (const u of ['/','/convidados/','/estatisticas/','/episodios/']) { await pg.goto(BASE+u,{waitUntil:'networkidle2'});
    const r=await pg.evaluate(()=>{ const W=document.documentElement.clientWidth, h=document.querySelector('.mast').getBoundingClientRect().height, t=document.querySelector('.themebtn').getBoundingClientRect();
      return {sw:document.documentElement.scrollWidth, W, h:Math.round(h), tr:Math.round(t.right)}; });
    if (r.sw>r.W || r.h>72 || r.tr>r.W) bad.push(u+' '+JSON.stringify(r)); }
  ok('360x780: one-row header and no sideways scroll on /, /convidados/, /estatisticas/, /episodios/', bad.length===0, bad.join('; ')); await pg.close(); }
// desktop: the header fits one row at each width, shows the sections that fit (Estatísticas from 1024px), and the rest sit under "Mais"
{ const pg=await b.newPage(); const bad=[];
  for (const [w, want] of [[800,'Buscar,Pergunte,Episódios,Convidados'],[1024,'Buscar,Pergunte,Episódios,Convidados,Estatísticas,Temas'],[1440,'Buscar,Pergunte,Episódios,Convidados,Estatísticas,Temas,Trilhas']]) {
    await pg.setViewport({width:w,height:900}); await pg.goto(BASE+'/estatisticas/',{waitUntil:'networkidle2'});
    const r=await pg.evaluate(()=>{ const vis=e=>e.getBoundingClientRect().width>0, W=document.documentElement.clientWidth, mast=document.querySelector('.mast-in');
      const inl=[...document.querySelectorAll('.mnav a')].filter(vis), tops=new Set(inl.map(a=>Math.round(a.getBoundingClientRect().top/8)));
      const more=[...document.querySelectorAll('.mpan a')].filter(a=>getComputedStyle(a.parentElement).display!=='none').map(a=>a.textContent.trim());
      return {names:inl.map(a=>a.textContent.trim()).join(','), rows:tops.size, h:Math.round(mast.getBoundingClientRect().height), sw:document.documentElement.scrollWidth, W, more, cur:(document.querySelector('.mnav a[aria-current]')||{}).textContent||'', mcur:document.getElementById('mmore').dataset.cur}; });
    const allIn=r.names.split(',').concat(r.more);
    if (r.names!==want || r.rows!==1 || r.h>72 || r.sw>r.W || allIn.length!==11 || (w>=1024 ? r.cur!=='Estatísticas' : r.mcur!=='2')) bad.push(w+' '+JSON.stringify(r)); }
  ok('desktop header: one row at 800, 1024 and 1440px, Estatísticas inline from 1024px, every section either inline or under Mais', bad.length===0, bad.join('; '));
  // Issue #29: the episode player keeps 16:9 on a desktop viewport (the sticky rail used to squash it)
  const ratios=[]; for (const [w,h] of [[1366,768],[1920,1080],[1280,640]]) { await pg.setViewport({width:w,height:h}); await pg.goto(BASE+'/v/'+vid+'/',{waitUntil:'networkidle2'});
    ratios.push(await pg.evaluate(()=>{ const p=document.querySelector('.player'); const q=p.getBoundingClientRect(); return q.height ? +(q.width/q.height).toFixed(3) : 0; })); }
  ok('the /v/ player stays 16:9 at 1366x768, 1920x1080 and 1280x640', ratios.every(x=>Math.abs(x-16/9)<.02), ratios.join(', ')); await pg.close(); }
// "Filtros" on a phone: a bottom sheet over the page (fixed to the bottom, at most 85% tall, sticky header and footer inside the
// screen), the page behind does not move, the backdrop, Escape and "Ver N trechos" close it with the focus back on "Filtros",
// the chips sit under the toolbar, dark mode keeps it dark, and growing the window to desktop leaves no backdrop or lock behind
{ const pg=await b.newPage(); await pg.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2}); const bad=[];
  await pg.goto(BASE+'/?q=bip&sort=oldest&type=live',{waitUntil:'networkidle2'}); await pg.waitForFunction(()=>document.querySelectorAll('#out .mom').length>0,{timeout:60000});
  await pg.evaluate(()=>window.scrollTo(0,300)); await new Promise(r=>setTimeout(r,100));
  const closed=await pg.evaluate(()=>{ const c=[...document.querySelectorAll('#fchips .fchip')].map(b=>b.textContent), t=document.getElementById('ftog').getBoundingClientRect(), ch=document.getElementById('fchips').getBoundingClientRect();
    return {c, chipsBelow:ch.top>=t.bottom-1, sw:document.documentElement.scrollWidth, W:document.documentElement.clientWidth}; });
  if (closed.c.join('|')!=='Lives×' || !closed.chipsBelow || closed.sw>closed.W) bad.push('closed '+JSON.stringify(closed));
  await pg.tap('#ftog'); await new Promise(r=>setTimeout(r,400));
  const open=await pg.evaluate(()=>{ const f=document.getElementById('filt'), r=f.getBoundingClientRect(), H=innerHeight, W=document.documentElement.clientWidth, cs=getComputedStyle(f);
    const h=f.querySelector('.fsh-h').getBoundingClientRect(), ft=f.querySelector('.fsh-f').getBoundingClientRect(), x=document.getElementById('fclose').getBoundingClientRect();
    const bk=document.getElementById('fback'), bkr=bk.getBoundingClientRect();
    return {pos:cs.position, bottom:Math.round(r.bottom), H, top:Math.round(r.top), maxH:r.height<=H*.86, full:r.left<=0.5&&r.right>=W-.5, radius:cs.borderTopLeftRadius,
      head:h.top>=r.top-1&&h.height>0, foot:ft.bottom<=H+1&&ft.height>0, x:[Math.round(x.width),Math.round(x.height)], back:getComputedStyle(bk).display!=='none'&&bkr.height>=H-1,
      lock:getComputedStyle(document.documentElement).overflow, y:scrollY, role:f.getAttribute('role'), modal:f.getAttribute('aria-modal'), focus:document.activeElement&&document.activeElement.id,
      see:document.getElementById('fsee').textContent, sw:document.documentElement.scrollWidth, W2:W}; });
  if (open.pos!=='fixed' || Math.abs(open.bottom-open.H)>1 || !open.maxH || !open.full || open.radius==='0px' || !open.head || !open.foot || open.x[0]<44 || open.x[1]<44 || !open.back || open.lock!=='hidden' || open.y!==300 || open.role!=='dialog' || open.modal!=='true' || open.focus!=='fclose' || !/^Ver \d+ trechos?$/.test(open.see) || open.sw>open.W2) bad.push('open '+JSON.stringify(open));
  /* a swipe on the page behind does not scroll it */
  await pg.mouse.wheel({deltaY:400}); await new Promise(r=>setTimeout(r,200)); const y2=await pg.evaluate(()=>scrollY); if (y2!==300) bad.push('page scrolled behind the sheet: '+y2);
  await pg.screenshot({path:'screenshots-review/filter-sheet-390x844.png'});
  /* a finger drag inside the open sheet scrolls it, down and back up, over the filters at the top AND over the guest list (Daniel, Dec 13 2026:
     the list was an overflow:auto box with no height limit that caught every touch and wheel and scrolled nothing). Real touch input through the
     browser (CDP Input.dispatchTouchEvent goes through Chromium's compositor scroll path), and the page behind stays where it is */
  { const cdp=await pg.createCDPSession(); const sheet=()=>pg.evaluate(()=>{ const b=document.querySelector('#filt .fsh-b'), g=document.getElementById('gf'), r=b.getBoundingClientRect();
      return {top:Math.round(b.scrollTop), max:Math.round(b.scrollHeight-b.clientHeight), gOv:getComputedStyle(g).overflowY, gTop:Math.round(g.scrollTop), y:scrollY, r:[r.top,r.bottom], gr:document.querySelector('#gf .gr').getBoundingClientRect().top}; });
    const drag=async(x,y,dy)=>{ await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]}); for (let i=1;i<=15;i++){ await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y+dy*i/15}]}); await new Promise(r=>setTimeout(r,16)); }
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}); await new Promise(r=>setTimeout(r,700)); };
    const s0=await sheet(); if (s0.max<400) bad.push('sheet not scrollable: '+JSON.stringify(s0)); if (s0.gOv==='auto'||s0.gOv==='scroll') bad.push('guest list is a scroll box inside the sheet (overflow '+s0.gOv+')');
    await drag(195,s0.r[0]+70,-160); const s1=await sheet(); if (s1.top<100) bad.push('finger drag over the filters did not scroll the sheet '+JSON.stringify([s0.top,s1.top]));
    const rowY=Math.round(Math.min(Math.max(s1.gr,s1.r[0]+40),s1.r[1]-120))+0; const gy=await pg.evaluate(()=>{ const b=document.querySelector('#filt .fsh-b').getBoundingClientRect(); const rows=[...document.querySelectorAll('#gf .gr')].map(e=>e.getBoundingClientRect()).filter(q=>q.top>b.top+40&&q.bottom<b.bottom-60); return Math.round(rows[Math.min(3,rows.length-1)].top+rows[0].height/2); });
    await drag(195,gy,-300); const s2=await sheet(); if (s2.top<s1.top+200) bad.push('finger drag over a guest row did not scroll the sheet '+JSON.stringify([s1.top,s2.top]));
    await drag(195,gy,300); const s3=await sheet(); if (s3.top>s2.top-200) bad.push('finger drag back down over a guest row did not scroll back up '+JSON.stringify([s2.top,s3.top]));
    await drag(195,s0.r[0]+70,400); const s4=await sheet(); if (s4.top>=s3.top-100) bad.push('finger drag back down over the filters did not scroll back up '+JSON.stringify([s3.top,s4.top]));
    await pg.mouse.move(195,gy); await pg.mouse.wheel({deltaY:400}); await new Promise(r=>setTimeout(r,400)); const s5=await sheet(); if (s5.top<s4.top+250) bad.push('wheel over the guest list did not scroll the sheet '+JSON.stringify([s4.top,s5.top]));
    if ([s1,s2,s3,s4,s5].some(x=>x.y!==300)) bad.push('the page behind moved while the sheet scrolled: '+[s1,s2,s3,s4,s5].map(x=>x.y));
    await pg.evaluate(()=>{ document.querySelector('#filt .fsh-b').scrollTop=0; }); await new Promise(r=>setTimeout(r,100)); }
  await pg.touchscreen.tap(195, 60); await new Promise(r=>setTimeout(r,200));
  const afterBack=await pg.evaluate(()=>({open:document.getElementById('sv').classList.contains('fopen'), focus:document.activeElement&&document.activeElement.id, lock:getComputedStyle(document.documentElement).overflow, y:scrollY}));
  if (afterBack.open || afterBack.focus!=='ftog' || afterBack.lock==='hidden' || afterBack.y!==300) bad.push('backdrop '+JSON.stringify(afterBack));
  await pg.tap('#ftog'); await new Promise(r=>setTimeout(r,300)); await pg.keyboard.press('Escape'); if (await pg.evaluate(()=>document.getElementById('sv').classList.contains('fopen'))) bad.push('Escape left it open');
  await pg.tap('#ftog'); await new Promise(r=>setTimeout(r,300)); await pg.tap('#fsee'); await new Promise(r=>setTimeout(r,200)); if (await pg.evaluate(()=>document.getElementById('sv').classList.contains('fopen')||document.activeElement.id!=='ftog')) bad.push('"Ver N trechos" left it open');
  /* Tab stays inside the open sheet */
  await pg.tap('#ftog'); await new Promise(r=>setTimeout(r,300)); let outside=0; for (let i=0;i<12;i++){ await pg.keyboard.press('Tab'); if (!(await pg.evaluate(()=>!!(document.activeElement&&document.activeElement.closest('#filt'))))) outside++; }
  if (outside) bad.push('Tab left the sheet '+outside+' times');
  /* dark mode: the sheet takes the dark surface */
  await pg.emulateMediaFeatures([{name:'prefers-color-scheme',value:'dark'}]); await new Promise(r=>setTimeout(r,150));
  const dark=await pg.evaluate(()=>{ const c=getComputedStyle(document.getElementById('filt')).backgroundColor.match(/\d+/g).map(Number); return c[0]+c[1]+c[2]; }); if (dark>200) bad.push('sheet not dark in dark mode ('+dark+')');
  await pg.emulateMediaFeatures([{name:'prefers-color-scheme',value:'light'}]);
  /* the window grows to desktop while the sheet is open */
  await pg.setViewport({width:1280,height:800}); await new Promise(r=>setTimeout(r,300));
  const desk=await pg.evaluate(()=>{ const f=document.getElementById('filt'); return {open:document.getElementById('sv').classList.contains('fopen'), pos:getComputedStyle(f).position, role:f.getAttribute('role'), back:getComputedStyle(document.getElementById('fback')).display, lock:getComputedStyle(document.documentElement).overflow, head:getComputedStyle(f.querySelector('.fsh-h')).display, foot:getComputedStyle(f.querySelector('.fsh-f')).display, w:Math.round(f.getBoundingClientRect().width)}; });
  if (desk.open || desk.pos!=='sticky' || desk.role || desk.back!=='none' || desk.lock==='hidden' || desk.head!=='none' || desk.foot!=='none' || desk.w<200) bad.push('desktop '+JSON.stringify(desk));
  /* desktop: the wheel over the guest list scrolls the list without grabbing its scrollbar, and at its end hands the wheel on to the column or page */
  { await pg.mouse.move(100,100); const g=()=>pg.evaluate(()=>{ const e=document.getElementById('gf'), f=document.getElementById('filt'); return {top:Math.round(e.scrollTop), max:Math.round(e.scrollHeight-e.clientHeight), ft:Math.round(f.scrollTop), y:Math.round(scrollY), box:(r=>[r.left+r.width/2,r.top+Math.min(r.height,300)/2])(e.getBoundingClientRect()), ov:getComputedStyle(e).overscrollBehaviorY}; });
    await pg.evaluate(()=>document.getElementById('gf').scrollIntoView({block:'center'})); await new Promise(r=>setTimeout(r,200)); const a=await g(); await pg.mouse.move(a.box[0],a.box[1]);
    await pg.mouse.wheel({deltaY:300}); await new Promise(r=>setTimeout(r,500)); const a1=await g(); if (a.max<300 || a1.top<250 || a1.top>350) bad.push('desktop wheel over the guest list '+JSON.stringify([a.top,a1.top,a.max]));
    await pg.evaluate(()=>{ const e=document.getElementById('gf'); e.scrollTop=e.scrollHeight; }); const a2=await g(); await pg.mouse.wheel({deltaY:300}); await new Promise(r=>setTimeout(r,600)); const a3=await g();
    if (a3.ov==='contain' || (a3.y===a2.y && a3.ft===a2.ft)) bad.push('desktop wheel at the end of the guest list is trapped (nothing else scrolled) '+JSON.stringify([a2,a3])); }
  ok('phone "Filtros": a bottom sheet with sticky header and footer, page locked behind, backdrop / Escape / "Ver N trechos" close it, Tab stays in, dark mode, back to the left column on desktop', bad.length===0, bad.join('; '));
  /* desktop: the left column as before, and one tap on "Lives ×" removes the filter */
  await pg.goto(BASE+'/?q=bip&sort=oldest&type=live',{waitUntil:'networkidle2'}); await pg.waitForFunction(()=>document.querySelectorAll('#fchips .fchip').length===1,{timeout:60000});
  await pg.click('#fchips .fchip'); await pg.waitForFunction(()=>document.getElementById('fchips').hidden && document.getElementById('type').value==='' && !/type=/.test(location.search),{timeout:60000}).catch(()=>{});
  const dk=await pg.evaluate(()=>({hidden:document.getElementById('fchips').hidden, type:document.getElementById('type').value, url:location.search, ftog:getComputedStyle(document.getElementById('ftog')).display, sw:document.documentElement.scrollWidth, W:document.documentElement.clientWidth}));
  ok('desktop: the filters stay the left column ("Filtros" hidden) and "Lives ×" removes the Tipo filter in one click', dk.hidden && dk.type==='' && dk.url==='?q=bip&sort=oldest' && dk.ftog==='none' && dk.sw<=dk.W, JSON.stringify(dk));
  await pg.close(); }
await b.close(); console.log(out.join('\n')); console.log('page errors:', JSON.stringify(errs.slice(0,10)));
