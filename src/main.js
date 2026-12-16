// Cozy Cubes v2 — app start and screen switching.
import fontUrl from '@fontsource-variable/nunito/files/nunito-latin-wght-normal.woff2?url';
import './style.css';
import { BuildView } from './game/view.js';
import { BuildScreen } from './ui/build-screen.js';
import { homeScreen, capsulesScreen, shelfScreen, freeScreen } from './ui/screens.js';
import { revealSheet, renameSheet } from './ui/overlays.js';
import { h } from './ui/dom.js';
import { icons } from './ui/icons.js';
import * as save from './meta/save.js';
import * as eco from './meta/economy.js';
import * as fx from './game/fx.js';

// Rounded friendly font (Nunito, open licence), embedded in the file: Latin letters only, to keep it small.
const font = new FontFace('Nunito Variable', `url(${fontUrl})`, { weight: '200 1000' });
document.fonts.add(font);
font.load().catch(() => {});

const app = document.getElementById('app');
const view = new BuildView(document.getElementById('stage'));
const build = new BuildScreen(view);
const state = save.load();
fx.setMuted(state.muted);
// Load the snap sounds on the first touch (browsers only allow audio after one).
addEventListener('pointerdown', () => fx.preloadSounds(), { once: true });
eco.ensureStarter();
let current = null;

function show(el) {
  document.querySelectorAll('.overlay').forEach((o) => o.remove());
  if (current === build) build.unmount();
  else if (current) current.remove();
  current = el;
  if (el === build) build.mount(app);
  else app.append(el);
}

const SCREENS = { home: homeScreen, capsules: capsulesScreen, shelf: shelfScreen, free: freeScreen };
const ctx = {
  go(name, arg) {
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

// Build a secret model.
function openModel(m) {
  show(build);
  const firstTime = !eco.hasBuilt(m.id);
  build.setRevealing(false);
  setCoins(false);
  build.openPuzzle(m, state.progress[m.id] || [], {
    onProgress: (keys) => {
      state.progress[m.id] = keys;
      save.save();
    },
    onPlaced: (n) => {
      if (!firstTime) return;
      eco.addCoins(n * eco.COIN_PER_CUBE);
      setCoins(true);
    },
    onDone: () => {
      const earned = eco.finishModel(m.id);
      earned.setBonus = eco.SET_BONUS;
      setCoins(true);
      build.setRevealing(true);
      fx.confetti();
      fx.chime();
      setTimeout(() => {
        revealSheet(m, earned, {
          onShelf: () => ctx.go('shelf'),
          onHome: () => ctx.go('home'),
          onNext: () => {
            const next = eco.nextModel();
            if (next) openModel(next);
            else ctx.go('capsules', m.series);
          },
        });
      }, 700);
    },
    onExit: () => ctx.go('home'),
  });
}

// Look at a finished model on the shelf.
function viewModel(m) {
  show(build);
  setCoins(false);
  build.openPuzzle(m, [...m.cubes.keys()], {
    onDone: () => {
      build.setRevealing(true);
      const o = h('div.overlay.clear', h('div.card.sheet',
        h('div.kicker', m.secretName),
        h('h2', m.name),
        h('p', `${m.pieces} cubes · drag to turn it`),
        h('button.btn-main', { onClick: () => ctx.go('shelf') }, 'Back to shelf')));
      document.body.append(o);
    },
    onExit: () => ctx.go('shelf'),
  });
}

// ---------- free build ----------

function newProject() {
  const n = state.projects.length + 1;
  const p = { id: Date.now().toString(36), name: `My build ${n}`, cubes: {}, updated: Date.now(), onShelf: false };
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

if (import.meta.env.DEV) window.__cc = { view, build, state, ctx, eco };
ctx.go('home');
