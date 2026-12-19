// Capsule machines (Ben: "i want to perfect the capsule machine design and animation. so that it is
// satisfying. swiping left and right will allow the user to swipe between the capsule bins and choose which
// one. the label of the capsule will display a shadow of the missing models with a question mark beneath and
// will show the model when completed with the name.")
//
// One machine per category, side by side in a strip you swipe through (native scroll-snap, so it
// feels like the phone's own swiping; mouse drag and arrow buttons on a computer). Each machine has a glass
// dome of capsules (fewer as the bin empties), a coin slot, a crank and a chute. Paying runs: coin drops in,
// crank turns, the capsules tumble, one capsule rolls out of the chute and bounces; tap it to open.
// Below each machine, its label: every model the bin holds, as a shadow with "?" until built, then in color
// with its name.
import { h, toast } from './dom.js';
import { icons } from './icons.js';
import { coinPill, topBar, coinTag, swatches } from './common.js';
import { capsuleEl, ballSrc, CAPSULE_PALETTE } from './capsule3d.js';
import { openCapsuleFlow } from './capsule-open.js';
import { openBrushFlow } from './brush-open.js';
import { BRUSHES } from '../models/brushes.js';
import * as eco from '../meta/economy.js';
import { SERIES } from '../models/catalog.js';
import { thumb } from '../game/thumbs.js';
import * as fx from '../game/fx.js';
import * as coach from './coach.js';

// Machine body colors, one per category in order.
const BODY_COLORS = [['#ff6f91', '#e84d73'], ['#4aa3ff', '#2f86e0'], ['#ffb020', '#ec9600'], ['#40b86a', '#2c9a52'], ['#9b7bff', '#7c59ee'], ['#ff8a4c', '#ec6c2a']];

// The brush machine sits after the model machines: its "models" are the shapes (brushes.js).
const BRUSH_BODY = ['#24c1bd', '#139e9b'];
const brushBin = () => ({ id: eco.BRUSH_MACHINE, kind: 'brush', series: { id: eco.BRUSH_MACHINE, name: 'Brushes' }, pool: BRUSHES.map((b) => b.model), price: eco.BRUSH_PRICE });
// open machines first, then locked ones in the order they unlock (Levels and unlocks)
const allBins = () => [...eco.machines().sort((a, b) => (eco.machineLocked(a.id) ? eco.unlockAt(a.id) : 0) - (eco.machineLocked(b.id) ? eco.unlockAt(b.id) : 0)), brushBin()];
// capsule colors: a model machine's own, brushes take turns around the palette
const binColors = (b) => (b.kind === 'brush' ? new Map(b.pool.map((m, i) => [m.id, CAPSULE_PALETTE[(i * 3) % CAPSULE_PALETTE.length]])) : eco.machineColors(b.id));
// built (a model) or owned (a brush)
const got = (m) => (m.brush ? eco.ownsBrush(m.brush) : eco.hasBuilt(m.id));

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// A steady pseudo-random number so the dome looks the same every visit.
const rnd = (i, seed) => {
  const s = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453;
  return s - Math.floor(s);
};

