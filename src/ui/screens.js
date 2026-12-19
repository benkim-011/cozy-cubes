// The menu screens: home, capsules, shelf and the free-build list.
// Each returns a fresh element; main.js swaps them in and out.
import { h, iconBtn, toast } from './dom.js';
import { figureScale } from './shelf-size.js';
import { icons } from './icons.js';
import { coinPill, topBar, modelCard, swatches, capsuleArt, difficultyEl } from './common.js';
import { confirmSheet, renameSheet, choiceSheet, overlay } from './overlays.js';
import { capsuleEl } from './capsule3d.js';
import { openCapsuleFlow, WHEEL_CARD } from './capsule-open.js';
import * as eco from '../meta/economy.js';
import { load, save, reset } from '../meta/save.js';
import { allModels, liveModels, SERIES, SIZES } from '../models/catalog.js';
import { thumb, cubesHash, drawnFrom } from '../game/thumbs.js';
import * as fx from '../game/fx.js';
import * as coach from './coach.js';
import { PuzzleBoard } from '../game/board.js';
import { PLAY } from '../game/look.js';
import { spinButton, shopSheet, wheelSheet } from './wheel.js';
import * as island from '../game/island.js';
import * as places from '../meta/places.js';
import { getSeries } from '../models/catalog.js';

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
      h('div.home-head', h('div.logo', 'Cozy ', h('span', 'Cubes')), h('div.top-right', coinPill(), sound)),
      h('div.sub', 'Build secret models, cube by cube.'),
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

const SIZE_ICO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="10" height="10" rx="1.5"/><path d="M14 3h7v7M21 3l-8 8"/></svg>';
const MOVE_ICO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17c2-6 4-6 6 0s4 6 6 0 4-6 6 0"/></svg>';
// a full round arrow (not a left-pointing one, which reads as back)
const RESET_ICO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.8 3.8v4.4h-4.4"/></svg>';
// the first-time hint round the handle: a curved arrow around it, and up and down
const TILT_HINT = '<svg viewBox="-40 -40 80 80" width="80" height="80" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M-27 6 A28 28 0 0 0 27 6"/><path d="M21 1 L27 6 L31 -1"/><path d="M-21 1 L-27 6 L-31 -1"/><path d="M0 -24 V-34 M-5 -29 L0 -34 L5 -29"/><path d="M0 24 V34 M-5 29 L0 34 L5 29"/></svg>';
const MOVE_NAMES = { slide: 'Slide', bounce: 'Bounce', float: 'Float', fly: 'Fly', glide: 'Glide', orbit: 'Orbit', stay: 'Stay' };
const SPEED_NAMES = { 0.5: 'Slow', 1: 'Normal', 1.75: 'Fast', 2.5: 'Faster' };
const navCard = (icon, title, sub, onClick) =>
  h('button.card.nav-card', { onClick }, h('span.nav-ico', { html: icon }), h('div.nav-title', title), h('div.nav-sub', sub));

