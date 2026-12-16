// X archive of @xandubugras for the /x/ page, the search and /pergunte/.
//   loadXArchive(root) -> {profile, stats, generatedAt, posts}   reads x/export/x-posts.json (written by x/update_x_archive.py) and
//     the self-hosted images in x/media/ (downloaded by x/fetch_media.py; the build never touches the network)
//   writeXArchive(arch, out)  public/data/x-posts.json and public/data/x-media/<file>.jpg
// Every image the page shows is served from this site, so CSP img-src stays 'self' (no pbs.twimg.com, no third-party requests).
import fs from 'node:fs'; import path from 'node:path';

const mediaKey = url => { let m = /\/media\/([A-Za-z0-9_-]+)\.(?:jpe?g|png|webp)/.exec(url||''); if (m) return m[1]+'.jpg';
  m = /_video_thumb\/(\d+)\//.exec(url||''); return m ? 'vt-'+m[1]+'.jpg' : null; };

/* width and height from a JPEG's SOF marker, so the page reserves the space (no layout shift) */
function jpegSize(buf) { let i = 2; while (i < buf.length-9) { if (buf[i] !== 0xFF) { i++; continue; } const mk = buf[i+1];
    if (mk >= 0xC0 && mk <= 0xCF && ![0xC4, 0xC8, 0xCC].includes(mk)) return {h: buf.readUInt16BE(i+5), w: buf.readUInt16BE(i+7)};
    i += 2 + buf.readUInt16BE(i+2); } return null; }

export function loadXArchive(ROOT) {
  const f = ROOT+'/x/export/x-posts.json'; if (!fs.existsSync(f)) return {profile:null, stats:null, generatedAt:'', posts:[], files:new Map()};
  const d = JSON.parse(fs.readFileSync(f, 'utf8')); const MD = ROOT+'/x/media'; const files = new Map();
  const media = list => (list||[]).map(m => { const img = m.type==='photo' ? m.url : m.preview_image_url; const k = mediaKey(img);
      if (!k || !fs.existsSync(path.join(MD, k))) return null; if (!files.has(k)) { const buf = fs.readFileSync(path.join(MD, k)); files.set(k, {buf, size: jpegSize(buf)}); }
      const s = files.get(k).size || {w: 680, h: 680};
      return {kind: m.type==='photo' ? 'photo' : 'video', src: '/data/x-media/'+k, w: s.w, h: s.h, alt: m.alt_text || ''}; }).filter(Boolean);
  const parent = (o, kind) => o ? {kind, id: o.id, url: o.url, author: o.author||'', name: o.author_name||'', text: o.text||'', media: media(o.media)} : null;
  const posts = [...d.posts].sort((a,b) => b.created_at.localeCompare(a.created_at)).map(p => {
    const ctx = parent(p.reply_to, 'reply') || parent(p.quoted, 'quote') || parent(p.reposted, 'repost');
    const M = p.metrics || {};
    return {id: p.id, url: p.url, type: p.type, date: p.created_at_brt || p.created_at, text: p.type==='repost' ? '' : (p.type==='reply' ? (p.text||'').replace(/^(?:@\w{1,15}\s+)+/, '') : (p.text||'')).trim(), /* replies: the leading @handles, as X itself hides them */
      self: !!p.is_self_reply, media: media(p.media), ctx,
      links: (p.links||[]).filter(l => l.url && !/^https:\/\/(x|twitter)\.com\/xandubugras\/status\//.test(l.url)).map(l => ({url: l.url, title: l.title||'', kind: l.kind||''})),
      metrics: {likes: M.like_count||0, replies: M.reply_count||0, reposts: M.repost_count||0, quotes: M.quote_count||0, views: M.impression_count||0}};
  });
  const pr = d.profile || {}, pm = pr.public_metrics || {};
  return {generatedAt: d.generated_at||'', stats: d.stats||null, files, posts,
    profile: {username: pr.username||'xandubugras', name: pr.name||'Alexandre Dubugras', url: pr.url||'https://x.com/xandubugras', bio: pr.description||'', followers: pm.followers_count||0, following: pm.following_count||0, postCount: pm.post_count||0}};
}

export function writeXArchive(arch, out) {
  for (const [k, f] of arch.files) out.write('data/x-media/'+k, f.buf);
  out.json('data/x-posts.json', {source: 'x', account: '@'+arch.profile?.username, generated_at: arch.generatedAt, license: 'Posts públicos de @xandubugras no X; textos dele. Metadados do arquivo em CC BY 4.0.',
    profile: arch.profile, stats: arch.stats, posts: arch.posts});
  const kb = [...arch.files.values()].reduce((s, f) => s+f.buf.length, 0)/1024;
  console.log('x archive: '+arch.posts.length+' posts, '+arch.files.size+' self-hosted images ('+Math.round(kb)+' KB)');
}