// focus: a series id, or a machine id ("series:n") to come back to the exact machine.
// One coin flying from the coin counter into the coin slot. onLeave runs as it leaves the counter; the promise
// resolves when it drops into the slot (where its clink sounds). Ben: "i want it to flow and slow down in the
// middle and speed up again going into the slot ... so two coins come out slow down for a brief moment and then
// get sucked in." Three beats: it pops out (quick ease-out, fanning out from the others, growing a little),
// hangs there a moment (a tiny bob), then gets sucked into the slot (hard ease-in, shrinking as it goes in).
// Coin k of n starts COIN.stagger after the one before, so they go in one after another.
const COIN = { pop: 230, hang: 200, suck: 260, stagger: 70, fan: 46 };
function flyCoin(fromEl, toEl, k, n, onLeave) {
  return new Promise((resolve) => {
    setTimeout(() => {
      const a = fromEl.querySelector('.coin-ico')?.getBoundingClientRect() || fromEl.getBoundingClientRect();
      const b = toEl.getBoundingClientRect();
      const sx = a.left + a.width / 2, sy = a.top + a.height / 2;
      const ex = b.left + b.width / 2, ey = b.top + b.height / 2 - 6;
      // where it hangs: a third of the way toward the slot, fanned out side by side
      const dx = ex - sx, dy = ey - sy, len = Math.hypot(dx, dy) || 1;
      const side = (k - (n - 1) / 2) * COIN.fan;
      const hx = sx + dx * 0.32 + (-dy / len) * side, hy = sy + dy * 0.32 + (dx / len) * side;
      const coin = h('div.fly-coin', { html: icons.coin });
      document.body.append(coin);
      onLeave && onLeave();
      const T = COIN.pop + COIN.hang + COIN.suck, at = (x, y, sc, spin) => `translate(${x - 17}px, ${y - 17}px) scale(${sc}) rotateY(${spin}deg)`;
      const frames = [
        { offset: 0, transform: at(sx, sy, 0.6, 0), easing: 'cubic-bezier(0.15, 0.85, 0.35, 1)' }, // pop out
        { offset: COIN.pop / T, transform: at(hx, hy, 1.3, 300), easing: 'ease-in-out' }, // hang, bobbing
        { offset: (COIN.pop + COIN.hang / 2) / T, transform: at(hx, hy - 4, 1.32, 340), easing: 'ease-in-out' },
        { offset: (COIN.pop + COIN.hang) / T, transform: at(hx, hy, 1.3, 360), easing: 'cubic-bezier(0.7, 0, 0.9, 0.3)' }, // sucked in
        { offset: 1, transform: at(ex, ey, 0.55, 900), opacity: 0.7 },
      ];
      const anim = coin.animate(frames, { duration: T, fill: 'forwards' });
      anim.onfinish = () => { coin.remove(); resolve(); };
    }, k * COIN.stagger);
  });
}

// Ben: "i plan to have many capsule machines. so i want to see many machines like a wall that i scroll down
// through. when i click on the machine i want, then it shows [the machine]. ... in the machine wall view, all
// i want to see is the category, price, and progress." No focus = the wall; a machine id = that machine.
// One machine look for the wall and the machine view (Ben: "I like the look of this machine more than the one
// in the wall. make the top of this machine more rectangular so it fits nicely in the wall and make the look
// the same in this menu as well."): name sign, a glass case of capsules, a colored body with the coin slot,
// the handle and the chute.
function buildMachine(b, onHandle) {
  const si = SERIES.indexOf(b.series);
  const [bodyA, bodyB] = b.kind === 'brush' ? BRUSH_BODY : BODY_COLORS[si % BODY_COLORS.length];
  const colors = binColors(b);
  const dome = h('div.m-dome');
  const count = Math.min(20, 8 + b.pool.length * 4);
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / 5), col = i % 5;
    const x = 13 + col * 18.5 + (row % 2 ? 6 : 0) + (rnd(i, 3) - 0.5) * 4;
    const y = 84 - row * 16 + (rnd(i, 5) - 0.5) * 5;
    const m = b.pool[Math.floor(rnd(i, si * 7 + 3) * b.pool.length)];
    dome.append(h('img.m-ball', { src: ballSrc(colors.get(m.id).c, m), 'data-model': m.id, alt: '', draggable: 'false',
      style: { left: `${x}%`, top: `${y}%`, transform: `rotate(${Math.round(rnd(i, 9) * 360)}deg)`, '--d': `${Math.round(rnd(i, 11) * 120)}ms` } }));
  }
  // Ben: "put the label on the clear window here like how capsule machines normally have it? and it can fill
  // up one by one as you complete it": the lineup card on the glass, a shadow for each model until it's built.
  // Up to two rows (10 models).
  const shown = b.pool.slice(0, 10);
  const card = h('div.m-card', { style: { '--cols': shown.length <= 4 ? shown.length : Math.ceil(shown.length / 2) } },
    shown.map((m) => {
      const built = got(m);
      return h(`div.m-card-item${built ? '.built' : ''}`,
        h('img', { src: thumb(m.cubes, m.id), alt: built ? m.name : 'Secret', class: built ? '' : 'shadow', draggable: 'false' }),
        h('span', built ? m.name : '?'));
    }));
  const crank = onHandle ? h('button.m-crank', { 'aria-label': 'Turn the handle', onClick: onHandle }, h('i')) : h('div.m-crank', h('i'));
  const tray = h('div.m-tray');
  const machine = h('div.machine', { style: { '--body-a': bodyA, '--body-b': bodyB } },
    h('div.m-sign', h('b', b.series.name)),
    h('div.m-dome-wrap', dome, card, h('div.m-shine')),
    h('div.m-body', h('div.m-slot', h('i')), crank, h('div.m-chute', tray)),
    h('div.m-feet'));
  return { machine, dome, crank, tray };
}

