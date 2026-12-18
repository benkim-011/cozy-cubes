// Capsule machines (Ben: "i want to perfect the capsule machine design and animation. so that it is
// satisfying. swiping left and right will allow the user to swipe between the capsule bins and choose which
// one. the label of the capsule will display a shadow of the missing models with a question mark beneath and
// will show the model when completed with the name.")
//
// One machine per bin (category + size), side by side in a strip you swipe through (native scroll-snap, so it
// feels like the phone's own swiping; mouse drag and arrow buttons on a computer). Each machine has a glass
// dome of capsules (fewer as the bin empties), a coin slot, a crank and a chute. Paying runs: coin drops in,
// crank turns, the capsules tumble, one capsule rolls out of the chute and bounces; tap it to open.
// Below each machine, its label: every model the bin holds, as a shadow with "?" until built, then in colour
// with its name.
import { h } from './dom.js';
import { icons } from './icons.js';
import { coinPill, topBar, coinTag } from './common.js';
import { openCapsuleOverlay } from './overlays.js';
import * as eco from '../meta/economy.js';
import { SERIES } from '../models/catalog.js';
import { thumb } from '../game/thumbs.js';
import * as fx from '../game/fx.js';

const CAPSULE_COLORS = { S: ['#7cc6ff', '#4aa3ff'], M: ['#ffb36b', '#ff8a5c'], L: ['#ff8fb8', '#ff5c8a'] };
const BALL_COLORS = [['#ff7a8a', '#ffd0d6'], ['#4aa3ff', '#cfe6ff'], ['#ffc23d', '#fff0c2'], ['#5cc85a', '#d4f3d3'], ['#b79cff', '#e9e0ff'], ['#ff9a3c', '#ffe1c4']];
// Machine body colours, one per category in order.
const BODY_COLORS = [['#ff6f91', '#e84d73'], ['#4aa3ff', '#2f86e0'], ['#ffb020', '#ec9600'], ['#40b86a', '#2c9a52'], ['#9b7bff', '#7c59ee'], ['#ff8a4c', '#ec6c2a']];
const SIZE_NAME = { S: 'Small', M: 'Medium', L: 'Large' };

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// A steady pseudo-random number so the dome looks the same every visit.
const rnd = (i, seed) => {
  const s = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453;
  return s - Math.floor(s);
};

// Every bin that has at least one approved design, in category order.
function allBins() {
  const out = [];
  SERIES.forEach((series, si) => {
    for (const size of Object.keys(eco.CAPSULES)) {
      const pool = eco.capsulePool(series.id, size);
      if (pool.length) out.push({ series, size, si, pool });
    }
  });
  return out;
}