// Ben: "i want to be able to navigate/slide through all the unopened capsules. and have it lock in place like a
// magnet so that no model is cut off", then: "its magnetizing too many at a time. and there is a space between
// the capsules in between the pages. i want just one string of capsules and to lock one capsule at a time ...
// i dont need an indication of pages." One row, evenly spaced, that settles on a whole capsule. Then: "the way the
// capsule bar snaps is too quick. its a bit confusing. can you make it snap more smoothly?" So no CSS snap (it
// yanks, on iPhone most of all): the row scrolls freely, a flick glides on with its own momentum, and once it has
// been still for SETTLE_MS (finger lifted) it eases the last bit to the nearest capsule. The row is exactly as
// wide as a whole number of capsules, so at rest, the end included, none is cut off.
// Then (2026-12-19): "the lock in place feature in the capsule menu is making it hard to reach the spin button as it
// gets cutoff. just lets take out the lock in place and just have it freely slide." So no settling at all now: the
// row slides freely with its own momentum, and has room at its end so the last item (Spin) comes fully into view.
function capsulePager(items) {
  const view = h('div.tray-caps', items);
  const box = h('div.tray-pager', view);
  // a mouse wheel (up/down) slides the row; sideways trackpad swipes scroll natively
  view.addEventListener('wheel', (e) => {
    if (view.scrollWidth <= view.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    e.preventDefault();
    view.scrollLeft += e.deltaY;
  }, { passive: false });
  // dragging with a mouse (touch already swipes)
  let drag = null;
  view.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || view.scrollWidth <= view.clientWidth) return;
    drag = { x: e.clientX, left: view.scrollLeft, moved: false, id: e.pointerId };
  });
  view.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (Math.abs(dx) > 5 && !drag.moved) { drag.moved = true; view.classList.add('dragging'); view.setPointerCapture(drag.id); }
    if (drag.moved) view.scrollLeft = drag.left - dx;
  });
  const endDrag = () => {
    if (!drag) return;
    const d = drag;
    drag = null;
    if (!d.moved) return;
    view.classList.remove('dragging');
    view.dataset.dragged = '1'; // the click that ends a drag doesn't open a capsule
    setTimeout(() => delete view.dataset.dragged, 0);
  };
  view.addEventListener('pointerup', endDrag);
  view.addEventListener('pointercancel', endDrag);
  view.addEventListener('click', (e) => { if (view.dataset.dragged) { e.stopPropagation(); e.preventDefault(); } }, true);
  return box;
}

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
  const lv = eco.levelInfo();
  const leave = (fn) => () => { arranging = false; fn(); };

  const head = h('div.lobby-head',
    h('div.lobby-brand',
      h('div.logo', 'Cozy ', h('span', 'Cubes')),
      // the player level: XP from finished models (economy.js "Levels and unlocks")
      h('div.lobby-level', { title: `Level ${lv.level}: ${lv.into}/${lv.need} XP · ${builtN} of ${live.length} models built` },
        h('span.lv-star', { html: icons.star }, h('b.lv-num', `${lv.level}`)),
        h('div.lv-bar', h('i', { style: { width: `${(100 * lv.into) / lv.need}%` } })),
        h('b', `Lv ${lv.level}`))),
    // tap the coins for the (placeholder) coin shop
    h('div.top-right', h('button.pill-btn', { 'aria-label': 'Coin shop', onClick: () => shopSheet() }, coinPill()), iconBtn(icons.gear, 'Options', () => options())));

  // capsules waiting to be opened, sitting in cups on a tray
  const caps = eco.unopened().map((c) => ({ c, m: live.find((m) => m.id === c.modelId) })).filter((x) => x.m);
  const daily = eco.dailyReady() && eco.dailyMachine();
  // Ben: "i want to be able to minimize the capsule window. and when i click on a capsule, i want to move between
  // that bigger view as well." The tray folds down to a slim bar (the chevron, or a swipe up; a swipe down or a tap
  // opens it again), remembered between visits; new capsules while it's folded make the count pulse.
  const capIds = caps.map(({ c }) => c.id);
  const showCap = (id) => { const el = tray.querySelector(`.tray-cap[data-cap="${id}"]`); if (el) el.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' }); };
  const openCap = (id) => { coach.next('open'); openCapsuleFlow(ctx, id, () => ctx.go('home'), { list: capIds, onShow: showCap, wheel: true }); };
  const fresh = !!st.trayFolded && caps.length > (st.traySeen || 0); // new capsules since it was folded
  if (!st.trayFolded || caps.length < (st.traySeen || 0)) { st.traySeen = caps.length; save(); }
  const toggle = h('button.tray-toggle', { 'aria-label': 'Fold the capsule tray', html: icons.back, onClick: (e) => { e.stopPropagation(); fold(!tray.classList.contains('folded')); } });
  const tray = h(`div.lobby-tray${st.trayFolded ? '.folded' : ''}${fresh ? '.fresh' : ''}${eco.spinReady() && !eco.spinSeen() ? '.spin-ready' : ''}`,
    h('div.tray-head',
      h('span.tray-ico', { html: icons.capsule }),
      h('b', caps.length ? 'Capsules to open' : 'Capsules'),
      caps.length > 0 && h('span.tray-count', `${caps.length}`),
      h('i.tray-spin-dot', { title: 'Free spin ready' }), // (a badge on the folded pill's corner while a free spin waits)
      toggle),
    h('div.tray-body', h('div.tray-row',
      capsulePager([
        ...caps.map(({ c, m }, k) => h('button.tray-cap', { 'aria-label': 'Open capsule', 'data-cap': c.id, style: { '--k': k }, onClick: () => openCap(c.id) },
          capsuleEl(eco.capsuleColor(m).c, '', m), h('i.tray-cup'))),
        h(`button.tray-get${daily ? '.free' : ''}`, { onClick: leave(() => ctx.go('capsules', daily ? daily.id : undefined)) },
          h('span.ico', { html: daily ? icons.gift : icons.plus }),
          h('span', daily ? 'Free!' : caps.length ? 'More' : 'Get one')),
        // economy test: the free spin (when meta/economy.js has the wheel on)
        eco.wheelOn() && !coach.current() && spinButton(() => ctx.go('home')),
      ].filter(Boolean)))));
  // fold or unfold (about 200 ms); the island's framing follows the tray's edge all the way
  // Ben: "i want the tray to fully go small so not just close vertically but horizontally too": folded, it's a
  // little pill in the corner (capsule icon, the count, the wheel's dot), shrinking to it and growing back out of it.
  // How wide that pill is depends on what's in it, so it's measured.
  const pillWidth = () => {
    const cs = getComputedStyle(tray);
    const head = tray.querySelector('.tray-head');
    const count = head.querySelector('.tray-count');
    const w = 16 + 18 + (count ? count.offsetWidth * (14 / 15) + 5 : 0); // padding, the icon, the number (folded: 14 px) with its gap; the mark is a corner badge, outside
    tray.style.setProperty('--pill', `${Math.ceil(w) + 4}px`);
  };
  requestAnimationFrame(pillWidth);
  function fold(on) {
    if (on === tray.classList.contains('folded')) return;
    pillWidth();
    tray.classList.add('moving');
    tray.classList.toggle('folded', on);
    tray.classList.remove('fresh');
    st.trayFolded = on;
    st.traySeen = caps.length;
    save();
    fx.tap();
    const t0 = performance.now();
    const follow = () => { island.refit(); if (performance.now() - t0 < 300) requestAnimationFrame(follow); else tray.classList.remove('moving'); };
    requestAnimationFrame(follow);
  }
  // a swipe up on the tray folds it, a swipe down (or a tap on the folded bar) opens it
  let swipe = null;
  tray.addEventListener('pointerdown', (e) => { swipe = { x: e.clientX, y: e.clientY, id: e.pointerId }; });
  tray.addEventListener('pointermove', (e) => {
    if (!swipe || e.pointerId !== swipe.id) return;
    const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
    if (Math.abs(dy) > 24 && Math.abs(dy) > Math.abs(dx) * 1.5) {
      fold(dy < 0);
      swipe = null;
      tray.dataset.swiped = '1'; // the click that ends it doesn't open a capsule
      setTimeout(() => delete tray.dataset.swiped, 300);
    }
  });
  const swipeEnd = () => { swipe = null; };
  tray.addEventListener('pointerup', swipeEnd);
  tray.addEventListener('pointercancel', swipeEnd);
  tray.addEventListener('click', (e) => {
    if (tray.dataset.swiped) { e.stopPropagation(); e.preventDefault(); return; }
    if (tray.classList.contains('folded')) { e.stopPropagation(); fold(false); } // tapping the slim bar opens it
  }, true);

  // Ben: "this should be the main lobby view with an optional cabinet view." The island fills the screen behind
  // the top bar, the capsule tray and the bottom bar; the cabinet is a button away.
  places.syncIsland();
  syncShelves();
  const islandHost = h('div.island-host');
  const hint = h('div.island-hint', { hidden: true }, 'Drag it where you like, then let go');
  // Ben: "a way for the camera to lock in on a model on the island and follow it around ... not some menu i
  // have to open and close." Tapping a model selects it and the camera follows it; this strip at the bottom
  // shows which one, with its buttons. Tap its name for the full card; tap empty ground to let go.
  const strip = h('div.island-strip', { hidden: true });
  const showStrip = (fig) => {
    const info = fig && places.figureInfo(fig);
    strip.hidden = !info;
    if (!info) return strip.replaceChildren();
    strip.replaceChildren(
      h('button.strip-name', { onClick: () => figureSheet(ctx, fig, 'island') },
        h('b', info.name, info.copy ? ` #${info.copy}` : ''),
        h('span', info.working ? [h('i.strip-pct', h('i', { style: { width: `${info.pct}%` } })), ` ${info.pct}% built`] : [info.series, `${info.pieces} pieces`].filter(Boolean).join(' · '))),
      h('button.strip-btn.small', { 'aria-label': 'Size', onClick: () => showLook(fig, 'size') }, h('span.ico', { html: SIZE_ICO }), h('span', 'Size')),
      h('button.strip-btn.small', { 'aria-label': 'Move', onClick: () => showLook(fig, 'move') }, h('span.ico', { html: MOVE_ICO }), h('span', 'Move')),
      h('button.strip-btn.small', { 'aria-label': 'Send to cabinet', onClick: () => sendToCabinetFrom(ctx, fig) }, h('span.ico', { html: icons.shelf }), h('span', 'Cabinet')),
      info.working
        ? h('button.strip-btn.main', { 'aria-label': 'Build', onClick: leave(() => buildFigure(ctx, fig)) }, h('span.ico', { html: icons.build || icons.cube }), h('span', 'Build'))
        : h('button.strip-btn.main', { 'aria-label': 'Pick up', onClick: () => island.pickUp(fig, 'button') }, h('span.ico', { html: icons.move }), h('span', 'Pick up')),
      h('button.strip-x', { 'aria-label': 'Stop following', html: icons.close, onClick: () => island.select(null) }));
    requestAnimationFrame(() => island.refit());
  };
  // the Tilt mode: the ring and its handle stay up; the strip says how, with Done
  const tiltHint = h('div.tilt-hint', { hidden: true, html: TILT_HINT });
  let hintRaf = 0;
  const placeHint = () => {
    hintRaf = 0;
    const p = !tiltHint.hidden && island.handleOnScreen();
    if (!p) return;
    const z = tiltHint.getBoundingClientRect().width / 80 || 1; // (the page may be zoomed)
    tiltHint.style.transform = `translate(${p.x / z - 40}px, ${p.y / z - 40}px)`;
    hintRaf = requestAnimationFrame(placeHint);
  };
  // picking up an orbiter: a small hint for each step (Ben: "adjust diameter, then adjust tilt")
  const orbitStep = (step) => {
    hint.hidden = !step;
    strip.classList.toggle('carrying', !!step); // (the strip stays tucked away through both steps, so the hint shows)
    if (step) hint.textContent = step === 'size' ? 'Drag to resize the orbit' : 'Drag the dot to tilt';
    if (step === 'tilt' && !localStorage.getItem('cozycubes.tiltHint')) { tiltHint.hidden = false; if (!hintRaf) hintRaf = requestAnimationFrame(placeHint); }
    if (!step) tiltHint.hidden = true;
  };
  // Ben: "when tapping on a model that wasn't made in the island design mode, i want options to scale and change the
  // animation." Size and Move swap the strip for a row of chips, right there (no sheet): sizes ½x to 4x (ones too big
  // for the island greyed), movements and a spin, and Reset (back to its group's). Changes show at once.
  const showLook = (fig, which) => {
    const L = island.lookOf(fig);
    if (!L) return showStrip(fig);
    const set = (change) => {
      const got = island.setLook(fig, change);
      if (got && got.refused) toast('No free orbit for it: the sky is full there');
      else fx.tap();
      showLook(fig, which);
    };
    // Ben: "the reset button looks like a back button or a previous button. when i click it i want another window
    // that asks reset?" The word, a round arrow, on the right (not where back sits), and a question first.
    const resetBtn = h('button.look-reset', { 'aria-label': 'Reset', title: 'Back to its usual', disabled: !L.changed || null,
      onClick: () => confirmSheet('Restore default?', '', 'Restore', () => set({ reset: true })) }, // Ben: "the question should be restore default? keep it simple."
      h('span.ico', { html: RESET_ICO }), h('span', 'Reset'));
    const chip = (label, on, disabled, onClick, extra = '') => h(`button.look-chip${on ? '.on' : ''}${extra}`, { disabled: disabled || null, onClick }, label);
    const chips = which === 'size'
      ? island.SIZES.map((k) => chip(k === 0.5 ? '½×' : `${k}×`, L.mult === k, !L.fits.includes(k), () => set({ sc: k })))
      : [...island.PICK_MOVES, ...(L.defMove === 'stay' ? ['stay'] : [])].map((mv) => chip(MOVE_NAMES[mv], L.move === mv, false, () => set({ mv })))
        .concat(chip('Spin', L.spin, !L.spinOk, () => set({ sp: !L.spin }), '.toggle'),
          resetBtn, // (at the right end of the movements' second line)
          h('i.look-break'), // Ben: "i want to adjust speed too": the speeds on a line of their own
          island.SPEEDS.map((k) => chip(SPEED_NAMES[k], L.spd === k, false, () => set({ spd: k }), '.speed')));
    strip.replaceChildren(
      h('button.strip-back', { 'aria-label': 'Back', html: icons.back, onClick: () => showStrip(fig) }),
      h(`div.look-chips.${which}`, { 'aria-label': which === 'size' ? 'Size' : 'Move' }, chips,
      which === 'size' && resetBtn));
    requestAnimationFrame(() => island.refit()); // (the strip's height changed)
  };
  island.mount(islandHost, {
    onSelect: showStrip,
    onOrbitStep: orbitStep,
    onTiltUsed: () => { tiltHint.hidden = true; localStorage.setItem('cozycubes.tiltHint', '1'); },
    onLook: (fig, look) => places.setLook(fig, look),
    onCarry: (fig) => { hint.textContent = 'Drag it where you like, then let go'; hint.hidden = !fig; strip.classList.toggle('carrying', !!fig); },
    onMoved: (fig, x, z, a, extra) => places.setSpot(fig, x, z, a, extra),
    onSave: () => places.saveSpots(),
    onRefuse: () => fx.nope(), // a planet can't go there: it slides back
    // the island sits in the space between the tray and the bottom buttons
    freeArea: () => {
      const top = tray.getBoundingClientRect().bottom;
      const bottom = (strip.hidden ? nav : strip).getBoundingClientRect().top; // above the strip while one is selected
      return top && bottom ? { top, bottom: innerHeight - bottom } : { top: 0, bottom: 0 };
    },
  });
  island.setFigures(Object.entries(st.island).map(([fig, spot]) => {
    const m = places.modelOf(fig);
    const cubes = places.isWorking(fig) ? places.workingCubes(fig) : null;
    return m && (!cubes || cubes.size) && { fig, m, cubes, spot, seriesName: getSeries(m.series)?.name || '' };
  }).filter(Boolean));
  const onIsle = Object.keys(st.island).length;
  const inCab = st.shelves.reduce((n, q) => n + q.items.filter(Boolean).length, 0);
  const cabinetBtn = h('button.island-cab-btn', { onClick: leave(() => ctx.go('shelf')) },
    h('span.ico', { html: icons.shelf }), h('span', 'Cabinet'), inCab > 0 && h('b', `${inCab}`));
  const emptyNote = onIsle === 0 && h('div.island-empty', 'Models you finish come to live here.');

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
      coach.next('build');
      if (next) return ctx.openModel(next);
      if (caps.length) return openCap(caps[0].c.id);
      choiceSheet('Nothing to build yet', 'Every model you have is built. Get a capsule for a new one, or make anything you like in Free build.', [
        { label: 'Free build', onClick: () => ctx.go('free') },
        { label: 'Get a capsule', main: true, onClick: () => ctx.go('capsules') },
      ]);
    }),
  }, h('span.ico.ring', { html: icons.play }), h('span', next && placed > 1 ? 'Continue' : !next && caps.length ? 'Open' : 'Build'));
  // sound lives here now, to keep the top bar roomy at the bigger size
  function options() { return choiceSheet('Options', 'Cozy Cubes test build.', [
    { label: st.muted ? 'Sound: off' : 'Sound: on', onClick: () => { st.muted = !st.muted; fx.setMuted(st.muted); save(); options(); } },
    // Ben: "have the option to turn it off in settings"
    { label: st.haptics === false ? 'Haptics: off' : 'Haptics: on', onClick: () => { st.haptics = st.haptics === false; fx.setHaptics(st.haptics); save(); if (st.haptics) fx.snap(); options(); } },
    { label: '+1000 test coins', onClick: () => { eco.addCoins(1000); ctx.go('home'); } },
    { label: 'Reset progress', onClick: () => confirmSheet('Start over?', 'This clears all coins, models and builds on this device.', 'Start over', () => { reset(); eco.ensureStarter(); ctx.go('home'); }) },
    { label: 'Close', main: true },
  ]); }
  const nav = h('nav.lobby-nav',
    buildBtn,
    h('div.lobby-nav-mid', play),
    navBtn(icons.build, 'Free build', () => ctx.go('free')),
  );

  // Ben: "when the wheel of fortune is ready, there should be a notification ... just a notification to show that
  // the wheel is ready. and the notification should guide the user to the wheel." Here on the lobby only (never
  // mid-build), once per ready: a banner that slides in (tap it for the wheel), a dot on the Spin button and on
  // the folded tray, the button glowing until looked at, and the first time a pointing arrow.
  const spinNotice = () => {
    if (!tray.isConnected || !eco.spinReady() || eco.spinNoticed() || eco.spinSeen() || coach.current()) return;
    eco.markSpinNoticed();
    tray.classList.add('spin-ready');
    pillWidth();
    const banner = h('button.spin-banner', { onClick: () => { banner.remove(); wheelSheet(() => ctx.go('home')); } },
      h('span.spin-ico'), h('b', 'Free spin ready!'), h('span', 'Tap to spin'));
    document.body.append(banner);
    requestAnimationFrame(() => banner.classList.add('show'));
    setTimeout(() => { banner.classList.remove('show'); setTimeout(() => banner.remove(), 400); }, 4500);
    fx.pop();
    const btn = tray.querySelector('.spin-get');
    if (btn && !st.spinGuided && !tray.classList.contains('folded')) {
      st.spinGuided = true;
      save();
      btn.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' }); // (it may be along the row)
      setTimeout(() => {
        if (!btn.isConnected) return;
        const r = btn.getBoundingClientRect();
        const point = h('div.spin-point', { style: { left: `${r.left + r.width / 2}px`, top: `${r.bottom + 4}px` } });
        document.body.append(point);
        const gone = () => point.remove();
        btn.addEventListener('click', gone, { once: true });
        setTimeout(gone, 7000);
      }, 500);
    }
  };
  setTimeout(spinNotice, 900);
  // and if it becomes ready while you're here
  const spinWatch = setInterval(() => { if (!tray.isConnected) return clearInterval(spinWatch); if (eco.spinReady() && !eco.spinNoticed()) { spinNotice(); tray.querySelectorAll('.spin-get').forEach((b) => b.classList.add('ready', 'unseen')); } }, 2000);

  // first-time tutorial: point at the next thing to tap
  setTimeout(() => {
    const step = coach.current();
    const cap = tray.querySelector('.tray-cap');
    if (step === 'open') return cap ? coach.show(step, cap, 'Your first capsule! Tap it to open') : coach.next(step);
    if (step === 'build') return coach.show(step, buildBtn, 'Tap Build to make your model');
    if (['color', 'place', 'turn', 'finish'].includes(step)) return coach.show(step, buildBtn, 'Carry on building your model');
    if (step) coach.show(step, play, 'Spend your coins on a new capsule');
  }, 350);
  return h('div.screen.lobby.island-lobby', islandHost, h('div.lobby-top', h('div.wrap', head, tray)), h('div.island-side', iconBtn(icons.centre, 'Center', () => island.recentre(), 'island-centre'), cabinetBtn), emptyNote, hint, tiltHint, strip, nav);
}

