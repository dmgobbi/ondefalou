// The "bip" origin timeline on the home page: a fixed, hand-picked list of moments (real video ids and seconds), in date order.
// The quoted text is never typed here: each moment names the segment by its start second and a short excerpt, and the build
// copies the excerpt only if it is found verbatim in that segment of the transcript. A moment that no longer matches is dropped
// (and logged), so a re-transcription can only remove cards, never show words nobody said. `start` is the segment's exact start,
// which the speaker attribution needs: the link's whole second can fall just before it, inside the previous speaker's line.
// `label` is the only hand-written text: a few words saying what happens at that moment, shown above the quote.
//
//   selectLore({videos}) -> {moments: [{id, t, start, text, label}], media: {id, start, end}} | null   (null when fewer than 5 moments match)
export const LORE_MOMENTS = [
  {id:'AoN2iU5ufSk', t:7857, label:'Bipar 3.000 itens', excerpt:'Imagina tu bipar 3.000 itens de uma vez só, né?'},
  {id:'AoN2iU5ufSk', t:8068, label:'O chat pede BIP de novo', excerpt:'Os caras do chat estão falando muito aqui pra você falar BIP de novo, mano, que eles piraram muito no teu BIP.'},
  {id:'jqt8RoBvryg', t:840, label:'Nasce a tropa do bip', excerpt:'Tropa do bip, bip, bip. Mudar para Bip Cast mané, aí tá louco.'},
  {id:'jqt8RoBvryg', t:2990, label:'BIP vira Building in Public', excerpt:'bip é Building public caralho, na moral, na moral chat, vocês são um gênio cara'},
  {id:'jqt8RoBvryg', t:4298, label:'A ideia da Bip House', excerpt:'olha estamos criando a Bip House. Quem quiser morar em SJC e trampar junto e ser boa influência, um na vida do outro.'},
  {id:'FN0lPiPeg0Q', t:164, label:'A sigla explicada', excerpt:'BIP é basicamente, né, Building Public aí, mano, tá sabendo nada.'},
  {id:'emplKxpRx00', t:2083, label:'De onde veio o barulhinho', excerpt:'Aí eu falei, pô, que que é bip? Ele falou assim, não, é quando o barulhinho faz quando você tagueia o QR code, bip. Aí, mano, os cara do chat enlouqueceram,'},
  {id:'o4RD3ohbivE', t:1438, label:'Vira bordão: Bip Live', excerpt:'Vamos botar o Bip Live, pô. Quer o quê? A gente já tá chamando aqui, já virou o bordão.'},
];
/* the play card at the start of the timeline plays the moment where the chat asks for "BIP de novo" */
const MEDIA = {id:'AoN2iU5ufSk', start:8068, end:8100};

export function selectLore({videos}) {
  const moments = [];
  for (const m of LORE_MOMENTS) { const v = videos[m.id]; const seg = v && v.segments.find(s=>Math.floor(s.start)===m.t);
    if (seg && seg.text.includes(m.excerpt)) moments.push({id:m.id, t:m.t, start:seg.start, text:m.excerpt, label:m.label});
    else console.log('lore: moment dropped (not found verbatim): '+m.id+'@'+m.t); }
  moments.sort((a,b)=>videos[a.id].date.localeCompare(videos[b.id].date) || (a.id===b.id ? a.t-b.t : 0));
  const mv = videos[MEDIA.id];
  if (moments.length<5 || !mv || MEDIA.end>mv.duration_seconds) return null;
  return {moments, media: MEDIA};
}

/* Other origin stories, kept the same way as the BIP timeline: hand-picked moments whose excerpt is copied only if it is found verbatim
   in the transcript segment that starts at that second (a moment that no longer matches is dropped and logged). Like the BIP timeline,
   these are not rendered on any page today; the matching "Experimente:" chip (search-view.mjs) is what opens the story, oldest first.
   The pyramid meme: in the 2026-12-06 live "Visto de trabalho pros EUA: Quem consegue?" Alexandre reads GC Soares's chat message. */
