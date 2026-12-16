// Episode pages (Jornal): /v/<id>/ with chapters, lessons, quotes and the full transcript, plus data/videos/<id>.json.
import { esc } from '../text.mjs';
import { dLong, durTxt, hms } from '../format.mjs';
import { isHost } from '../speakers.mjs';
import { okQuote } from '../curation/rules.mjs';
import { episodeLd } from '../seo.mjs';

export function renderEpisodes(site, output) {
  const { SITE, subs, hasWords, guestMap, slug, attr, canon, chaptersOf, kindTxt, page2, spkDisplay, spkOfSeg, tagLabel, videos, vids, chunksPerVideo } = site; const w = output.write, wj = output.json;
  /* ---------- episode pages (Jornal) ---------- */
  /* short notes under the dateline for videos with a known quirk */
  const EP_NOTES = {pEYmPVzwsgg: 'Os primeiros 63 minutos da gravação no YouTube estão sem áudio; a transcrição começa em 1:03:27.'};
  const subLinks = id => (subs?.srt?.has(id)||subs?.vtt?.has(id)) ? '<p class="subdl"><span class="subdl-l">Legenda para baixar</span> '+['srt','vtt'].filter(e=>subs[e].has(id)).map(e=>'<a href="/data/'+e+'/'+id+'.'+e+'" download="'+id+'.'+e+'" title="Baixar legenda '+e.toUpperCase()+' deste vídeo" aria-label="Baixar legenda '+e.toUpperCase()+'">.'+e.toUpperCase()+'</a>').join(' ')+'</p>' : '';
  const segText = t => esc(t.replace(/^\s*>>\s*/,'— ').replace(/\s*>>\s*/g,' — ')).replace(/\[\s*__\s*\]/g,'<span class="bleep" title="palavrão omitido pela legenda">[…]</span>');
  function transcriptHTML(v, chapters, id){
    const segs = v.segments, SPK = !!v.speaker_labeled; let out='', ci=0, para=[], lastSpk=null;
    const flush = () => { if (!para.length) return; const s0 = para[0]; const sd = SPK ? spkOfSeg(id, s0) : null; const show = SPK && s0.speaker && s0.speaker!==lastSpk;
      out += '<div class="para'+(sd?(sd.kind==='host'?' host':sd.generic?' unk':' guest'):'')+'">'+'<a class="tc" href="?t='+Math.floor(s0.start)+'" data-t="'+s0.start+'">'+hms(s0.start)+'</a><p>'+(show&&sd?'<span class="who'+(sd.generic?' unk':'')+'">'+esc(sd.label)+'</span> ':'')+para.map(s=>'<span class="s" data-t="'+s.start+'">'+segText(s.text)+'</span>').join(' ')+'</p></div>';
      if (SPK) lastSpk = s0.speaker; para = []; };
    for (const s of segs) {
      while (ci<chapters.length && s.start >= chapters[ci].start-0.5) { flush(); const c = chapters[ci]; out += '<h2 class="chap" id="cap-'+(ci+1)+'"><a class="tc" href="?t='+Math.floor(c.start)+'" data-t="'+c.start+'">'+hms(c.start)+'</a><span>'+esc(c.title)+'</span></h2>'; ci++; }
      if (para.length) { const d = s.start-para[0].start; const endS = /[.?!…]["”]?\s*$/.test(para[para.length-1].text); const gap = s.start-(para[para.length-1].end||s.start); if ((SPK && s.speaker!==para[0].speaker) || /^\s*>>/.test(s.text) || (d>40 && endS) || (d>35 && gap>0.9) || d>90) flush(); }
      para.push(s); }
    flush(); return out; }
  /* the player is built right away from youtube.com/iframe_api, so warm the connections it needs (the thumbnail host included) */
  const YT_WARM = '<link rel="preconnect" href="https://www.youtube-nocookie.com" crossorigin><link rel="preconnect" href="https://www.youtube.com" crossorigin><link rel="preconnect" href="https://i.ytimg.com">';
  for (const id of vids) { const v = videos[id]; const en = v.enrichment||null; const chapters = chaptersOf(id); const g = (en?.guests||[]).filter(x=>x.name&&!isHost(x.name));
    const pull = (en?.quotes||[]).find(okQuote) || (en?.quotes||[])[0];
    const toc = chapters.map((c,i)=>'<li><a href="#cap-'+(i+1)+'" data-t="'+c.start+'" data-ci="'+i+'"><span class="tc">'+hms(c.start)+'</span><span>'+esc(c.title)+'</span></a></li>').join('');
    const srcName = v.speaker_labeled ? ((/assemblyai/.test(v.transcript_source)?'AssemblyAI':/deepgram/.test(v.transcript_source)?'Deepgram':'Gemini')+(/llm_corrected/.test(v.transcript_source)?', revisada por IA':'')+'; nomes de quem fala inferidos automaticamente') : 'legendas automáticas do YouTube, sem identificação de quem fala';
    const spkRaw = v.speaker_labeled ? (v.speakers||[]).filter(s=>s.speech_seconds==null||s.speech_seconds>=60).map(s=>spkDisplay(id, s.id, s.name)) : [];
    const spk = [...new Set(spkRaw.map(x=>x.label))]; const nGeneric = new Set(spkRaw.filter(x=>x.generic&&/^Voz /.test(x.label)).map(x=>x.label)).size;
    const body = '<article class="ep" data-dur="'+v.duration_seconds+'"'+(hasWords?.(id)?' data-words="/data/words/'+id+'.json"':'')+'><header class="ep-h wrap"><p class="dateline">'+kindTxt(v.type)+' <time datetime="'+v.date+'">'+dLong(v.date)+'</time> · '+durTxt(v.duration_seconds)+'</p>'+(EP_NOTES[id]?'<p class="ep-note">'+esc(EP_NOTES[id])+'</p>':'')+'<h1>'+esc(v.title)+'</h1>'+
      (en?.summary?'<p class="dek">'+esc(en.summary)+'</p>':'')+
      '<p class="byline">'+(g.length?'Alexandre Dubugras conversa com '+g.map(x=>'<span class="sc">'+esc(x.name)+'</span>'+(x.role?' <span class="role">('+esc(x.role)+')</span>':'')).join(', '):'Com Alexandre Dubugras')+'</p>'+subLinks(id)+'</header>'+
      '<div class="ep-grid wrap"><aside class="rail" aria-label="Vídeo e capítulos"><div class="rail-in"><div class="player"><img class="ppost" src="https://i.ytimg.com/vi/'+id+'/hqdefault.jpg" alt="" width="480" height="360" fetchpriority="high" decoding="async"><span class="pspin" role="status"><span class="sr">Carregando o vídeo…</span></span><div id="player" data-vid="'+id+'"></div></div><div class="pbar" id="pbar" aria-hidden="true"><div class="pfill" id="pfill"></div>'+chapters.map(c=>'<i style="left:'+(c.start/v.duration_seconds*100).toFixed(2)+'%"></i>').join('')+'</div>'+
      '<p class="pact"><button type="button" id="copylink">Copiar link deste segundo</button> <button type="button" id="sharelink" hidden>Compartilhar</button> <a id="ytlink" href="'+v.url+'" rel="noopener">Abrir no YouTube</a>'+((chunksPerVideo||{})[id]?' <a class="epchat" href="/pergunte/?ep='+id+'">Conversar com este episódio</a>':'')+'</p>'+
      (chapters.length?'<nav class="toc" aria-label="Capítulos"><h2>Capítulos</h2><ol id="toc">'+toc+'</ol></nav>':'')+'</div></aside>'+
      '<div class="body">'+
      (pull?'<figure class="pull"><blockquote><p>“'+esc(pull.text.replace(/^["“]|["”]$/g,''))+'”</p></blockquote><figcaption><a class="tc" href="?t='+Math.floor(pull.start_seconds)+'" data-t="'+pull.start_seconds+'">'+hms(pull.start_seconds)+'</a> '+attr(id, pull.start_seconds)+'</figcaption></figure>':'')+
      ((en?.key_takeaways||[]).length?'<section class="brief" aria-labelledby="b-h"><h2 id="b-h">Em resumo</h2><ol>'+en.key_takeaways.map(k=>'<li><a class="tc" href="?t='+Math.floor(k.start_seconds)+'" data-t="'+k.start_seconds+'">'+hms(k.start_seconds)+'</a> '+esc(k.text)+'</li>').join('')+'</ol><p class="small">Resumo gerado por IA a partir da transcrição.</p></section>':'')+
      (chapters.length?'<details class="toc-m"><summary>Capítulos ('+chapters.length+')</summary><ol>'+toc+'</ol></details>':'')+
      '<div class="txbar" role="search"><label for="tq" class="sr">Buscar nesta transcrição</label><input id="tq" type="search" placeholder="Buscar nesta transcrição" autocomplete="off"><span id="tqn" class="tqn" role="status" aria-live="polite"></span><button type="button" id="tqp" aria-label="Ocorrência anterior">↑</button><button type="button" id="tqx" aria-label="Próxima ocorrência">↓</button><label class="follow"><input type="checkbox" id="follow" checked> <span class="fl-l">Acompanhar o vídeo</span><span class="fl-s">Seguir</span></label></div>'+
      '<h2 class="sr">Transcrição</h2>'+(spk.length?'<p class="voices">Vozes nesta transcrição: '+spk.map(esc).join(', ')+(nGeneric?'<span class="small"> · “Voz A”, “Voz B”… são vozes separadas pela transcrição automática, sem nome identificado.</span>':'')+'</p>':'')+
      '<div id="transcript" class="tx">'+transcriptHTML(v, chapters, id)+'</div>'+
      '<footer class="ep-f"><p class="small">Transcrição: '+srcName+'. Pode conter erros. Clique em qualquer '+(hasWords?.(id)?'trecho ou palavra':'trecho')+' para ouvir a partir dali.</p>'+
      ((en?.tags||[]).length?'<p class="tagline">Temas: '+[...new Set(en.tags.map(canon))].map(t=>'<a href="/temas/'+t+'/">'+esc(tagLabel(t))+'</a>').join(', ')+'</p>':'')+
      (['people','companies'].some(k=>(en?.[k]||[]).length)?'<div class="mentions">'+[['people','Pessoas citadas'],['companies','Empresas citadas']].map(([k,l])=>(en?.[k]||[]).length?'<section><h3>'+l+'</h3><ul>'+en[k].map(p=>'<li><a href="/busca/?q='+encodeURIComponent('"'+p.name+'"')+'">'+esc(p.name)+'</a>'+(p.context?' <span>'+esc(p.context)+'</span>':'')+'</li>').join('')+'</ul></section>':'').join('')+'</div>':'')+
      (v.description?'<details class="desc"><summary>Descrição no YouTube</summary><div>'+esc(v.description.slice(0,3000)).replace(/(https?:\/\/[^\s<]+)/g,'<a href="$1" rel="noopener">$1</a>')+'</div></details>':'')+
      '<p class="small">Dados deste vídeo: <a href="/data/videos/'+id+'.json">JSON</a>.</p></footer></div></div></article>';
    w('v/'+id+'/index.html', page2(v.title, body, {cls:'caderno ep-page', scripts:['episode.js'], head: YT_WARM, alt:'/v/'+id+'/index.md', jsonld: episodeLd({SITE, id, v, en, chapters, guests: g.map(x=>({name:x.name, url: guestMap[slug(x.name)] ? SITE+'/convidados/'+slug(x.name)+'/' : ''}))}), desc: en?.summary ? en.summary.slice(0,180) : v.title, og:{path:'/v/'+id+'/', type:'video.other', image:'https://i.ytimg.com/vi/'+id+'/hqdefault.jpg', title:v.title, desc:(v.type==='live'?'Live':'Episódio')+' de '+dLong(v.date)+' · transcrição com o segundo exato'+(en?.summary?' · '+en.summary.slice(0,150):'')}}));
    wj('data/videos/'+id+'.json', v); }
}
