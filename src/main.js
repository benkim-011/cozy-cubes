// Cozy Cubes v2 — app start and screen switching.
import fontUrl from '@fontsource-variable/nunito/files/nunito-latin-wght-normal.woff2?url';
import './style.css';
import './blocky/blocky.css'; // only applies on pages with body.blocky (play.html)
import { PLAY } from './game/look.js';
import { BuildView } from './game/view.js';
import { BuildScreen } from './ui/build-screen.js';
import { homeScreen, capsulesScreen, shelfScreen, freeScreen, checkShelf } from './ui/screens.js';
import { revealSheet, renameSheet, choiceSheet } from './ui/overlays.js';
import { studioScreen } from './ui/studio.js';
import { studioActions } from './ui/studio-actions.js';
import { COLORS } from './colors.js';
import { cubesHash } from './game/thumbs.js';
import { h } from './ui/dom.js';
import { icons } from './ui/icons.js';
import * as save from './meta/save.js';
import { startUpdates } from './meta/update.js';
import * as eco from './meta/economy.js';
import * as fx from './game/fx.js';
import * as coach from './ui/coach.js';

// Rounded friendly font (Nunito, open licence), embedded in the file: Latin letters only, to keep it small.
const font = new FontFace('Nunito Variable', `url(${fontUrl})`, { weight: '200 1000' });
document.fonts.add(font);
font.load().catch(() => {});

const app = document.getElementById('app');
const view = new BuildView(document.getElementById('stage'));
const build = new BuildScreen(view);
const state = save.load();
fx.setMuted(state.muted);
fx.setHaptics(state.haptics !== false);
fx.preloadSounds(); // original j8: R8(sounds).load() at startup
eco.ensureStarter();
// Testing (Ben: "give me 1000 coins to test"): open the game with ?coins=1000 to add coins in this browser.
// The number is removed from the address straight away, so refreshing doesn't add them again.
{
  const q = new URLSearchParams(location.search);
  const add = parseInt(q.get('coins'), 10);
  if (add > 0) {
    eco.addCoins(Math.min(add, 100000));
    q.delete('coins');
    history.replaceState(null, '', location.pathname + (q.toString() ? `?${q}` : '') + location.hash);
  }
}
let current = null;

function show(el) {
  document.querySelectorAll('.overlay').forEach((o) => o.remove());
  if (current === build) build.unmount();
  else if (current) current.remove();
  current = el;
  if (el === build) build.mount(app);
  else app.append(el);
}

const SCREENS = { home: homeScreen, capsules: capsulesScreen, shelf: shelfScreen, free: freeScreen, studio: studioScreen };
const ctx = {
  go(name, arg) {
    if (PLAY && name === 'studio') name = 'home'; // the playable version has no Design Studio
    // (its shelf is the cabinet, a button away from the island lobby)
    show(SCREENS[name](ctx, arg));
  },
  openModel,
  viewModel,
  openProject,
  newProject,
};

function setCoins(bump) {
  build.coinPill.replaceChildren(h('span.ico.coin-ico', { html: icons.coin }), h('span.num', eco.coins().toLocaleString()));
  if (bump) {
    build.coinPill.classList.remove('bump');
    void build.coinPill.offsetWidth;
    build.coinPill.classList.add('bump');
  }
}

