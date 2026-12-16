// /x/: the archive of @xandubugras on X (posts, replies, quotes, reposts), rendered in full so it works without JavaScript and is
// indexable; src/xpage.js adds the search box and the filter pills. Data: lib/xarchive.mjs (x/export/x-posts.json + x/media/).
import { esc } from '../text.mjs';

const TYPE = {post: 'Post', reply: 'Resposta', quote: 'Quote', repost: 'Repost'};
const MES = ['jan.', 'fev.', 'mar.', 'abr.', 'maio', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.'];
/* "2026-12-10T20:40:45-03:00" -> "10 dez. 2026 · 20:40" (the archive stores Brasília time) */
export const fmtXDate = s => { const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(s||''); return m ? (+m[3])+' '+MES[+m[2]-1]+' '+m[1]+' · '+m[4]+':'+m[5] : ''; };
const num = n => n >= 1e6 ? (n/1e6).toFixed(1).replace('.', ',')+' mi' : n >= 1e4 ? Math.round(n/1e3)+' mil' : n >= 1e3 ? (n/1e3).toFixed(1).replace('.', ',')+' mil' : String(n);
const norm = s => String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9@_]+/g, ' ').trim();
/* clean text -> HTML: links and @handles become links, line breaks kept */
export function xTextHTML(t) {
  return esc(t||'').replace(/https?:\/\/[^\s<]+[^\s<.,;:!?)\]]/g, u => '<a href="'+u+'" rel="noopener nofollow">'+u.replace(/^https?:\/\/(www\.)?/, '').slice(0, 48)+(u.length > 56 ? '…' : '')+'</a>')
    .replace(/(^|[^\w/])@([A-Za-z0-9_]{1,15})\b/g, (m, a, h) => a+'<a class="xh" href="https://x.com/'+h+'" rel="noopener nofollow">@'+h+'</a>').replace(/\n/g, '<br>');
}
const PLAY = '<svg class="xplay" width="44" height="44" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="21" fill="rgba(0,0,0,.6)"/><path d="M17 13l14 9-14 9z" fill="#fff"/></svg>';
export function xMediaHTML(media, url) {
  if (!media || !media.length) return '';
  return '<div class="xmedia n'+Math.min(media.length, 4)+'">'+media.map(m => m.kind === 'video'
    ? '<a class="xm xvid" href="'+esc(url)+'" rel="noopener" aria-label="Assistir ao vídeo no X"><img src="'+m.src+'" width="'+m.w+'" height="'+m.h+'" alt="'+esc(m.alt || 'Prévia do vídeo')+'" loading="lazy" decoding="async">'+PLAY+'<span class="xvl">Vídeo no X</span></a>'
    : '<a class="xm" href="'+m.src+'"><img src="'+m.src+'" width="'+m.w+'" height="'+m.h+'" alt="'+esc(m.alt || 'Imagem do post')+'" loading="lazy" decoding="async"></a>').join('')+'</div>';
}
const ARROW = '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M4 2h6v6M10 2 3 9" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>';
function ctxHTML(c, mine) {
  if (!c) return '';
  const who = c.author ? '<a class="xh" href="https://x.com/'+esc(c.author)+'" rel="noopener nofollow">'+(c.name ? '<b>'+esc(c.name)+'</b> ' : '')+'@'+esc(c.author)+'</a>' : '';
  return '<blockquote class="xctx xctx-'+c.kind+'" cite="'+esc(c.url)+'"><p class="xcw">'+who+(c.url ? ' · <a href="'+esc(c.url)+'" rel="noopener">post original'+ARROW+'</a>' : '')+'</p>'+
    (c.text ? '<p class="xct">'+xTextHTML(c.text)+'</p>' : '')+xMediaHTML(c.media, c.url)+'</blockquote>';
}
export function xItemHTML(p) {
  const c = p.ctx, lead = p.type === 'reply' && c ? (p.self ? 'Continuando o próprio post' : 'Em resposta a @'+esc(c.author)) : p.type === 'repost' && c ? 'Repostou @'+esc(c.author) : p.type === 'quote' && c ? 'Citando @'+esc(c.author) : '';
  const M = p.metrics || {}, met = [[M.likes, 'curtida', 'curtidas'], [M.replies, 'resposta', 'respostas'], [M.reposts, 'repost', 'reposts'], [M.views, 'visualização', 'visualizações']].filter(x => x[0] > 0);
  const search = norm([p.text, c && c.text, c && c.author, c && c.name, ...(p.links||[]).map(l => l.title)].filter(Boolean).join(' '));
  const body = (p.type === 'reply' ? ctxHTML(c) : '')+(p.text ? '<p class="xtext">'+xTextHTML(p.text)+'</p>' : '')+xMediaHTML(p.media, p.url)+(p.type === 'quote' || p.type === 'repost' ? ctxHTML(c) : '');
  return '<li class="xi" id="'+p.id+'" data-type="'+p.type+'"'+(p.media.length || (c && c.media.length) ? ' data-media="1"' : '')+' data-s="'+esc(search)+'"><article class="xcard" aria-label="'+esc(TYPE[p.type]||p.type)+' de '+esc(fmtXDate(p.date))+'">'+
    '<header class="xhd"><span class="xbadge xb-'+p.type+'">'+esc(TYPE[p.type]||p.type)+'</span><a class="xdate" href="#'+p.id+'"><time datetime="'+esc(p.date)+'">'+esc(fmtXDate(p.date))+'</time></a>'+
    '<a class="xopen" href="'+esc(p.url)+'" rel="noopener">Ver no X'+ARROW+'</a></header>'+(lead ? '<p class="xlead">'+lead+'</p>' : '')+body+
    ((p.links||[]).length ? '<ul class="xlinks">'+p.links.map(l => '<li><a href="'+esc(l.url)+'" rel="noopener nofollow">'+esc(l.kind === 'x_broadcast' ? 'Transmissão ao vivo no X' : l.title || l.url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 48))+ARROW+'</a></li>').join('')+'</ul>' : '')+
    (met.length ? '<p class="xmet">'+met.map(([n, a, b]) => '<span>'+num(n)+' '+(n === 1 ? a : b)+'</span>').join('')+'</p>' : '')+'</article></li>';
}

