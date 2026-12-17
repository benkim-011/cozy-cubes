// Design data and approval status (Design Studio).
// Three layers, later wins:
//   1. the placeholder models built in code (catalog.js) - always Draft
//   2. official designs baked into the game (designs.json, from a Studio export via tools/bake-designs.mjs)
//   3. edits and approvals made in the Studio on this device (localStorage, survives "Reset progress")
// Only Approved designs reach players (capsules, shelf collection). Discarded ones sit in the Studio's Discarded folder.
import baked from './designs.json' with { type: 'json' };

const KEY = 'cozycubes.designs';
export const DRAFT = 'draft';
export const APPROVED = 'approved';
export const DISCARDED = 'discarded'; // moved to the Studio's Discarded folder: kept, never shown to players

let local = null;
function store() {
  if (local) return local;
  try {
    local = JSON.parse(localStorage.getItem(KEY) || '{}');
  } catch {
    local = {};
  }
  local.designs = local.designs || {};
  local.names = local.names || {};
  local.names.models = local.names.models || {};
  local.names.series = local.names.series || {};
  local.sketches = local.sketches || [];
  local.custom = local.custom || []; // designs made from sketches: [{ id, series, name }]
  local.groups = local.groups || {}; // designs moved to another group (series): id -> series id
  local.newGroups = local.newGroups || []; // groups Ben made in the Studio: [{ id, name }]
  local.deleted = local.deleted || {}; // groups deleted (true) or brought back (false) on this device
  local.discardedWith = local.discardedWith || {}; // group id -> designs discarded along with it
  return local;
}
function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(store()));
  } catch (e) {
    console.warn('Could not save designs', e);
  }
  listeners.forEach((fn) => fn());
}
const listeners = new Set();
export const onDesignsChange = (fn) => listeners.add(fn);

const toMap = (obj) => new Map(Object.entries(obj));

// What a design is right now: { cubes: Map|null (null = use the code placeholder), status, edited, official }
export function designOf(id) {
  const b = baked.designs[id];
  const l = store().designs[id];
  const cubes = l && l.cubes ? toMap(l.cubes) : b && b.cubes ? toMap(b.cubes) : null;
  const status = (l && l.status) || (b && b.status) || DRAFT;
  return { cubes, status, edited: !!l, official: b ? 'baked' : 'placeholder' };
}

export function officialCubes(id) {
  const b = baked.designs[id];
  return b && b.cubes ? toMap(b.cubes) : null;
}

function entry(id) {
  const d = store().designs;
  return (d[id] = d[id] || {});
}

// Save edited cubes as this design's draft. Any edit puts an approved design back to Draft.
export function saveDraft(id, cubes) {
  const e = entry(id);
  e.cubes = Object.fromEntries(cubes);
  e.status = DRAFT;
  persist();
}
export function setStatus(id, status) {
  entry(id).status = status;
  persist();
}
// Throw away this device's edits and status for a design (back to the official version).
export function revert(id) {
  delete store().designs[id];
  persist();
}
// Names Ben gives in the Studio: kind is 'models' (a design's title) or 'series' (its group).
// Later wins: this device's rename, then the baked name, then the name in the code.
const bakedNames = baked.names || {};
export function nameOf(kind, id, fallback) {
  return store().names[kind][id] || (bakedNames[kind] && bakedNames[kind][id]) || fallback;
}
export function setName(kind, id, name) {
  store().names[kind][id] = name;
  persist();
}
export const localNames = () => JSON.parse(JSON.stringify(store().names));

// Free mode sketches (Ben: "make a free mode in the design studio so i can try things freely").
// Anything goes: all colours, no rules, saved on this device. Discarded ones go to the Discarded folder.
export const sketches = () => store().sketches;
export function newSketch() {
  const s = { id: `s${Date.now().toString(36)}`, name: `Sketch ${store().sketches.length + 1}`, cubes: {}, updated: Date.now() };
  store().sketches.unshift(s);
  persist();
  return s;
}
export function saveSketch(id, cubes) {
  const s = store().sketches.find((x) => x.id === id);
  if (!s) return;
  s.cubes = Object.fromEntries(cubes);
  s.updated = Date.now();
  persist();
}
export function updateSketch(id, fields) {
  const s = store().sketches.find((x) => x.id === id);
  if (s) Object.assign(s, fields);
  persist();
}

