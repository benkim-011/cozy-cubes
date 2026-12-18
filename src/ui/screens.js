// The menu screens: home, capsules, shelf and the free-build list.
// Each returns a fresh element; main.js swaps them in and out.
import { h, iconBtn, toast } from './dom.js';
import { icons } from './icons.js';
import { coinPill, dustPill, topBar, coinTag, dustTag, modelCard, swatches, capsuleArt } from './common.js';
import { confirmSheet } from './overlays.js';
import { capsuleEl } from './capsule3d.js';
import { openCapsuleFlow } from './capsule-open.js';
import * as eco from '../meta/economy.js';
import { load, save, reset } from '../meta/save.js';
import { allModels, liveModels, SERIES, SIZES } from '../models/catalog.js';
import { thumb, cubesHash, drawnFrom } from '../game/thumbs.js';
import * as fx from '../game/fx.js';
import { PLAY } from '../game/look.js';

// ---------- Home ----------
export function homeScreen(ctx) {
  const st = load();
  eco.ensureStarter(); // a design may have just been approved in the Studio
  const next = eco.nextModel();
  const sound = iconBtn(st.muted ? icons.mute : icons.sound, 'Sound', () => {
    st.muted = !st.muted;
    fx.setMuted(st.muted);
    save();
    sound.innerHTML = st.muted ? icons.mute : icons.sound;
  });

  let hero;
  if (next) {
    const placed = (st.progress[next.id] || []).length + 1;
    hero = h('div.card.hero',
      h('div.hero-pic', h('div.q.owned-q', { html: icons.cube })),
      h('div.hero-body',
        h('div.kicker', placed > 1 ? 'Keep building' : eco.hasBuilt(next.id) ? 'Build again for coins' : 'Ready to build'),
        h('div.hero-name', eco.hasBuilt(next.id) ? next.name : next.secretName),
        h('div.hero-meta', `${next.pieces} pieces · ${SIZES[next.size].name}`),
        placed > 1 && h('div.progress', h('i', { style: { width: `${(100 * placed) / next.pieces}%` } })),
        h('button.btn-main', { onClick: () => ctx.openModel(next) }, h('span.ico', { html: icons.play }), placed > 1 ? 'Continue' : 'Build')));
  } else if (!liveModels().length) {
    hero = h('div.card.hero.empty',
      h('div.hero-pic', capsuleArt('S')),
      h('div.hero-body',
        h('div.kicker', 'Coming soon'),
        h('div.hero-name', 'New models on the way'),
        h('div.hero-meta', PLAY ? 'Approve designs in the Editor to see them here.' : 'No designs are approved yet. Approve them in the Design Studio.'),
        !PLAY && h('button.btn-main', { onClick: () => ctx.go('studio') }, h('span.ico', { html: icons.edit }), 'Design Studio')));
  } else {
    hero = h('div.card.hero.empty',
      h('div.hero-pic', capsuleArt('S')),
      h('div.hero-body',
        h('div.kicker', 'All built!'),
        h('div.hero-name', 'Open a capsule'),
        h('div.hero-meta', 'Each capsule holds a secret model. Spend the coins you earned.'),
        h('button.btn-main', { onClick: () => ctx.go('capsules') }, h('span.ico', { html: icons.capsule }), 'Capsules')));
  }

  const dailyFrom = eco.dailyBin(); // only if a free capsule can really be opened
  const daily = eco.dailyReady() && dailyFrom && h('button.card.daily', { onClick: () => ctx.go('capsules', dailyFrom.seriesId) },
    h('span.daily-ico', { html: icons.gift }),
    h('div', h('div.daily-title', 'Free capsule today!'), h('div.daily-sub', 'One free capsule every day')),
    h('span.daily-go', { html: icons.back }));

  const toBuild = liveModels().filter((m) => eco.copiesOf(m.id) > 0 && m !== next);
  // capsules bought but not opened yet wait on the shelf
  const waitingCaps = eco.unopened();
  const waiting = waitingCaps.length > 0 && h('button.card.daily.waiting', { onClick: () => ctx.go('shelf') },
    h('span.daily-ico', capsuleEl(eco.capsuleColor(liveModels().find((m) => m.id === waitingCaps[0].modelId) || liveModels()[0]).c)),
    h('div', h('div.daily-title', waitingCaps.length === 1 ? '1 capsule to open' : `${waitingCaps.length} capsules to open`), h('div.daily-sub', 'Waiting on your shelf')),
    h('span.daily-go', { html: icons.back }));

  return h('div.screen.scroll-screen',
    h('div.wrap',
      h('div.home-head', h('div.logo', 'Cozy ', h('span', 'Cubes')), h('div.top-right', coinPill(), !PLAY && dustPill(), sound)),
      h('div.sub', 'Rebuild secret models, cube by cube.'),
      daily,
      waiting,
      hero,
      h('div.nav-grid',
        navCard(icons.capsule, 'Capsules', 'New secret models', () => ctx.go('capsules')),
        navCard(icons.shelf, 'Shelf', 'Your collection', () => ctx.go('shelf')),
        navCard(icons.build, 'Free build', 'Make anything', () => ctx.go('free'))),
      toBuild.length > 0 && h('div.section-title', 'Also ready to build'),
      toBuild.length > 0 && h('div.model-grid', toBuild.map((m) => modelCard(m, () => ctx.openModel(m)))),
      !PLAY && h('button.reset-link.studio-link', { onClick: () => ctx.go('studio') }, 'Design Studio'),
      h('button.reset-link', {
        onClick: () => confirmSheet('Start over?', 'This clears all coins, models and builds on this device.', 'Start over', () => {
          reset();
          eco.ensureStarter();
          ctx.go('home');
        }),
      }, 'Reset progress')));
}

