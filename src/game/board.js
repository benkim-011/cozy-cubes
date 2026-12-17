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
  // Ben (sundae): "i think there are some spaces under the ice cream that i couldn't reach after i
  // completed everything." Air could still get in through a one-cube tunnel, but no straight line of
  // sight did, so the squares in there could never be tapped. A spot that can't be seen from any angle
  // any more counts as closed in. Placing cubes only ever blocks more, so once hidden it stays hidden.
  fillSealed() {
    const air = this.airCells();
    const box = this.box();
    const added = [];
    for (const k of this.cubes.keys()) {
      if (!this.blocks(k) && !air.has(k)) (this.placed.add(k), added.push(k));
    }
    // Only a spot with a cube next to it is worth the sight test (one in the open can't be hidden yet,
    // and it gets tested once a cube lands beside it). Filling one can hide its neighbours, so repeat.
    let check = [...this.cubes.keys()].filter((k) => !this.blocks(k) && DIRS.some((d) => this.blocks(add(k, d))));
    while (check.length) {
      const next = new Set();
      for (const k of check) {
        if (this.blocks(k) || seesOut(this, k, box)) continue;
        this.placed.add(k);
        added.push(k);
        for (const d of DIRS) {
          const n = add(k, d);
          if (this.cubes.has(n) && !this.blocks(n)) next.add(n);
        }
      }
      check = [...next];
    }
    return added;
  }
  box() {
    if (!this._box) {
      const pts = [...this.cubes.keys()].map(unkey);
      this._box = { lo: [0, 1, 2].map((i) => Math.min(...pts.map((p) => p[i])) - 1), hi: [0, 1, 2].map((i) => Math.max(...pts.map((p) => p[i])) + 1) };
    }
    return this._box;
  }
  blocks(k) {
    return this.placed.has(k) || this.wrong.has(k);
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

// ---------- Line of sight ----------
// Directions spread evenly over a sphere, the six straight ones first (they settle most spots at once).
const sphere = (n) => {
  const out = DIRS.map((d) => d.slice());
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), t = i * Math.PI * (3 - Math.sqrt(5));
    out.push([Math.cos(t) * r, y, Math.sin(t) * r]);
  }
  return out;
};
// Fewer directions for "can this spot still be seen at all" (it runs after every tap); a spot only seen
// through a pinhole that these miss fills in, which is fine. The square test (canSee, used by the
// checks) looks harder.
const OUT_DIRS = sphere(250);
const SIGHT_DIRS = sphere(600);
// Does a straight line from point o (inside cell `own`) along d leave the model's box without passing
// through a cube that blocks (placed or wrong)?
function rayOut(board, own, o, d, { lo, hi }) {
  const p = own.slice(), step = [], tMax = [], tD = [];
  for (let i = 0; i < 3; i++) {
    step[i] = Math.sign(d[i]);
    if (!d[i]) (tMax[i] = Infinity), (tD[i] = Infinity);
    else (tMax[i] = (p[i] + step[i] * 0.5 - o[i]) / d[i]), (tD[i] = Math.abs(1 / d[i]));
  }
  for (;;) {
    const a = tMax[0] < tMax[1] ? (tMax[0] < tMax[2] ? 0 : 2) : tMax[1] < tMax[2] ? 1 : 2;
    p[a] += step[a];
    tMax[a] += tD[a];
    if (p[a] < lo[a] || p[a] > hi[a]) return true;
    if (board.blocks(key(p[0], p[1], p[2]))) return false;
  }
}
// Can the empty spot k be seen from outside at all (from its middle, in any direction)?
// Each spot remembers the direction it was last seen from and tries that first (it usually still works).
const lastSeen = new WeakMap();
export function seesOut(board, k, box = board.box()) {
  const c = unkey(k);
  let mem = lastSeen.get(board);
  if (!mem) lastSeen.set(board, (mem = new Map()));
  const prev = mem.get(k);
  if (prev && rayOut(board, c, c, prev, box)) return true;
  const d = OUT_DIRS.find((d) => d !== prev && rayOut(board, c, c, d, box));
  if (d) mem.set(k, d);
  return !!d;
}
// Can this target square be seen, so a tap can land on it? The square is the face of `from` that faces
// `to`; look out from just in front of it.
export function canSee(board, t, box = board.box()) {
  const c = unkey(t.to);
  const o = c.map((v, i) => v - t.dir[i] * 0.45);
  return SIGHT_DIRS.some((d) => d[0] * t.dir[0] + d[1] * t.dir[1] + d[2] * t.dir[2] > 0.05 && rayOut(board, c, o, d, box));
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
// It must be one connected piece and solvable (one play-through of tools/check-solvable.mjs).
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
        const t = b.targets().find((t) => canSee(b, t)); // only squares that can be seen count
        if (!t) break;
        b.place(t.to, t.color);
      }
      if (!b.isDone()) problems.push('it cannot be built to the end with taps');
    }
  }
  return { ok: problems.length === 0, problems };
}