// ---------- A figure's info card (island and cabinet) ----------
// Ben: "you can click on the model you made to see info like maybe name, when it was made, what series etc.
// you can also pick it up and place it somewhere". From the island: send it to a cabinet (pick which when
// there's more than one) or pick it up; from the cabinet: send it to the island (if there's room).
function figureSheet(ctx, fig, where) {
  document.querySelectorAll('.island-sheet').forEach((x) => x.remove()); // one card at a time
  const info = places.figureInfo(fig);
  if (!info) return;
  const o = overlay(where === 'island' ? '.clear.island-sheet' : '');
  const close = () => o.remove();
  o.addEventListener('click', (e) => { if (e.target === o) close(); });
  const rows = [
    ['Group', info.series],
    info.built && ['Built', info.built],
    ['Difficulty', difficultyEl(info.m, true)],
    ['Pieces', info.working ? `${info.cubes.size} of ${info.pieces} (${info.pct}%)` : `${info.pieces}`],
  ].filter(Boolean);
  const build = info.working && h('button.btn-main', { onClick: () => { close(); buildFigure(ctx, fig); } }, h('span.ico', { html: icons.build || icons.cube }), 'Build');
  const buttons = where === 'island' && build
    ? [h('button.btn-soft', { onClick: () => { close(); sendToCabinetFrom(ctx, fig); } }, h('span.ico', { html: icons.shelf }), 'Send to cabinet'), build]
    : where === 'island'
    ? [
        h('button.btn-soft', { onClick: () => { close(); sendToCabinetFrom(ctx, fig); } }, h('span.ico', { html: icons.shelf }), 'Send to cabinet'),
        h('button.btn-main', { onClick: () => { close(); island.pickUp(fig, 'button'); } }, h('span.ico', { html: icons.move }), 'Pick up'),
      ]
    : [
        build || h('button.btn-soft', { onClick: () => { close(); ctx.viewModel(info.m, { back: 'shelf' }); } }, h('span.ico', { html: icons.search || icons.cube }), 'Look'),
        h(build ? 'button.btn-soft' : 'button.btn-main', { onClick: () => {
          if (!places.sendToIsland(fig)) {
            close();
            return choiceSheet('The island is full', `About ${places.ISLAND_MAX} models fit on the island. Send one from the island to the cabinet first to make room.`, [{ label: 'OK', main: true }]);
          }
          fx.place();
          close();
          ctx.go('shelf');
        } }, h('span.ico', { html: icons.home }), 'Send to island'),
      ];
  o.append(h(`div.card.sheet.figure-sheet${where === 'island' ? '.on-island' : ''}`,
    h('img.figure-pic', { src: thumb(info.cubes, info.working ? fig : info.m.id), alt: info.name, draggable: 'false' }),
    h('h2', info.name, info.copy ? h('span.copy-no', ` #${info.copy}`) : null),
    h('dl.figure-facts', rows.flatMap(([k, v]) => [h('dt', k), h('dd', v)])),
    h('div.row', buttons),
    h('button.sheet-x', { 'aria-label': 'Close', html: icons.close || '&times;', onClick: close })));
}

