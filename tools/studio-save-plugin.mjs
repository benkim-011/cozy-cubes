// Design Studio saving on the dev server (npm run dev, the preview ports, the office link).
// Ben: Studio changes lived only in one browser at one address, so the phone, the work PC and other ports
// all showed the old setup. Now, when the Studio runs on a dev server, every change is written straight
// into src/models/designs.json, the one file that holds all Studio state. A normal commit and push
// carries everything. Builds (GitHub Pages, the phone, dist files) just read that file.
//   GET  /__studio/state      the file as it is on disk now (every port agrees)
//   GET  /__studio/committed  the file as of the last commit (for "Revert" and "changed" marks)
//   POST /__studio/save       write the whole Studio state back to the file
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';

export function studioSave() {
  let root = process.cwd();
  const file = () => path.join(root, 'src/models/designs.json');
  const send = (res, code, body) => {
    res.statusCode = code;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    res.end(body);
  };
  return {
    name: 'cozy-studio-save',
    apply: 'serve',
    configResolved(c) {
      root = c.root;
    },
    // The page that saved already has the change; reloading it on every save would be jarring.
    handleHotUpdate({ file: f }) {
      if (path.resolve(f) === path.resolve(file())) return [];
    },
    configureServer(server) {
      server.middlewares.use('/__studio', (req, res) => {
        try {
          if (req.method === 'GET' && req.url.startsWith('/state')) return send(res, 200, fs.readFileSync(file(), 'utf8'));
          if (req.method === 'GET' && req.url.startsWith('/committed')) {
            let text = '{}';
            try {
              text = execFileSync('git', ['show', 'HEAD:src/models/designs.json'], { cwd: root, encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] });
            } catch {}
            return send(res, 200, text);
          }
          if (req.method === 'POST' && req.url.startsWith('/save')) {
            let body = '';
            req.on('data', (c) => (body += c));
            req.on('end', () => {
              try {
                const state = JSON.parse(body);
                if (state.format !== 1 || typeof state.designs !== 'object') throw new Error('not a Studio state');
                const tmp = file() + '.tmp';
                fs.writeFileSync(tmp, JSON.stringify(state, null, 1) + '\n');
                fs.renameSync(tmp, file());
                send(res, 200, '{"ok":true}');
              } catch (e) {
                send(res, 400, JSON.stringify({ ok: false, error: e.message }));
              }
            });
            return;
          }
          send(res, 404, '{"ok":false}');
        } catch (e) {
          send(res, 500, JSON.stringify({ ok: false, error: e.message }));
        }
      });
    },
  };
}
