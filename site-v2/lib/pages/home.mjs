// Home page (index.html) and the full episode list (/episodios/).
// The home is the search itself (lib/pages/search-view.mjs, run by src/busca.js): people arrive from a shared link on a phone and
// can search, filter by who spoke and open a quote at its second without leaving the page. Browsing lives on /episodios/ and /cortes/.
import { websiteLd } from '../seo.mjs';
import { searchView } from './search-view.mjs';

export function renderHome(site, output) {
  const { SITE, archList, cat, ogImage, page2, stats } = site; const w = output.write;
  const S = {...stats, hours: Math.round(stats.hours)};
  /* the question people actually bring ("did they talk about this?"); the counts under it come from this build, never typed in */
  const HEAD = 'Já falaram disso no GigaCast?';
  const sub = n => 'Provavelmente sim. Busque em <span class="num">'+n.videos+'</span> lives e episódios, <span class="num">'+n.chunks+'</span> trechos, e pule direto pro segundo exato.';
  w('index.html', page2(HEAD, searchView(site, {h1: 'Já falaram disso no', em: 'GigaCast?', sub}),
    {nav:'/', scripts:['api.js','player.js','xsearch.js','busca.js'], jsonld: websiteLd(SITE),
     desc:'Busque qualquer frase nas '+S.hours+' horas do GigaCast e ouça no segundo exato: lives e episódios do Alexandre Dubugras, com filtro por quem falou.',
     og:{path:'/', title:HEAD, desc:S.hours+' horas de lives e episódios do Alexandre Dubugras. Busque qualquer frase e ouça no ponto exato.', image: ogImage('home.png')}}));

  /* ---------- /episodios/: the full archive list with its filter (src/home.js) ---------- */
  w('episodios/index.html', page2('Episódios e lives', '<div class="wrap"><header class="page-h"><p class="label">Arquivo</p><h1>Episódios e lives</h1><p class="dek">'+S.videos+' vídeos, do mais recente ao primeiro: '+S.lives+' lives e '+S.episodes+' episódios. '+S.withTranscript+' têm transcrição.</p></header>'+
    '<section class="archive" aria-label="Lista de vídeos"><div class="arch-filter"><label for="af">Filtrar</label><input id="af" type="search" placeholder="título, convidado ou tema" autocomplete="off"><fieldset class="seg"><legend class="sr">Tipo de vídeo</legend><label><input type="radio" name="ak" value="" checked><span>Tudo</span></label><label><input type="radio" name="ak" value="live"><span>Lives</span></label><label><input type="radio" name="ak" value="episode"><span>Episódios</span></label></fieldset><span id="ac" class="ac" role="status" aria-live="polite"></span></div>'+
    '<div id="archlist">'+archList(cat)+'</div></section></div>',
    {nav:'/episodios/', scripts:['home.js'], desc:'Os '+S.videos+' episódios e lives do GigaCast, do mais recente ao primeiro, com convidados, duração e transcrição.',
     og:{path:'/episodios/', title:'Todos os '+S.videos+' episódios e lives do GigaCast', desc:S.lives+' lives e '+S.episodes+' episódios do Alexandre Dubugras, do mais recente ao primeiro.'}}));
}