// Carry on building a copy (a copy set aside half-built becomes the one being built first).
function buildFigure(ctx, fig) {
  const m = places.modelOf(fig);
  if (!m) return;
  const n = fig.split('~')[1];
  if (n) eco.resumeParked(m.id, n - 1);
  ctx.openModel(m);
}

// From the island to a cabinet (which one, when there's more than one).
function sendToCabinetFrom(ctx, fig) {
  const go = (cab) => { places.sendToCabinet(fig, cab.id); fx.place(); ctx.go('home'); };
  const cabs = places.cabinets();
  if (cabs.length === 1) return go(cabs[0]);
  choiceSheet('Send to which cabinet?', '', [...cabs.map((c) => ({ label: c.name, onClick: () => go(c) })), { label: 'Cancel', main: true }]);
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
// Ben: "i want to be able to add a whole drawer not just a shelf. this i should be able to look through like
// the capsule machines". Shelves belong to cabinets (st.cabinets), swiped through one at a time.
let cabAt = 0; // the cabinet on screen

const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const newShelf = (name, tag = '', cabinet = '') => ({ id: rid(), name, tag, cabinet, items: Array(PER_SHELF).fill(null) });

// Keep the shelves in step with the save: every built model and starred free build stands somewhere exactly
// once. Newcomers go to the first free spot on a shelf of their group (a new shelf if those are full);
// anything the player has moved stays where they put it.
export function syncShelves() {
  const st = load();
  if (PLAY) places.syncIsland(); // the island takes new figures first (meta/places.js)
  const isl = PLAY ? st.island || {} : {}; // the old version (index.html) has no island: everything on its shelves
  st.shelves = st.shelves || [];
  st.cabinets = st.cabinets && st.cabinets.length ? st.cabinets : [{ id: 'main', name: 'My cabinet' }];
  const cabIds = new Set(st.cabinets.map((c) => c.id));
  for (const sh of st.shelves) if (!cabIds.has(sh.cabinet)) sh.cabinet = st.cabinets[0].id;
  const order = new Map(SERIES.map((x, k) => [x.id, k]));
  const models = liveModels().filter((m) => st.built[m.id]).sort((a, b) => (order.get(a.series) ?? 99) - (order.get(b.series) ?? 99) || a.number - b.number);
  // Ben: "when opened and not started, i want it to appear on my shelf at the current state": models you
  // own but haven't finished (a copy from a capsule) stand there too as "w:<id>", an open capsule or the
  // build so far.
  const working = liveModels().filter((m) => (st.copies[m.id] || 0) > 0).sort((a, b) => (order.get(a.series) ?? 99) - (order.get(b.series) ?? 99) || a.number - b.number);
  // every finished copy is its own figure: the first is "<id>", more copies are "<id>#2", "<id>#3" …
  const copyIds = (m) => Array.from({ length: eco.finishedCopies(m.id) }, (_, k) => (k ? `${m.id}#${k + 1}` : m.id)).filter((c) => !isl[c]);
  // a copy set aside half-built (a newer copy from a capsule started fresh) is "w:<id>~<n>"
  const parkedIds = (m) => eco.parkedOf(m.id).map((_, k) => `w:${m.id}~${k + 1}`).filter((c) => !isl[c]);
  const workIds = (m) => [`w:${m.id}`, ...parkedIds(m)].filter((c) => !isl[c]); // (some may be on the island)
  const valid = new Set([...models.flatMap(copyIds), ...working.flatMap(workIds), ...st.projects.filter((p) => p.onShelf).map((p) => `p:${p.id}`)]);
  const seen = new Set();
  const onShelf = new Set(st.shelves.flatMap((q) => q.items).filter(Boolean));
  for (const sh of st.shelves) {
    sh.items = Array.from({ length: PER_SHELF }, (_, k) => sh.items[k] ?? null)
      .map((x) => {
        // a build just finished takes the spot where it stood while you were building it (its newest copy)
        if (x && x.startsWith('w:') && !valid.has(x)) {
          const m = models.find((q) => q.id === x.slice(2));
          const fresh = m && copyIds(m).find((c) => !onShelf.has(c) && !seen.has(c));
          if (fresh) x = fresh;
        }
        return x && valid.has(x) && !seen.has(x) ? (seen.add(x), x) : null;
      });
  }
  const place = (id, tag, name) => {
    // another copy of a model (finished, or a kept repeat being built) goes right next to one already
    // standing there, when that spot is free
    const baseOf = (x) => x.replace(/^w:/, '').split(/[#~]/)[0];
    const base = baseOf(id);
    if (base !== id && (id.includes('#') || id.includes('~') || eco.hasBuilt(base))) {
      for (const q of st.shelves) {
        const i = q.items.findIndex((x) => x && x !== id && baseOf(x) === base);
        const k = i < 0 ? -1 : [i + 1, i - 1].find((j) => j >= 0 && j < q.items.length && q.items[j] === null) ?? -1;
        if (k >= 0) { q.items[k] = id; seen.add(id); return; }
      }
    }
    let sh = st.shelves.find((q) => q.tag === tag && q.items.includes(null));
    if (!sh) {
      // a new shelf of a group goes in the cabinet that already has that group, else the first cabinet
      const last = st.shelves.map((q) => q.tag).lastIndexOf(tag);
      sh = newShelf(name, tag, last < 0 ? st.cabinets[0].id : st.shelves[last].cabinet);
      st.shelves.splice(last < 0 ? st.shelves.length : last + 1, 0, sh);
    }
    sh.items[sh.items.indexOf(null)] = id;
    seen.add(id);
  };
  for (const m of models) for (const c of copyIds(m)) if (!seen.has(c)) place(c, m.series, SERIES.find((x) => x.id === m.series)?.name || 'My shelf');
  for (const m of working) for (const w of workIds(m)) if (!seen.has(w)) place(w, m.series, SERIES.find((x) => x.id === m.series)?.name || 'My shelf');
  for (const p of st.projects) if (p.onShelf && !seen.has(`p:${p.id}`)) place(`p:${p.id}`, 'builds', 'My builds');
  // the starting shelf (made while there was nothing to show) goes once its cabinet has real shelves
  const isStarter = (q) => q.tag === 'default' || (q.tag === '' && q.name === 'My shelf');
  st.shelves = st.shelves.filter((q) => !(isStarter(q) && q.items.every((x) => !x) && st.shelves.some((o) => o !== q && o.cabinet === q.cabinet)));
  // every cabinet has at least one shelf
  for (const c of st.cabinets) if (!st.shelves.some((q) => q.cabinet === c.id)) st.shelves.push(newShelf('My shelf', 'default', c.id));
  save();
  return st.shelves;
}

// Ben removed the Collection tab ("i don't know if the collection tab is necessary"): the machine labels
// show what's missing, and the set reward moved there too.
export function shelfScreen(ctx) {
  return h(`div.screen.scroll-screen.shelf-screen${PLAY ? '.cabinet-screen' : ''}`, h('div.wrap', topBar(PLAY ? 'Cabinet' : 'Shelf', () => { arranging = false; ctx.go('home'); }, coinPill()), shelvesBody(ctx, { caps: !PLAY })));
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
      return h('button.shelf-slot.capsule-slot', { onClick: () => openCapsuleFlow(ctx, c.id, back, { list: caps.map((x) => x.c.id) }), title: 'Open' },
        h('div.stand', capsuleEl(eco.capsuleColor(m).c, '', m)),
        h('div.tag', h('b', 'Open'), h('span', q ? q.series.name : '')));
    }), PER_SHELF));

  const itemFigure = (id) => {
    if (id.startsWith('w:')) {
      const [mid, n] = id.slice(2).split('~'); // n: a copy set aside half-built
      const m = liveModels().find((x) => x.id === mid);
      if (!m) return null;
      const keys = n ? eco.parkedOf(mid)[n - 1] || [] : st.progress[m.id] || [];
      const build = n ? () => { eco.resumeParked(mid, n - 1); ctx.openModel(m); } : () => ctx.openModel(m);
      const open = PLAY && keys.length ? () => figureSheet(ctx, id, 'cabinet') : build;
      const name = eco.hasBuilt(m.id) ? m.name : m.secretName;
      if (!keys.length) {
        // just opened: the capsule with its lid tipped back, the model's colors piled inside
        const cap = capsuleEl(eco.capsuleColor(m).c, '.opened', m);
        return { el: cap, name, sub: 'New', open, working: 0 };
      }
      // part built: exactly the cubes placed so far
      const board = new PuzzleBoard(m.cubes, keys);
      const sofar = new Map([...board.placed].map((k) => [k, m.cubes.get(k)]));
      return { el: h('img.figure', { src: thumb(sofar, id), alt: name, draggable: 'false', style: { '--fs': figureScale(m.cubes) } }), name, open, working: board.placed.size / m.pieces };
    }
    if (id.startsWith('p:')) {
      const p = st.projects.find((x) => `p:${x.id}` === id);
      const cubes = p && new Map(Object.entries(p.cubes));
      return p && { el: h('img.figure', { src: thumb(cubes, id), alt: p.name, draggable: 'false', style: { '--fs': figureScale(cubes) } }), name: p.name, open: () => ctx.openProject(p) };
    }
    const m = liveModels().find((x) => x.id === id.split('#')[0]); // "<id>#2" = a second finished copy
    return m && { el: h('img.figure', { src: thumb(m.cubes, m.id), alt: m.name, draggable: 'false', style: { '--fs': figureScale(m.cubes) } }), name: m.name,
      open: () => (PLAY ? figureSheet(ctx, id, 'cabinet') : ctx.viewModel(m)) };
  };

  const move = (a, b) => {
    if (a.s === b.s && a.i === b.i) return;
    const A = st.shelves[a.s].items, B = st.shelves[b.s].items;
    [A[a.i], B[b.i]] = [B[b.i], A[a.i]];
    save();
    fx.place();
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
    const cabs = st.cabinets;
    cabAt = Math.max(0, Math.min(cabs.length - 1, cabAt));
    const total = shelves.reduce((n, q) => n + q.items.filter(Boolean).length, 0);
    const tools = h('div.shelf-tools',
      arranging
        ? h('div.shelf-hint', 'Tap or drag a model to move it (tap, swipe, tap to move it to another cabinet). Tap a name to rename it.')
        : h('div.shelf-hint', `${total} on display`),
      h(`button.btn-soft.small.arrange-btn${arranging ? '.on' : ''}`, { onClick: () => { arranging = !arranging; picked = null; render(); } },
        h('span.ico', { html: arranging ? icons.check : icons.move }), arranging ? 'Done' : 'Arrange'));

    const shelfEl = (sh, si) => {
      const empty = sh.items.every((x) => !x);
      const mine = shelves.map((q, k) => k).filter((k) => shelves[k].cabinet === sh.cabinet);
      const pos = mine.indexOf(si);
      const swap = (k) => { [shelves[si], shelves[k]] = [shelves[k], shelves[si]]; save(); render(); };
      // the playable version's cabinet: just the figures (shelf names only while arranging)
      const head = PLAY && !arranging ? '' : h('div.shelf-head',
        arranging
          ? h('button.shelf-name.edit', { onClick: () => renameSheet(sh.name, (v) => { sh.name = v; save(); render(); }, 'Name this shelf') }, sh.name, h('span.ico', { html: icons.edit }))
          : h('div.shelf-name', sh.name),
        arranging && h('div.shelf-ctl',
          h('button.mini-btn.up', { 'aria-label': 'Move shelf up', disabled: pos === 0 || null, html: icons.back, onClick: () => swap(mine[pos - 1]) }),
          h('button.mini-btn.down', { 'aria-label': 'Move shelf down', disabled: pos === mine.length - 1 || null, html: icons.back, onClick: () => swap(mine[pos + 1]) }),
          h('button.mini-btn', { 'aria-label': 'Remove shelf', title: empty ? 'Remove shelf' : 'Move the models off first', disabled: (!empty || mine.length === 1) || null, html: icons.trash, onClick: () => { shelves.splice(si, 1); save(); render(); } })));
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
          h('div.tag', !PLAY || arranging || f.working !== undefined ? h('b', f.name) : null, f.working !== undefined && (f.working ? h('div.mini-progress', h('i', { style: { width: `${Math.round(f.working * 100)}%` } })) : h('span', f.sub))));
        if (arranging) {
          slot.addEventListener('pointerdown', (e) => { startDrag(e, { s: si, i }, f.el); slot.setPointerCapture(e.pointerId); });
          slot.addEventListener('pointermove', onMove);
          slot.addEventListener('pointerup', onUp);
          slot.addEventListener('pointercancel', onUp);
        }
        return slot;
      });
      return h('div.user-shelf', head, shelfRows(slots, PER_SHELF));
    };

    // one page per cabinet, swiped through like the capsule machines
    const pages = cabs.map((c, ci) => {
      const mineIdx = shelves.map((q, k) => k).filter((k) => shelves[k].cabinet === c.id);
      const cabEmpty = mineIdx.every((k) => shelves[k].items.every((x) => !x));
      return h('div.cabinet-page', { 'data-c': ci },
        h('div.cabinet-sign',
          arranging
            ? h('button.cabinet-name.edit', { onClick: () => renameSheet(c.name, (v) => { c.name = v; save(); render(); }, 'Name this cabinet') }, c.name, h('span.ico', { html: icons.edit }))
            : h('div.cabinet-name', c.name),
          arranging && cabs.length > 1 && h('button.mini-btn', { 'aria-label': 'Remove cabinet', title: cabEmpty ? 'Remove cabinet' : 'Move the models out first', disabled: !cabEmpty || null, html: icons.trash,
            onClick: () => { st.shelves = shelves.filter((q) => q.cabinet !== c.id); st.cabinets = cabs.filter((x) => x !== c); cabAt = Math.max(0, ci - 1); save(); render(); } })),
        total === 0 && !arranging && ci === 0 ? h('div.card.empty-note', h('p', 'Your shelves are empty. Every model you finish stands here, and you can move them around.')) : '',
        ...mineIdx.map((k) => shelfEl(shelves[k], k)),
        arranging ? h('button.btn-soft.add-shelf', { onClick: () => renameSheet('New shelf', (v) => { shelves.push(newShelf(v, '', c.id)); save(); render(); }, 'Name the new shelf') }, h('span.ico', { html: icons.plus }), 'Add a shelf') : '');
    });
    const strip = h('div.cabinet-strip', pages);
    const dots = cabs.length > 1 ? h('div.machine-dots.cabinet-dots', cabs.map((c, k) => h(`i${k === cabAt ? '.on' : ''}`))) : '';
    const goTo = (k, smooth = true) => {
      const pg = pages[Math.max(0, Math.min(pages.length - 1, k))];
      if (pg) strip.scrollTo({ left: pg.offsetLeft, behavior: smooth ? 'smooth' : 'auto' });
    };
    // the area is as tall as the cabinet on screen (a short cabinet leaves no empty space under it)
    const fit = () => {
      const pg = pages[cabAt];
      if (pg) strip.style.height = `${pg.offsetHeight}px`;
    };
    strip.addEventListener('scroll', () => {
      const k = Math.round(strip.scrollLeft / Math.max(1, strip.clientWidth));
      if (k !== cabAt) { cabAt = k; fx.buzz(4); fit(); }
      if (dots) [...dots.children].forEach((d, n) => d.classList.toggle('on', n === k));
    }, { passive: true });
    // mouse: drag the strip to swipe (only once it really moves, so clicks still work)
    let sd = null;
    strip.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || (arranging && e.target.closest('.shelf-slot.built, .shelf-slot.working'))) return;
      sd = { x: e.clientX, left: strip.scrollLeft, moved: false, id: e.pointerId };
    });
    strip.addEventListener('pointermove', (e) => {
      if (!sd) return;
      const dx = e.clientX - sd.x;
      if (!sd.moved && Math.abs(dx) > 6) { sd.moved = true; strip.setPointerCapture(sd.id); strip.classList.add('dragging'); }
      if (sd.moved) strip.scrollLeft = sd.left - dx;
    });
    const endSd = () => {
      if (!sd) return;
      const moved = sd.moved;
      sd = null;
      strip.classList.remove('dragging');
      if (moved) {
        box.dataset.justDragged = '1';
        setTimeout(() => delete box.dataset.justDragged, 0);
        goTo(Math.round(strip.scrollLeft / Math.max(1, strip.clientWidth)));
      }
    };
    strip.addEventListener('pointerup', endSd);
    strip.addEventListener('pointercancel', endSd);
    const arrows = cabs.length > 1 ? [
      h('button.machine-arrow.prev.cabinet-arrow', { 'aria-label': 'Previous cabinet', html: icons.back, onClick: () => goTo(cabAt - 1) }),
      h('button.machine-arrow.next.cabinet-arrow', { 'aria-label': 'Next cabinet', html: icons.back, onClick: () => goTo(cabAt + 1) }),
    ] : [];

    box.replaceChildren(
      capsRow || '',
      tools,
      dots,
      h('div.cabinet-area', strip, ...arrows),
      arranging ? h('button.btn-soft.add-shelf.add-cabinet', { onClick: () => renameSheet('New cabinet', (v) => {
        const c = { id: rid(), name: v };
        st.cabinets.push(c);
        st.shelves.push(newShelf('My shelf', 'default', c.id));
        cabAt = st.cabinets.length - 1;
        save();
        render();
      }, 'Name the new cabinet') }, h('span.ico', { html: icons.plus }), 'Add a cabinet') : '');
    box.classList.toggle('arranging', arranging);
    requestAnimationFrame(() => { goTo(cabAt, false); fit(); });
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
function projectSlot(p, onClick) {
  const cubes = new Map(Object.entries(p.cubes));
  return shelfSlot('built', h('img.figure', { src: thumb(cubes, `p:${p.id}`), alt: p.name }), p.name, `${cubes.size} cubes`, onClick, `p:${p.id}`);
}

