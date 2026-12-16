// The build's only way to write the site: every file lands under one output folder (site-v2/public), which starts empty.
import fs from 'node:fs'; import path from 'node:path';

/* createOutput(dir) wipes dir and returns {dir, write(rel, content), json(rel, value), copy(srcFile, rel), path(rel), size(rel)}.
   Paths are relative to dir; parent folders are created as needed. */
export function createOutput(dir) {
  fs.rmSync(dir, {recursive:true, force:true});
  const abs = rel => path.join(dir, rel);
  const write = (rel, content) => { const f = abs(rel); fs.mkdirSync(path.dirname(f), {recursive:true}); fs.writeFileSync(f, content); };
  return {
    dir, write, path: abs,
    json: (rel, value) => write(rel, JSON.stringify(value)),
    copy: (src, rel) => { const f = abs(rel); fs.mkdirSync(path.dirname(f), {recursive:true}); fs.copyFileSync(src, f); },
    size: rel => fs.statSync(abs(rel)).size,
  };
}
