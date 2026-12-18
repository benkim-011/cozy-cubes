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
  if (!is(step)) return;
  hide();
  target = el;
  bubble = h('div.coach-bubble', text);
  document.body.append(bubble);
  if (el) {
    ring = h('div.coach-ring');
    if (getComputedStyle(el).borderRadius === '50%') ring.style.borderRadius = '50%';
    document.body.append(ring);
  }
  const follow = () => {
    if (target && !target.isConnected) return hide();
    if (target) {
      const r = target.getBoundingClientRect();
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
