// Shape brushes (Ben: "I want a capsule machine for brushes too, but they need to be expensive ... simple
// shapes but some odd shapes too ... like tetris shapes but also 3d shapes like a cross with 7 cubes ... that
// looks like a jacks spike"). A brush places its whole shape in one tap, in the picked color: on a secret model
// only where every cube lands on a matching spot, in Free build anywhere there's room.
import { key, unkey } from './voxel.js';

const shape = (id, name, color, cells) => ({
  id, name, cells,
  // a brush also looks like a tiny model, so the machine, lineup card and pictures can show it
  model: { id: `brush-${id}`, brush: id, name, cubes: new Map(cells.map((c) => [key(...c), color])) },
});
export const BRUSHES = [
  shape('bar', 'Bar', 'blue', [[0, 0, 0], [1, 0, 0], [2, 0, 0]]),
  shape('square', 'Square', 'green', [[0, 0, 0], [1, 0, 0], [0, 0, 1], [1, 0, 1]]),
  shape('l', 'L', 'orange', [[0, 0, 0], [0, 1, 0], [0, 2, 0], [1, 0, 0]]),
  shape('t', 'T', 'lilac', [[0, 0, 0], [1, 0, 0], [2, 0, 0], [1, 0, 1]]),
  shape('zigzag', 'Zigzag', 'red', [[0, 0, 0], [1, 0, 0], [1, 0, 1], [2, 0, 1]]),
  shape('jack', 'Jack', 'yellow', [[0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]),
];
export const getBrush = (id) => BRUSHES.find((b) => b.id === id) || null;

// The 24 ways to turn a shape (every axis can point six ways, then four turns around it).
const ROTATIONS = (() => {
  const out = [], seen = new Set();
  const turnX = ([x, y, z]) => [x, -z, y], turnY = ([x, y, z]) => [z, y, -x], turnZ = ([x, y, z]) => [-y, x, z];
  const probe = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const walk = (f) => {
    const sig = probe.map(f).join('|');
    if (seen.has(sig)) return;
    seen.add(sig);
    out.push(f);
    for (const t of [turnX, turnY, turnZ]) walk((p) => t(f(p)));
  };
  walk((p) => p);
  return out;
})();

// Where the shape goes when you tap the square that would put a cube at `to` (sitting on a face that points
// along `dir`). Tries every turn of the shape and every one of its cubes landing on `to`; keeps the ones where
// fits(key) says yes for every cube, and prefers shapes lying flat on that face. Returns the keys in an order
// where each one touches one before it (so they can be placed one after another), or null if it can't fit.
export function fitShape(cells, to, dir, fits) {
  const t = unkey(to);
  const axis = dir.findIndex((v) => v !== 0);
  let best = null, bestScore = -1;
  const tried = new Set();
  for (const turn of ROTATIONS) {
    const turned = cells.map(turn);
    for (const a of turned) {
      const pts = turned.map((p) => [p[0] - a[0] + t[0], p[1] - a[1] + t[1], p[2] - a[2] + t[2]]);
      const keys = pts.map((p) => key(...p));
      const sig = [...keys].sort().join(' ');
      if (tried.has(sig)) continue;
      tried.add(sig);
      if (!keys.every(fits)) continue;
      // flat on the face first, then the one reaching least far out from it
      const flat = pts.filter((p) => p[axis] === t[axis]).length;
      const out = pts.reduce((n, p) => n + Math.abs(p[axis] - t[axis]), 0);
      const score = flat * 100 - out;
      if (score > bestScore) (bestScore = score), (best = keys);
    }
  }
  if (!best) return null;
  // touching order, starting from the tapped spot
  const left = new Set(best), order = [to];
  left.delete(to);
  for (let i = 0; i < order.length; i++) {
    const [x, y, z] = unkey(order[i]);
    for (const [u, v, w] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      const n = key(x + u, y + v, z + w);
      if (left.delete(n)) order.push(n);
    }
  }
  return order;
}
