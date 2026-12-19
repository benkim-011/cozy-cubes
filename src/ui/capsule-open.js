// Looking at a capsule (from the machine's chute, the tray or the shelf): it sits big in the middle, and you
// can see the model's colors through the clear lid, and drag it to turn it and watch them tumble. Then:
// keep it for later, discard it for some coins (repeats only), or build it, which rattles it open (the lid
// pops, the cubes burst out) and goes straight to building.
// Ben: "when i click on a capsule, i want to move between that bigger view as well." Opened from a row of
// capsules (list: their ids, in the row's order), it swipes left and right to the others (or the arrows), with
// "3 / 12" for where you are; onShow(capId) lets the row behind follow along.
import { h, toast } from './dom.js';
import { coinTag, difficultyEl } from './common.js';
import { overlay } from './overlays.js';
import { openingStage } from './capsule3d.js';
import { hexCss } from '../colors.js';
import { icons } from './icons.js';
import { wheelPanel } from './wheel.js';
import * as eco from '../meta/economy.js';
import * as fx from '../game/fx.js';
import * as coach from './coach.js';

const SLIDE_MS = 200; // a swipe's slide out and in
const SWIPE_PX = 60; // how far a finger must go (or a quick flick) to move to the next capsule

// Ben: "i want to see the wheel in the secondary bigger view as well. so when i go to the end there is the wheel".
// wheel: the free spin wheel is the last card, after the capsules (capId WHEEL opens straight onto it).
export const WHEEL_CARD = 'wheel';
export function openCapsuleFlow(ctx, capId, back, { list, onShow, wheel = false } = {}) {
  const ids = (list || [capId]).filter((id) => eco.peekCapsule(id));
  if (capId !== WHEEL_CARD && !ids.includes(capId)) ids.unshift(capId);
  if (wheel && eco.wheelOn()) ids.push(WHEEL_CARD);
  let at = ids.indexOf(capId);
  if (at < 0) return back();
  const o = overlay('.inspect');
  const slide = h('div.inspect-slide');
  const counter = h('div.inspect-count');
  const arrow = (dir) => h(`button.inspect-nav.${dir < 0 ? 'prev' : 'next'}`, { 'aria-label': dir < 0 ? 'Previous capsule' : 'Next capsule', html: icons.back, onClick: () => move(dir) });
  const prev = arrow(-1), next = arrow(1);
  let live = null, busy = false, firstShow = true, wheelNow = null;
  const close = () => { if (live) live.stop(); o.remove(); back(); };
  // the wheel's card: spin right here (Later closes the view)
  function renderWheel() {
    if (live) { live.stop(); live = null; }
    eco.markSpinSeen();
    wheelNow = wheelPanel(() => [h('button.btn-soft', { onClick: () => { if (!wheelNow.spinning()) close(); } }, 'Later')]);
    slide.replaceChildren(h('div.inspect-wheel', h('div.kicker', 'Free spin'), wheelNow.el));
  }

  // the card for the capsule at i
  function render(i) {
    at = i;
    const id = ids[at];
    wheelNow = null;
    if (id === WHEEL_CARD) { renderWheel(); return showWhere(); }
    if (live) live.stop();
    const got = eco.peekCapsule(id);
    if (!got) return close();
    const { model: m, repeat } = got;
    const color = eco.capsuleColor(m).c;
    const built = eco.hasBuilt(m.id);
    live = openingStage(color, m);
    const earn = eco.completionBonus(m);
    const worth = eco.recycleValue(m.id);
    const build = () => {
      if (busy) return;
      busy = true;
      coach.next('build');
      // it's yours the moment you choose, even if the opening is cut short
      if (repeat) eco.keepRepeat(id);
      else eco.openStored(id);
      o.classList.add('opening');
      live.play();
      fx.turn();
      fx.buzz(6);
      const counts = {};
      for (const c of m.cubes.values()) counts[c] = (counts[c] || 0) + 1;
      const mine = Object.keys(counts).sort((a, b) => counts[b] - counts[a]).slice(0, 4).map(hexCss);
      setTimeout(() => {
        fx.pop();
        if (!repeat) fx.done();
        fx.buzz(18);
        fx.confetti(innerWidth / 2, innerHeight * 0.4, repeat ? 30 : 80, [...mine, color]);
      }, live.popAt);
      const l = live;
      setTimeout(() => { l.stop(); o.remove(); ctx.openModel(m); }, live.endAt + 250);
    };
    // two taps, so nothing is thrown away by accident
    let sure = false;
    const discard = h('button.btn-soft', { onClick: () => {
      if (busy) return;
      if (!sure) {
        sure = true;
        discard.replaceChildren('Sure? ', coinTag(worth));
        return;
      }
      busy = true;
      const v = eco.recycle(id);
      fx.coin();
      toast(`Discarded: +${v} coin${v === 1 ? '' : 's'}`);
      close();
    } }, 'Discard ', coinTag(worth));
    const buildBtn = h('button.btn-main', { onClick: build }, repeat ? 'Build again' : 'Build now');
    const holder = h('div.inspect-cap', live.el);
    live.grab(holder); // drag it to turn it; the cubes tumble inside
    slide.replaceChildren(
      holder,
      h('div.inspect-info',
        h('div.kicker', repeat ? 'A repeat!' : 'New capsule!'), // Ben: "just 'new capsule'"
        h('h2', built ? m.name : m.secretName),
        repeat && h('p', `You have this one. Build it again to earn ${earn} coin${earn === 1 ? '' : 's'}.`),
        difficultyEl(m)), // Ben: "some difficulty information when you tap on the capsule"
      h('div.inspect-actions',
        h('button.btn-soft', { onClick: () => { if (!busy) close(); } }, 'Later'),
        repeat ? discard : null, // only a repeat can be thrown away
        buildBtn));
    showWhere();
    if (onShow) onShow(id);
    if (firstShow) setTimeout(() => coach.show('build', buildBtn, "Let's build it!"), 400);
    firstShow = false;
  }
  // "3 / 12" (with a little wheel on the wheel's card), and the arrows
  function showWhere() {
    const many = ids.length > 1;
    counter.hidden = !many;
    counter.replaceChildren(`${at + 1} / ${ids.length}`, ids[at] === WHEEL_CARD ? h('i.count-wheel') : '');
    prev.hidden = !many || at === 0;
    next.hidden = !many || at === ids.length - 1;
  }

  // to the next (dir 1) or previous (-1) capsule: this card slides out that way, the next one slides in
  let sliding = false;
  const setX = (x, ms = 0) => { slide.style.transition = ms ? `transform ${ms}ms ease-out, opacity ${ms}ms` : 'none'; slide.style.transform = x ? `translateX(${x}px)` : ''; };
  function move(dir, fromX = 0) {
    const to = at + dir;
    if (busy || sliding || (wheelNow && wheelNow.spinning()) || to < 0 || to >= ids.length) { setX(0, 160); return; }
    sliding = true;
    const w = Math.max(240, slide.offsetWidth || innerWidth);
    fx.tap();
    setX(fromX);
    void slide.offsetWidth; // (start the slide from where the finger left it)
    setX(-dir * w, SLIDE_MS);
    slide.style.opacity = '0';
    setTimeout(() => {
      render(to);
      setX(dir * w);
      void slide.offsetWidth;
      setX(0, SLIDE_MS);
      slide.style.opacity = '';
      setTimeout(() => { sliding = false; }, SLIDE_MS);
    }, SLIDE_MS);
  }
  // swiping: the card follows the finger (not on the capsule itself, which turns when dragged)
  let sw = null;
  o.addEventListener('pointerdown', (e) => {
    if (ids.length < 2 || busy || sliding || (wheelNow && wheelNow.spinning()) || e.target.closest('.inspect-cap')) return;
    sw = { x: e.clientX, y: e.clientY, t: performance.now(), dx: 0, on: false, id: e.pointerId };
  });
  o.addEventListener('pointermove', (e) => {
    if (!sw || e.pointerId !== sw.id) return;
    const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
    if (!sw.on) {
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
      sw.on = true;
      try { o.setPointerCapture(sw.id); } catch {}
    }
    const edge = (dx > 0 && at === 0) || (dx < 0 && at === ids.length - 1);
    sw.dx = edge ? dx * 0.3 : dx; // at either end it only gives a little
    setX(sw.dx);
  });
  const end = (e) => {
    if (!sw || e.pointerId !== sw.id) return;
    const s = sw;
    sw = null;
    if (!s.on) return;
    o.dataset.swiped = '1'; // the click that ends a swipe doesn't press a button
    setTimeout(() => delete o.dataset.swiped, 0);
    const fast = Math.abs(s.dx) / Math.max(1, performance.now() - s.t) > 0.5;
    if (Math.abs(s.dx) > SWIPE_PX || (fast && Math.abs(s.dx) > 20)) move(s.dx < 0 ? 1 : -1, s.dx);
    else setX(0, 160);
  };
  o.addEventListener('pointerup', end);
  o.addEventListener('pointercancel', end);
  o.addEventListener('click', (e) => { if (o.dataset.swiped) { e.stopPropagation(); e.preventDefault(); } }, true);

  o.append(h('div.inspect-view', h('div.inspect-pager', prev, slide, next), counter));
  render(at);
}
