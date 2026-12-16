import puppeteer from 'puppeteer-core';
const BASE=process.env.BASE||'http://127.0.0.1:8765'; const out=[]; const ok=(n,c,d='')=>{ out.push((c?'PASS ':'FAIL ')+n+(d?' — '+d:'')); };
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu','--autoplay-policy=no-user-gesture-required','--mute-audio']});
const errs=[];
async function newPage(vp){ const pg=await b.newPage(); await pg.setUserAgent((await b.userAgent()).replace('HeadlessChrome','Chrome')+(vp.isMobile?' Mobile':'')); await pg.setViewport(vp); pg.on('pageerror',e=>errs.push(String(e).slice(0,200))); return pg; }
const MODE=process.env.MODE||'hybrid'; const Q=process.env.Q||'como levantar a primeira rodada de investimento';
for (const [vpn, vp] of [['desktop',{width:1440,height:960}],['mobile',{width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2}]]) {
  const pg=await newPage(vp);
  // 1. search returns quotes
  await pg.goto(BASE+'/busca/?q='+encodeURIComponent(Q)+(MODE!=='hybrid'?'&mode='+MODE:''),{waitUntil:'networkidle2',timeout:90000});
  try{ await pg.waitForFunction(()=>document.querySelectorAll('#out .mom').length>0 && !/Carregando a busca por sentido/.test(document.getElementById('info').textContent),{timeout:240000}); }catch(e){}
  const res=await pg.evaluate(()=>({info:document.getElementById('info').textContent, n:new Set([...document.querySelectorAll('#out .mom a.tc')].map(a=>a.pathname)).size, cards:document.querySelectorAll('#out .mom').length, play:!!document.querySelector('#out .mom .play time, #out .mom .play span'), ctxb:!!document.querySelector('#out .mom .ctxb'), sem:document.querySelectorAll('#out .mom.sem').length, first:document.querySelector('#out .mom blockquote')?.textContent.slice(0,140), tc:document.querySelector('#out .mom a.tc')?.getAttribute('href')}));
  ok(vpn+': search returns quote cards (play pill, quote, episode link, Contexto)', res.n>0 && !!res.first && res.play && res.ctxb, res.cards+' cards in '+res.n+' videos | '+res.info.slice(0,120)+' | '+res.first);
  if(vpn==='desktop') await pg.screenshot({path:'screenshots-review/search-results-'+MODE+'-desktop.png'}); else await pg.screenshot({path:'screenshots-review/search-results-'+MODE+'-mobile.png'});
  // 2. inline play
  const playT=await pg.evaluate(()=>{ const b=document.querySelector('#out button.play'); b.click(); return b.dataset.t; }); await sleep(1500);
  const mp=await pg.evaluate(()=>{ const m=document.getElementById('mp'); const r=m&&m.getBoundingClientRect(); return {src:m?.querySelector('iframe')?.src||'', n:document.querySelectorAll('.mplayer').length, fixed:m?getComputedStyle(m).position:'', right:r?innerWidth-r.right:-1, x:(()=>{ const b=m?.querySelector('.mp-x')?.getBoundingClientRect(); return b?Math.round(Math.min(b.width,b.height)):0; })(), bottom:r?innerHeight-r.bottom:-1, over:document.documentElement.scrollWidth>document.documentElement.clientWidth+1}; });
  ok(vpn+': ▶ opens one floating youtube-nocookie player at that second, bottom right', mp.n===1 && mp.src.startsWith('https://www.youtube-nocookie.com/embed/') && mp.src.includes('start='+playT+'&') && mp.fixed==='fixed' && mp.right>=0 && mp.right<=24 && mp.bottom>=0 && mp.bottom<=40 && mp.x>=44 && !mp.over, JSON.stringify(mp));
  if(vpn==='mobile') await pg.screenshot({path:'screenshots-review/search-player-mobile.png'});
  await pg.evaluate(()=>{ const b=document.querySelectorAll('#out button.play')[3]; if(b) b.click(); }); await sleep(800);
  const mp2=await pg.evaluate(()=>{ const b=document.querySelectorAll('#out button.play')[3]; const m=document.getElementById('mp'); return {n:document.querySelectorAll('.mplayer').length, src:document.querySelector('#mp iframe')?.src||'', vid:b?.dataset.vid, t:b?.dataset.t, at:m?.dataset.t, poster:!!m?.querySelector('.mp-poster'), link:m?.querySelector('.mp-o')?.getAttribute('href')}; });
  /* same video: the player seeks in place (the frame keeps its first start=); another video: a new frame from that second */
  ok(vpn+': a second ▶ reuses the same player', mp2.n===1 && mp2.at===mp2.t && mp2.link==='/v/'+mp2.vid+'/?t='+mp2.t && mp2.src.includes('/embed/'+mp2.vid+'?') && mp2.poster, JSON.stringify(mp2));
  await pg.evaluate(()=>document.querySelector('#out .mom .ctxb').click()); try{ await pg.waitForFunction(()=>document.querySelectorAll('#out .ctx:not([hidden]) .cl').length>0,{timeout:15000}); }catch(e){}
  const cx=await pg.evaluate(()=>({lines:document.querySelectorAll('#out .ctx:not([hidden]) .cl').length, cur:document.querySelectorAll('#out .ctx:not([hidden]) .cl.in').length, exp:document.querySelector('#out .mom .ctxb').getAttribute('aria-expanded')}));
  ok(vpn+': Contexto opens the lines around the quote', cx.lines>cx.cur && cx.cur>0 && cx.exp==='true', JSON.stringify(cx));
  await pg.keyboard.press('Escape'); await sleep(300);
  ok(vpn+': Escape closes the player', await pg.evaluate(()=>document.getElementById('mp').hidden && !document.querySelector('#mp iframe')));
  // 3. click result -> episode at the right second
  const href=res.tc; const want=+new URL(href,BASE).searchParams.get('t');
  await Promise.all([pg.waitForNavigation({waitUntil:'domcontentloaded'}), pg.click('#out .mom a.tc')]);
  try{ await pg.waitForFunction(()=>!!window.__gcPlayer,{timeout:45000}); }catch(e){}
  await sleep(1500);
  const st=await pg.evaluate(()=>{ const p=window.__gcPlayer; const f=document.querySelector('.player iframe'); return {ready:!!p, src:f?f.src:'', t:p?p.getCurrentTime():-1, on:document.querySelector('.s.on')?.dataset.t, onText:document.querySelector('.s.on')?.textContent.slice(0,80), vis:(()=>{ const r=document.querySelector('.s.on')?.getBoundingClientRect(); return r? r.top>=0 && r.bottom<=innerHeight : false; })()}; });
  ok(vpn+': result opens the episode with the YouTube player cued at that second', st.ready && st.src.includes('start='+want) && Math.abs(st.t-want)<2, 'wanted '+want+'s; iframe start='+(st.src.match(/start=(\d+)/)||[])[1]+'; player API reports '+(st.t||0).toFixed(1)+'s');
  const on1=+st.on; ok(vpn+': transcript highlights and scrolls to that second on arrival', st.on!=null && on1<=want+1 && on1>=want-15 && st.vis, 'segment at '+st.on+'s ("'+st.onText+'"), on screen '+st.vis);
  // YouTube does not stream video to this box (playback stalls in buffering), so playback is simulated by driving the player clock.
  await pg.evaluate(w=>{ const p=window.__gcPlayer; const t0=performance.now(); p.getCurrentTime=()=>w+(performance.now()-t0)/1000*4; p.getPlayerState=()=>1; window.__seeks=[]; const s0=p.seekTo.bind(p); p.seekTo=(t,a)=>{ window.__seeks.push(t); const t1=performance.now(); p.getCurrentTime=()=>t+(performance.now()-t1)/1000; return s0(t,a); }; }, want);
  await sleep(10000);
  const st2=await pg.evaluate(()=>({t:window.__gcPlayer.getCurrentTime(), on:document.querySelector('.s.on')?.dataset.t, cur:document.querySelector('.para.cur .tc')?.textContent, vis:(()=>{ const r=document.querySelector('.s.on')?.getBoundingClientRect(); return r? r.top>=0 && r.bottom<=innerHeight : false; })(), toc:document.querySelector('#toc a[aria-current]')?.textContent}));
  ok(vpn+': highlight follows playback and stays on screen (simulated clock, 4x)', +st2.on>on1 && st2.vis, 'segment '+on1+' → '+st2.on+' at clock '+st2.t.toFixed(1)+'s; paragraph '+st2.cur+'; chapter "'+(st2.toc||'')+'"');
  await pg.screenshot({path:'screenshots-review/episode-playing-'+vpn+'.png'});
  const target=await pg.evaluate(()=>{ const segs=[...document.querySelectorAll('#transcript .s')]; const s=segs[Math.floor(segs.length/2)]; s.scrollIntoView({block:'center'}); return +s.dataset.t; });
  await sleep(500); await pg.evaluate(()=>{ const segs=[...document.querySelectorAll('#transcript .s')]; segs[Math.floor(segs.length/2)].click(); }); await sleep(1200);
  const sk=await pg.evaluate(()=>({seeks:window.__seeks, on:document.querySelector('.s.on')?.dataset.t, url:location.search}));
  ok(vpn+': clicking a transcript line seeks the player there', sk.seeks.length && Math.abs(sk.seeks[sk.seeks.length-1]-target)<0.01 && Math.abs(+sk.on-target)<0.01, 'seekTo('+sk.seeks.join(',')+'), highlighted '+sk.on+', url '+sk.url);
  const ch=await pg.evaluate(()=>{ const a=[...document.querySelectorAll(innerWidth<900?'.toc-m a':'#toc a')][2]; if(!a) return null; if(innerWidth<900) document.querySelector('.toc-m').open=true; a.click(); return +a.dataset.t; }); await sleep(800);
  if(ch!=null){ const s2=await pg.evaluate(()=>window.__seeks[window.__seeks.length-1]); ok(vpn+': clicking a chapter seeks the player there', Math.abs(s2-ch)<0.01, 'chapter '+ch+'s → seekTo('+s2+')'); }
  // 5. in-transcript search
  await pg.type('#tq','empresa'); await sleep(800);
  const tqn=await pg.evaluate(()=>({n:document.getElementById('tqn').textContent, marks:document.querySelectorAll('#transcript mark').length}));
  ok(vpn+': search inside the transcript marks matches', tqn.marks>0, tqn.n);
  await pg.close();
}
// 7. theme toggle: cycles Auto -> Claro -> Escuro -> Auto, persists across reload, on every page type, desktop + mobile
for (const [vpn, vp] of [['desktop',{width:1440,height:960}],['mobile',{width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2}]]) {
  const pg=await newPage(vp);
  await pg.emulateMediaFeatures([{name:'prefers-color-scheme', value:'light'}]);
  const state=()=>pg.evaluate(()=>{ const b=document.getElementById('themebtn'); const r=b?.getBoundingClientRect(); return {attr:document.documentElement.getAttribute('data-theme'), stored:(()=>{try{return localStorage.getItem('gigacast-theme')}catch(e){return null}})(), pref:b?.dataset.themePref, label:b?.querySelector('.themebtn-l')?.textContent, aria:b?.getAttribute('aria-label'), bg:getComputedStyle(document.body).backgroundColor, visible:!!b && r.width>0 && r.height>0 && r.left>=0 && r.right<=innerWidth, inHeader:!!b?.closest('header.mast')}; });
  const click=async()=>{ await pg.click('#themebtn'); await sleep(150); };
  await pg.goto(BASE+'/',{waitUntil:'domcontentloaded'}); await pg.evaluate(()=>{ try{ localStorage.removeItem('gigacast-theme'); }catch(e){} }); await pg.reload({waitUntil:'domcontentloaded'});
  const s0=await state();
  await click(); const s1=await state();
  await click(); const s2=await state();
  await pg.reload({waitUntil:'domcontentloaded'}); const s3=await state();
  // saved dark survives navigation to an episode page (jornal) and is applied before paint there
  const ep=(await pg.evaluate(()=>document.querySelector('a[href^="/v/"]')?.getAttribute('href'))) || '/sobre/';
  await pg.goto(BASE+ep,{waitUntil:'domcontentloaded'}); const s4=await state();
  await pg.goto(BASE+'/sobre/',{waitUntil:'domcontentloaded'}); const s5=await state();
  await click(); const s6=await state(); // -> auto
  await pg.reload({waitUntil:'domcontentloaded'}); const s7=await state();
  // explicit light must win over a dark system setting
  await pg.emulateMediaFeatures([{name:'prefers-color-scheme', value:'dark'}]); await pg.reload({waitUntil:'domcontentloaded'}); const d0=await state();
  await click(); const d1=await state(); // auto -> light
  const cyc = s0.pref==='auto' && s0.attr===null && s1.pref==='light' && s1.attr==='light' && s1.label==='Claro' && s2.pref==='dark' && s2.attr==='dark' && s2.label==='Escuro' && s2.stored==='dark';
  const colors = s0.bg===s1.bg && s2.bg!==s0.bg && s3.bg===s2.bg && d0.bg===s2.bg && d1.bg===s0.bg;
  const persist = s3.attr==='dark' && s3.pref==='dark' && s4.attr==='dark' && s5.attr==='dark' && s6.pref==='auto' && s6.attr===null && s7.pref==='auto' && s7.attr===null;
  const ui = s0.visible && s0.inHeader && /Tema/.test(s0.aria||'') && s2.visible;
  ok(vpn+': theme toggle cycles Auto → Claro → Escuro and changes the colors', cyc && colors, 'bg auto '+s0.bg+', claro '+s1.bg+', escuro '+s2.bg+'; system dark + auto '+d0.bg+', system dark + claro '+d1.bg);
  ok(vpn+': theme choice persists across reload and navigation ('+ep+'), auto clears it', persist, 'reload '+s3.attr+', episode '+s4.attr+', sobre '+s5.attr+', after auto '+s6.attr+'/'+s7.attr+', stored '+s7.stored);
  ok(vpn+': theme button is visible in the header with an accessible label', ui, s0.aria);
  await pg.screenshot({path:'screenshots-review/theme-dark-'+vpn+'.png'});
  await pg.close();
}
// 8. Wave 1 pages (trilhas, convidados, temas hub, home, /episodios/, /cortes/): no horizontal overflow on desktop + 390 and 393 wide (the home's chip strip ul.try-c scrolls sideways on purpose, so only its own box has to fit), theme toggle works there, filters work
const firstHref=async(u,re)=>{ const t=await (await fetch(BASE+u)).text(); return (t.match(re)||[])[1]; };
const trilha=await firstHref('/trilhas/',/href="(\/trilhas\/[a-z0-9-]+\/)"/), guest=await firstHref('/convidados/',/class="gtop"[^]*?href="(\/convidados\/[a-z0-9-]+\/)"/);
const W1=['/trilhas/',trilha,'/convidados/',guest,'/temas/','/','/episodios/','/cortes/'];
for (const [vpn, vp] of [['desktop',{width:1440,height:960}],['mobile',{width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2}],['mobile-393',{width:393,height:873,isMobile:true,hasTouch:true,deviceScaleFactor:3}]]) {
  const pg=await newPage(vp); const over=[];
  for (const u of W1) { await pg.goto(BASE+u,{waitUntil:'networkidle2'}); for (const d of await pg.evaluate(()=>{ const r=[]; const W=document.documentElement.clientWidth; if(document.documentElement.scrollWidth>W+1) r.push('page scrollWidth '+document.documentElement.scrollWidth+' > '+W);
      /* a box inside a strip that scrolls sideways on purpose (overflow-x auto or scroll, like the home's ul.try-c chips) only counts up to that strip's own right edge */const vis=el=>{ let x=el.getBoundingClientRect().right; for (let a=el.parentElement; a && a!==document.body; a=a.parentElement) { const o=getComputedStyle(a).overflowX; if (o==='auto'||o==='scroll') x=Math.min(x, a.getBoundingClientRect().right); } return x; };for (const el of document.querySelectorAll('main *')) { const b=el.getBoundingClientRect(); if(b.width && vis(el)>W+1 && getComputedStyle(el).position!=='absolute' && !el.closest('.mnav,.hrail')) { r.push(el.tagName.toLowerCase()+'.'+el.className+' right '+Math.round(vis(el))); break; } } return r; })) over.push(u+': '+d); }
  ok(vpn+': Wave 1 pages have no horizontal overflow ('+W1.join(' ')+')', over.length===0, over.slice(0,4).join('; '));
  if (vpn==='mobile') { await pg.goto(BASE+trilha,{waitUntil:'networkidle2'}); await pg.screenshot({path:'screenshots-review/trilha-mobile.png',fullPage:false}); }
  // theme toggle on a trilha and a guest profile: Auto -> Claro -> Escuro changes colors and persists across navigation
  await pg.emulateMediaFeatures([{name:'prefers-color-scheme', value:'light'}]);
  await pg.goto(BASE+trilha,{waitUntil:'domcontentloaded'}); await pg.evaluate(()=>{ try{ localStorage.removeItem('gigacast-theme'); }catch(e){} }); await pg.reload({waitUntil:'domcontentloaded'});
  const bg=()=>pg.evaluate(()=>({bg:getComputedStyle(document.body).backgroundColor, attr:document.documentElement.getAttribute('data-theme'), pref:document.getElementById('themebtn')?.dataset.themePref}));
  const t0=await bg(); await pg.click('#themebtn'); await sleep(150); const t1=await bg(); await pg.click('#themebtn'); await sleep(150); const t2=await bg();
  await pg.goto(BASE+guest,{waitUntil:'domcontentloaded'}); const t3=await bg(); await pg.click('#themebtn'); await sleep(150); const t4=await bg();
  ok(vpn+': theme toggle works on '+trilha+' and '+guest, t0.pref==='auto' && t1.attr==='light' && t1.bg===t0.bg && t2.attr==='dark' && t2.bg!==t0.bg && t3.attr==='dark' && t3.bg===t2.bg && t4.pref==='auto' && t4.attr===null, [t0,t1,t2,t3,t4].map(x=>x.pref+':'+x.bg).join(' → '));
  if (vpn==='mobile') { await pg.click('#themebtn'); await pg.click('#themebtn'); await pg.goto(BASE+'/trilhas/',{waitUntil:'networkidle2'}); await pg.screenshot({path:'screenshots-review/trilhas-dark-mobile.png'}); await pg.click('#themebtn'); await pg.click('#themebtn'); }
  // live filters
  const filt=async(u,inp,q)=>{ await pg.goto(BASE+u,{waitUntil:'networkidle2'}); const all=await pg.evaluate(i=>document.querySelector(document.getElementById(i).dataset.filter).querySelectorAll('[data-s]').length,inp); await pg.type('#'+inp,q); await sleep(300);
    return pg.evaluate((i,all)=>{ const root=document.querySelector(document.getElementById(i).dataset.filter); const vis=[...root.querySelectorAll('[data-s]')].filter(x=>!x.hidden&&x.offsetParent!==null); return {all, vis:vis.length, ok:vis.every(x=>x.dataset.s.includes(GC.norm(document.getElementById(i).value))), count:document.getElementById(document.getElementById(i).dataset.count).textContent}; },inp,all); };
  const f1=await filt('/convidados/','gf','dubugras'), f2=await filt('/temas/','tf','vendas');
  ok(vpn+': /convidados/ filter narrows the list', f1.vis>0 && f1.vis<f1.all && f1.ok, f1.vis+' of '+f1.all+' · '+f1.count);
  ok(vpn+': /temas/ filter narrows the list', f2.vis>0 && f2.vis<f2.all && f2.ok, f2.vis+' of '+f2.all+' · '+f2.count);
  await pg.close();
}
// 9. Wave 2 pages (guias, evolução): no horizontal overflow on desktop + 390x844, theme toggle works on a guia and an evolução page
const guia=await firstHref('/guias/',/href="(\/guias\/[a-z0-9-]+\/)"/), evol=await firstHref('/evolucao/',/href="(\/evolucao\/[a-z0-9-]+\/)"/);
const gAll=[...new Set([...(await (await fetch(BASE+'/guias/')).text()).matchAll(/href="(\/guias\/[a-z0-9-]+\/)"/g)].map(m=>m[1]))], eAll=[...new Set([...(await (await fetch(BASE+'/evolucao/')).text()).matchAll(/href="(\/evolucao\/[a-z0-9-]+\/)"/g)].map(m=>m[1]))];
const W2=['/guias/',...gAll,'/evolucao/',...eAll];
for (const [vpn, vp] of [['desktop',{width:1440,height:960}],['mobile',{width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2}]]) {
  const pg=await newPage(vp); const over=[];
  for (const u of W2) { await pg.goto(BASE+u,{waitUntil:'networkidle2'}); for (const d of await pg.evaluate(()=>{ const r=[]; const W=document.documentElement.clientWidth; if(document.documentElement.scrollWidth>W+1) r.push('page scrollWidth '+document.documentElement.scrollWidth+' > '+W);
      /* a box inside a strip that scrolls sideways on purpose (overflow-x auto or scroll, like the home's ul.try-c chips) only counts up to that strip's own right edge */const vis=el=>{ let x=el.getBoundingClientRect().right; for (let a=el.parentElement; a && a!==document.body; a=a.parentElement) { const o=getComputedStyle(a).overflowX; if (o==='auto'||o==='scroll') x=Math.min(x, a.getBoundingClientRect().right); } return x; };for (const el of document.querySelectorAll('main *')) { const b=el.getBoundingClientRect(); if(b.width && vis(el)>W+1 && getComputedStyle(el).position!=='absolute' && !el.closest('.mnav,.hrail')) { r.push(el.tagName.toLowerCase()+'.'+el.className+' right '+Math.round(vis(el))); break; } } return r; })) over.push(u+': '+d); }
  ok(vpn+': Wave 2 pages have no horizontal overflow ('+W2.length+' pages: '+W2.join(' ')+')', over.length===0 && gAll.length>0 && eAll.length>0, over.slice(0,4).join('; '));
  if (vpn==='mobile') { await pg.goto(BASE+guia,{waitUntil:'networkidle2'}); await pg.screenshot({path:'screenshots-review/guia-mobile.png'}); await pg.goto(BASE+evol,{waitUntil:'networkidle2'}); await pg.screenshot({path:'screenshots-review/evolucao-mobile.png'}); }
  else { await pg.goto(BASE+guia,{waitUntil:'networkidle2'}); await pg.screenshot({path:'screenshots-review/guia-desktop.png'}); await pg.goto(BASE+evol,{waitUntil:'networkidle2'}); await pg.screenshot({path:'screenshots-review/evolucao-desktop.png'}); }
  await pg.emulateMediaFeatures([{name:'prefers-color-scheme', value:'light'}]);
  await pg.goto(BASE+guia,{waitUntil:'domcontentloaded'}); await pg.evaluate(()=>{ try{ localStorage.removeItem('gigacast-theme'); }catch(e){} }); await pg.reload({waitUntil:'domcontentloaded'});
  const bg=()=>pg.evaluate(()=>({bg:getComputedStyle(document.body).backgroundColor, attr:document.documentElement.getAttribute('data-theme'), pref:document.getElementById('themebtn')?.dataset.themePref, line:getComputedStyle(document.querySelector('.w2i .vt')||document.body).color}));
  const t0=await bg(); await pg.click('#themebtn'); await sleep(150); const t1=await bg(); await pg.click('#themebtn'); await sleep(150); const t2=await bg();
  await pg.goto(BASE+evol,{waitUntil:'domcontentloaded'}); const t3=await bg(); if (vpn==='mobile') await pg.screenshot({path:'screenshots-review/evolucao-dark-mobile.png'}); await pg.click('#themebtn'); await sleep(150); const t4=await bg();
  await pg.emulateMediaFeatures([{name:'prefers-color-scheme', value:'dark'}]); await pg.reload({waitUntil:'domcontentloaded'}); const t5=await bg();
  ok(vpn+': theme toggle works on '+guia+' and '+evol+' (auto → claro → escuro persists → auto follows the system)', t0.pref==='auto' && t1.attr==='light' && t1.bg===t0.bg && t2.attr==='dark' && t2.bg!==t0.bg && t2.line!==t0.line && t3.attr==='dark' && t3.bg===t2.bg && t4.pref==='auto' && t4.attr===null && t5.bg===t2.bg, [t0,t1,t2,t3,t4,t5].map(x=>x.pref+':'+x.bg).join(' → '));
  await pg.close();
}
// 10. /estatisticas/ and the /convidados/ "Lista compacta" toggle, served with the production CSP header (backend/security.mjs, as on
// Cloudflare): zero CSP violations, no sideways scroll at 360, 390 and 1280 wide, light and dark, and the toggle's choice kept in localStorage
// (no cookie), applied before the list is drawn, reachable by keyboard, and the filter still works in the compact list.
{ const { CSP } = await import('../backend/security.mjs'); const csp=[];
  const cspPage=async vp=>{ const pg=await newPage(vp); await pg.evaluateOnNewDocument(()=>{ document.addEventListener('securitypolicyviolation',e=>{ (window.__csp ??= []).push(e.violatedDirective+' '+e.blockedURI); }); });
    pg.on('console',m=>{ if(/Content Security Policy/.test(m.text())) csp.push(m.text().slice(0,160)); });
    await pg.setRequestInterception(true); pg.on('request',async r=>{ if(r.resourceType()==='document' && r.url().startsWith(BASE)){ const res=await fetch(r.url()); r.respond({status:res.status,contentType:'text/html; charset=utf-8',headers:{'content-security-policy':CSP},body:await res.text()}); } else r.continue(); });
    return pg; };
  const grab=async pg=>{ const v=await pg.evaluate(()=>window.__csp||[]); csp.push(...v); };
  const overflow=pg=>pg.evaluate(()=>{ const W=document.documentElement.clientWidth; if(document.documentElement.scrollWidth>W+1) return 'page scrollWidth '+document.documentElement.scrollWidth+' > '+W;
    for (const el of document.querySelectorAll('main *')) { const b=el.getBoundingClientRect(); if(b.width && b.right>W+1 && getComputedStyle(el).position!=='absolute' && !el.closest('.hrail,.st-jump')) return el.tagName.toLowerCase()+'.'+el.className+' right '+Math.round(b.right); } return ''; });
  for (const [vpn, vp] of [['360',{width:360,height:780,isMobile:true,hasTouch:true,deviceScaleFactor:2}],['390',{width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2}],['1280',{width:1280,height:900}]]) {
    const pg=await cspPage(vp); const look={};
    for (const scheme of ['light','dark']) { await pg.emulateMediaFeatures([{name:'prefers-color-scheme',value:scheme}]); await pg.goto(BASE+'/estatisticas/',{waitUntil:'networkidle2'}); await grab(pg);
      look[scheme]=await pg.evaluate(()=>({over:'', bars:document.querySelectorAll('svg.st-b rect').length, cal:document.querySelectorAll('.st-cal td').length, words:document.querySelectorAll('.st-words a.st-a').length,
        bg:getComputedStyle(document.body).backgroundColor, c1:getComputedStyle(document.querySelector('rect.c1')).fill, c2:getComputedStyle(document.querySelector('rect.c2')).fill, kpi:document.querySelectorAll('.st-kpi').length, rec:document.querySelectorAll('.st-rec').length, days:document.querySelectorAll('.st-days li').length, heat:document.querySelectorAll('.st-heat td').length, foot:!!document.querySelector('footer a[href="/estatisticas/"]')}));
      look[scheme].over=await overflow(pg); }
    const L=look.light, D=look.dark;
    ok(vpn+': /estatisticas/ draws its charts (bars, month calendar, word lists, headline numbers, records, weekdays, themes by year) with no sideways scroll, light and dark', !L.over && !D.over && L.bars>30 && L.cal>=24 && L.words>=30 && L.kpi>=4 && L.foot && L.rec>=3 && L.days===7 && L.heat>=16, JSON.stringify({over:L.over||D.over, bars:L.bars, cal:L.cal, words:L.words}));
    ok(vpn+': /estatisticas/ dark mode has its own background and series colors', D.bg!==L.bg && D.c2!==L.c2 && D.c1!==L.c1 && L.c1!==L.c2 && D.c1!==D.c2, [L.bg,L.c1,L.c2,'→',D.bg,D.c1,D.c2].join(' '));
    /* the toggle: /convidados/ opens compact (no photos) by default; the button shows the photos, and hides them again */
    await pg.emulateMediaFeatures([{name:'prefers-color-scheme',value:'light'}]); await pg.goto(BASE+'/convidados/',{waitUntil:'domcontentloaded'}); await pg.evaluate(()=>localStorage.removeItem('gigacast-guest-thumbs')); await pg.reload({waitUntil:'networkidle2'});
    const st=()=>pg.evaluate(()=>{ const b=document.getElementById('gthumb'), img=document.querySelector('#glist .gcard img'), r=b.getBoundingClientRect();
      return {pressed:b.getAttribute('aria-pressed'), label:b.getAttribute('aria-label'), title:b.title, cls:document.documentElement.classList.contains('g-compact'), img:getComputedStyle(img).display, ls:localStorage.getItem('gigacast-guest-thumbs'), cookie:document.cookie, shown:r.width>0&&r.height>0, h:Math.round(r.height)}; });
    const s0=await st(); await pg.click('#gthumb'); const s1=await st(); const o1=await overflow(pg);
    await pg.reload({waitUntil:'networkidle2'}); const s2=await st();
    await pg.click('#gthumb'); const s2b=await st(); await pg.reload({waitUntil:'networkidle2'}); const s2c=await st(); await grab(pg);
    await pg.focus('#gthumb'); await pg.keyboard.press('Space'); const s3=await st();
    ok(vpn+': /convidados/ opens without the photos (compact, button unpressed), the button shows them (pressed) and keeps that choice in localStorage across reloads (no cookie), hides them again, and works from the keyboard',
      s0.shown && s0.pressed==='false' && s0.cls && s0.img==='none' && s0.ls===null && s0.label==='Mostrar fotos' &&
      s1.pressed==='true' && !s1.cls && s1.img!=='none' && s1.ls==='on' && s1.label==='Esconder fotos' &&
      s2.pressed==='true' && !s2.cls && s2.img!=='none' &&
      s2b.pressed==='false' && s2b.cls && s2b.img==='none' && s2c.pressed==='false' && s2c.cls && s2c.img==='none' &&
      s3.pressed==='true' && !s3.cls && s3.img!=='none' && s3.ls==='on' && [s0,s1,s2,s2b,s2c,s3].every(x=>x.cookie==='') && !o1 && s0.h>=(vp.isMobile?44:28),
      JSON.stringify([s0,s1,s2,s2b,s2c,s3].map(x=>x.pressed+'/'+x.img+'/'+x.ls))+(o1?' overflow '+o1:''));
    /* an old visit that stored "off" (compact) still gets the compact list */
    await pg.evaluate(()=>localStorage.setItem('gigacast-guest-thumbs','off')); await pg.reload({waitUntil:'networkidle2'}); const sold=await st();
    ok(vpn+': /convidados/ an older saved "off" (compact) choice still opens compact', sold.cls && sold.img==='none' && sold.pressed==='false', JSON.stringify(sold));
    /* compact is the static default: with JS disabled the photos stay hidden and nothing flashes */
    const pj=await b.newPage(); await pj.setJavaScriptEnabled(false); await pj.goto(BASE+'/convidados/',{waitUntil:'networkidle2'});
    const nojs=await pj.evaluate(()=>({cls:document.documentElement.className, img:getComputedStyle(document.querySelector('#glist .gcard img')).display})); await pj.close();
    ok(vpn+': /convidados/ is compact in the static HTML (no photos without JS, so no flash of photos before scripts run)', /\bg-compact\b/.test(nojs.cls) && nojs.img==='none', JSON.stringify(nojs));
    /* a saved "photos shown" choice is applied before the list is drawn: the class is off <html> by the time the first card is parsed */
    await pg.evaluate(()=>localStorage.setItem('gigacast-guest-thumbs','on'));
    await pg.evaluateOnNewDocument(()=>{ new MutationObserver((ms,o)=>{ if(document.querySelector('#glist .gcard')){ window.__early=document.documentElement.classList.contains('g-compact'); o.disconnect(); } }).observe(document,{childList:true,subtree:true}); });
    await pg.reload({waitUntil:'networkidle2'}); const early=await pg.evaluate(()=>window.__early);
    await pg.evaluate(()=>{ localStorage.setItem('gigacast-guest-thumbs','off'); }); await pg.reload({waitUntil:'networkidle2'});
    await pg.type('#gf','dubugras'); await sleep(300); const fl=await pg.evaluate(()=>{ const all=[...document.querySelectorAll('#glist [data-s]')]; return {all:all.length, vis:all.filter(x=>!x.hidden&&x.offsetParent!==null).length}; });
    ok(vpn+': /convidados/ a saved "show photos" choice is on before the first card is drawn, and the filter works in the compact list', early===false && fl.vis>0 && fl.vis<fl.all, 'early compact '+early+' · '+fl.vis+' of '+fl.all);
    await pg.evaluate(()=>localStorage.removeItem('gigacast-guest-thumbs')); await grab(pg); await pg.close(); }
  /* directory cards: equal-height "Quem mais voltou" cards (compact and photos, light and dark), no social buttons on the directory, a short gap to the letter A */
  for (const vp of [{width:1280,height:800},{width:390,height:844,isMobile:true,hasTouch:true}]) for (const scheme of ['light','dark']) {
    const ctx=await b.createBrowserContext(); const pg=await ctx.newPage(); await pg.setViewport(vp); await pg.emulateMediaFeatures([{name:'prefers-color-scheme',value:scheme}]);
    pg.on('pageerror', e=>errs.push('convidados polish: '+e.message));
    await pg.goto(BASE+'/convidados/',{waitUntil:'networkidle2'});
    const meas=()=>pg.evaluate(()=>{ const cards=[...document.querySelectorAll('.gtop .gcard')], hs=cards.map(c=>c.getBoundingClientRect().height), cb=cards.map(c=>{ const e=c.querySelector('.gc-c'); return e.getBoundingClientRect().bottom-c.getBoundingClientRect().bottom; });
      const rail=document.querySelector('.gtop .hrail').getBoundingClientRect(), A=document.querySelector('#glist .gletter .h-sec').getBoundingClientRect();
      return {n:cards.length, delta:+(Math.max(...hs)-Math.min(...hs)).toFixed(2), h:+hs[0].toFixed(1), foot:+(Math.max(...cb)-Math.min(...cb)).toFixed(2), gap:Math.round(A.top-rail.bottom), soc:document.querySelectorAll('.gdir .gsoc, .gdir a[href*="x.com"], .gdir a[href*="instagram.com"]').length, nested:[...document.querySelectorAll('.gdir li')].filter(li=>li.querySelectorAll('a,button').length!==1).length, compact:document.documentElement.classList.contains('g-compact'), bg:getComputedStyle(document.body).backgroundColor, over:document.documentElement.scrollWidth>innerWidth}; });
    const vpn=(vp.isMobile?'mobile':'desktop')+' '+scheme;
    const c0=await meas(); await pg.click('#gthumb'); await sleep(400); const c1=await meas();
    ok(vpn+': /convidados/ "Quem mais voltou" cards all have the same height (delta <= 1px) and the episode counts share one bottom line, compact and with photos', c0.compact && !c1.compact && c0.n>=5 && c0.delta<=1 && c1.delta<=1 && c0.foot<=1 && c1.foot<=1, JSON.stringify({compact:c0, photos:c1}));
    ok(vpn+': /convidados/ directory has no social buttons and one link per card, and the gap from "Quem mais voltou" to the letter A is short (<= 32px)', c0.soc===0 && c1.soc===0 && c0.nested===0 && c1.nested===0 && c0.gap>=4 && c0.gap<=32 && c1.gap>=4 && c1.gap<=32 && !c0.over && !c1.over, JSON.stringify({soc:[c0.soc,c1.soc], nested:[c0.nested,c1.nested], gap:[c0.gap,c1.gap]}));
    await ctx.close(); }
  for (const k of ['henrique-dubugras','renner-lucena']) { const t=await (await fetch(BASE+'/convidados/'+k+'/')).text(); ok('/convidados/'+k+'/ profile still shows its social link(s)', /<ul class="gsoc"/.test(t) && /href="https:\/\/(x\.com|www\.instagram\.com)\//.test(t)); }
  ok('/estatisticas/ and /convidados/ load with the production CSP and cause 0 violations', csp.length===0, csp.slice(0,4).join('; '));
  const gh=await (await fetch(BASE+'/convidados/')).text();
  ok('/convidados/ toggle is a real button (aria-pressed, aria-controls) and its script is external and comes before the list', /<button type="button" id="gthumb" class="gthumb" aria-pressed="false" aria-controls="glist"/.test(gh) && gh.indexOf('src="/assets/gthumbs.js')>0 && gh.indexOf('src="/assets/gthumbs.js')<gh.indexOf('id="glist"') && (gh.match(/<script>/g)||[]).length===1 && !/ on[a-z]+="/.test(gh)); }
// 6. pages exist + indexable
for (const u of ['/estatisticas/','/guias/',guia,'/evolucao/',evol,'/trilhas/',trilha,'/convidados/',guest,'/','/episodios/','/temas/','/temas/fundraising/','/convidados/','/pergunte/','/dados/','/sobre/','/cortes/','/x/']) { const r=await fetch(BASE+u); const t=await r.text(); ok('page '+u+' 200 + meta index, follow', r.status===200 && t.includes('content="index, follow"')); }
await b.close(); console.log(out.join('\n')); console.log('page errors:', JSON.stringify(errs.slice(0,10)));
