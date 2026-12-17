// Bakes a Design Studio export into the game as the official model data.
// Run: node tools/bake-designs.mjs "<path to cozy-cubes-designs-....json>"
// Checks every design (known model, real colours, one connected piece, buildable to the end with taps),
// then writes src/models/designs.json. Rebuild afterwards (npx vite build).
import fs from 'fs';
import { COLORS } from '../src/colors.js';
import { allSeries } from '../src/models/catalog.js';
import { checkDesign } from '../src/game/board.js';

const file = process.argv[2];
if (!file) {
  console.error('usage: node tools/bake-designs.mjs <export.json>');
  process.exit(2);
}
const json = JSON.parse(fs.readFileSync(file, 'utf8'));
if (json.format !== 1 || typeof json.designs !== 'object') throw new Error('Not a Cozy Cubes designs export');
const known = new Set(allSeries().flatMap((s) => s.models.map((m) => m.id)));
const out = {};
let bad = 0;
for (const [id, d] of Object.entries(json.designs)) {
  if (!known.has(id)) {
    console.log(`skip  ${id}: not a model in the catalog`);
    continue;
  }
  const cubes = new Map(Object.entries(d.cubes || {}));
  const wrong = [...cubes.values()].filter((c) => !COLORS[c]);
  const res = checkDesign(cubes);
  const problems = [...res.problems, ...(wrong.length ? [`unknown colours: ${[...new Set(wrong)].join(', ')}`] : [])];
  const status = ['approved', 'discarded'].includes(d.status) ? d.status : 'draft';
  if (problems.length) {
    bad++;
    console.log(`BAD   ${id}: ${problems.join('; ')}`);
    continue;
  }
  out[id] = { status, cubes: Object.fromEntries([...cubes].sort()) };
  console.log(`ok    ${id}: ${cubes.size} cubes, ${status}`);
}
if (bad) {
  console.error(`${bad} design(s) have problems; nothing written.`);
  process.exit(1);
}
// Titles and group names from the Studio (Ben's renames).
const names = { models: {}, series: {} };
for (const kind of ['models', 'series']) {
  for (const [id, n] of Object.entries((json.names && json.names[kind]) || {})) {
    if (typeof n === 'string' && n.trim()) names[kind][id] = n.trim().slice(0, 28);
  }
}
// Which group each design is in (Ben's Studio moves).
const groups = {};
for (const [id, d] of Object.entries(json.designs)) if (d && typeof d.series === 'string') groups[id] = d.series;
const target = new URL('../src/models/designs.json', import.meta.url);
fs.writeFileSync(target, JSON.stringify({ format: 1, note: `Baked from ${file.split(/[\\/]/).pop()} on ${new Date().toISOString().slice(0, 10)}`, designs: out, names, groups, newGroups: (json.newGroups || []).filter((g) => g && g.id && g.name), deletedGroups: (json.deletedGroups || []).filter((id) => typeof id === 'string') }, null, 1) + '\n');
console.log(`wrote src/models/designs.json (${Object.keys(out).length} designs)`);
