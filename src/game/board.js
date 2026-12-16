// The rules of building, with no drawing code.
// PuzzleBoard: rebuild a secret model. FreeBoard: build anything.
import { key, unkey } from '../models/voxel.js';

export const DIRS = [
  [1, 0, 0], [-1, 0, 0],
  [0, 1, 0], [0, -1, 0],
  [0, 0, 1], [0, 0, -1],
];
const add = (k, d) => {
  const [x, y, z] = unkey(k);
  return key(x + d[0], y + d[1], z + d[2]);
};

// Cubes that can never be seen from outside: no face touches open air.
function findHidden(cubes) {
  const pts = [...cubes.keys()].map(unkey);
  const lo = [0, 1, 2].map((i) => Math.min(...pts.map((p) => p[i])) - 1);
  const hi = [0, 1, 2].map((i) => Math.max(...pts.map((p) => p[i])) + 1);
  const air = new Set([key(...lo)]);
  const stack = [lo];
  while (stack.length) {
    const p = stack.pop();
    for (const d of DIRS) {
      const q = [p[0] + d[0], p[1] + d[1], p[2] + d[2]];
      if (q.some((v, i) => v < lo[i] || v > hi[i])) continue;
      const k = key(...q);
      if (air.has(k) || cubes.has(k)) continue;
      air.add(k);
      stack.push(q);
    }
  }
  const hidden = new Set();
  for (const k of cubes.keys()) if (!DIRS.some((d) => air.has(add(k, d)))) hidden.add(k);
  return hidden;
}

export class PuzzleBoard {
  constructor(cubes, placedKeys = []) {
    this.cubes = cubes; // Map key -> colour
    this.hidden = findHidden(cubes);
    this.start = this.pickStart();
    this.placed = new Set([this.start, ...placedKeys.filter((k) => cubes.has(k))]);
    if (!this.targets().length) this.fillHidden(true); // an old save that stopped right before the end
  }
  // The first cube: bottom layer, closest to the middle.
  pickStart() {
    let best = null, bestScore = Infinity;
    for (const k of this.cubes.keys()) {
      if (this.hidden.has(k)) continue;
      const [x, y, z] = unkey(k);
      const s = y * 1000 + x * x + z * z;
      if (s < bestScore) (bestScore = s), (best = k);
    }
    return best;
  }
  // Hidden cubes join one layer per tap: those touching a placed cube right now.
  // This way they grow in next to the cube you just placed, where you can see them,
  // instead of the whole inside filling at once. If nothing is left to tap, the rest fill in.
  fillHidden(all = false) {
    const added = [];
    do {
      const wave = [];
      for (const k of this.hidden) {
        if (!this.placed.has(k) && DIRS.some((d) => this.placed.has(add(k, d)))) wave.push(k);
      }
      if (!wave.length) break;
      wave.forEach((k) => this.placed.add(k));
      added.push(...wave);
    } while (all);
    return added;
  }
  // Every target square: a face of a placed cube with an unplaced model cube behind it.
  targets() {
    const out = [];
    for (const from of this.placed) {
      DIRS.forEach((d) => {
        const to = add(from, d);
        if (this.cubes.has(to) && !this.placed.has(to)) out.push({ from, dir: d, to, color: this.cubes.get(to) });
      });
    }
    return out;
  }
  targetsFrom(fromKey) {
    return this.targets().filter((t) => t.from === fromKey);
  }
  canPlace(to, color) {
    return this.cubes.has(to) && !this.placed.has(to) && this.cubes.get(to) === color && DIRS.some((d) => this.placed.has(add(to, d)));
  }
  place(to, color) {
    if (!this.canPlace(to, color)) return null;
    this.placed.add(to);
    const hidden = this.fillHidden();
    if (!this.targets().length) hidden.push(...this.fillHidden(true));
    return { hidden, done: this.isDone() };
  }
  isDone() {
    return this.placed.size === this.cubes.size;
  }
  remaining() {
    const r = {};
    for (const [k, c] of this.cubes) if (!this.placed.has(k)) r[c] = (r[c] || 0) + 1;
    return r;
  }
  colors() {
    // Colours in order of first appearance from the bottom up, so the palette feels natural.
    const seen = [];
    const keys = [...this.cubes.keys()].sort((a, b) => unkey(a)[1] - unkey(b)[1]);
    for (const k of keys) {
      const c = this.cubes.get(k);
      if (!seen.includes(c)) seen.push(c);
    }
    return seen;
  }
  savedKeys() {
    return [...this.placed].filter((k) => k !== this.start);
  }
}

export class FreeBoard {
  constructor(cubes) {
    this.cubes = new Map(cubes && cubes.size ? cubes : [[key(0, 0, 0), 'white']]);
  }
  canPlace(to) {
    if (this.cubes.has(to) || this.cubes.size >= 4000) return false;
    const [x, y, z] = unkey(to);
    return Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) <= 24;
  }
  place(to, color) {
    if (!this.canPlace(to)) return null;
    this.cubes.set(to, color);
    return { hidden: [], done: false };
  }
  remove(k) {
    if (this.cubes.size <= 1 || !this.cubes.has(k)) return false;
    this.cubes.delete(k);
    return true;
  }
}
