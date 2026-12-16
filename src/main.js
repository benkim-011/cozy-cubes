// Cozy Cubes v2 — app start and screen switching.
import fontUrl from '@fontsource-variable/nunito/files/nunito-latin-wght-normal.woff2?url';
import './style.css';
import { BuildView } from './game/view.js';
import { BuildScreen } from './ui/build-screen.js';
import { allModels } from './models/catalog.js';
import { h } from './ui/dom.js';
import { icons } from './ui/icons.js';
import * as save from './meta/save.js';
import * as fx from './game/fx.js';

// Rounded friendly font (Nunito, open licence), embedded in the file: Latin letters only, to keep it small.
const font = new FontFace('Nunito Variable', `url(${fontUrl})`, { weight: '200 1000' });
document.fonts.add(font);
font.load().catch(() => {});

const app = document.getElementById('app');
const view = new BuildView(document.getElementById('stage'));
const build = new BuildScreen(view);
const state = save.load();
let current = null;

function show(el) {
  if (current === build) build.unmount();
  else if (current) current.remove();
  current = el;
  if (el === build) build.mount(app);
  else app.append(el);
}

function home() {
  const cards = allModels()
    .filter((m) => ['duck', 'icecream', 'pig'].includes(m.id))
    .map((m) => {
      const done = state.built[m.id];
      const prog = (state.progress[m.id] || []).length;
      return h('button.card.model-card', { onClick: () => openModel(m) },
        h('div.thumb', h('div.q', '?')),
        h('div.name', done ? m.name : m.secretName),
        h('div.meta', `${m.pieces} pieces${prog && !done ? ' · in progress' : ''}${done ? ' · built' : ''}`));
    });
  show(h('div.screen.scroll-screen', {},
    h('div.wrap',
      h('div.home-head', h('div.logo', 'Cozy ', h('span', 'Cubes'))),
      h('div.sub', 'Rebuild the secret model, cube by cube.'),
      h('div.section-title', 'Pick a model'),
      h('div.model-grid', cards))));
}

function openModel(m) {
  show(build);
  build.openPuzzle(m, state.progress[m.id] || [], {
    onProgress: (keys) => {
      state.progress[m.id] = keys;
      save.save();
    },
    onDone: () => {
      state.built[m.id] = true;
      delete state.progress[m.id];
      save.save();
      fx.confetti();
      fx.chime();
      setTimeout(() => {
        const o = h('div.overlay.clear',
          h('div.card.sheet',
            h('div.kicker', `${m.secretName} is…`),
            h('h2', m.name),
            h('p', `${m.pieces} cubes, built by you.`),
            h('button.btn-main', { onClick: () => { o.remove(); home(); } }, 'Done')));
        document.body.append(o);
      }, 900);
    },
    onExit: home,
  });
}

void icons;
if (import.meta.env.DEV) window.__cc = { view, build, state };
home();