// Ben: "add the make this a design button". A sketch becomes a new Draft design in a group, with its
// own cubes; it then works like any other design (Edit, Test, Approve, rename, Discard).
export const customDesigns = () => store().custom;
export function makeDesign(sketch, seriesId) {
  const id = `c${Date.now().toString(36)}`;
  store().custom.push({ id, series: seriesId, name: sketch.name });
  store().designs[id] = { cubes: { ...sketch.cubes }, status: DRAFT };
  persist();
  return id;
}

// Ben: "i want to move a design to a different category". Which group a design is in: this device's
// move, else the baked one (designs.json groups), else where the code put it.
const bakedGroups = baked.groups || {};
export function groupOf(id, fallback) {
  const c = store().custom.find((x) => x.id === id);
  if (c) return c.series;
  return store().groups[id] || bakedGroups[id] || fallback;
}
export function moveDesign(id, seriesId) {
  const c = store().custom.find((x) => x.id === id);
  if (c) c.series = seriesId;
  else store().groups[id] = seriesId;
  persist();
}

// Ben: "i want to be able to create a new category too". New groups made in the Studio (plus baked ones).
export function newGroups() {
  const out = [...(baked.newGroups || [])];
  for (const g of store().newGroups) if (!out.some((x) => x.id === g.id)) out.push(g);
  return out;
}
export function addGroup(name) {
  const id = `g${Date.now().toString(36)}`;
  store().newGroups.push({ id, name });
  persist();
  return id;
}

// Ben: "i want to be able to delete categories". A deleted group is hidden everywhere (Studio, models
// list, capsules, shelf) but kept, so it can be brought back from the Discarded folder. Its designs are
// moved to another group or discarded first (Studio). This device's choice, else the baked one.
const bakedDeleted = new Set(baked.deletedGroups || []);
export function groupDeleted(id) {
  const l = store().deleted[id];
  return l === undefined ? bakedDeleted.has(id) : l;
}
// discarded: the designs discarded along with it, which come back with it on Restore.
// Each keeps the status it had (Approved stays Approved).
export function deleteGroup(id, discarded = []) {
  store().deleted[id] = true;
  const was = {};
  for (const d of discarded) {
    was[d] = designOf(d).status;
    entry(d).status = DISCARDED;
  }
  if (discarded.length) store().discardedWith[id] = was;
  persist();
}
export function restoreGroup(id) {
  store().deleted[id] = false;
  for (const [d, status] of Object.entries(store().discardedWith[id] || {})) {
    if (designOf(d).status === DISCARDED) entry(d).status = status;
  }
  delete store().discardedWith[id];
  persist();
}

// Load a Studio export: every design in it becomes this device's version.
export function importDesigns(json) {
  if (!json || json.format !== 1 || typeof json.designs !== 'object') throw new Error('Not a Cozy Cubes designs file');
  for (const [id, d] of Object.entries(json.designs)) {
    if (!d || typeof d.cubes !== 'object') continue;
    store().designs[id] = { cubes: d.cubes, status: [APPROVED, DISCARDED].includes(d.status) ? d.status : DRAFT };
    if (typeof d.series === 'string' && !store().custom.some((c) => c.id === id)) store().groups[id] = d.series;
  }
  for (const g of json.newGroups || []) {
    if (g && typeof g.id === 'string' && typeof g.name === 'string' && !store().newGroups.some((x) => x.id === g.id)) store().newGroups.push({ id: g.id, name: g.name.slice(0, 28) });
  }
  for (const kind of ['models', 'series']) {
    for (const [id, n] of Object.entries((json.names && json.names[kind]) || {})) {
      if (typeof n === 'string' && n.trim()) store().names[kind][id] = n.trim().slice(0, 28);
    }
  }
  if (Array.isArray(json.deletedGroups)) for (const id of json.deletedGroups) if (typeof id === 'string') store().deleted[id] = true;
  persist();
}

// This device's entry for a design, copied (null = none), and putting it back exactly ("Don't save").
export function snapshot(id) {
  const e = store().designs[id];
  return e ? JSON.parse(JSON.stringify(e)) : null;
}
export function restore(id, snap) {
  if (snap) store().designs[id] = JSON.parse(JSON.stringify(snap));
  else delete store().designs[id];
  persist();
}