const navCard = (icon, title, sub, onClick) =>
  h('button.card.nav-card', { onClick }, h('span.nav-ico', { html: icon }), h('div.nav-title', title), h('div.nav-sub', sub));

// ---------- Capsules ----------
// The capsule machines live in capsule-machine.js.
export { capsulesScreen } from './capsule-machine.js';

// ---------- Shelf ----------
export function shelfScreen(ctx, tab = 'collection') {
  const st = load();
  const tabs = h('div.tabs',
    h(`button.tab${tab === 'collection' ? '.on' : ''}`, { onClick: () => ctx.go('shelf', 'collection') }, 'Collection'),
    h(`button.tab${tab === 'builds' ? '.on' : ''}`, { onClick: () => ctx.go('shelf', 'builds') }, 'My builds'));
  let body;
  if (tab === 'collection') {
    // Ben: "Capsules can go to the shelf and opened when ready to build."
    const caps = eco.unopened().map((c) => ({ c, m: liveModels().find((m) => m.id === c.modelId) })).filter((x) => x.m);
    const capsRow = caps.length > 0 && h('div.shelf-series.capsules-waiting',
      h('div.section-title', h('span', 'Capsules to open', h('span.count', ` ${caps.length}`))),
      shelfRows(caps.map(({ c, m }) => h('button.shelf-slot.capsule-slot', { onClick: () => openCapsuleFlow(ctx, c.id, () => ctx.go('shelf')), title: 'Open' },
        h('div.stand', capsuleEl(eco.capsuleColor(m).c)),
        h('div.tag', h('b', 'Tap to open'), h('span', `${SERIES.find((x) => x.id === c.seriesId)?.name || ''} · ${SIZES[c.size].name}`))))));
    body = [capsRow, ...SERIES.map((series) => {
      const s = eco.seriesStats(series.id);
      const models = allModels().filter((m) => m.series === series.id && m.status !== 'discarded'); // discarded designs never reach players
      if (!models.length) return null;
      return h(`div.shelf-series${s.done ? '.complete' : ''}`,
        h('div.section-title', h('span', series.name, h('span.count', ` ${s.built}/${s.total}`)), s.done ? h('span.badge.trophy', h('span.ico', { html: icons.star }), 'Set complete') : null),
        shelfRows(models.map((m) => modelSlot(m, () => {
          if (eco.hasBuilt(m.id)) ctx.viewModel(m);
          else if (eco.owns(m.id)) ctx.openModel(m);
          else ctx.go('capsules', series.id);
        }))),
        h('div.set-reward', swatches(series.colorSet.colors, !s.done), h('span', s.done ? `${series.colorSet.name} unlocked for free build` : `Build all ${s.total} to unlock ${series.colorSet.name} + ${eco.SET_BONUS} coins`)));
    })];
  } else {
    const shelved = st.projects.filter((p) => p.onShelf);
    body = shelved.length
      ? shelfRows(shelved.map((p) => projectSlot(p, () => ctx.openProject(p))))
      : h('div.card.empty-note', h('p', 'Nothing on your shelf yet. In Free build, tap "Put on shelf" to show a build here.'), h('button.btn-soft', { onClick: () => ctx.go('free') }, h('span.ico', { html: icons.build }), 'Free build'));
  }
  return h('div.screen.scroll-screen', h('div.wrap', topBar('Shelf', () => ctx.go('home'), coinPill()), tabs, body));
}

// A project card for the free-build list.
function projectCard(p, onClick) {
  const cubes = new Map(Object.entries(p.cubes));
  return h('button.card.model-card.built', { onClick },
    h('div.thumb', h('img', { src: thumb(cubes, `p:${p.id}`), alt: p.name })),
    h('div.name', p.name),
    h('div.meta', `${cubes.size} cubes${p.onShelf ? ' · on shelf' : ''}`));
}

