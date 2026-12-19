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

// resume() returns a promise in today's browsers, nothing in old webkitAudioContext
function resume() {
  try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch {}
}

function audio() {
  if (SILENT) return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state !== 'running') resume(); // 'suspended', or 'interrupted' (iOS: AirPods, a call)
  return ctx;
}

// Ben: "sometimes on my iphone i cant hear sounds on my airpods". iPhone stops Web Audio when the sound route
// changes (AirPods), on a call or when the app goes to the background, and only lets it start again from inside
// a tap. So a tap that ends (touchend / pointerup / click / a key) resumes it and plays a one-sample silent
// sound, which is what turns the output back on in iOS Safari. Nothing is ever thrown away or remade outside a
// tap: an earlier try did that (a new context after 400 ms, a 'stuck clock' check) and broke sound on his phone.
function wake() {
  if (SILENT || muted || !ctx) return;
  if (ctx.state === 'running') return; // already playing: nothing to do
  resume();
  try {
    const src = ctx.createBufferSource();
    src.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
    src.connect(ctx.destination);
    src.start(0);
  } catch {}
}
let listening = false;

export function preloadSounds() {
  if (!listening && !SILENT) {
    listening = true;
    for (const ev of ['touchend', 'pointerup', 'click', 'keydown']) document.addEventListener(ev, wake, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && ctx && !muted && ctx.state !== 'running') resume(); });
  }
  const a = audio();
  if (!a || click) return;
  click = true; // loading
  fetch(clickUrl).then((r) => r.arrayBuffer()).then((b) => a.decodeAudioData(b))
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
// not allowed there: a soft low "nope" (two little falling notes)
export function nope() {
  const a = go('nope');
  if (!a) return;
  tone(a, 330, { to: 290, dur: 0.08, vol: 0.12, type: 'triangle' });
  tone(a, 262, { at: 0.1, to: 220, dur: 0.14, vol: 0.12, type: 'triangle' });
}
// a plain button tap
export function tap() {
  const a = go('tap');
  if (a) tone(a, 1100, { to: 800, dur: 0.035, vol: 0.08 });
}

// haptics (Ben: "have the option to turn it off in settings"): on unless turned off
let haptics = true;
export const setHaptics = (on) => (haptics = on);
export const hapticsOn = () => haptics;
export let lastHaptic = 0; // (when the last cube tick fired - for checks in code)
export function buzz(ms = 8) {
  if (!haptics) return;
  if (navigator.vibrate) try { navigator.vibrate(ms); } catch {}
}
// iPhone Safari has no vibrate; on iOS 18+ flipping a hidden switch-style checkbox plays the system's haptic tick
// (only from a tap, so it works for a cube put down by a tap, not for ones landing later on their own)
let iosSwitch = null;
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function iosTick() {
  if (!iosSwitch) {
    const label = document.createElement('label');
    label.setAttribute('aria-hidden', 'true');
    label.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none;';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('switch', '');
    input.tabIndex = -1;
    label.appendChild(input);
    document.body.appendChild(label);
    iosSwitch = label;
  }
  iosSwitch.click();
}
// Ben: "i want really short snappy haptic when the cubes connect." A tiny tick as a cube snaps into place (with
// its click), at most one every 40 ms so fast building doesn't turn into a buzz
export function snap() {
  if (!haptics) return;
  const now = performance.now();
  if (now - lastHaptic < 40) return;
  lastHaptic = now;
  if (navigator.vibrate) { try { navigator.vibrate(10); } catch {} return; }
  if (IOS) try { iosTick(); } catch {}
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
