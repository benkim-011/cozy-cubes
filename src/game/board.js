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

export class PuzzleBoard {
  // Rules ported 1:1 from the original 009 build (FP / eh / Kf / GP / OP).
  // opts.loose (blocky app). Ben: "don't add automatic cubes. also since there is an erase button, make it
  // so that you can place wrong cubes so the player needs to look at the color that needs to be placed."
  // Loose: every cube is placed by the player (inside ones too), any colour can go on any square, and a
  // wrong colour stays as a wrong cube (this.wrong) until erased. The model is done when every cube is
  // there in its right colour.
  constructor(cubes, placedKeys = [], opts = {}) {
    this.loose = !!opts.loose;
    this.wrong = new Map(); // loose: key -> the wrong colour put there
    this.cubes = cubes; // Map key -> colour
    // "Inside" cubes: all six neighbours are part of the model (original FP: e.inside).
    this.inside = new Set([...cubes.keys()].filter((k) => DIRS.every((d) => cubes.has(add(k, d)))));
    this.start = this.pickStart();
    this.placed = new Set([this.start, ...placedKeys.filter((k) => cubes.has(k))]);
    if (!this.loose) this.fillInside(); // original FP calls eh() straight away
  }
  // The first cube: bottom layer, closest to the middle (the original stored a start cube per figure).
  // Ben: "when i press the reset, the duck doesnt start from one block." A start cube touching a hidden
  // inside cube pulled the whole inside in with it (19 cubes on the duck), so prefer a start cube with
  // no inside cube next to it: the model then starts as exactly one block.
  pickStart() {
    let best = null, bestScore = Infinity;
    for (const k of this.cubes.keys()) {
      if (this.inside.has(k)) continue;
      const [x, y, z] = unkey(k);
      const touchesInside = DIRS.some((d) => this.inside.has(add(k, d)));
      const s = (touchesInside ? 1e9 : 0) + y * 1000 + x * x + z * z;
      if (s < bestScore) (bestScore = s), (best = k);
    }
    return best;
  }
  // Inside cubes join when a placed OUTSIDE cube touches them: a few per tap, right behind the surface
  // just built. Deeper ones (no outside neighbour) fill in once sealed off (fillSealed).
  // Ben: "when making the donut it created 99 hidden cubes on its own." The original eh() also let
  // inside cubes pull in their inside neighbours, so one tap could fill a whole connected inside (the
  // donut's ring) out in the open.
  fillInside() {
    const added = [];
    for (const k of this.inside) {
      if (this.placed.has(k)) continue;
      if (DIRS.some((d) => {
        const n = add(k, d);
        return this.placed.has(n) && !this.inside.has(n);
      })) added.push(k);
    }
    for (const k of added) this.placed.add(k); // all at once: no chaining within one tap
    return added;
  }
  // Erase while building (Ben: "There should be an erase button when building models too. so you can take
  // out the auto placing of the block."). Any placed cube except the first; inside cubes that only came in
  // because of it go back out too (no placed outside cube next to them and open to the air again).
  // Returns the keys taken out, or null.
  canRemove(k) {
    if (this.loose) return this.wrong.has(k) || (this.placed.has(k) && k !== this.start);
    return this.placed.has(k) && k !== this.start && !this.inside.has(k);
  }
  remove(k) {
    if (!this.canRemove(k)) return null;
    if (this.loose) {
      if (!this.wrong.delete(k)) this.placed.delete(k);
      return [k];
    }
    this.placed.delete(k);
    const out = [k];
    let again = true;
    while (again) {
      again = false;
      const air = this.airCells();
      for (const p of [...this.placed]) {
        if (!this.inside.has(p)) continue;
        const ns = DIRS.map((d) => add(p, d));
        const held = ns.some((n) => this.placed.has(n) && !this.inside.has(n));
        if (!held && ns.some((n) => air.has(n))) {
          this.placed.delete(p);
          out.push(p);
          again = true;
        }
      }
    }
    return out;
  }
  // Empty or unplaced cells reachable from outside the model's box.
  airCells() {
    const pts = [...this.cubes.keys()].map(unkey);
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
        if (air.has(k) || this.placed.has(k) || this.wrong.has(k)) continue;
        air.add(k);
        stack.push(q);
      }
    }
    return air;
  }
  // Original OP(): cubes now sealed off from the outside air by placed cubes fill in too.
  fillSealed() {
    const air = this.airCells();
    const added = [];
    for (const k of this.cubes.keys()) {
      if (!this.placed.has(k) && !air.has(k) && !this.wrong.has(k)) {
        this.placed.add(k);
        added.push(k);
      }
    }
    return added;
  }
  // Every target square (original Kf): a face of a placed cube with an unplaced model cube behind it.
  // Inside cubes are never targets: the player only builds the outside, and inside cubes fill in on
  // their own (fillInside / fillSealed).
  targets() {
    const out = [];
    for (const from of this.placed) {
      DIRS.forEach((d) => {
        const to = add(from, d);
        if (this.cubes.has(to) && !this.placed.has(to) && !this.wrong.has(to) && (this.loose || !this.inside.has(to))) out.push({ from, dir: d, to, color: this.cubes.get(to) });
      });
    }
    return out;
  }
  canPlace(to, color) {
    if (this.loose) return this.cubes.has(to) && !this.placed.has(to) && !this.wrong.has(to) && DIRS.some((d) => this.placed.has(add(to, d)));
    return this.cubes.has(to) && !this.placed.has(to) && !this.inside.has(to) && this.cubes.get(to) === color && DIRS.some((d) => this.placed.has(add(to, d)));
  }
  // Original GP(): place, then auto = [...eh(), ...OP()].
  place(to, color) {
    if (!this.canPlace(to, color)) return null;
    if (this.loose) {
      // Ben: "anything that is enclosed can be filled up so any cavities that happen will naturally fill
      // up". Any empty part of the model this cube closes off from the outside fills in by itself.
      if (this.cubes.get(to) !== color) {
        this.wrong.set(to, color);
        return { hidden: this.fillSealed(), done: false, wrong: true };
      }
      this.placed.add(to);
      const hidden = this.fillSealed();
      return { hidden, done: this.isDone() };
    }
    this.placed.add(to);
    const hidden = [...this.fillInside(), ...this.fillSealed()];
    return { hidden, done: this.isDone() };
  }
  // Progress counts only the cubes the player places (inside cubes fill in on their own), so the
  // counter goes up by one per tap and never jumps.
  progress() {
    let done = 0, total = 0;
    for (const k of this.cubes.keys()) {
      if (this.inside.has(k) && !this.loose) continue;
      total++;
      if (this.placed.has(k)) done++;
    }
    return { done, total };
  }
  // Wrong cubes closed in on every side (Ben: "you can trap wrong cubes ... make the red x visible through
  // the other cubes"). They are never swapped for the right colour: the player erases down to them.
  trappedWrong() {
    return [...this.wrong.keys()].filter((k) => DIRS.every((d) => {
      const n = add(k, d);
      return this.placed.has(n) || this.wrong.has(n);
    }));
  }
  // The colour shown at a spot: a wrong cube's colour, else the model's.
  colorAt(k) {
    return this.wrong.get(k) || this.cubes.get(k);
  }
  isDone() {
    return this.placed.size === this.cubes.size;
  }
  // Cubes left for the player to place, by colour (inside cubes fill in on their own, so not counted).
  remaining() {
    const r = {};
    for (const [k, c] of this.cubes) if (!this.placed.has(k) && (this.loose || !this.inside.has(k))) r[c] = (r[c] || 0) + 1;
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
  colorAt(k) {
    return this.cubes.get(k);
  }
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
  recolor(k, color) {
    if (!this.cubes.has(k) || this.cubes.get(k) === color) return false;
    this.cubes.set(k, color);
    return true;
  }
  remove(k) {
    if (this.cubes.size <= 1 || !this.cubes.has(k)) return false;
    this.cubes.delete(k);
    return true;
  }
}

// Design Studio check: can this design be played start to finish with the tap rules?
// It must be one connected piece and solvable (the same play-through as tools/check-solvable.mjs).
export function checkDesign(cubes) {
  const problems = [];
  if (cubes.size < 2) problems.push('needs at least 2 cubes');
  else {
    const first = cubes.keys().next().value;
    const seen = new Set([first]);
    const stack = [first];
    while (stack.length) {
      const k = stack.pop();
      for (const d of DIRS) {
        const n = add(k, d);
        if (cubes.has(n) && !seen.has(n)) (seen.add(n), stack.push(n));
      }
    }
    if (seen.size !== cubes.size) problems.push(`${cubes.size - seen.size} cube(s) are floating, not touching the rest`);
    else {
      const b = new PuzzleBoard(cubes);
      while (!b.isDone()) {
        const t = b.targets()[0];
        if (!t) break;
        b.place(t.to, t.color);
      }
      if (!b.isDone()) problems.push('it cannot be built to the end with taps');
    }
  }
  return { ok: problems.length === 0, problems };
}
