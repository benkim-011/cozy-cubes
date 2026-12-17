// Bakes a Design Studio export into the game as the official model data.
// Run: node tools/bake-designs.mjs "<path to cozy-cubes-designs-....json>"
// Checks every design (known model, real colours, one connected piece, buildable to the end with taps),
// then merges it into src/models/designs.json (designs not in the export are kept). Rebuild afterwards.
// Not needed for edits made on the dev server: those save into designs.json directly.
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
// Merge into the project's Studio file (src/models/designs.json); everything not in the export stays.
const target = new URL('../src/models/designs.json', import.meta.url);
const cur = JSON.parse(fs.readFileSync(target, 'utf8'));
for (const k of ['designs', 'groups', 'deleted', 'discardedWith']) cur[k] = cur[k] || {};
cur.names = cur.names || {};
for (const kind of ['models', 'series']) cur.names[kind] = cur.names[kind] || {};
for (const k of ['newGroups', 'custom', 'sketches']) cur[k] = cur[k] || [];
for (const id of cur.deletedGroups || []) cur.deleted[id] = true;
delete cur.deletedGroups;
Object.assign(cur.designs, out);
// Titles and group names (Ben's renames), only where they differ from the code's name.
for (const kind of ['models', 'series']) {
  for (const [id, n] of Object.entries((json.names && json.names[kind]) || {})) {
    if (typeof n === 'string' && n.trim()) cur.names[kind][id] = n.trim().slice(0, 28);
  }
}
// Which group each design is in (Ben's Studio moves), new groups and deleted groups.
for (const [id, d] of Object.entries(json.designs)) if (d && typeof d.series === 'string' && known.has(id)) cur.groups[id] = d.series;
for (const g of json.newGroups || []) if (g && g.id && g.name && !cur.newGroups.some((x) => x.id === g.id)) cur.newGroups.push({ id: g.id, name: g.name });
for (const id of json.deletedGroups || []) if (typeof id === 'string') cur.deleted[id] = true;
cur.format = 1;
cur.note = `Studio state. Last baked from ${file.split(/[\\/]/).pop()} on ${new Date().toISOString().slice(0, 10)}`;
fs.writeFileSync(target, JSON.stringify(cur, null, 1) + '\n');
console.log(`merged ${Object.keys(out).length} designs into src/models/designs.json`);
