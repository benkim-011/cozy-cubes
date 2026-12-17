// Hollow models (Ben, 2026-12-17: "can you just change the models to accomodate this? and obviously nothing
// should be connected at the corner" / "earth is not hollow yet. there are still cubes that get completely buried").
// Every cube that can't be seen from outside is taken out, so every cube the player places stays visible.
// The cubes left must be one piece joined face to face (never only at an edge or corner), so a few hidden
// cubes stay where they are needed to connect.
import { key, unkey } from './voxel.js';

const DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const nbrs = (k) => {
  const [x, y, z] = unkey(k);
  return DIRS.map(([a, b, c]) => key(x + a, y + b, z + c));
};

// The groups of cubes joined face to face.
export function pieces(cubes) {
  const left = new Set(cubes.keys());
  const out = [];
  while (left.size) {
    const first = left.values().next().value;
    const part = new Set([first]);
    left.delete(first);
    const stack = [first];
    while (stack.length) {
      for (const n of nbrs(stack.pop())) if (left.has(n)) (left.delete(n), part.add(n), stack.push(n));
    }
    out.push(part);
  }
  return out;
}

// Empty cells reachable from outside the model (inside a box one cube bigger all round).
export function outsideAir(cubes) {
  const pts = [...cubes.keys()].map(unkey);
  const lo = [0, 1, 2].map((i) => Math.min(...pts.map((p) => p[i])) - 1);
  const hi = [0, 1, 2].map((i) => Math.max(...pts.map((p) => p[i])) + 1);
  const inBox = (k) => unkey(k).every((v, i) => v >= lo[i] && v <= hi[i]);
  const start = key(lo[0], lo[1], lo[2]);
  const air = new Set([start]);
  const stack = [start];
  while (stack.length) {
    for (const n of nbrs(stack.pop())) if (!air.has(n) && !cubes.has(n) && inBox(n)) (air.add(n), stack.push(n));
  }
  return air;
}

// 1. Keep only cubes that touch outside air (the ones you can see).
// 2. Where that leaves parts touching only at an edge or corner, put back the fewest hidden cubes needed to
//    join them face to face. Those few connector cubes are the only ones that end up covered.
export function hollow(cubes) {
  const air = outsideAir(cubes);
  const out = new Map([...cubes].filter(([k]) => nbrs(k).some((n) => air.has(n))));
  if (out.size === 0) return new Map(cubes);
  for (let guard = 0; guard < 300; guard++) {
    const parts = pieces(out).sort((a, b) => b.size - a.size);
    if (parts.length <= 1) break;
    const main = parts[0];
    const prev = new Map([...main].map((k) => [k, null]));
    const queue = [...main];
    let hit = null;
    for (let i = 0; i < queue.length && !hit; i++) {
      for (const n of nbrs(queue[i])) {
        if (prev.has(n) || !cubes.has(n)) continue; // only through the model's own (hidden) cubes
        prev.set(n, queue[i]);
        if (out.has(n)) { hit = queue[i]; break; }
        queue.push(n);
      }
    }
    if (!hit) break;
    for (let k = hit; k && !out.has(k); k = prev.get(k)) out.set(k, cubes.get(k));
  }
  return out;
}
