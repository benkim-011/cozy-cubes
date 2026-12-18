// The menu screens: home, capsules, shelf and the free-build list.
// Each returns a fresh element; main.js swaps them in and out.
import { h, iconBtn, toast } from './dom.js';
import { icons } from './icons.js';
import { coinPill, dustPill, topBar, coinTag, dustTag, modelCard, swatches, capsuleArt } from './common.js';
import { confirmSheet, renameSheet, choiceSheet } from './overlays.js';
import { capsuleEl } from './capsule3d.js';
import { openCapsuleFlow } from './capsule-open.js';
import * as eco from '../meta/economy.js';
import { load, save, reset } from '../meta/save.js';
import { allModels, liveModels, SERIES, SIZES } from '../models/catalog.js';
import { thumb, cubesHash, drawnFrom } from '../game/thumbs.js';
import * as fx from '../game/fx.js';
import { PuzzleBoard } from '../game/board.js';
import { PLAY } from '../game/look.js';

// ---------- Home ----------
export function homeScreen(ctx) {
  if (PLAY) return lobbyScreen(ctx);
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

  const dailyFrom = eco.dailyMachine(); // only if a free capsule can really be opened
  const daily = eco.dailyReady() && dailyFrom && h('button.card.daily', { onClick: () => ctx.go('capsules', dailyFrom.id) },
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

// ---------- Lobby (the playable version's home) ----------
// Ben: "the main screen is uninspiring. I want the main lobby to show the shelf. unopened capsules should be
// on top. make the layout look more like the lobby of casual games these days."
// Top bar (logo, collection progress like a player level, coins, sound), a tray of capsules waiting to be
// opened, your shelf in a wooden cabinet as the centrepiece, and a bottom bar with a big round Build button.
function lobbyScreen(ctx) {
  const st = load();
  eco.ensureStarter();
  const next = eco.nextModel();
  const live = liveModels();
  const builtN = live.filter((m) => eco.hasBuilt(m.id)).length;
  const sound = iconBtn(st.muted ? icons.mute : icons.sound, 'Sound', () => {
    st.muted = !st.muted;
    fx.setMuted(st.muted);
    save();
    sound.innerHTML = st.muted ? icons.mute : icons.sound;
  });
  const leave = (fn) => () => { arranging = false; fn(); };

  const head = h('div.lobby-head',
    h('div.lobby-brand',
      h('div.logo', 'Cozy ', h('span', 'Cubes')),
      h('div.lobby-level', { title: 'Models built' },
        h('span.lv-star', { html: icons.star }),
        h('div.lv-bar', h('i', { style: { width: `${(100 * builtN) / Math.max(1, live.length)}%` } })),
        h('b', `${builtN}/${live.length}`))),
    h('div.top-right', coinPill(), sound));

  // capsules waiting to be opened, sitting in cups on a tray
  const caps = eco.unopened().map((c) => ({ c, m: live.find((m) => m.id === c.modelId) })).filter((x) => x.m);
  const daily = eco.dailyReady() && eco.dailyMachine();
  const tray = h('div.lobby-tray',
    h('div.tray-head',
      h('b', caps.length ? 'Capsules to open' : 'Capsules'),
      caps.length > 0 && h('span.tray-count', `${caps.length}`)),
    h('div.tray-row',
      caps.map(({ c, m }, k) => h('button.tray-cap', { 'aria-label': 'Open capsule', style: { '--k': k }, onClick: () => openCapsuleFlow(ctx, c.id, () => ctx.go('home')) },
        capsuleEl(eco.capsuleColor(m).c), h('i.tray-cup'))),
      h(`button.tray-get${daily ? '.free' : ''}`, { onClick: leave(() => ctx.go('capsules', daily ? daily.id : undefined)) },
        h('span.ico', { html: daily ? icons.gift : icons.plus }),
        h('span', daily ? 'Free!' : caps.length ? 'More' : 'Get one'))));

  const cabinet = h('div.lobby-cabinet', shelvesBody(ctx, { caps: false, back: () => ctx.go('home') }));

  // Ben: "i like that capsules is in the middle. but now there are two capsule buttons." The big round
  // middle button is always the capsule machines; Build (left) carries on the current model, with a ring
  // showing how far along it is.
  const placed = next ? (st.progress[next.id] || []).length + 1 : 0;
  const play = h('button.lobby-play', { onClick: leave(() => ctx.go('capsules')) },
    h('span.ico', { html: icons.capsule }),
    h('b', 'Capsules'));
  const navBtn = (icon, label, onClick, cls = '') => h(`button.lobby-nav-btn${cls}`, { onClick: leave(onClick) }, h('span.ico', { html: icon }), h('span', label));
  const buildBtn = h(`button.lobby-nav-btn.build-btn${next || caps.length ? '' : '.idle'}`, {
    style: { '--p': `${next ? Math.round((360 * placed) / next.pieces) : 0}deg` },
    title: next ? (eco.hasBuilt(next.id) ? next.name : next.secretName) : 'Open a capsule to get a model',
    // Ben: "the build button still takes me to capsules": with no model waiting it opens your next capsule,
    // else says there's nothing to build and offers Free build or a capsule.
    onClick: leave(() => {
      if (next) return ctx.openModel(next);
      if (caps.length) return openCapsuleFlow(ctx, caps[0].c.id, () => ctx.go('home'));
      choiceSheet('Nothing to build yet', 'Every model you have is built. Get a capsule for a new one, or make anything you like in Free build.', [
        { label: 'Free build', onClick: () => ctx.go('free') },
        { label: 'Get a capsule', main: true, onClick: () => ctx.go('capsules') },
      ]);
    }),
  }, h('span.ico.ring', { html: icons.play }), h('span', next && placed > 1 ? 'Continue' : !next && caps.length ? 'Open' : 'Build'));
  const options = () => choiceSheet('Options', 'Cozy Cubes test build.', [
    { label: '+1000 test coins', onClick: () => { eco.addCoins(1000); ctx.go('home'); } },
    { label: 'Reset progress', onClick: () => confirmSheet('Start over?', 'This clears all coins, models and builds on this device.', 'Start over', () => { reset(); eco.ensureStarter(); ctx.go('home'); }) },
    { label: 'Close', main: true },
  ]);
  const nav = h('nav.lobby-nav',
    buildBtn,
    navBtn(icons.shelf, 'Collection', () => ctx.go('shelf', 'collection')),
    h('div.lobby-nav-mid', play),
    navBtn(icons.build, 'Free build', () => ctx.go('free')),
    navBtn(icons.gear, 'Options', options));

  return h('div.screen.scroll-screen.lobby', h('div.wrap', head, tray, cabinet), nav);
}

// ---------- Capsules ----------
// The capsule machines live in capsule-machine.js.
export { capsulesScreen } from './capsule-machine.js';

// ---------- Shelf ----------
// Ben: "I want to be able to move models on the shelf too. lets put 5 models on one shelf each. and be able
// to scroll and make shelves/categories if the user wants."
// Two tabs: "Shelves" (capsules waiting to be opened, then your built models and starred free builds on
// planks of 5 that you can rearrange, rename, add and remove) and "Collection" (every group's checklist,
// for completing sets).
const PER_SHELF = 5;
let arranging = false; // stays on while you move between tabs

const newShelf = (name, tag = '') => ({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name, tag, items: Array(PER_SHELF).fill(null) });

// Keep the shelves in step with the save: every built model and starred free build stands somewhere exactly
// once. Newcomers go to the first free spot on a shelf of their group (a new shelf if those are full);
// anything the player has moved stays where they put it.
export function syncShelves() {
  const st = load();
  st.shelves = st.shelves || [];
  const order = new Map(SERIES.map((x, k) => [x.id, k]));
  const models = liveModels().filter((m) => st.built[m.id]).sort((a, b) => (order.get(a.series) ?? 99) - (order.get(b.series) ?? 99) || a.number - b.number);
  // Ben: "when opened and not started, i want it to appear on my shelf at the current state": models you
  // own but haven't finished (a copy from a capsule) stand there too as "w:<id>", an open capsule or the
  // build so far.
  const working = liveModels().filter((m) => (st.copies[m.id] || 0) > 0).sort((a, b) => (order.get(a.series) ?? 99) - (order.get(b.series) ?? 99) || a.number - b.number);
  const valid = new Set([...models.map((m) => m.id), ...working.map((m) => `w:${m.id}`), ...st.projects.filter((p) => p.onShelf).map((p) => `p:${p.id}`)]);
  const seen = new Set();
  const onShelf = new Set(st.shelves.flatMap((q) => q.items).filter(Boolean));
  for (const sh of st.shelves) {
    sh.items = Array.from({ length: PER_SHELF }, (_, k) => sh.items[k] ?? null)
      .map((x) => {
        // a build just finished takes the spot where it stood while you were building it
        if (x && x.startsWith('w:') && !valid.has(x) && valid.has(x.slice(2)) && !onShelf.has(x.slice(2)) && !seen.has(x.slice(2))) x = x.slice(2);
        return x && valid.has(x) && !seen.has(x) ? (seen.add(x), x) : null;
      });
  }
  const place = (id, tag, name) => {
    let sh = st.shelves.find((q) => q.tag === tag && q.items.includes(null));
    if (!sh) {
      sh = newShelf(name, tag);
      const last = st.shelves.map((q) => q.tag).lastIndexOf(tag);
      st.shelves.splice(last < 0 ? st.shelves.length : last + 1, 0, sh);
    }
    sh.items[sh.items.indexOf(null)] = id;
    seen.add(id);
  };
  for (const m of models) if (!seen.has(m.id)) place(m.id, m.series, SERIES.find((x) => x.id === m.series)?.name || 'My shelf');
  for (const m of working) if (!seen.has(`w:${m.id}`)) place(`w:${m.id}`, m.series, SERIES.find((x) => x.id === m.series)?.name || 'My shelf');
  for (const p of st.projects) if (p.onShelf && !seen.has(`p:${p.id}`)) place(`p:${p.id}`, 'builds', 'My builds');
  // the starting shelf (made while there was nothing to show) goes once real shelves exist and it's empty
  const isStarter = (q) => q.tag === 'default' || (q.tag === '' && q.name === 'My shelf');
  if (st.shelves.length > 1) st.shelves = st.shelves.filter((q) => !(isStarter(q) && q.items.every((x) => !x)));
  if (!st.shelves.length) st.shelves.push(newShelf('My shelf', 'default'));
  save();
  return st.shelves;
}

export function shelfScreen(ctx, tab = 'shelves') {
  if (tab !== 'collection') tab = 'shelves';
  const tabs = h('div.tabs',
    h(`button.tab${tab === 'shelves' ? '.on' : ''}`, { onClick: () => ctx.go('shelf', 'shelves') }, 'Shelves'),
    h(`button.tab${tab === 'collection' ? '.on' : ''}`, { onClick: () => ctx.go('shelf', 'collection') }, 'Collection'));
  const body = tab === 'collection' ? collectionBody(ctx) : shelvesBody(ctx);
  return h('div.screen.scroll-screen.shelf-screen', h('div.wrap', topBar('Shelf', () => { arranging = false; ctx.go('home'); }, coinPill()), tabs, body));
}

function collectionBody(ctx) {
  return SERIES.map((series) => {
    const s = eco.seriesStats(series.id);
    const models = allModels().filter((m) => m.series === series.id && m.status !== 'discarded'); // discarded designs never reach players
    if (!models.length) return null;
    return h(`div.shelf-series${s.done ? '.complete' : ''}`,
      h('div.section-title', h('span', series.name, h('span.count', ` ${s.built}/${s.total}`)), s.done ? h('span.badge.trophy', h('span.ico', { html: icons.star }), 'Set complete') : null),
      shelfRows(models.map((m) => modelSlot(m, () => {
        if (eco.hasBuilt(m.id)) ctx.viewModel(m);
        else if (eco.owns(m.id)) ctx.openModel(m);
        else ctx.go('capsules', series.id);
      })), PER_SHELF),
      h('div.set-reward', swatches(series.colorSet.colors, !s.done), h('span', s.done ? `${series.colorSet.name} unlocked for free build` : `Build all ${s.total} to unlock ${series.colorSet.name} + ${eco.SET_BONUS} coins`)));
  });
}

function shelvesBody(ctx, { caps: showCaps = true, back = () => ctx.go('shelf') } = {}) {
  const st = load();
  const box = h('div.shelves-box');
  let picked = null; // { s, i } while moving a model by tapping

  // capsules bought but not opened yet (Ben: "Capsules can go to the shelf and opened when ready to build.")
  const caps = eco.unopened().map((c) => ({ c, m: liveModels().find((m) => m.id === c.modelId) })).filter((x) => x.m);
  const capsRow = showCaps && caps.length > 0 && h('div.shelf-series.capsules-waiting',
    h('div.section-title', h('span', 'Capsules to open', h('span.count', ` ${caps.length}`))),
    shelfRows(caps.map(({ c, m }) => {
      const q = eco.machineOf(m.id);
      return h('button.shelf-slot.capsule-slot', { onClick: () => openCapsuleFlow(ctx, c.id, back), title: 'Open' },
        h('div.stand', capsuleEl(eco.capsuleColor(m).c)),
        h('div.tag', h('b', 'Open'), h('span', q ? q.series.name : '')));
    }), PER_SHELF));

  const itemFigure = (id) => {
    if (id.startsWith('w:')) {
      const m = liveModels().find((x) => x.id === id.slice(2));
      if (!m) return null;
      const keys = st.progress[m.id] || [];
      const name = eco.hasBuilt(m.id) ? m.name : m.secretName;
      if (!keys.length) {
        // just opened: the capsule with its lid tipped back and the secret peeking out
        const cap = capsuleEl(eco.capsuleColor(m).c, '.opened');
        cap.insertBefore(h('div.gcap-peek', mystery(true)), cap.querySelector('.gcap-top'));
        return { el: cap, name, sub: 'Not started', open: () => ctx.openModel(m), working: 0 };
      }
      // part built: exactly the cubes placed so far
      const board = new PuzzleBoard(m.cubes, keys);
      const sofar = new Map([...board.placed].map((k) => [k, m.cubes.get(k)]));
      return { el: h('img.figure', { src: thumb(sofar, id), alt: name, draggable: 'false' }), name, open: () => ctx.openModel(m), working: board.placed.size / m.pieces };
    }
    if (id.startsWith('p:')) {
      const p = st.projects.find((x) => `p:${x.id}` === id);
      return p && { el: h('img.figure', { src: thumb(new Map(Object.entries(p.cubes)), id), alt: p.name, draggable: 'false' }), name: p.name, open: () => ctx.openProject(p) };
    }
    const m = liveModels().find((x) => x.id === id);
    return m && { el: h('img.figure', { src: thumb(m.cubes, m.id), alt: m.name, draggable: 'false' }), name: m.name, open: () => ctx.viewModel(m) };
  };

  const move = (a, b) => {
    if (a.s === b.s && a.i === b.i) return;
    const A = st.shelves[a.s].items, B = st.shelves[b.s].items;
    [A[a.i], B[b.i]] = [B[b.i], A[a.i]];
    save();
    fx.landSnap();
    fx.buzz(8);
  };

  // drag a model (arrange mode): it follows your finger; let go over any spot to move or swap
  let drag = null;
  const startDrag = (e, from, figure) => {
    drag = { from, x: e.clientX, y: e.clientY, on: false, id: e.pointerId, figure, ghost: null };
  };
  const onMove = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.on && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) {
      drag.on = true;
      picked = null;
      drag.ghost = drag.figure.cloneNode(true); // a picture or an open capsule
      drag.ghost.className = `shelf-ghost ${drag.figure.className}`;
      document.body.append(drag.ghost);
      drag.figure.classList.add('dragging');
      fx.buzz(6);
    }
    if (!drag.on) return;
    drag.ghost.style.transform = `translate(${e.clientX - 36}px, ${e.clientY - 60}px)`;
    const scroller = box.closest('.scroll-screen');
    if (scroller) {
      if (e.clientY < 90) scroller.scrollTop -= 12;
      else if (e.clientY > innerHeight - 90) scroller.scrollTop += 12;
    }
    document.querySelectorAll('.shelf-slot.drop-over').forEach((x) => x.classList.remove('drop-over'));
    const over = document.elementFromPoint(e.clientX, e.clientY)?.closest('.shelf-slot[data-s]');
    if (over) over.classList.add('drop-over');
  };
  const onUp = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (!d.on) return; // a plain tap: the click handler does the rest
    d.ghost.remove();
    const over = document.elementFromPoint(e.clientX, e.clientY)?.closest('.shelf-slot[data-s]');
    if (over) move(d.from, { s: +over.dataset.s, i: +over.dataset.i });
    box.dataset.justDragged = '1';
    setTimeout(() => delete box.dataset.justDragged, 0);
    render();
  };

  function render() {
    syncShelves();
    const shelves = st.shelves;
    const tools = h('div.shelf-tools',
      arranging
        ? h('div.shelf-hint', 'Tap or drag a model to move it. Tap a shelf name to rename it.')
        : h('div.shelf-hint', `${shelves.reduce((n, q) => n + q.items.filter(Boolean).length, 0)} on display`),
      h(`button.btn-soft.small.arrange-btn${arranging ? '.on' : ''}`, { onClick: () => { arranging = !arranging; picked = null; render(); } },
        h('span.ico', { html: arranging ? icons.check : icons.move }), arranging ? 'Done' : 'Arrange'));

    const shelfEls = shelves.map((sh, si) => {
      const empty = sh.items.every((x) => !x);
      const head = h('div.shelf-head',
        arranging
          ? h('button.shelf-name.edit', { onClick: () => renameSheet(sh.name, (v) => { sh.name = v; save(); render(); }, 'Name this shelf') }, sh.name, h('span.ico', { html: icons.edit }))
          : h('div.shelf-name', sh.name),
        arranging && h('div.shelf-ctl',
          h('button.mini-btn.up', { 'aria-label': 'Move shelf up', disabled: si === 0 || null, html: icons.back, onClick: () => { shelves.splice(si - 1, 0, shelves.splice(si, 1)[0]); save(); render(); } }),
          h('button.mini-btn.down', { 'aria-label': 'Move shelf down', disabled: si === shelves.length - 1 || null, html: icons.back, onClick: () => { shelves.splice(si + 1, 0, shelves.splice(si, 1)[0]); save(); render(); } }),
          h('button.mini-btn', { 'aria-label': 'Remove shelf', title: empty ? 'Remove shelf' : 'Move the models off first', disabled: (!empty || shelves.length === 1) || null, html: icons.trash, onClick: () => { shelves.splice(si, 1); save(); render(); } })));
      const slots = sh.items.map((id, i) => {
        const f = id && itemFigure(id);
        const isPicked = picked && picked.s === si && picked.i === i;
        if (!f) {
          return h(`button.shelf-slot.spot${arranging ? '.target' : '.empty'}${picked ? '.can-drop' : ''}`, { 'data-s': si, 'data-i': i, 'aria-label': 'Empty spot',
            onClick: () => { if (arranging && picked) { move(picked, { s: si, i }); picked = null; render(); } } },
            h('div.stand', h('i.spot-mark')), h('div.tag'));
        }
        const slot = h(`button.shelf-slot${f.working !== undefined ? '.working' : '.built'}${isPicked ? '.picked' : ''}`, { 'data-s': si, 'data-i': i, 'data-id': id, title: f.name,
          onClick: () => {
            if (box.dataset.justDragged) return;
            if (!arranging) return f.open();
            if (!picked) { picked = { s: si, i }; fx.buzz(4); }
            else if (isPicked) picked = null;
            else { move(picked, { s: si, i }); picked = null; }
            render();
          } },
          h('div.stand', f.el, h('i.contact')),
          h('div.tag', h('b', f.name), f.working !== undefined && (f.working ? h('div.mini-progress', h('i', { style: { width: `${Math.round(f.working * 100)}%` } })) : h('span', f.sub))));
        if (arranging) {
          slot.addEventListener('pointerdown', (e) => { startDrag(e, { s: si, i }, f.el); slot.setPointerCapture(e.pointerId); });
          slot.addEventListener('pointermove', onMove);
          slot.addEventListener('pointerup', onUp);
          slot.addEventListener('pointercancel', onUp);
        }
        return slot;
      });
      return h('div.user-shelf', head, shelfRows(slots, PER_SHELF));
    });

    const nothing = shelves.every((q) => q.items.every((x) => !x));
    box.replaceChildren(
      capsRow || '',
      tools,
      nothing && !arranging ? h('div.card.empty-note', h('p', 'Your shelves are empty. Every model you finish stands here, and you can move them around.')) : '',
      ...shelfEls,
      arranging ? h('button.btn-soft.add-shelf', { onClick: () => renameSheet('New shelf', (v) => { shelves.push(newShelf(v)); save(); render(); }, 'Name the new shelf') }, h('span.ico', { html: icons.plus }), 'Add a shelf') : '');
    box.classList.toggle('arranging', arranging);
  }
  render();
  return box;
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
  const five = perRow >= 5;
  const rows = [];
  for (let i = 0; i < slots.length; i += perRow) {
    const row = slots.slice(i, i + perRow);
    while (row.length < perRow) row.push(h('div.shelf-slot.empty'));
    rows.push(h('div.shelf-row', h('div.plank', h('i.plank-top'), h('i.plank-front')),
      h('div.shelf-items', { style: `grid-template-columns: repeat(${perRow}, minmax(0, 1fr))` }, row)));
  }
  return h(`div.shelf${five ? '.five' : ''}`, rows);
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
