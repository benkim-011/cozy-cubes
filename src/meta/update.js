// Self-update. Ben's phone kept an old copy of the game (saved to the home screen, with no refresh button).
// The page knows its own build id (__BUILD_ID__, from tools/build-stamp.mjs); version.json next to it on the
// server says the newest. On start and whenever the game comes back to the front we ask the server (never
// from a cache), and if there is a newer build we save and reload onto it, with ?v=<id> so no cache can serve
// the old page. In the middle of a build we don't pull the rug: a small "New version: tap to update" button
// shows instead. At most one automatic reload per new version (sessionStorage), so it can never loop.
const BUILD = typeof __BUILD_ID__ !== 'undefined' ? __BUILD_ID__ : 'dev';
const TRIED = 'cozycubes.updatedTo';
const EVERY_MS = 10 * 60 * 1000; // while the game stays open, look again this often

export const buildId = BUILD;

export function startUpdates({ busy = () => false, saveNow = () => {} } = {}) {
  if (BUILD === 'dev' || location.protocol === 'file:') return; // dev server reloads by itself
  let checking = false, lastAt = 0, button = null, newest = null;

  const reload = (v) => {
    try { saveNow(); } catch {}
    try { sessionStorage.setItem(TRIED, v); } catch {}
    const q = new URLSearchParams(location.search);
    q.set('v', v);
    location.replace(`${location.pathname}?${q}`);
  };
  const offer = (v) => {
    newest = v; // the button always takes you to the newest build
    if (!button) {
      button = document.createElement('button');
      button.className = 'update-toast';
      button.textContent = 'New version: tap to update';
      button.addEventListener('click', () => reload(newest));
    }
    if (!button.isConnected) document.body.append(button);
  };
  async function check() {
    if (checking || document.visibilityState !== 'visible') return;
    checking = true;
    lastAt = Date.now();
    try {
      const r = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' });
      const v = r.ok && (await r.json()).v;
      if (!v || v === BUILD) return;
      let tried = null;
      try { tried = sessionStorage.getItem(TRIED); } catch {}
      if (busy() || tried === v) offer(v); // mid-build, or already reloaded once for it: let the player tap
      else reload(v);
    } catch {
      // offline or no version.json: play on
    } finally {
      checking = false;
    }
  }
  check();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  window.addEventListener('pageshow', (e) => { if (e.persisted) check(); });
  setInterval(() => { if (Date.now() - lastAt >= EVERY_MS) check(); }, 60 * 1000);
}
