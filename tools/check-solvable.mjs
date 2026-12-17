// Plays every model to the end, many times in different orders, and fails if one can get stuck.
// Ben (sundae): "i think there are some spaces under the ice cream that i couldn't reach after i completed
// everything." The old check always tapped the first target, seen or not, so a square hidden down a
// one-cube tunnel still counted. Now a square only counts if it can be seen from some angle (canSee),
// and the model is played in several orders: the first target, bottom up, top down, and shuffled ones.
// Usage: node tools/check-solvable.mjs [name filter] [shuffled runs per model, default 12]
import { allModels } from '../src/models/catalog.js';
import { PuzzleBoard, canSee } from '../src/game/board.js';
import { unkey } from '../src/models/voxel.js';

const filter = (process.argv[2] || '').toLowerCase();
const RUNS = Number(process.argv[3] || 12);

function rng(seed) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}
const orders = [
  ['first', () => (ts) => ts[0]],
  ['bottom up', () => (ts) => ts.reduce((a, b) => (unkey(b.to)[1] < unkey(a.to)[1] ? b : a))],
  ['top down', () => (ts) => ts.reduce((a, b) => (unkey(b.to)[1] > unkey(a.to)[1] ? b : a))],
  ...Array.from({ length: RUNS }, (_, i) => [`shuffle ${i + 1}`, () => { const r = rng(i + 1); return (ts) => ts[Math.floor(r() * ts.length)]; }]),
];

// Plays one order. Returns null when it finishes, else what went wrong.
function play(m, pick, loose) {
  const b = new PuzzleBoard(m.cubes, [], { loose });
  for (;;) {
    if (b.isDone()) return null;
    // Pick in this order's way, skipping squares that can't be seen.
    const all = b.targets();
    const ts = all.slice();
    let t = null;
    while (ts.length && !t) {
      const c = pick(ts);
      if (canSee(b, c)) t = c;
      else ts.splice(ts.indexOf(c), 1);
    }
    if (!t) {
      const left = [...m.cubes.keys()].filter((k) => !b.placed.has(k));
      return `stuck with ${left.length} left (${all.length ? 'squares there but none can be seen' : 'no squares'}): ${left.slice(0, 6).join(' ')}`;
    }
    if (!b.place(t.to, t.color)) return `could not place ${t.to}`;
  }
}

let bad = 0, count = 0;
for (const m of allModels()) {
  if (filter && !m.name.toLowerCase().includes(filter)) continue;
  count++;
  const fails = [];
  for (const loose of [false, true])
    for (const [name, make] of orders) {
      const why = play(m, make(), loose);
      if (why) fails.push(`${loose ? 'blocky' : 'game'} ${name}: ${why}`);
    }
  const b = new PuzzleBoard(m.cubes);
  if (fails.length) bad++;
  console.log(`${fails.length ? 'STUCK' : 'ok   '} ${m.name}: ${m.pieces} pieces (${m.size}), ${b.inside.size} inside, colours ${b.colors().join(' ')}`);
  for (const f of fails.slice(0, 3)) console.log('        ' + f);
}
console.log(`${count - bad}/${count} models ok (${orders.length} orders each, in the game and the blocky app)`);
process.exit(bad ? 1 : 0);
