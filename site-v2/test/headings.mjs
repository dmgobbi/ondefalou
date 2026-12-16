import puppeteer from 'puppeteer-core';
const B=process.env.BASE;
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox']});
const pg=await b.newPage(); await pg.setViewport({width:1440,height:960});
await pg.goto(B+'/',{waitUntil:'networkidle2'});
await pg.evaluate(()=>{ const e=document.querySelector('.themes'); window.scrollTo(0, e.getBoundingClientRect().top+scrollY-20); });
await new Promise(r=>setTimeout(r,600)); await pg.screenshot({path:'screenshots-review/home-theme-headings.png'});
console.log(JSON.stringify(await pg.evaluate(()=>[...document.querySelectorAll('.theme')].map(t=>t.querySelector('h3').textContent.trim()+' | '+(t.querySelector('.src')?.textContent.trim().replace(/\s+/g,' ').slice(0,70)||'')))));
await b.close();