export function capsulesScreen(ctx, focusSeries) {
  const bins = allBins();
  const daily = eco.dailyReady() ? eco.dailyBin() : null;
  const strip = h('div.machine-strip');
  const dots = h('div.machine-dots', bins.map(() => h('i')));
  let busy = false;

  const slides = bins.map((b, i) => machineSlide(b, i));
  strip.append(...slides);

  function machineSlide(b, index) {
    const { series, size, si, pool } = b;
    const left = eco.binLeft(series.id, size);
    const price = eco.binPrice(series.id, size);
    const free = daily && daily.seriesId === series.id && daily.size === size;
    const [bodyA, bodyB] = BODY_COLORS[si % BODY_COLORS.length];

    // glass dome: capsules piled from the bottom, fewer as the bin empties
    const dome = h('div.m-dome');
    const count = left.length ? Math.min(22, 6 + left.length * 4) : 0;
    for (let i = 0; i < count; i++) {
      const [c1, c2] = BALL_COLORS[Math.floor(rnd(i, si * 7 + size.charCodeAt(0)) * BALL_COLORS.length)];
      const row = Math.floor(i / 5), col = i % 5;
      const x = 14 + col * 16 + (row % 2 ? 8 : 0) + (rnd(i, 3) - 0.5) * 6;
      const y = 84 - row * 14 + (rnd(i, 5) - 0.5) * 5;
      dome.append(h('i.m-ball', { style: { left: `${x}%`, top: `${y}%`, background: `linear-gradient(180deg, ${c1} 0 50%, ${c2} 50% 100%)`, transform: `rotate(${Math.round(rnd(i, 9) * 360)}deg)`, '--d': `${Math.round(rnd(i, 11) * 120)}ms` } }));
    }
    if (!left.length) dome.append(h('div.m-soldout', 'All collected'));

    const crank = h('div.m-crank', h('i'));
    const tray = h('div.m-tray');
    const machine = h('div.machine', { style: { '--body-a': bodyA, '--body-b': bodyB } },
      h('div.m-sign', h('span', series.name), h('b', `${SIZE_NAME[size]}`)),
      h('div.m-dome-wrap', dome, h('div.m-shine')),
      h('div.m-body',
        h('div.m-slot', h('i')),
        crank,
        h('div.m-chute', tray)),
      h('div.m-feet'));

    // the label: every model this bin holds
    const label = h('div.m-label',
      h('div.m-label-title', `${left.length ? `${left.length} of ${pool.length} still inside` : 'Every model collected'}`),
      h('div.m-label-grid', [...pool].sort((a, c) => a.number - c.number).map((m) => {
        const built = eco.hasBuilt(m.id);
        return h(`div.m-label-item${built ? '.built' : ''}`,
          h('img', { src: thumb(m.cubes, m.id), alt: built ? m.name : 'Secret model', class: built ? '' : 'shadow' }),
          h('span', built ? m.name : eco.owns(m.id) ? '? (yours)' : '?'));
      })));

    const short = price - eco.coins();
    const buy = !left.length
      ? h('div.m-buy-done', h('span.ico', { html: icons.check }), 'Done')
      : free
      ? h('button.btn-main.m-buy', { onClick: () => pay(true) }, h('span.ico', { html: icons.gift }), 'Free today')
      : h('button.btn-main.m-buy', { disabled: short > 0 || null, onClick: () => pay(false) }, coinTag(price));
    const need = left.length && !free && short > 0 ? h('div.m-need', `${short} more coins needed`) : null;

    async function pay(isFree) {
      if (busy) return;
      const res = eco.openCapsule(series.id, size, isFree);
      if (!res) return;
      busy = true;
      strip.classList.add('locked');
      screen.querySelector('.top-right').replaceChildren(coinPill());
      if (buy.tagName === 'BUTTON') buy.disabled = true;
      // 1. a coin drops into the slot
      const coin = h('div.m-coin', { html: icons.coin });
      machine.append(coin);
      fx.landSnap();
      fx.buzz(8);
      await wait(420);
      coin.remove();
      // 2. the crank turns and the capsules tumble
      crank.classList.add('turn');
      dome.classList.add('tumble');
      fx.landSnap();
      await wait(750);
      crank.classList.remove('turn');
      dome.classList.remove('tumble');
      // one capsule leaves the dome
      const balls = dome.querySelectorAll('.m-ball');
      if (balls.length) balls[balls.length - 1].classList.add('gone');
      // 3. it rolls out of the chute and bounces in the tray
      const [a, c] = CAPSULE_COLORS[size];
      const cap = h('button.m-out', { 'aria-label': 'Open the capsule', style: { background: `linear-gradient(180deg, ${a} 0 50%, #ffffff 50% 100%)`, '--rim': c } }, h('i'));
      tray.append(cap);
      await wait(380);
      fx.landSnap();
      fx.buzz(14);
      await wait(260);
      const hint = h('div.m-tap', 'Tap to open');
      machine.append(hint);
      // 4. tap the capsule to open it
      const open = () => {
        cap.classList.add('lift');
        hint.remove();
        setTimeout(() => openCapsuleOverlay(size, res, {
          build: () => ctx.openModel(res.model),
          close: () => ctx.go('capsules', series.id),
        }), 220);
      };
      cap.addEventListener('click', open, { once: true });
    }

    return h('div.machine-slide', { 'data-series': series.id, 'data-index': index }, machine, buy, need, label);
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
    drag = { x: e.clientX, left: strip.scrollLeft, moved: false };
    strip.setPointerCapture(e.pointerId);
    strip.classList.add('dragging');
  });
  strip.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (Math.abs(dx) > 4) drag.moved = true;
    strip.scrollLeft = drag.left - dx;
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
    h('div.wrap.machines-top', topBar('Capsules', () => ctx.go('home'), coinPill())),
    bins.length
      ? h('div.machine-area', strip, prev, next)
      : h('div.wrap', h('div.card.empty-note', h('p', 'New capsules are coming soon.'))),
    bins.length > 1 && dots,
    h('div.fine.machines-fine', 'Swipe to look through the machines. Capsules only cost coins you earn by building.'));

  // start on the asked-for category, else the free one, else the first you can afford
  requestAnimationFrame(() => {
    let start = bins.findIndex((b) => b.series.id === focusSeries);
    if (start < 0 && daily) start = bins.findIndex((b) => b.series.id === daily.seriesId && b.size === daily.size);
    if (start < 0) start = bins.findIndex((b) => eco.binLeft(b.series.id, b.size).length && eco.canAfford(b.series.id, b.size));
    const s = slides[Math.max(0, start)];
    if (s) strip.scrollLeft = s.offsetLeft - (strip.clientWidth - s.offsetWidth) / 2;
    markDots();
  });
  return screen;
}
