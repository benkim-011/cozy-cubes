// Plays every model to the end, many times in different orders, and fails if one can get stuck.
// Ben: "if we're indicating holes then they won't automatically be filled and the pieces would be the
// promised quantity of pieces to the user" / "you get to the hidden one by erasing". Nothing fills in by
// itself, so a spot that gets closed in or hidden is a hole the player erases down to. Each run taps only
// squares that can be seen (canSee) and digs to holes when it must (playThrough). Must hold:
//   - bottom up (layer by layer, a good builder): finishes with no holes and no erasing;
//   - every other order (first square, top down, shuffled): finishes, erasing where needed.
// Usage: node tools/check-solvable.mjs [name filter] [shuffled runs per model, default 4]
import { allModels } from '../src/models/catalog.js';
import { playThrough } from '../src/game/board.js';
import { unkey } from '../src/models/voxel.js';

const filter = (process.argv[2] || '').toLowerCase();
const RUNS = Number(process.argv[3] ?? 4);

function rng(seed) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}
const y = (t) => unkey(t.to)[1];
const orders = [
  ['bottom up', () => (ts) => ts.reduce((a, b) => (y(b) < y(a) ? b : a)), true],
  ['first', () => (ts) => ts[0]],
  ['top down', () => (ts) => ts.reduce((a, b) => (y(b) > y(a) ? b : a))],
  ...Array.from({ length: RUNS }, (_, i) => [`shuffle ${i + 1}`, () => { const r = rng(i + 1); return (ts) => ts[Math.floor(r() * ts.length)]; }]),
];

let bad = 0, count = 0;
for (const m of allModels()) {
  if (filter && !m.name.toLowerCase().includes(filter)) continue;
  count++;
  const fails = [], notes = [];
  for (const loose of [false, true])
    for (const [name, make, good] of orders) {
      const r = playThrough(m.cubes, make(), { loose });
      const tag = `${loose ? 'blocky' : 'game'} ${name}`;
      if (!r.done) fails.push(`${tag}: ${r.why}`);
      else if (good && r.holesMade) fails.push(`${tag}: a good builder made ${r.holesMade} hole(s)`);
      else if (r.taps !== m.pieces - 1 + r.erased) fails.push(`${tag}: ${r.taps} taps for ${m.pieces} pieces (first one given) and ${r.erased} erased`);
      else if (r.erased && !loose) notes.push(`${name} ${r.holesMade} holes/${r.erased} erased`);
    }
  if (fails.length) bad++;
  console.log(`${fails.length ? 'STUCK' : 'ok   '} ${m.name}: ${m.pieces} pieces (${m.size})${notes.length ? ' · ' + notes.join(', ') : ''}`);
  for (const f of fails.slice(0, 3)) console.log('        ' + f);
}
console.log(`${count - bad}/${count} models ok (${orders.length} orders each, in the game and the blocky app)`);
process.exit(bad ? 1 : 0);
