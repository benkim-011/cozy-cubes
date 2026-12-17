// Hollow models (Ben, 2026-12-17: "can you just change the models to accomodate this? and obviously nothing
// should be connected at the corner" / "earth is not hollow yet. there are still cubes that get completely buried").
// Every cube that can't be seen from outside is taken out, so every cube the player places stays visible.
// The cubes left must be one piece joined face to face (never only at an edge or corner); see hollow().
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

const visibleOnly = (cubes) => {
  const air = outsideAir(cubes);
  return new Map([...cubes].filter(([k]) => nbrs(k).some((n) => air.has(n))));
};

// Join split parts: from the biggest part, fill the shortest way through outside air to another part.
// The new cubes sit on the outside, so they are visible; each takes the colour of the cube it grows from.
function bridge(out) {
  for (let guard = 0; guard < 300; guard++) {
    const parts = pieces(out).sort((a, b) => b.size - a.size);
    if (parts.length <= 1) return true;
    const air = outsideAir(out);
    const main = parts[0];
    const prev = new Map([...main].map((k) => [k, null]));
    const queue = [...main];
    let hit = null;
    for (let i = 0; i < queue.length && !hit; i++) {
      for (const n of nbrs(queue[i])) {
        if (prev.has(n)) continue;
        if (out.has(n)) { if (!main.has(n)) { hit = queue[i]; break; } continue; }
        if (!air.has(n)) continue;
        prev.set(n, queue[i]);
        queue.push(n);
      }
    }
    if (!hit) return false;
    const path = [];
    for (let k = hit; k && !out.has(k); k = prev.get(k)) path.push(k);
    for (const k of path.reverse()) out.set(k, out.get(prev.get(k)));
  }
  return false;
}

// Ben: "this is the kind of thing we need to avoid": a hidden cube kept only to join two parts got sealed
// in mid-build and could never be placed. So no hidden cubes at all: every cube touches the outside air,
// and parts that would meet only at an edge or corner are joined by a cube on the outside instead.
export function hollow(cubes) {
  let out = new Map(cubes);
  for (let round = 0; round < 300; round++) {
    const seen = visibleOnly(out);
    if (seen.size === out.size && pieces(out).length === 1) return out;
    out = seen;
    if (!bridge(out)) break;
  }
  return out;
}