function wallScreen(ctx) {
  const bins = allBins();
  const daily = eco.dailyReady() ? eco.dailyMachine() : null;
  const tiles = bins.map((b) => {
    const free = daily && daily.id === b.id;
    const { machine } = buildMachine(b);
    // levels and unlocks: a locked machine shows what it needs (Starter machines are open)
    const locked = b.kind !== 'brush' && eco.machineLocked(b.id);
    const need = locked && eco.unlockAt(b.id);
    return h(`button.wall-machine${locked ? '.locked' : ''}`, {
      style: { '--body-a': machine.style.getPropertyValue('--body-a') },
      onClick: () => (locked ? toast(`Complete ${need} models to unlock (${eco.modelsCompleted()} done)`) : ctx.go('capsules', b.id)),
      'aria-label': locked ? `${b.series.name} machine, locked` : `${b.series.name} machine`,
    },
      h('div.wm-scale', machine),
      locked && h('div.wm-lock', h('span.ico', { html: icons.lock }), h('b', `Complete ${need} models to unlock`), h('span', `${eco.modelsCompleted()} of ${need}`)),
      h('div.wm-prog', locked ? h('span.wm-locked', h('span.ico', { html: icons.lock }), 'Locked') : free ? h('span.wm-free', h('span.ico', { html: icons.gift }), 'Free') : coinTag(b.price)));
  });
  // the machines fill their column at any screen width (the machine is drawn 240px wide)
  const wall = h('div.machine-wall', tiles);
  const fit = () => tiles[0] && wall.style.setProperty('--z', Math.min(1.15, tiles[0].clientWidth / 240).toFixed(3));
  new ResizeObserver(fit).observe(wall);
  coach.next('capsules');
  const pick = bins.findIndex((b) => b.id === (daily || eco.machineOf(eco.STARTER_MODEL))?.id);
  setTimeout(() => coach.show('machine', tiles[Math.max(0, pick)], 'Pick a machine to look inside'), 350);
  return h('div.screen.scroll-screen.wall-screen',
    h('div.wrap',
      topBar('Capsules', () => ctx.go('home'), coinPill()),
      tiles.length ? wall : h('div.card.empty-note', h('p', 'New capsules are coming soon.'))));
}

