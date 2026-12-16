// Small feel effects made in code: snap sounds, haptic ticks and confetti.

let ctx = null;
let muted = false;
export const setMuted = (m) => (muted = m);
export const isMuted = () => muted;

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// A soft wooden "tok". pitch varies a little so repeated taps don't sound robotic.
export function snap(pitch = 1) {
  if (muted) return;
  const a = audio();
  if (!a) return;
  const t = a.currentTime;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = 'triangle';
  const f = (520 + Math.random() * 60) * pitch;
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(f * 0.55, t + 0.08);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.22, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + 0.14);
}

// A short rising chime for rewards.
export function chime(notes = [660, 880, 1320]) {
  if (muted) return;
  const a = audio();
  if (!a) return;
  notes.forEach((f, i) => {
    const t = a.currentTime + i * 0.09;
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = 'sine';
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.18, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    o.connect(g).connect(a.destination);
    o.start(t);
    o.stop(t + 0.4);
  });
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
