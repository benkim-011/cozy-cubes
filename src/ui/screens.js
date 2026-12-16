// The menu screens: home, capsules, shelf and the free-build list.
// Each returns a fresh element; main.js swaps them in and out.
import { h, iconBtn, toast } from './dom.js';
import { icons } from './icons.js';
import { coinPill, dustPill, topBar, coinTag, dustTag, modelCard, swatches, capsuleArt } from './common.js';
import { openCapsuleOverlay, confirmSheet } from './overlays.js';
import * as eco from '../meta/economy.js';
import { load, save, reset } from '../meta/save.js';
import { allModels, SERIES, SIZES } from '../models/catalog.js';
import { thumb } from '../game/thumbs.js';
import * as fx from '../game/fx.js';

// ---------- Home ----------
export function homeScreen(ctx) {
  const st = load();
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
        h('div.kicker', placed > 1 ? 'Keep building' : 'Ready to build'),
        h('div.hero-name', next.secretName),
        h('div.hero-meta', `${next.pieces} pieces · ${SIZES[next.size].name}`),
        placed > 1 && h('div.progress', h('i', { style: { width: `${(100 * placed) / next.pieces}%` } })),
        h('button.btn-main', { onClick: () => ctx.openModel(next) }, h('span.ico', { html: icons.play }), placed > 1 ? 'Continue' : 'Build')));
  } else {
    hero = h('div.card.hero.empty',
      h('div.hero-pic', capsuleArt('S')),
      h('div.hero-body',
        h('div.kicker', 'All built!'),
        h('div.hero-name', 'Open a capsule'),
        h('div.hero-meta', 'Each capsule holds a secret model.'),
        h('button.btn-main', { onClick: () => ctx.go('capsules') }, h('span.ico', { html: icons.capsule }), 'Capsules')));
  }

  const daily = eco.dailyReady() && h('button.card.daily', { onClick: () => ctx.go('capsules') },
    h('span.daily-ico', { html: icons.gift }),
    h('div', h('div.daily-title', 'Free capsule today!'), h('div.daily-sub', 'One free Small capsule every day')),
    h('span.daily-go', { html: icons.back }));

  const toBuild = allModels().filter((m) => eco.owns(m.id) && !eco.hasBuilt(m.id) && m !== next);

  return h('div.screen.scroll-screen',
    h('div.wrap',
      h('div.home-head', h('div.logo', 'Cozy ', h('span', 'Cubes')), h('div.top-right', coinPill(), dustPill(), sound)),
      h('div.sub', 'Rebuild secret models, cube by cube.'),
      daily,
      hero,
      h('div.nav-grid',
        navCard(icons.capsule, 'Capsules', 'New secret models', () => ctx.go('capsules')),
        navCard(icons.shelf, 'Shelf', 'Your collection', () => ctx.go('shelf')),
        navCard(icons.build, 'Free build', 'Make anything', () => ctx.go('free'))),
      toBuild.length > 0 && h('div.section-title', 'Also ready to build'),
      toBuild.length > 0 && h('div.model-grid', toBuild.map((m) => modelCard(m, () => ctx.openModel(m)))),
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
export function capsulesScreen(ctx, seriesId = SERIES[0].id) {
  const series = SERIES.find((x) => x.id === seriesId);
  const stats = eco.seriesStats(seriesId);
  const tabs = h('div.tabs', SERIES.map((x) => {
    const s = eco.seriesStats(x.id);
    return h(`button.tab${x.id === seriesId ? '.on' : ''}`, { onClick: () => ctx.go('capsules', x.id) }, x.name, h('span.tab-count', `${s.owned}/${s.total}`));
  }));

  const open = (size, free) => {
    const res = eco.openCapsule(seriesId, size, free);
    if (!res) return;
    openCapsuleOverlay(size, res, {
      build: () => ctx.openModel(res.model),
      close: () => ctx.go('capsules', seriesId),
    });
  };

  const daily = eco.dailyReady()
    ? h('div.card.daily.daily-capsule',
        h('span.daily-ico', { html: icons.gift }),
        h('div', h('div.daily-title', 'Free daily capsule'), h('div.daily-sub', `A Small ${series.name} capsule, on the house`)),
        h('button.btn-main.small', { onClick: () => open('S', true) }, 'Open'))
    : h('div.card.daily.done', h('span.daily-ico', { html: icons.check }), h('div', h('div.daily-title', 'Daily capsule claimed'), h('div.daily-sub', 'Come back tomorrow for another free one')));

  const cards = Object.entries(eco.CAPSULES).map(([size, c]) => {
    const inSize = allModels().filter((m) => m.series === seriesId && m.size === size);
    const have = inSize.filter((m) => eco.owns(m.id)).length;
    return h('div.card.capsule-card',
      capsuleArt(size),
      h('div.cap-info',
        h('div.cap-name', `${c.name} capsule`),
        h('div.cap-meta', `${SIZES[size].min}–${SIZES[size].max} pieces`),
        h('div.cap-meta', have === inSize.length ? `All ${inSize.length} collected · duplicates give dust` : `${have}/${inSize.length} collected`)),
      h('button.btn-main.small', { disabled: !eco.canAfford(size) || null, onClick: () => open(size, false) }, coinTag(c.price)));
  });

  const missing = allModels().filter((m) => m.series === seriesId && !eco.owns(m.id));
  const dustBox = h('div.card.dust-box',
    h('div.dust-head', h('span.ico.dust-ico', { html: icons.dust }), h('div', h('div.cap-name', 'Dust'), h('div.cap-meta', 'Duplicates turn into dust. Swap dust for a model you are missing.'))),
    missing.length
      ? missing.map((m) => {
          const cost = eco.DUST_TO_MAKE[m.size];
          return h('div.dust-row', h('div', h('b', m.secretName), h('span.cap-meta', ` · ${SIZES[m.size].name}`)),
            h('button.btn-soft.small', {
              disabled: eco.dust() < cost || null,
              onClick: () => {
                if (eco.makeWithDust(m.id)) {
                  fx.chime();
                  toast(`${m.secretName} is yours!`);
                  ctx.go('capsules', seriesId);
                }
              },
            }, dustTag(cost)));
        })
      : h('div.cap-meta.center', `You have every ${series.name} model.`));

  return h('div.screen.scroll-screen',
    h('div.wrap',
      topBar('Capsules', () => ctx.go('home'), coinPill(), dustPill()),
      tabs,
      h('div.set-line', `${series.name} set: ${stats.built}/${stats.total} built`, stats.done ? h('span.badge', 'Complete') : null),
      daily,
      cards,
      dustBox,
      h('div.fine', 'Capsules only ever cost coins you earn by building. No real money.')));
}

// ---------- Shelf ----------
export function shelfScreen(ctx, tab = 'collection') {
  const st = load();
  const tabs = h('div.tabs',
    h(`button.tab${tab === 'collection' ? '.on' : ''}`, { onClick: () => ctx.go('shelf', 'collection') }, 'Collection'),
    h(`button.tab${tab === 'builds' ? '.on' : ''}`, { onClick: () => ctx.go('shelf', 'builds') }, 'My builds'));
  let body;
  if (tab === 'collection') {
    body = SERIES.map((series) => {
      const s = eco.seriesStats(series.id);
      const models = allModels().filter((m) => m.series === series.id);
      return h(`div.shelf-series${s.done ? '.complete' : ''}`,
        h('div.section-title', h('span', series.name, h('span.count', ` ${s.built}/${s.total}`)), s.done ? h('span.badge.trophy', h('span.ico', { html: icons.star }), 'Set complete') : null),
        h('div.model-grid.shelf-grid', models.map((m) => modelCard(m, () => {
          if (eco.hasBuilt(m.id)) ctx.viewModel(m);
          else if (eco.owns(m.id)) ctx.openModel(m);
          else ctx.go('capsules', series.id);
        }))),
        h('div.set-reward', swatches(series.colorSet.colors, !s.done), h('span', s.done ? `${series.colorSet.name} unlocked for free build` : `Build all ${s.total} to unlock ${series.colorSet.name} + ${eco.SET_BONUS} coins`)));
    });
  } else {
    const shelved = st.projects.filter((p) => p.onShelf);
    body = shelved.length
      ? h('div.model-grid', shelved.map((p) => projectCard(p, () => ctx.openProject(p))))
      : h('div.card.empty-note', h('p', 'Nothing on your shelf yet. In Free build, tap "Put on shelf" to show a build here.'), h('button.btn-soft', { onClick: () => ctx.go('free') }, h('span.ico', { html: icons.build }), 'Free build'));
  }
  return h('div.screen.scroll-screen', h('div.wrap', topBar('Shelf', () => ctx.go('home'), coinPill()), tabs, body));
}

function projectCard(p, onClick) {
  const cubes = new Map(Object.entries(p.cubes));
  return h('button.card.model-card.built', { onClick },
    h('div.thumb', h('img', { src: thumb(cubes, `p:${p.id}:${p.updated}`), alt: p.name })),
    h('div.name', p.name),
    h('div.meta', `${cubes.size} cubes${p.onShelf ? ' · on shelf' : ''}`));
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