export const LORE_STORIES = {
  piramide: [
    {id:'KGlzOUx8BBo', t:11766, label:'Nasce a pirâmide do GC Soares', excerpt:'Eu descobri com as pirâmides do Egito como foram construídas. Desenvolvi uma ferramenta feita de madeira e cordas que é capaz de erguer o peso que quiser.'},
    {id:'KGlzOUx8BBo', t:11798, label:'Vamos investir nessa pirâmide?', excerpt:'Mano, vamos investir nessa porra dessa pirâmide do GC Soares só pra ver?'},
    {id:'KGlzOUx8BBo', t:11798, label:'Uma pirâmide de 20 metros', excerpt:'Tá procurando investimento pra levantar uma pirâmide de 20 metros e fazer um centro comercial em volta.'},
    {id:'KGlzOUx8BBo', t:11825, label:'A primeira pirâmide fora do Egito', excerpt:'Você vai participar da primeira pirâmide fora do Egito construída com tecnologia 100% brasileira.'},
    {id:'KGlzOUx8BBo', t:11916, label:'O livro Engenharia Ancestral', excerpt:'Engenharia Ancestral, GC Soares.'},
  ],
  /* Capivarafy: "Capivara" is the nickname of a chat regular (Felipe) whose company helps clients win public tenders and grants (editais); the ASR
     writes the name many ways (Capivarify, CapivariFi, Capivarafy, Capivara Fai, Capify), so the chip's search folds them into one word
     (GC.alias in src/app.js). The story runs from the first question about "Capivara" in the 2025-09-19 live to the mention in the 2026-01-05 episode. */
  capivarafy: [
    {id:'LqrQeclYYqE', t:5066, label:'A primeira menção: licitações', excerpt:'Já usou serviço da Capivara para licitações?'},
    {id:'LqrQeclYYqE', t:7761, label:'O Felipe do Capivarify', excerpt:'fecha com o Felipe aí do Capivarify, mano. Ajuda aí a pegar nas licitações.'},
    {id:'LqrQeclYYqE', t:7891, label:'O brinde da Signal', excerpt:'falou pra gente colocar o Capivarify de brinde da Signal.'},
    {id:'-wyiTfgB0xo', t:1313, label:'O Felipe manda mensagem no chat', excerpt:'vem captar dinheiro digital, CapivariFi.'},
    {id:'-wyiTfgB0xo', t:1430, label:'O nome vira piada', excerpt:'o que que você acha do Capivarafy?'},
    {id:'K92xC7bfBQk', t:5796, label:'Sem ele, nem o Brex', excerpt:'O Brex não seria nada sem o Capivarafy.'},
    {id:'K92xC7bfBQk', t:6706, label:'Valorizando a marca', excerpt:'Vou chamar de Capivarafy pra, né, pra valorizar tua marca.'},
    {id:'K92xC7bfBQk', t:20608, label:'Consultoria ao vivo sobre editais', excerpt:'Capivarafy, ó, seguinte: captação de recursos via editais, cara.'},
    {id:'_hcR8g_nn58', t:6011, label:'Vende mentoria no chat', excerpt:'O Capivara Fai é um gênio, é um gênio!'},
    {id:'2mzegvOw-QU', t:4414, label:'O que ele faz', excerpt:'o Capivara faz isso, ele ajuda a galera a pegar edital, tá ligado?'},
    {id:'CO4cB74Gmn4', t:5187, label:'Chega ao episódio', excerpt:'O CapivaraFi lá, mano.'},
  ],
};

export function selectLoreStory(key, {videos}) {
  const moments = [];
  for (const m of LORE_STORIES[key] || []) { const v = videos[m.id]; const seg = v && v.segments.find(s=>Math.floor(s.start)===m.t);
    if (seg && seg.text.includes(m.excerpt)) moments.push({id:m.id, t:m.t, start:seg.start, text:m.excerpt, label:m.label});
    else console.log('lore: '+key+' moment dropped (not found verbatim): '+m.id+'@'+m.t); }
  return moments;
}
