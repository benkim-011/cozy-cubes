// Hollow models (Ben, 2026-12-17: "can you just change the models to accomodate this? and obviously
// nothing should be connected at the corner").
// Every cube buried on all six sides is taken out, so every cube the player places can be seen.
// The cubes left must still be one piece joined face to face: where taking a buried cube out would split
// the model (parts touching only at an edge or corner), the fewest buried cubes needed to rejoin it go back.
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

export function hollow(cubes) {
  const buried = new Set([...cubes.keys()].filter((k) => nbrs(k).every((n) => cubes.has(n))));
  const out = new Map([...cubes].filter(([k]) => !buried.has(k)));
  if (out.size === 0) return new Map(cubes);
  // Rejoin split parts: from the biggest part, find the shortest way through buried cubes to another part.
  for (let guard = 0; guard < 200; guard++) {
    const parts = pieces(out).sort((a, b) => b.size - a.size);
    if (parts.length <= 1) break;
    const main = parts[0];
    const prev = new Map([...main].map((k) => [k, null]));
    const queue = [...main];
    let hit = null;
    for (let i = 0; i < queue.length && !hit; i++) {
      for (const n of nbrs(queue[i])) {
        if (prev.has(n) || !cubes.has(n)) continue;
        prev.set(n, queue[i]);
        if (out.has(n)) { hit = queue[i]; break; } // reached another part; walk back through buried cubes
        queue.push(n);
      }
    }
    if (!hit) break;
    for (let k = hit; k && !out.has(k); k = prev.get(k)) out.set(k, cubes.get(k));
  }
  return out;
}