export function renderX(site, output) {
  const { page2, xarch } = site; const P = xarch.posts, pr = xarch.profile || {};
  const by = t => P.filter(p => p.type === t).length, withMedia = P.filter(p => p.media.length || (p.ctx && p.ctx.media.length)).length;
  const years = P.map(p => p.date.slice(0, 4)).sort(), upd = fmtXDate(xarch.generatedAt).split(' · ')[0];
  const pills = [['all', 'Todos', P.length], ['post', 'Posts', by('post')], ['reply', 'Respostas', by('reply')], ['quote', 'Quotes', by('quote')], ['repost', 'Reposts', by('repost')], ['media', 'Com mídia', withMedia]];
  const desc = P.length+' posts, respostas, quotes e reposts públicos de Alexandre Dubugras (@xandubugras) no X, de '+years[0]+' a '+years.at(-1)+', com o contexto de cada resposta.';
  output.write('x/index.html', page2('@xandubugras no X', '<div class="wrap narrowish xpage">'+
    '<header class="xph"><p class="label">X · Twitter</p><h1>@xandubugras no X</h1>'+
    '<p class="xpd">Tudo o que <b>'+esc(pr.name||'Alexandre Dubugras')+'</b> publicou de público no X, com o post que ele respondeu ou citou. '+
    '<span class="num">'+P.length+'</span> itens, de '+years[0]+' a '+years.at(-1)+(upd ? ', atualizado em '+esc(upd) : '')+'. <a href="'+esc(pr.url||'https://x.com/xandubugras')+'" rel="noopener">Abrir o perfil'+ARROW+'</a></p>'+
    '<p class="xstats">'+[[by('post'), 'posts'], [by('reply'), 'respostas'], [by('quote'), 'quotes'], [by('repost'), 'reposts'], [pr.followers, 'seguidores']].filter(x => x[0]).map(([n, l]) => '<span><b>'+num(n)+'</b> '+l+'</span>').join('')+'</p></header>'+
    '<div class="xbar"><form class="xsf" role="search" id="xsf"><label for="xq" class="sr">Buscar nos posts</label><input id="xq" type="search" placeholder="Buscar nos posts…" autocomplete="off" spellcheck="false"></form>'+
    '<div class="xpills" role="group" aria-label="Filtrar por tipo">'+pills.map(([k, l, n], i) => '<button type="button" class="xpill" data-f="'+k+'" aria-pressed="'+(i ? 'false' : 'true')+'">'+l+' <span class="num">'+n+'</span></button>').join('')+'</div></div>'+
    '<p class="xinfo small" id="xinfo" role="status" aria-live="polite" hidden></p>'+
    '<ol class="xlist" id="xlist">'+P.map(xItemHTML).join('')+'</ol>'+
    '<p class="small xfoot">Curtidas e posts apagados não entram. Imagens servidas por este site; vídeos abrem no X. Os dados estão em <a href="/data/x-posts.json">x-posts.json</a> (<a href="/dados/">dados abertos</a>). Também dá para <a href="/?q=">buscar nas lives</a> e <a href="/pergunte/">perguntar ao arquivo</a>: os dois mostram os posts do X junto.</p></div>',
    {nav: '/x/', scripts: ['xpage.js'], desc, og: {path: '/x/', title: '@xandubugras no X · ondefalou', desc}}));
}
