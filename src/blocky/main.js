// Blocky style test app (Ben: "try the hipster whale aesthetic… similar style blocks with light coming
// from one side. flat colors and no space between blocks. make a separate app with that style. no need
// for lobby just the models and builds.")
// Same models and building rules as the game; only the look changes (look.js, STYLE 'blocky').
// No coins, capsules or shelf. Progress is not saved: every build starts from one block.
// Ben: "I still want to be able to edit the category and names and edit the model and save and approve
// or disapprove": the game's Design Studio is here too (same designs, saved in this browser).
import fontUrl from '@fontsource-variable/nunito/files/nunito-latin-wght-normal.woff2?url';
import '../style.css';
import './blocky.css';
import { BuildView } from '../game/view.js';
import { BuildScreen } from '../ui/build-screen.js';
import { studioScreen } from '../ui/studio.js';
import { studioActions } from '../ui/studio-actions.js';
import { allModels, SERIES } from '../models/catalog.js';
import { DISCARDED } from '../models/designs.js';
import { thumb } from '../game/thumbs.js';
import { h } from '../ui/dom.js';
import * as fx from '../game/fx.js';

const font = new FontFace('Nunito Variable', `url(${fontUrl})`, { weight: '200 1000' });
document.fonts.add(font);
font.load().catch(() => {});

const app = document.getElementById('app');
const view = new BuildView(document.getElementById('stage'));
const build = new BuildScreen(view);
fx.setMuted(new URLSearchParams(location.search).get('mute') === '1');
fx.preloadSounds();
let current = null;

function show(el) {
  document.querySelectorAll('.overlay').forEach((o) => o.remove());
  if (current === build) build.unmount();
  else if (current) current.remove();
  current = el;
  if (el === build) build.mount(app);
  else app.append(el);
}

// Every model (approved or draft; not discarded), grouped by series, with its blocky picture.
function modelsScreen() {
  const models = allModels().filter((m) => m.status !== DISCARDED);
  return h('div.screen.scroll-screen.blocky-list',
    h('div.wrap',
      h('div.blocky-head',
        // Ben: "i want a separate editor where i can check and tweak stuff": this app is the Editor;
        // play.html is the playable version (only approved designs, as mystery capsules).
        h('div.blocky-title-row', h('h1', 'Editor'), h('button.btn-main.small.blocky-studio', { onClick: () => ctx.go('studio') }, 'Design Studio')),
        h('p', 'Every design, named and visible. Tap one to test-build it. Approve designs in the Design Studio to put them in the playable version\'s capsules.'),
        h('a.btn-soft.small.play-link', { href: 'play.html' }, 'Open the playable version')),
      SERIES.map((s) => {
        const ms = models.filter((m) => m.series === s.id);
        return ms.length > 0 && h('div.blocky-series',
          h('div.blocky-series-name', s.name),
          h('div.blocky-grid', ms.map((m) => h('button.blocky-card', { onClick: () => openModel(m) },
            h('div.blocky-pic', h('img', { src: thumb(m.cubes, `blocky:${m.id}`), alt: m.name })),
            h('div.blocky-name', m.name),
            h('div.blocky-meta', `${m.pieces} cubes`)))));
      })));
}

function openModel(m) {
  show(build);
  build.coinPill.replaceChildren();
  build.setRevealing(false);
  build.openPuzzle(m, [], {
    allowErase: true,
    onDone: () => {
      build.setRevealing(true);
      fx.confetti();
      setTimeout(() => {
        const o = h('div.overlay.clear', h('div.card.sheet',
          h('div.kicker', `${m.secretName} is…`),
          h('h2', m.name),
          h('p', `${m.pieces} cubes · drag to turn it`),
          h('div.row',
            h('button.btn-soft', { onClick: () => goList() }, 'Models'),
            h('button.btn-main', { onClick: () => openModel(m) }, 'Build again'))));
        document.body.append(o);
      }, 700);
    },
    onExit: () => goList(),
  });
}

const goList = () => show(modelsScreen());

// The Studio's way of moving between screens: 'studio' = the Design Studio, 'home' = the models list.
const ctx = {
  go(name) {
    if (name === 'studio') show(studioScreen(ctx));
    else goList();
  },
};
Object.assign(ctx, studioActions({ ctx, build, show })); // ctx.testDesign, ctx.editDesign
if (import.meta.env.DEV) window.__cc = { view, build, openModel, goList, allModels, ctx };
goList();
