// Self-update (Ben's phone kept an old copy of the game on its home screen, with no way to refresh it).
// Every build gets an id: a hash of the source, so the three pages built by `npm run build` share it and a
// rebuild with no changes keeps it. It is baked into the page as __BUILD_ID__ and written next to the pages
// as dist/version.json; the game compares the two (src/meta/update.js) and reloads itself when they differ.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = path.dirname(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')));
function sourceHash() {
  const h = crypto.createHash('sha1');
  const walk = (dir) => {
    for (const name of fs.readdirSync(dir).sort()) {
      const p = path.join(dir, name);
      if (fs.statSync(p).isDirectory()) walk(p);
      else h.update(name).update(fs.readFileSync(p));
    }
  };
  walk(path.join(root, 'src'));
  for (const f of ['index.html', 'blocky.html', 'play.html', 'package.json']) {
    const p = path.join(root, f);
    if (fs.existsSync(p)) h.update(f).update(fs.readFileSync(p));
  }
  return h.digest('hex').slice(0, 10);
}

export function buildStamp() {
  let id = 'dev';
  let outDir = 'dist';
  return {
    name: 'cozy-build-stamp',
    config(_, { command }) {
      if (command === 'build') id = sourceHash();
      return { define: { __BUILD_ID__: JSON.stringify(id) } };
    },
    configResolved(c) { outDir = path.resolve(c.root, c.build.outDir); },
    closeBundle() {
      if (id === 'dev') return;
      fs.mkdirSync(outDir, { recursive: true });
      fs.writeFileSync(path.join(outDir, 'version.json'), JSON.stringify({ v: id }) + '\n');
    },
  };
}
