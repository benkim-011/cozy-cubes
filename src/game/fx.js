// Small feel effects: the original sounds, haptic ticks and confetti.
// Sound works exactly like the original 009 build: its only sound files are these three snaps
// (./sounds/snap-1..3.wav, copied byte for byte by tools/extract-snaps.mjs), decoded into Web Audio
// buffers (original R8) and played with sound.play(name, {volume = 1, rate = 1}): buffer source ->
// gain -> speakers. The only event that plays one is a thrown cube landing (original letGo ->
// pressing.land), which picks one of the three at random with the speed nudged up to 3% either way
// (original kP: rate = 1 + (rand*2 - 1) * UP, UP = 0.03). The original's "tap" and "fail" sounds
// have no files, so those moments are silent; this build makes no code-made sounds.
import snap1 from '../sounds/snap-1.wav?url';
import snap2 from '../sounds/snap-2.wav?url';
import snap3 from '../sounds/snap-3.wav?url';
const SOUND_URLS = { 'snap-1': snap1, 'snap-2': snap2, 'snap-3': snap3 };
const SNAPS = ['snap-1', 'snap-2', 'snap-3']; // original Xf
const SNAP_RATE_JITTER = 0.03; // original UP

let ctx = null;
let buffers = null; // name -> AudioBuffer
let muted = false;
// ?mute=1 turns all audio off for testing: no AudioContext is ever created, nothing can play.
export const SILENT = new URLSearchParams(location.search).get('mute') === '1';
export let lastSound = null; // what would have played last (name, rate, volume, time) - for checks in code
export const setMuted = (m) => (muted = m);
export const isMuted = () => muted || SILENT;

function audio() {
  if (SILENT) return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  return ctx;
}

// original R8.load
async function load(a) {
  buffers = {};
  await Promise.all(Object.entries(SOUND_URLS).map(async ([name, url]) => {
    try {
      const r = await fetch(url);
      buffers[name] = await a.decodeAudioData(await r.arrayBuffer());
    } catch {
      console.warn(`sound "${name}" failed to load`);
    }
  }));
}
export function preloadSounds() {
  const a = audio();
  if (a && !buffers) load(a);
}

// original R8.play
export function play(name, { volume = 1, rate = 1 } = {}) {
  lastSound = { name, rate, volume, at: performance.now() };
  if (typeof window !== 'undefined') window.__lastSound = lastSound;
  if (muted || SILENT) return false;
  const a = audio();
  if (!a || !buffers || !buffers[name]) return false;
  if (a.state === 'suspended') a.resume();
  const src = a.createBufferSource();
  src.buffer = buffers[name];
  src.playbackRate.value = rate;
  const g = a.createGain();
  g.gain.value = volume;
  src.connect(g).connect(a.destination);
  src.start();
  return true;
}

// original kP: which snap and how fast
export function pickSnap(rand = Math.random) {
  return { name: SNAPS[Math.floor(rand() * SNAPS.length)], rate: 1 + (rand() * 2 - 1) * SNAP_RATE_JITTER };
}

// The cube-landing snap (original land: () => sound.play(r.name, { rate: r.rate })).
export function landSnap(pick = pickSnap()) {
  return play(pick.name, { rate: pick.rate });
}

export function buzz(ms = 8) {
  if (navigator.vibrate) navigator.vibrate(ms);
}

// Confetti burst from a point (defaults to the top centre of the screen).
export function confetti(x = innerWidth / 2, y = innerHeight * 0.35, count = 70) {
  const colors = ['#ff6b6b', '#ff8fb1', '#ffd23f', '#5cc85a', '#4aa3ff', '#b79cff'];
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