// Build a secret model: only a copy from a capsule (new or repeat) can be built.
// Ben: "I think you need to take away the rebuild option. if they want to build they will need to pull for
// capsules. i will rebuild in the design studio if i need to test again." A finished model with no copy
// waiting just opens to look at (Ben's test builds are in the Editor / Design Studio).
function openModel(m, { fromShelf = false } = {}) {
  if (eco.copiesOf(m.id) <= 0 && eco.hasBuilt(m.id)) return viewModel(m);
  show(build);
  const paying = eco.copiesOf(m.id) > 0; // a copy from a capsule pays; rebuilding for fun doesn't
  if (paying) state.lastModel = m.id; // Continue brings you back here
  build.setRevealing(false);
  setCoins(false);
  // If the design was changed in the Studio since this model was started, start it fresh.
  state.progressDesign = state.progressDesign || {};
  const fp = cubesHash(m.cubes);
  if (state.progressDesign[m.id] !== fp) {
    delete state.progress[m.id];
    state.progressDesign[m.id] = fp;
    save.save();
  }
  build.openPuzzle(m, state.progress[m.id] || [], {
    onProgress: (keys) => {
      state.progress[m.id] = keys;
      save.save();
    },
    // Coins never run ahead of the cubes on the model, however often cubes are erased and placed
    // again: one coin per piece at most.
    onPlaced: (n) => {
      if (!paying || !eco.COIN_PER_CUBE) return; // coins now come only when a model is finished
      state.paid = state.paid || {};
      const pay = Math.min(n, build.board.placed.size - 1 - (state.paid[m.id] || 0));
      if (pay <= 0) return;
      state.paid[m.id] = (state.paid[m.id] || 0) + pay;
      eco.addCoins(pay * eco.COIN_PER_CUBE);
      setCoins(true);
    },
    onDone: () => {
      const earned = eco.finishModel(m.id);
      coach.finishBuild();
      earned.setBonus = eco.SET_BONUS;
      setCoins(true);
      build.setRevealing(true);
      fx.confetti();
      fx.done();
      setTimeout(() => {
        const sheet = revealSheet(m, earned, {
          onShelf: () => ctx.go(PLAY ? 'home' : 'shelf'), // the playable version: new models go to the island
          onHome: () => ctx.go('home'),
          onNext: () => {
            const next = eco.nextModel();
            if (next) openModel(next);
            else ctx.go('capsules', m.series);
          },
        });
        // frame the finished model in the space between the top bar and the card (once the card has popped in)
        setTimeout(() => {
          const card = sheet.querySelector('.sheet');
          const bar = build.top && build.top.querySelector('.build-title');
          if (card && card.isConnected) build.view.frameAbove(bar ? bar.getBoundingClientRect().bottom + 8 : 70, card.getBoundingClientRect().top - 8);
        }, 380);
      }, 700);
    },
    onExit: () => ctx.go(fromShelf ? 'shelf' : 'home'),
  });
}

// Look at a finished model on the shelf. No rebuilding (see openModel); a repeat copy you kept from a
// capsule can be built from here.
function viewModel(m, { back = 'shelf' } = {}) {
  show(build);
  setCoins(false);
  build.openPuzzle(m, [...m.cubes.keys()], {
    onDone: () => {
      build.setRevealing(true);
      const o = h('div.overlay.clear', h('div.card.sheet',
        h('div.kicker', m.secretName),
        h('h2', m.name),
        h('p', `${m.pieces} cubes · drag to turn it`),
        h('div.row',
          h(eco.copiesOf(m.id) ? 'button.btn-soft' : 'button.btn-main', { onClick: () => ctx.go(back) }, PLAY ? 'Back' : 'Back to shelf'),
          eco.copiesOf(m.id) > 0 && h('button.btn-main', { onClick: () => openModel(m, { fromShelf: true }) },
            h('span.ico', { html: icons.play }), 'Build your copy'))));
      document.body.append(o);
    },
    onExit: () => ctx.go(back),
  });
}

// ---------- free build ----------

// Ben: "for the free build, make it possible to bring in a model that the user already made if they want to
// add to that model." from = a finished model: its cubes are copied into a new build (the model itself and its
// shelf figure stay as they are). Its own colours stay on its cubes; new cubes use the colour sets you own.
function newProject(from = null) {
  const n = state.projects.length + 1;
  const p = { id: Date.now().toString(36), name: from ? `My ${from.name}` : `My build ${n}`, cubes: from ? Object.fromEntries(from.cubes) : {}, updated: Date.now(), onShelf: false, from: from ? from.id : undefined };
  state.projects.push(p);
  save.save();
  openProject(p);
}

function openProject(p) {
  show(build);
  build.coinPill.replaceChildren();
  build.setRevealing(false);
  let t = null;
  build.openFree({ ...p, cubes: new Map(Object.entries(p.cubes)) }, eco.ownedColors(), {
    onChange: (cubes) => {
      p.cubes = Object.fromEntries(cubes);
      p.updated = Date.now();
      clearTimeout(t);
      t = setTimeout(() => save.save(), 250);
    },
    rename: (screen) => renameSheet(p.name, (name) => {
      p.name = name;
      screen.title.textContent = name;
      save.save();
    }),
    toggleShelf: (screen, btn) => {
      p.onShelf = !p.onShelf;
      save.save();
      btn.lastChild.textContent = p.onShelf ? 'On shelf' : 'Put on shelf';
      btn.classList.toggle('on', p.onShelf);
    },
    onExit: () => {
      clearTimeout(t);
      save.save();
      ctx.go('free');
    },
  });
}

// ---------- Design Studio ----------

Object.assign(ctx, studioActions({ ctx, build, show })); // ctx.testDesign, ctx.editDesign

// a newer version on the server loads by itself (not while a build is open: then it offers a button)
startUpdates({ busy: () => current === build, saveNow: () => save.save() });

if (import.meta.env.DEV) window.__cc = { view, build, state, ctx, eco, checkShelf };
ctx.go(!PLAY && new URLSearchParams(location.search).get('studio') === '1' ? 'studio' : 'home');
