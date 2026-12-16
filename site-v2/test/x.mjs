// X archive checks: /x/ (lib/pages/x.mjs + src/xpage.js), /data/x-posts.json, self-hosted images, sitemap/llms.txt/dados links, the X box in
// the search (src/xsearch.js) and GC.X in /pergunte/. Pages load with the production CSP header (backend/security.mjs): 0 violations.
// Full-page screenshots go to SHOTS (default: x-verify in the system temp folder). BASE=http://127.0.0.1:8765 node test/x.mjs
import puppeteer from 'puppeteer-core'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const BASE=process.env.BASE||'http://127.0.0.1:8765', SHOTS=process.env.SHOTS||path.join(os.tmpdir(),'x-verify'); fs.mkdirSync(SHOTS,{recursive:true});
const out=[]; const ok=(n,c,d='')=>out.push((c?'PASS ':'FAIL ')+n+(d?' — '+d:''));
const get=async u=>{ const r=await fetch(BASE+u); return {s:r.status, t:await r.text()}; };
const { CSP } = await import('../backend/security.mjs'); const csp0=CSP.replace(/; upgrade-insecure-requests/,'');

/* static checks */
const J=JSON.parse((await get('/data/x-posts.json')).t), P=J.posts; const by=t=>P.filter(p=>p.type===t).length;
ok('/data/x-posts.json: 67+ items with ids, BRT dates and links to x.com', P.length>=67 && P.every(p=>/^\d+$/.test(p.id) && /-03:00$/.test(p.date) && p.url.startsWith('https://x.com/')), P.length+' items');
ok('/data/x-posts.json: counts by type match the stats', ['post','reply','quote','repost'].every(t=>by(t)===J.stats.by_type[t]), JSON.stringify(J.stats.by_type));
const imgs=[...new Set(P.flatMap(p=>[...p.media, ...(p.ctx?p.ctx.media:[])]).map(m=>m.src))];
const imgOk=await Promise.all(imgs.map(async s=>{ const r=await fetch(BASE+s); return r.ok && /^\/data\/x-media\/[\w-]+\.jpg$/.test(s) && (await r.arrayBuffer()).byteLength<200000; }));
ok('X images are self-hosted under /data/x-media/ (no pbs.twimg.com), each under 200 KB', imgs.length>0 && imgOk.every(Boolean) && !JSON.stringify(P).includes('pbs.twimg.com'), imgs.length+' images');
const X=await get('/x/');
ok('/x/ is 200, lists every item and links each to x.com', X.s===200 && (X.t.match(/<li class="xi"/g)||[]).length===P.length && P.every(p=>X.t.includes('id="'+p.id+'"') && X.t.includes('href="'+p.url+'"')));
ok('/x/ has the search box and the 6 filter pills', X.t.includes('id="xq"') && (X.t.match(/class="xpill"/g)||[]).length===6 && X.t.includes('src="/assets/xpage.js'));
ok('/x/: the photo-only reply 2130376736852549721 shows its image and the post it continues', /id="2130376736852549721"[^]*?class="xctx[^]*?<img src="\/data\/x-media\/HZCeWNkbwAAAttN\.jpg"/.test(X.t.split('<li class="xi" id="2130376736852549721"')[1]?'id="2130376736852549721"'+X.t.split('<li class="xi" id="2130376736852549721"')[1].split('</li>')[0]:''));
ok('/x/ has no third-party image and is index, follow', !/<img[^>]+src="https?:/.test(X.t) && !/noindex/.test(X.t));
const [sm, llms, dados, home]=await Promise.all(['/sitemap.xml','/llms.txt','/dados/','/'].map(get));
ok('/x/ is in sitemap.xml, llms.txt, /dados/ and the footer', sm.t.includes('/x/</loc>') && llms.t.includes('/x/)') && dados.t.includes('href="/data/x-posts.json"') && home.t.includes('<li><a href="/x/">'));
ok('search pages and /pergunte/ load src/xsearch.js and keep #out', home.t.includes('/assets/xsearch.js') && home.t.includes('id="xbox"') && home.t.includes('id="out"') && (await get('/pergunte/')).t.includes('/assets/xsearch.js'));

/* browser checks with the production CSP */
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu','--mute-audio']});
const csp=[], errs=[];
async function page(vp, theme){ const pg=await b.newPage(); await pg.setViewport(vp);
  await pg.evaluateOnNewDocument(t=>{ document.addEventListener('securitypolicyviolation',e=>{ (window.__csp ??= []).push(e.violatedDirective+' '+e.blockedURI); }); try{ if(t) localStorage.setItem('gigacast-theme',t); }catch(e){} }, theme||'');
  if(theme==='dark') await pg.emulateMediaFeatures([{name:'prefers-color-scheme',value:'dark'}]);
  pg.on('pageerror',e=>errs.push(String(e).slice(0,160)));
  await pg.setRequestInterception(true); pg.on('request',async r=>{ if(r.resourceType()==='document' && r.url().startsWith(BASE)){ const res=await fetch(r.url()); r.respond({status:res.status,contentType:'text/html; charset=utf-8',headers:{'content-security-policy':csp0},body:await res.text()}); } else r.continue(); });
  return pg; }
const grab=async pg=>{ const v=await pg.evaluate(()=>window.__csp||[]); csp.push(...v); };
for (const [w, theme] of [[1280,'light'],[1280,'dark'],[360,'light'],[360,'dark'],[390,'light'],[390,'dark']]) {
  const pg=await page({width:w, height:w>500?900:780, isMobile:w<500, hasTouch:w<500, deviceScaleFactor:1}, theme);
  await pg.goto(BASE+'/x/',{waitUntil:'networkidle0'});
  const m=await pg.evaluate(()=>({sw:document.documentElement.scrollWidth, cw:document.documentElement.clientWidth, imgs:[...document.images].filter(i=>i.closest('.xm')).length}));
  ok('/x/ '+w+' '+theme+': no sideways scroll', m.sw<=m.cw+1, m.sw+' > '+m.cw);
  await pg.screenshot({path:SHOTS+'/x-'+w+'-'+theme+'-full.png', fullPage:true});
  if (w===390 && theme==='light') {
    await pg.click('.xpill[data-f="reply"]'); const nr=await pg.evaluate(()=>[...document.querySelectorAll('.xi')].filter(l=>!l.hidden).length);
    await pg.click('.xpill[data-f="media"]'); const nm=await pg.evaluate(()=>[...document.querySelectorAll('.xi')].filter(l=>!l.hidden).length);
    await pg.click('.xpill[data-f="all"]'); await pg.type('#xq','aura'); await new Promise(r=>setTimeout(r,400));
    const ns=await pg.evaluate(()=>({n:[...document.querySelectorAll('.xi')].filter(l=>!l.hidden).length, url:location.search}));
    ok('/x/ pills and search filter the list and keep it in the URL', nr===34 && nm>=3 && nm<P.length && ns.n>=1 && ns.n<P.length && ns.url==='?q=aura', 'replies '+nr+', media '+nm+', "aura" '+ns.n);
    await pg.screenshot({path:SHOTS+'/x-390-search-aura.png'});
  }
  await grab(pg); await pg.close();
}
const QX='tier list aura dos fundos';
for (const [w, theme] of [[1280,'light'],[390,'light'],[390,'dark']]) {
  const pg=await page({width:w, height:w>500?900:844, isMobile:w<500, hasTouch:w<500}, theme);
  await pg.goto(BASE+'/?q='+encodeURIComponent(QX),{waitUntil:'networkidle2'});
  try{ await pg.waitForFunction(()=>document.querySelectorAll('#xbox .xhit').length>0 && document.querySelectorAll('#out .mom').length>0,{timeout:60000}); }catch(e){}
  const r=await pg.evaluate(()=>({x:document.querySelectorAll('#xbox .xhit').length, vis:!document.getElementById('xbox').hidden, link:(document.querySelector('#xbox a[href^="/x/#"]')||{}).getAttribute?.('href')||'', moms:document.querySelectorAll('#out .mom').length, sw:document.documentElement.scrollWidth, cw:document.documentElement.clientWidth}));
  ok('search '+w+' '+theme+': X box with @xandubugras posts above the passages, linking to /x/#id; passages still listed', r.x>=1 && r.vis && /^\/x\/#\d+$/.test(r.link) && r.moms>0 && r.sw<=r.cw+1, r.x+' X, '+r.moms+' passages, '+r.link);
  await pg.screenshot({path:SHOTS+'/search-x-'+w+'-'+theme+'.png'});
  if (w===1280) { await pg.goto(BASE+'/?q='+encodeURIComponent(QX)+'&who=guest',{waitUntil:'networkidle2'}); await new Promise(r=>setTimeout(r,2500));
    ok('search: the X box hides when "Quem falou" or another filter is on', await pg.evaluate(()=>document.getElementById('xbox').hidden)); }
  await grab(pg); await pg.close();
}
{ const pg=await page({width:1280,height:900}); await pg.goto(BASE+'/pergunte/',{waitUntil:'networkidle2'});
  const r=await pg.evaluate(async()=>{ const h=await GC.X.find('O que ele acha da tier list dos VCs por aura?',3); const none=await GC.X.find('zzqx palavra inexistente',3); return {n:h.length, top:h[0]&&h[0].p.id, none:none.length}; });
  ok('/pergunte/: GC.X finds the related X posts for a question and nothing for nonsense', r.n>=1 && r.none===0, JSON.stringify(r));
  await grab(pg); await pg.close(); }
await b.close();
ok('all X pages load with the production CSP and cause 0 violations', csp.length===0, csp.slice(0,4).join('; '));
ok('no page errors', errs.length===0, errs.slice(0,3).join(' | '));
console.log(out.join('\n')); const f=out.filter(l=>l.startsWith('FAIL')).length; console.log('\nx: '+(out.length-f)+'/'+out.length+' passed'); process.exit(f?1:0);
