// Small feel effects: sounds, haptic ticks and confetti.
// Ben (2026-12-18): "replace the block sounds with this one sound. with a bit of pitch variation of 5
// pitches. and add simple sound effects for other things like adding coins turning, simple completion
// sounds, ui tap sounds. delete/erase sounds"
// The only sound file is that click (./sounds/click.wav, 5 KB mono). Cubes play it at one of 5 pitches;
// the handle reuses it slowed down. Everything else is a tiny tone made in code (no files).
import clickUrl from '../sounds/click.wav?url';
export const PITCHES = [0.89, 0.94, 1, 1.06, 1.12]; // 5 steps, a semitone apart

let ctx = null;
let click = null; // AudioBuffer
let muted = false;
// ?mute=1 turns all audio off for testing: no AudioContext is ever created, nothing can play.
export const SILENT = new URLSearchParams(location.search).get('mute') === '1';
export let lastSound = null; // what would have played last (name, time) - for checks in code
export const setMuted = (m) => (muted = m);
export const isMuted = () => muted || SILENT;

// Ben: "sometimes on my iphone i cant hear sounds on my airpods". On iPhone, Web Audio stops when the sound
// route changes (AirPods connecting or dropping), on a call, when the screen locks or the app goes to the
// background: the context goes 'suspended' or 'interrupted', and sometimes says 'running' but its clock has
// stopped and nothing comes out. Safari only lets it start again from inside a tap. So on every tap we wake it
// (resume, plus a silent sound, which is what really restarts output on iOS), and if it is closed, won't
// wake, or its clock is stuck, we throw it away and make a new one (the click sound is decoded again).
let rawClick = null; // the click file's bytes, kept to decode again for a new context
let clockCheck = null; // { at: performance.now(), t: ctx.currentTime } to spot a stuck clock

function make() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try { if (ctx && ctx.state !== 'closed') ctx.close(); } catch {}
  ctx = new AC();
  clockCheck = null;
  if (rawClick) decodeClick();
  return ctx;
}
function decodeClick() {
  const a = ctx;
  a.decodeAudioData(rawClick.slice(0)).then((buf) => { if (a === ctx) click = buf; }, () => {});
}
function audio() {
  if (SILENT) return null;
  if (!ctx || ctx.state === 'closed') make();
  if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
  return ctx;
}
// inside a tap: start the sound output again if it stopped
function wake() {
  if (SILENT || muted) return;
  let a = audio();
  if (!a) return;
  const now = performance.now();
  const stuck = a.state === 'running' && clockCheck && now - clockCheck.at > 1500 && a.currentTime === clockCheck.t;
  if (stuck || a.state === 'interrupted') a = make();
  if (!a) return;
  if (a.state !== 'running') {
    const was = a;
    a.resume().catch(() => {});
    // still not going a moment later (iOS sometimes ignores resume after a route change): start over
    setTimeout(() => { if (was === ctx && was.state !== 'running' && document.visibilityState === 'visible') make(); }, 400);
  }
  // a silent sound, started from the tap, is what really turns the output back on in iOS Safari
  try {
    const src = a.createBufferSource();
    src.buffer = a.createBuffer(1, 1, a.sampleRate);
    src.connect(a.destination);
    src.start(0);
  } catch {}
  clockCheck = { at: now, t: a.currentTime };
}

let listening = false;
export function preloadSounds() {
  if (!listening && !SILENT) {
    listening = true;
    // every tap wakes the sound (a cheap check when it is already playing fine)
    for (const ev of ['pointerdown', 'touchend', 'keydown']) document.addEventListener(ev, wake, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && ctx && !muted) ctx.resume().catch(() => {}); });
  }
  const a = audio();
  if (!a || click) return;
  click = true; // loading
  fetch(clickUrl).then((r) => r.arrayBuffer()).then((b) => { rawClick = b.slice(0); return ctx.decodeAudioData(b); })
    .then((buf) => (click = buf), () => { click = null; console.warn('click sound failed to load'); });
  // any button tap that didn't make its own sound gets a soft tick
  document.addEventListener('click', (e) => {
    if (e.target.closest && e.target.closest('button') && !(lastSound && performance.now() - lastSound.at < 80)) tap();
  });
}