// ---------- Shelf pieces (Ben: "i want the model to be on its own like its sitting in a shelf") ----------
// Each model stands freely on a wooden plank, with a soft contact shadow and a small name tag.
// Ben: "just put 3 on one shelf": exactly 3 figures per plank on every screen; longer rows wrap.
const SHELF_PER_ROW = 3;
function shelfRows(slots, perRow = SHELF_PER_ROW) {
  const rows = [];
  for (let i = 0; i < slots.length; i += perRow) {
    const row = slots.slice(i, i + perRow);
    while (row.length < perRow) row.push(h('div.shelf-slot.empty'));
    rows.push(h('div.shelf-row', h('div.plank', h('i.plank-top'), h('i.plank-front')),
      h('div.shelf-items', { style: `grid-template-columns: repeat(${perRow}, minmax(0, 1fr))` }, row)));
  }
  return h('div.shelf', rows);
}
function shelfSlot(state, figure, name, sub, onClick, id = '') {
  return h(`button.shelf-slot.${state}`, { onClick, 'data-id': id, title: sub ? `${name} · ${sub}` : name },
    h('div.stand', figure, h('i.contact')),
    h('div.tag', h('b', name), sub ? h('span', sub) : null));
}
// A faint mystery block with a "?" for models not built yet.
const mystery = (owned) => h(`div.mystery${owned ? '.owned' : ''}`, { html:
  '<svg viewBox="0 0 100 100" aria-hidden="true"><path class="t" d="M50 8 88 28 50 48 12 28Z"/><path class="l" d="M12 28 50 48v44L12 72Z"/><path class="r" d="M88 28 50 48v44l38-20Z"/>' +
  (owned ? '' : '<text x="50" y="80" text-anchor="middle">?</text>') + '</svg>' });
function modelSlot(m, onClick) {
  if (!m.approved) return shelfSlot('locked.soon', mystery(false), 'Coming soon', `${m.secretName.split(' ')[0]} #${m.number}`, null);
  const built = eco.hasBuilt(m.id), owned = eco.owns(m.id);
  if (built) return shelfSlot('built', h('img.figure', { src: thumb(m.cubes, m.id), alt: m.name }), m.name, eco.copiesOf(m.id) ? 'Copy to build' : m.secretName, onClick, m.id);
  if (owned) return shelfSlot('owned', mystery(true), m.secretName, 'Ready to build', onClick);
  return shelfSlot('locked', mystery(false), '?', `${m.secretName.split(' ')[0]} #${m.number}`, onClick);
}
function projectSlot(p, onClick) {
  const cubes = new Map(Object.entries(p.cubes));
  return shelfSlot('built', h('img.figure', { src: thumb(cubes, `p:${p.id}`), alt: p.name }), p.name, `${cubes.size} cubes`, onClick, `p:${p.id}`);
}

// Check (Ben: "the 'card' is showing different cubes"): every shelf item on screen must have been
// drawn from exactly the cubes and colours of its model (catalog data) or saved build (latest save).
export function checkShelf() {
  const st = load();
  const problems = [];
  const slots = [...document.querySelectorAll('.shelf-slot.built[data-id]')];
  for (const el of slots) {
    const id = el.dataset.id;
    let cubes;
    if (id.startsWith('p:')) {
      const p = st.projects.find((q) => `p:${q.id}` === id);
      if (!p) { problems.push(`${id}: no saved build`); continue; }
      cubes = new Map(Object.entries(p.cubes));
    } else {
      const m = allModels().find((q) => q.id === id);
      if (!m) { problems.push(`${id}: no such model`); continue; }
      cubes = m.cubes;
    }
    const want = cubesHash(cubes), got = drawnFrom.get(id);
    if (want !== got) problems.push(`${id}: picture drawn from ${got}, model is ${want}`);
  }
  return { checked: slots.length, ok: problems.length === 0, problems };
}

// ---------- Free build list ----------
export function freeScreen(ctx) {
  const st = load();
  const sets = eco.colorSets();
  const list = [...st.projects].sort((a, b) => b.updated - a.updated);
  return h('div.screen.scroll-screen',
    h('div.wrap',
      topBar('Free build', () => ctx.go('home')),
      h('button.btn-main', { onClick: () => ctx.newProject() }, h('span.ico', { html: icons.plus }), 'New build'),
      h('div.section-title', 'Your colour sets'),
      h('div.card.sets', sets.map((c) => h(`div.set-row${c.unlocked ? '' : '.locked'}`,
        h('div.set-name', c.unlocked ? null : h('span.ico', { html: icons.lock }), c.name),
        swatches(c.colors, !c.unlocked),
        !c.unlocked && h('div.cap-meta', c.how)))),
      h('div.section-title', 'Saved builds', h('span.count', `${list.length}`)),
      list.length
        ? h('div.project-list', list.map((p) => {
            const card = projectCard(p, () => ctx.openProject(p));
            const star = h(`button.mini-btn${p.onShelf ? '.on' : ''}`, {
              'aria-label': 'Show on shelf', title: p.onShelf ? 'On shelf' : 'Put on shelf', html: icons.star,
              onClick: () => { p.onShelf = !p.onShelf; save(); ctx.go('free'); },
            });
            const del = h('button.mini-btn', {
              'aria-label': 'Delete', title: 'Delete', html: icons.trash,
              onClick: () => confirmSheet('Delete this build?', `"${p.name}" will be gone for good.`, 'Delete', () => {
                st.projects = st.projects.filter((x) => x !== p);
                save();
                ctx.go('free');
              }),
            });
            return h('div.project-item', card, h('div.project-actions', star, del));
          }))
        : h('div.card.empty-note', h('p', 'No builds yet. Start one and it saves by itself as you go.'))));
}