export function capsulesScreen(ctx, focus) {
  if (!focus) return wallScreen(ctx);
  const bins = allBins();
  const daily = eco.dailyReady() ? eco.dailyMachine() : null;
  const strip = h('div.machine-strip');
  const dots = h('div.machine-dots', bins.map(() => h('i')));
  let busy = false;

  const slides = bins.map((b, i) => machineSlide(b, i));
  strip.append(...slides);

  function machineSlide(b, index) {
    const { series, pool, price, id } = b;
    const free = daily && daily.id === id;
    const brushes = b.kind === 'brush';
    const colors = binColors(b);
    const afford = () => eco.coins() >= price;
    const back = () => ctx.go('capsules', id);

    // the handle: turn it once your coins are in (Ben: "have the turn thing glow for the user to click. the user
    // can click it before putting the coins in, but it just turns and does nothing")
    const { machine, dome, crank, tray } = buildMachine(b, () => turn());

    // the label: every model this machine holds, with its capsule color
    const builtN = pool.filter(got).length;
    const label = brushes
      ? h('div.m-label',
        h('div.m-label-title', builtN === pool.length ? 'Every brush collected!' : `${builtN} of ${pool.length} brushes`),
        h('div.m-set', h('span', `A brush places a whole shape in one tap, while building or in Free build. A repeat gives ${eco.BRUSH_REFUND} coins back.`)))
      : h('div.m-label',
      h('div.m-label-title', builtN === pool.length ? 'Every model built!' : `${builtN} of ${pool.length} built`),
      // the set reward (moved here from the old Collection tab)
      h(`div.m-set${eco.seriesStats(series.id).done ? '.done' : ''}`,
        swatches(series.colorSet.colors, !eco.seriesStats(series.id).done),
        h('span', eco.seriesStats(series.id).done ? `${series.colorSet.name} unlocked!` : `Build all ${pool.length}: ${series.colorSet.name} + ${eco.SET_BONUS} coins`)));

    // Ben: "click on the orange button to insert coins. and have the turn thing glow for the user to click."
    // 1. the orange button puts the coins in, 2. the glowing handle gives the capsule. Coins are only really
    // spent when the handle turns, so leaving after putting them in costs nothing.
    const short = price - eco.coins();
    const locked = !brushes && eco.machineLocked(id);
    const buy = locked
      ? h('button.btn-main.m-buy.m-locked', { disabled: true }, h('span.ico', { html: icons.lock }), `Complete ${eco.unlockAt(id)} models`)
      : free
      ? h('button.btn-main.m-buy', { onClick: () => insert(true) }, h('span.ico', { html: icons.gift }), 'Free today')
      : h('button.btn-main.m-buy', { disabled: short > 0 || null, onClick: () => insert(false) }, coinTag(price));
    let paidIn = null; // null = no coins in yet; true/false = in (free or paid)
    let turning = false;

    async function insert(isFree) {
      if (busy || paidIn !== null) return;
      if (!isFree && !afford()) return;
      coach.next('coins');
      busy = true;
      strip.classList.add('locked');
      buy.disabled = true;
      // the coins fly from your coins (top right) into the coin slot, one by one; the free one is a gift coin
      const pill = screen.querySelector('.top-right .pill');
      const num = pill && pill.querySelector('.num');
      const slot = machine.querySelector('.m-slot');
      if (!isFree && pill) {
        const have = eco.coins();
        await Promise.all(Array.from({ length: price }, (_, k) => flyCoin(pill, slot, k, price, () => {
          num.textContent = (have - k - 1).toLocaleString();
          pill.classList.remove('bump');
          void pill.offsetWidth;
          pill.classList.add('bump');
        }).then(() => {
          slot.classList.remove('hit');
          void slot.offsetWidth;
          slot.classList.add('hit');
          fx.coin();
          fx.buzz(8);
        })));
      } else {
        const coin = h('div.m-coin', { html: icons.coin });
        machine.append(coin);
        fx.coin();
        fx.buzz(8);
        await wait(420);
        coin.remove();
      }
      paidIn = isFree;
      busy = false;
      crank.classList.add('ready'); // glows: turn me. Ben: the price button just stays greyed out; you turn the handle
      coach.show('handle', crank, 'Now turn the handle!');
    }

    async function turn() {
      if (turning || busy) return;
      turning = true;
      crank.classList.remove('ready');
      crank.classList.add('turn');
      fx.turn();
      if (paidIn === null) {
        // no coins in: it just turns
        await wait(750);
        crank.classList.remove('turn');
        turning = false;
        return;
      }
      coach.next('handle');
      const out = brushes ? eco.buyBrush() : eco.buyCapsule(id, paidIn);
      if (!out) { crank.classList.remove('turn'); turning = false; return back(); }
      const modelId = brushes ? out.brush.model.id : out.modelId;
      busy = true;
      screen.querySelector('.top-right').replaceChildren(coinPill());
      buy.disabled = true;
      dome.classList.add('tumble');
      await wait(750);
      crank.classList.remove('turn');
      dome.classList.remove('tumble');
      const color = colors.get(modelId).c;
      // one capsule of the right color leaves the dome
      const ball = [...dome.querySelectorAll('.m-ball')].reverse().find((x) => x.dataset.model === modelId);
      if (ball) ball.classList.add('gone');
      // it rolls out of the chute and bounces in the tray
      const cap = h('button.m-out', { 'aria-label': 'Open the capsule' }, capsuleEl(color, '', pool.find((x) => x.id === modelId)));
      tray.append(cap);
      await wait(380);
      fx.drop();
      fx.buzz(14);
      await wait(260);
      cap.classList.add('ready'); // glows until you tap it
      // tap it to look at it up close, then choose (it's already saved on your shelf if you leave)
      let done = false;
      cap.addEventListener('click', () => {
        if (done) return;
        done = true;
        coach.next('openNew');
        cap.classList.add('lift');
        setTimeout(() => (brushes ? openBrushFlow(out, color, back) : openCapsuleFlow(ctx, out.id, back)), 200);
      });
      buy.replaceWith(h('div.m-hint', 'Tap your capsule!'));
      coach.show('openNew', cap, 'Tap your capsule to look at it');
    }

    return h('div.machine-slide', { 'data-series': series.id, 'data-index': index }, machine, buy, label);
  }

  // ---- swiping: native scroll-snap on phones, drag and arrows on a computer ----
  // the slide whose centre is nearest the middle of the strip
  const active = () => {
    const mid = strip.scrollLeft + strip.clientWidth / 2;
    let best = 0, bestD = Infinity;
    slides.forEach((s, k) => {
      const d = Math.abs(s.offsetLeft + s.offsetWidth / 2 - mid);
      if (d < bestD) { bestD = d; best = k; }
    });
    return best;
  };
  const goTo = (i) => {
    const s = slides[Math.max(0, Math.min(slides.length - 1, i))];
    if (s) strip.scrollTo({ left: s.offsetLeft - (strip.clientWidth - s.offsetWidth) / 2, behavior: 'smooth' });
  };
  const markDots = () => {
    const i = active();
    [...dots.children].forEach((d, k) => d.classList.toggle('on', k === i));
  };
  let lastDot = -1;
  strip.addEventListener('scroll', () => {
    const i = active();
    if (i !== lastDot) {
      lastDot = i;
      markDots();
      if (i >= 0) fx.buzz(4);
    }
  }, { passive: true });
  let drag = null;
  strip.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || busy) return;
    // Don't grab the mouse yet: a plain click must still reach the buttons (Ben: "right now it doesnt do
    // anything"). Only a real drag takes over.
    drag = { x: e.clientX, left: strip.scrollLeft, moved: false, id: e.pointerId };
  });
  strip.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) > 6) {
      drag.moved = true;
      strip.setPointerCapture(drag.id);
      strip.classList.add('dragging');
    }
    if (drag.moved) strip.scrollLeft = drag.left - dx;
  });
  const endDrag = () => {
    if (!drag) return;
    strip.classList.remove('dragging');
    const moved = drag.moved;
    drag = null;
    if (moved) {
      strip.classList.add('was-dragged');
      setTimeout(() => strip.classList.remove('was-dragged'), 0);
      goTo(active());
    }
  };
  strip.addEventListener('pointerup', endDrag);
  strip.addEventListener('pointercancel', endDrag);
  // a drag that moved should not also press a button
  strip.addEventListener('click', (e) => { if (strip.classList.contains('was-dragged')) e.stopPropagation(); }, true);

  const prev = h('button.machine-arrow.prev', { 'aria-label': 'Previous bin', onClick: () => goTo(active() - 1), html: icons.back });
  const next = h('button.machine-arrow.next', { 'aria-label': 'Next bin', onClick: () => goTo(active() + 1), html: icons.back });

  const screen = h('div.screen.capsules-screen',
    h('div.wrap.machines-top', topBar('Capsules', () => ctx.go('capsules'), coinPill())), // back to the machine wall
    bins.length
      ? h('div.machine-area', strip, prev, next)
      : h('div.wrap', h('div.card.empty-note', h('p', 'New capsules are coming soon.'))),
    bins.length > 1 && dots,
    h('div.fine.machines-fine', 'Swipe to look through the machines. Capsules only cost coins you earn by building.'));

  // start on the asked-for category, else the free one, else the first you can afford
  requestAnimationFrame(() => {
    let start = bins.findIndex((b) => b.id === focus);
    if (start < 0 && daily) start = bins.findIndex((b) => b.id === daily.id);
    if (start < 0) start = bins.findIndex((b) => eco.machineNew(b.id).length && eco.canAfford(b.id));
    const s = slides[Math.max(0, start)];
    if (s) strip.scrollLeft = s.offsetLeft - (strip.clientWidth - s.offsetWidth) / 2;
    markDots();
    coach.next('machine');
    setTimeout(() => s && coach.show('coins', s.querySelector('.m-buy'), 'Tap to put your coins in'), 400);
  });
  return screen;
}
