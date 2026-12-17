// Cozy Cubes v2 — app start and screen switching.
import fontUrl from '@fontsource-variable/nunito/files/nunito-latin-wght-normal.woff2?url';
import './style.css';
import { BuildView } from './game/view.js';
import { BuildScreen } from './ui/build-screen.js';
import { homeScreen, capsulesScreen, shelfScreen, freeScreen, checkShelf } from './ui/screens.js';
import { revealSheet, renameSheet, choiceSheet } from './ui/overlays.js';
import { studioScreen } from './ui/studio.js';
import { saveDraft, snapshot, restore } from './models/designs.js';
import { COLORS } from './colors.js';
import { cubesHash } from './game/thumbs.js';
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
fx.preloadSounds(); // original j8: R8(sounds).load() at startup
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

const SCREENS = { home: homeScreen, capsules: capsulesScreen, shelf: shelfScreen, free: freeScreen, studio: studioScreen };
const ctx = {
  go(name, arg) {
    show(SCREENS[name](ctx, arg));
  },
  openModel,
  viewModel,
  openProject,
  newProject,
  editDesign,
  testDesign,
};

function setCoins(bump) {
  build.coinPill.replaceChildren(h('span.ico.coin-ico', { html: icons.coin }), h('span.num', eco.coins().toLocaleString()));
  if (bump) {
    build.coinPill.classList.remove('bump');
    void build.coinPill.offsetWidth;
    build.coinPill.classList.add('bump');
  }
}

// Build a secret model. Rebuilding one that's already built (from the shelf) earns nothing and
// returns to the shelf; a rebuild left halfway carries on next time.
function openModel(m, { rebuild = false } = {}) {
  show(build);
  const firstTime = !eco.hasBuilt(m.id);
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
    onExit: () => ctx.go(rebuild ? 'shelf' : 'home'),
  });
}

// Look at a finished model on the shelf.
// Ben: "I also want to a rebuild button so i can re build models i've already built before." 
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
        h('div.row',
          h('button.btn-soft', { onClick: () => ctx.go('shelf') }, 'Back to shelf'),
          h('button.btn-main.rebuild-btn', { onClick: () => openModel(m, { rebuild: true }) },
            h('span.ico', { html: icons.undo }), (state.progress[m.id] || []).length ? 'Carry on rebuilding' : 'Rebuild'))));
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

// ---------- Design Studio ----------

// Ben: "i also want to try to test the build." Play a design exactly as a player would, from the
// first cube, without touching coins, capsules, the shelf or saved progress.
function testDesign(m) {
  show(build);
  build.coinPill.replaceChildren();
  build.setRevealing(false);
  const run = () => {
    build.openPuzzle(m, [], {
      onDone: () => {
        build.setRevealing(true);
        fx.confetti();
        const o = h('div.overlay.clear', h('div.card.sheet',
          h('div.kicker', 'Test build finished'),
          h('h2', m.name),
          h('p', `${m.pieces} cubes · drag to turn it`),
          h('div.row',
            h('button.btn-soft', { onClick: () => ctx.go('studio') }, 'Back to Studio'),
            h('button.btn-main', { onClick: () => { o.remove(); build.setRevealing(false); run(); } }, 'Test again'))));
        document.body.append(o);
      },
      onExit: () => ctx.go('studio'),
    });
    build.title.textContent = `Test: ${m.secretName}`;
  };
  run();
}

// Ben: "how do i save the design that i edited?" ... "i meant a save button inside the game. not to
// download to my computer". Save keeps the design in the game (this browser); no files involved.
// Autosave stays as a safety net, so nothing is lost if the page closes; leaving with unsaved
// changes asks "Save changes?", and "Don't save" puts the design back as it was at the last Save.
function editDesign(m) {
  show(build);
  build.coinPill.replaceChildren();
  build.setRevealing(false);
  let t = null, latest = null;
  let savedHash = cubesHash(m.cubes);
  let savedSnap = snapshot(m.id); // this device's version as of the last Save (or opening)
  const dirty = () => !!latest && cubesHash(latest) !== savedHash;
  // Safety net: the device copy always follows the editor (back to the saved version if Undo got there).
  const autosave = () => (dirty() ? saveDraft(m.id, latest) : restore(m.id, savedSnap));
  const doSave = () => {
    clearTimeout(t);
    if (dirty()) saveDraft(m.id, latest);
    if (latest) savedHash = cubesHash(latest);
    savedSnap = snapshot(m.id);
    build.setSaved(true);
  };
  const leave = () => {
    clearTimeout(t);
    ctx.go('studio');
  };
  build.openFree({ id: m.id, name: m.name, cubes: new Map(m.cubes) }, Object.keys(COLORS), {
    studio: true,
    onSave: doSave,
    onChange: (cubes) => {
      latest = new Map(cubes);
      build.setSaved(!dirty());
      clearTimeout(t);
      t = setTimeout(autosave, 300);
    },
    onExit: () => {
      if (!dirty()) return leave();
      choiceSheet('Save changes?', `You changed ${m.name}. Save it before you leave?`, [
        { label: 'Keep editing' },
        { label: "Don't save", onClick: () => { clearTimeout(t); restore(m.id, savedSnap); leave(); } },
        { label: 'Save', main: true, onClick: () => { doSave(); leave(); } },
      ]);
    },
  });
  if (import.meta.env.DEV) window.__cc.studio = { doSave, dirty };
}

if (import.meta.env.DEV) window.__cc = { view, build, state, ctx, eco, checkShelf };
ctx.go(new URLSearchParams(location.search).get('studio') === '1' ? 'studio' : 'home');
