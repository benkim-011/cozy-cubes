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
  // Rules ported from the original 009 build (FP / Kf / GP), changed by Ben:
  // "if we're indicating holes then they won't automatically be filled and the pieces would be the promised
  // quantity of pieces to the user." The player places every cube, inside ones too; nothing fills in by
  // itself, so the piece count on the card is the number of taps. A model spot that gets closed in, or can
  // no longer be seen from any angle, is a HOLE (holes()): it is marked through the cubes in front, and
  // the player erases down to it ("you get to the hidden one by erasing").
  // opts.loose (blocky app). Ben: "make it so that you can place wrong cubes so the player needs to look at
  // the color that needs to be placed." Loose: any color can go on any square, and a wrong color stays
  // as a wrong cube (this.wrong) until erased. Without loose (the game) only the right color goes on.
  constructor(cubes, placedKeys = [], opts = {}) {
    this.loose = !!opts.loose;
    this.wrong = new Map(); // loose: key -> the wrong color put there
    this.cubes = cubes; // Map key -> color
    // "Inside" cubes: all six neighbours are part of the model. Only used to pick the start cube.
    this.inside = new Set([...cubes.keys()].filter((k) => DIRS.every((d) => cubes.has(add(k, d)))));
    this.start = this.pickStart();
    this.placed = new Set([this.start, ...placedKeys.filter((k) => cubes.has(k))]);
  }
  // The first cube: bottom layer, closest to the middle (the original stored a start cube per figure),
  // preferably on the outside.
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
  // Erase (Ben: "There should be an erase button when building models too"): any placed or wrong cube
  // except the first. Returns the keys taken out, or null.
  canRemove(k) {
    return this.wrong.has(k) || (this.placed.has(k) && k !== this.start);
  }
  remove(k) {
    if (!this.canRemove(k)) return null;
    if (!this.wrong.delete(k)) this.placed.delete(k);
    this.ver = (this.ver || 0) + 1;
    return [k];
  }
  // Empty or unplaced cells reachable from outside the model's box.
  airCells() {
    const { lo, hi } = this.box();
    const air = new Set([key(...lo)]);
    const stack = [lo];
    while (stack.length) {
      const p = stack.pop();
      for (const d of DIRS) {
        const q = [p[0] + d[0], p[1] + d[1], p[2] + d[2]];
        if (q.some((v, i) => v < lo[i] || v > hi[i])) continue;
        const k = key(...q);
        if (air.has(k) || this.blocks(k)) continue;
        air.add(k);
        stack.push(q);
      }
    }
    return air;
  }
  // Holes: empty model spots that are closed in, or that no straight line of sight reaches any more
  // (Ben on the sundae: "spaces under the ice cream that i couldn't reach"). Only a spot with a cube next
  // to it can be one. Placing cubes only ever adds holes; erasing opens them up again.
  holes() {
    const sig = `${this.placed.size}:${this.wrong.size}:${this.ver || 0}`;
    if (this._holes && this._holesFor === this.placed && this._holesWrong === this.wrong && this._holesSig === sig) return this._holes;
    const air = this.airCells();
    const box = this.box();
    const out = [];
    for (const k of this.cubes.keys()) {
      if (this.blocks(k) || !DIRS.some((d) => this.blocks(add(k, d)))) continue;
      if (!air.has(k) || !seesOut(this, k, box)) out.push(k);
    }
    Object.assign(this, { _holes: out, _holesFor: this.placed, _holesWrong: this.wrong, _holesSig: sig });
    return out;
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
  // Every target square (original Kf): a face of a placed cube with an empty model spot behind it.
  targets() {
    const out = [];
    for (const from of this.placed) {
      DIRS.forEach((d) => {
        const to = add(from, d);
        if (this.cubes.has(to) && !this.blocks(to)) out.push({ from, dir: d, to, color: this.cubes.get(to) });
      });
    }
    return out;
  }
  canPlace(to, color) {
    if (!this.cubes.has(to) || this.blocks(to) || !DIRS.some((d) => this.placed.has(add(to, d)))) return false;
    return this.loose || this.cubes.get(to) === color;
  }
  // Original GP(), without the automatic cubes. hidden stays empty (kept for the callers).
  place(to, color) {
    if (!this.canPlace(to, color)) return null;
    this.ver = (this.ver || 0) + 1;
    if (this.loose && this.cubes.get(to) !== color) {
      this.wrong.set(to, color);
      return { hidden: [], done: false, wrong: true };
    }
    this.placed.add(to);
    return { hidden: [], done: this.isDone() };
  }
  // Every cube counts, so the counter goes up by one per tap and ends at the piece count.
  progress() {
    return { done: this.placed.size, total: this.cubes.size };
  }
  // Wrong cubes closed in on every side (Ben: "you can trap wrong cubes ... make the red x visible through
  // the other cubes"). They are never swapped for the right color: the player erases down to them.
  trappedWrong() {
    return [...this.wrong.keys()].filter((k) => DIRS.every((d) => {
      const n = add(k, d);
      return this.placed.has(n) || this.wrong.has(n);
    }));
  }
  // The color shown at a spot: a wrong cube's color, else the model's.
  colorAt(k) {
    return this.wrong.get(k) || this.cubes.get(k);
  }
  isDone() {
    return this.placed.size === this.cubes.size;
  }
  // Cubes left for the player to place, by color.
  remaining() {
    const r = {};
    for (const [k, c] of this.cubes) if (!this.placed.has(k)) r[c] = (r[c] || 0) + 1;
    return r;
  }
  colors() {
    // Colors in order of first appearance from the bottom up, so the palette feels natural.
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

// Free build limits: a phone stays smooth, and a build can't run off forever.
export const FREE_MAX_CUBES = 4000;
export const FREE_REACH = 24; // cubes go at most 24 out from the first one in each direction

export class FreeBoard {
  colorAt(k) {
    return this.cubes.get(k);
  }
  constructor(cubes) {
    this.cubes = new Map(cubes && cubes.size ? cubes : [[key(0, 0, 0), 'white']]);
  }
  full() {
    return this.cubes.size >= FREE_MAX_CUBES;
  }
  canPlace(to) {
    if (this.cubes.has(to) || this.full()) return false;
    const [x, y, z] = unkey(to);
    return Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) <= FREE_REACH;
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

// Plays a model to the end like a player: taps only squares that can be seen, chosen by pick(targets),
// and when only holes are left, erases the cubes straight above one (else beside it) to reach it, then
// fills it. Returns { done, taps, erased, holesMade, why }. Used by the Studio check and check-solvable.
export function playThrough(cubes, pick = (ts) => ts[0], opts = {}) {
  const b = new PuzzleBoard(cubes, [], { loose: opts.loose });
  const maxSteps = cubes.size * 12;
  let taps = 0, erased = 0, holesMade = 0, focus = null, seenHoles = 0;
  const dist = (k) => { const a = unkey(k), f = unkey(focus); return Math.abs(a[0] - f[0]) + Math.abs(a[1] - f[1]) + Math.abs(a[2] - f[2]); };
  for (let step = 0; step < maxSteps; step++) {
    if (b.isDone()) return { done: true, taps, erased, holesMade };
    const holes = b.holes();
    if (holes.length > seenHoles) holesMade += holes.length - seenHoles;
    seenHoles = holes.length;
    if (focus && b.blocks(focus)) focus = null;
    // Squares that can be seen, picked this run's way (near the hole being dug to, while digging).
    let ts = b.targets();
    if (focus) ts = ts.sort((x, y) => dist(x.to) - dist(y.to));
    let t = null;
    while (ts.length && !t) {
      const c = focus ? ts[0] : pick(ts);
      if (canSee(b, c)) t = c;
      else ts.splice(ts.indexOf(c), 1);
    }
    if (t) {
      if (!b.place(t.to, t.color)) return { done: false, taps, erased, holesMade, why: `could not place ${t.to}` };
      taps++;
      continue;
    }
    if (!holes.length) return { done: false, taps, erased, holesMade, why: `stuck with no squares: ${[...cubes.keys()].filter((k) => !b.placed.has(k)).slice(0, 6).join(' ')}` };
    // Dig: take out every cube between the hole and the outside along one straight line.
    const h = focus && !b.blocks(focus) ? focus : holes[0];
    const [hx, hy, hz] = unkey(h);
    const { lo, hi } = b.box();
    let dug = false;
    for (const [dx, dy, dz] of [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0]]) {
      const line = [];
      for (let x = hx + dx, y = hy + dy, z = hz + dz; x >= lo[0] && x <= hi[0] && y >= lo[1] && y <= hi[1] && z >= lo[2] && z <= hi[2]; x += dx, y += dy, z += dz) {
        const k = key(x, y, z);
        if (b.blocks(k)) line.push(k);
      }
      if (line.some((k) => !b.canRemove(k))) continue;
      for (const k of line) b.remove(k);
      erased += line.length;
      dug = true;
      break;
    }
    if (!dug) return { done: false, taps, erased, holesMade, why: `could not dig to the hole at ${h}` };
    focus = h;
  }
  return { done: false, taps, erased, holesMade, why: 'took too long' };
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
      // Built layer by layer from the bottom, a good builder never has to dig for a hole.
      const lowest = (ts) => ts.reduce((a, c) => (unkey(c.to)[1] < unkey(a.to)[1] ? c : a));
      const r = playThrough(cubes, lowest);
      if (!r.done) problems.push(`it cannot be built to the end with taps (${r.why})`);
      else if (r.holesMade) problems.push('building it layer by layer from the bottom leaves covered holes');
    }
  }
  return { ok: problems.length === 0, problems };
}