// Check (Ben: "the 'card' is showing different cubes"): every shelf item on screen must have been
// drawn from exactly the cubes and colors of its model (catalog data) or saved build (latest save).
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
// The models you've finished, to start a free build from (each once, however many copies stand on the shelf).
function pickModelSheet(models, onPick) {
  const o = overlay();
  o.append(h('div.card.sheet.pick-model-sheet',
    h('h2', 'Start from a model'),
    h('p', 'Your model is copied into a new build, so you can add to it, recolor it or erase parts. The one on your shelf stays as it is.'),
    h('div.pick-model-grid', models.map((m) => h('button.pick-model', { onClick: () => { o.remove(); onPick(m); } },
      h('img', { src: thumb(m.cubes, m.id), alt: m.name, draggable: 'false' }),
      h('span', m.name)))),
    h('div.row', h('button.btn-soft', { onClick: () => o.remove() }, 'Cancel'))));
}

export function freeScreen(ctx) {
  const st = load();
  const finished = liveModels().filter((m) => eco.hasBuilt(m.id));
  const sets = eco.colorSets();
  const list = [...st.projects].sort((a, b) => b.updated - a.updated);
  return h('div.screen.scroll-screen',
    h('div.wrap',
      topBar('Free build', () => ctx.go('home')),
      h('button.btn-main', { onClick: () => ctx.newProject() }, h('span.ico', { html: icons.plus }), 'New build'),
      // start from a model you've finished, to add to it (only models on your shelf)
      finished.length > 0 && h('button.btn-soft.from-model-btn', { onClick: () => pickModelSheet(finished, (m) => ctx.newProject(m)) }, h('span.ico', { html: icons.cube }), 'Start from a model'),
      h('div.section-title', 'Your color sets'),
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
