// Glossy 3D capsules (Ben: "I want the capsule to be 3d and glossy with the color of the capsule coherent
// with the model"). Each colour is painted once on a small canvas (light 2D gradients, no shaders) and kept
// as a picture. A capsule is drawn as two pieces, a clear tinted top and a solid bottom, split along the
// seam, so it can pop open.
import { h } from './dom.js';

// The capsule colours. A model always keeps its colour (see capsuleColor in economy.js).
export const CAPSULE_PALETTE = [
  { name: 'Cherry', c: '#ff4d5e' },
  { name: 'Tangerine', c: '#ff8a2b' },
  { name: 'Lemon', c: '#ffc928' },
  { name: 'Lime', c: '#86d23f' },
  { name: 'Mint', c: '#27c07a' },
  { name: 'Teal', c: '#1fc2c4' },
  { name: 'Sky', c: '#45b3ff' },
  { name: 'Blue', c: '#3f6dff' },
  { name: 'Grape', c: '#9867ff' },
  { name: 'Bubblegum', c: '#ff6fb8' },
];

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (hex, to, t, a = 1) => {
  const [r, g, b] = rgb(hex), [r2, g2, b2] = rgb(to);
  return `rgba(${Math.round(r + (r2 - r) * t)},${Math.round(g + (g2 - g) * t)},${Math.round(b + (b2 - b) * t)},${a})`;
};

const S = 256, CX = 128, CY = 124, R = 110, RY = 30; // RY: the seam seen from a little above
const cache = new Map();

function topPath(c) {
  c.beginPath();
  c.moveTo(CX + R, CY);
  c.arc(CX, CY, R, 0, Math.PI, true); // over the top
  c.ellipse(CX, CY, R, RY, 0, Math.PI, 0, true); // back along the front of the seam
  c.closePath();
}
function bottomPath(c) {
  c.beginPath();
  c.moveTo(CX + R, CY);
  c.arc(CX, CY, R, 0, Math.PI, false); // under the bottom
  c.ellipse(CX, CY, R, RY, 0, Math.PI, 0, true);
  c.closePath();
}
// darker towards the rim, so the ball looks round
function edgeShade(c, a) {
  const g = c.createRadialGradient(CX - 20, CY - 20, R * 0.55, CX, CY, R * 1.02);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(20,20,60,${a})`);
  c.fillStyle = g;
  c.fillRect(0, 0, S, S);
}

function paint(color, part) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const c = cv.getContext('2d');

  if (part !== 'top') {
    // solid coloured bottom half
    c.save();
    bottomPath(c);
    c.clip();
    let g = c.createRadialGradient(CX - 40, CY - 10, 6, CX - 10, CY + 10, R * 1.25);
    g.addColorStop(0, mix(color, '#ffffff', 0.45));
    g.addColorStop(0.45, color);
    g.addColorStop(1, mix(color, '#000000', 0.38));
    c.fillStyle = g;
    c.fillRect(0, 0, S, S);
    edgeShade(c, 0.22);
    // soft reflected light along the lower left
    c.strokeStyle = 'rgba(255,255,255,0.32)';
    c.lineWidth = 9;
    c.lineCap = 'round';
    c.beginPath();
    c.arc(CX, CY, R - 13, 2.0, 2.75);
    c.stroke();
    // the seam band: a darker lip with a bright edge
    c.lineWidth = 9;
    c.strokeStyle = mix(color, '#000000', 0.2);
    c.beginPath();
    c.ellipse(CX, CY + 4, R, RY, 0, Math.PI, 0, true);
    c.stroke();
    c.lineWidth = 2.5;
    c.strokeStyle = 'rgba(255,255,255,0.6)';
    c.beginPath();
    c.ellipse(CX, CY + 9, R - 2, RY, 0, Math.PI * 0.92, Math.PI * 0.08, true);
    c.stroke();
    c.restore();
  }

  if (part !== 'bottom') {
    // clear, tinted top half
    c.save();
    topPath(c);
    c.clip();
    let g = c.createRadialGradient(CX - 38, CY - 60, 4, CX, CY - 20, R * 1.2);
    g.addColorStop(0, mix(color, '#ffffff', 0.85, 0.95));
    g.addColorStop(0.55, mix(color, '#ffffff', 0.45, 0.82));
    g.addColorStop(1, mix(color, '#000000', 0.12, 0.9));
    c.fillStyle = g;
    c.fillRect(0, 0, S, S);
    // the back of the seam, seen through the clear plastic
    c.strokeStyle = mix(color, '#000000', 0.15, 0.35);
    c.lineWidth = 5;
    c.beginPath();
    c.ellipse(CX, CY, R - 4, RY - 2, 0, Math.PI, 0, false);
    c.stroke();
    edgeShade(c, 0.16);
    // big soft shine and a sharp sparkle
    c.save();
    c.translate(CX - 40, CY - 58);
    c.rotate(-0.55);
    g = c.createRadialGradient(0, 0, 2, 0, 0, 40);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.scale(1, 0.55);
    c.beginPath();
    c.arc(0, 0, 40, 0, Math.PI * 2);
    c.fill();
    c.restore();
    c.fillStyle = 'rgba(255,255,255,0.95)';
    c.beginPath();
    c.arc(CX - 14, CY - 84, 5, 0, Math.PI * 2);
    c.fill();
    // a thin rim light on the right
    c.strokeStyle = 'rgba(255,255,255,0.4)';
    c.lineWidth = 5;
    c.lineCap = 'round';
    c.beginPath();
    c.arc(CX, CY, R - 9, -0.75, -0.2);
    c.stroke();
    c.restore();
  }
  return cv.toDataURL();
}

export function capsuleSrc(color, part = 'whole') {
  const k = `${color}|${part}`;
  if (!cache.has(k)) cache.set(k, paint(color, part));
  return cache.get(k);
}

// A capsule element made of its two pieces (so it can open). cls e.g. '.big'.
export function capsuleEl(color, cls = '') {
  return h(`div.gcap${cls}`,
    h('i.gcap-shadow'),
    h('img.gcap-bottom', { src: capsuleSrc(color, 'bottom'), alt: '', draggable: 'false' }),
    h('img.gcap-top', { src: capsuleSrc(color, 'top'), alt: '', draggable: 'false' }));
}
