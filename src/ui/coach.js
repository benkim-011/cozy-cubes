// First-time tutorial. Ben: "There needs to be one tutorial flow the first time for things. have the
// tutorial model be the duckling." One walk through the whole loop, once: open the starter capsule (the
// Duckling), build it, then buy, turn and open a capsule. A pulsing ring and a speech bubble point at the
// next thing to tap; nothing is blocked, the pointer just comes back when you return to that screen.
// Saved as st.tut (index into STEPS; past the end = done). Playable version only.
import { h } from './dom.js';
import { load as st, save } from '../meta/save.js';
import { PLAY } from '../game/look.js';

const STEPS = ['open', 'build', 'color', 'place', 'turn', 'finish', 'capsules', 'machine', 'coins', 'handle', 'openNew'];
export const TOTAL_PLACE = 4; // cubes on the model (the first one comes free) before "drag to turn" shows
export const TOTAL_TURN = 10; // cubes on the model before the build tips go away

let ring = null, bubble = null, target = null, raf = 0;
let tipOn = null; // the one-time tip being shown (it pauses the walkthrough's pointer)

export const active = () => PLAY && (st().tut ?? 0) < STEPS.length;
export const current = () => (active() ? STEPS[st().tut ?? 0] : null);
export const is = (step) => current() === step;

// Move past `step` (only if it is the current one).
export function next(step) {
  if (!is(step)) return;
  st().tut = (st().tut ?? 0) + 1;
  save();
  hide();
}

// The tutorial model is finished: on to buying a capsule.
export function finishBuild() {
  const i = st().tut ?? 0;
  if (!active() || i < STEPS.indexOf('build') || i > STEPS.indexOf('finish')) return;
  st().tut = STEPS.indexOf('capsules');
  save();
  hide();
}

export function hide() {
  cancelAnimationFrame(raf);
  ring?.remove();
  bubble?.remove();
  ring = bubble = target = null;
}

// Point at `el` (or just show the bubble near `where` when el is null) while `step` is current.
export function show(step, el, text, where = 'top') {
  if (!is(step) || tipOn) return;
  point(el, text, where);
}

// The spotlight itself. `el` is an element, or a function giving a screen rect (a spot on the model).
function point(el, text, where = 'top') {
  hide();
  target = el;
  bubble = h('div.coach-bubble', text);
  document.body.append(bubble);
  if (el) {
    ring = h('div.coach-ring');
    if (typeof el !== 'function' && getComputedStyle(el).borderRadius === '50%') ring.style.borderRadius = '50%';
    document.body.append(ring);
  }
  const follow = () => {
    if (target && typeof target !== 'function' && !target.isConnected) return hide();
    if (target) {
      const r = typeof target === 'function' ? target() : target.getBoundingClientRect();
      Object.assign(ring.style, { left: `${r.left - 6}px`, top: `${r.top - 6}px`, width: `${r.width + 12}px`, height: `${r.height + 12}px` });
      const below = r.top + r.height / 2 < innerHeight / 2;
      const bw = bubble.offsetWidth, bh = bubble.offsetHeight;
      const x = Math.max(10, Math.min(innerWidth - bw - 10, r.left + r.width / 2 - bw / 2));
      bubble.style.left = `${x}px`;
      bubble.style.top = `${below ? r.bottom + 16 : r.top - bh - 16}px`;
      bubble.style.setProperty('--ax', `${r.left + r.width / 2 - x}px`);
      bubble.classList.toggle('below', below);
    } else {
      bubble.style.left = `${(innerWidth - bubble.offsetWidth) / 2}px`;
      bubble.style.top = where === 'top' ? '140px' : `${innerHeight * 0.45}px`;
      bubble.classList.add('plain');
    }
    raf = requestAnimationFrame(follow);
  };
  follow();
}

// One-time tips. Ben: "If there is an X cube or a missing space indicator. when it shows the first time, the
// tutorial should guide on what to do." Separate from the walkthrough above: each tip shows once per player
// (saved in st.tips), also after the walkthrough is done. steps = [{ at, text }], `at` an element or a
// function giving a screen rect. A tap anywhere moves on (that tap does nothing else), and each step also
// moves on by itself, so play is never held up for long. `then` runs when the tip is over.
const TIP_MS = 6000;
export function tip(id, steps, then) {
  const s = st();
  s.tips = s.tips || {};
  if (!PLAY || tipOn || s.tips[id]) return false;
  s.tips[id] = true;
  save();
  let i = -1, timer = 0;
  const shield = h('div.coach-shield');
  const step = () => {
    clearTimeout(timer);
    i++;
    if (i >= steps.length) {
      setTimeout(() => shield.remove(), 80); // after the finger is up, so the closing tap doesn't reach the model
      hide();
      tipOn = null;
      then && then();
      return;
    }
    point(steps[i].at, steps[i].text);
    timer = setTimeout(step, TIP_MS);
  };
  // the whole tap (down and up) stays on the shield: the build view listens for the finger lifting anywhere
  const swallow = (e) => (e.preventDefault(), e.stopPropagation());
  shield.addEventListener('pointerdown', swallow);
  shield.addEventListener('pointerup', (e) => (swallow(e), tipOn && step()));
  document.body.append(shield);
  tipOn = id;
  step();
  return true;
}
export const tipShowing = () => !!tipOn;