// returns the audio context when a sound may play right now
function go(name) {
  lastSound = { name, at: performance.now() };
  if (typeof window !== 'undefined') window.__lastSound = lastSound;
  return muted || SILENT ? null : audio();
}

function playClick(a, rate, volume = 1, at = 0) {
  if (!(click instanceof AudioBuffer)) return;
  const src = a.createBufferSource();
  src.buffer = click;
  src.playbackRate.value = rate;
  const g = a.createGain();
  g.gain.value = volume;
  src.connect(g).connect(a.destination);
  src.start(a.currentTime + at);
}

// a short tone that slides from one pitch to another and fades out
function tone(a, freq, { to = freq, at = 0, dur = 0.1, vol = 0.2, type = 'sine' } = {}) {
  const t = a.currentTime + at;
  const o = a.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (to !== freq) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export const pickPitch = (rand = Math.random) => PITCHES[Math.floor(rand() * PITCHES.length)];

// a cube lands (or is painted, or a model is moved on the shelf)
export function place(rate = pickPitch()) {
  const a = go('place');
  if (a) playClick(a, rate);
}
// a cube is erased: a little falling "bloop"
export function erase() {
  const a = go('erase');
  if (a) tone(a, 620, { to: 190, dur: 0.13, vol: 0.18 });
}
// a coin goes in (or coins come back)
export function coin(at = 0) {
  const a = go('coin');
  if (!a) return;
  tone(a, 1320, { at, dur: 0.07, vol: 0.12, type: 'triangle' });
  tone(a, 1980, { at: at + 0.06, dur: 0.16, vol: 0.12, type: 'triangle' });
}
// the handle turns: five quick ratchet clicks
export function turn() {
  const a = go('turn');
  if (a) for (let i = 0; i < 5; i++) playClick(a, 0.62, 0.8, i * 0.085);
}
// a capsule drops into the tray
export function drop() {
  const a = go('drop');
  if (a) { playClick(a, 0.55); playClick(a, 0.7, 0.5, 0.12); }
}
// a capsule pops open
export function pop() {
  const a = go('pop');
  if (a) tone(a, 260, { to: 900, dur: 0.09, vol: 0.22 });
}
// something finished: a rising little tune (big = longer, for a whole set)
export function done(big = false) {
  const a = go('done');
  if (!a) return;
  const notes = big ? [523, 659, 784, 1047, 1319] : [523, 659, 784, 1047];
  notes.forEach((f, i) => tone(a, f, { at: i * 0.09, dur: i === notes.length - 1 ? 0.45 : 0.16, vol: 0.13, type: 'triangle' }));
}
// a plain button tap
export function tap() {
  const a = go('tap');
  if (a) tone(a, 1100, { to: 800, dur: 0.035, vol: 0.08 });
}

export function buzz(ms = 8) {
  if (navigator.vibrate) navigator.vibrate(ms);
}

// Confetti burst from a point (defaults to the top centre of the screen).
export function confetti(x = innerWidth / 2, y = innerHeight * 0.35, count = 70, colors = ['#ff6b6b', '#ff8fb1', '#ffd23f', '#5cc85a', '#4aa3ff', '#b79cff']) {
  const layer = document.createElement('div');
  layer.className = 'confetti-layer';
  document.body.appendChild(layer);
  const bits = [];
  for (let i = 0; i < count; i++) {
    const el = document.createElement('i');
    el.style.background = colors[i % colors.length];
    layer.appendChild(el);
    const a = Math.random() * Math.PI * 2;
    const s = 4 + Math.random() * 9;
    bits.push({ el, x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 7, r: Math.random() * 360, vr: (Math.random() - 0.5) * 20 });
  }
  let frame = 0;
  const step = () => {
    frame++;
    for (const b of bits) {
      b.vy += 0.35;
      b.vx *= 0.985;
      b.x += b.vx;
      b.y += b.vy;
      b.r += b.vr;
      b.el.style.transform = `translate(${b.x}px, ${b.y}px) rotate(${b.r}deg)`;
      b.el.style.opacity = Math.max(0, 1 - frame / 110);
    }
    if (frame < 110) requestAnimationFrame(step);
    else layer.remove();
  };
  requestAnimationFrame(step);
}
