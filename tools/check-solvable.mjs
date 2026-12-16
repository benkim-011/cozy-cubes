// Plays every model to the end by always placing the first live target. Fails if any model gets stuck.
import { allModels } from '../src/models/catalog.js';
import { PuzzleBoard } from '../src/game/board.js';
let bad = 0;
for (const m of allModels()) {
  const b = new PuzzleBoard(m.cubes);
  let hiddenTotal = 0, steps = 0;
  while (!b.isDone()) {
    const t = b.targets()[0];
    if (!t) break;
    hiddenTotal += b.place(t.to, t.color).hidden.length; steps++;
  }
  const ok = b.isDone();
  if (!ok) bad++;
  console.log(`${ok ? 'ok   ' : 'STUCK'} ${m.name}: ${m.pieces} pieces (${m.size}), ${steps} taps, ${b.inside.size} inside, colours ${b.colors().join(' ')}${ok ? '' : ' placed ' + b.placed.size}`);
}
process.exit(bad ? 1 : 0);
