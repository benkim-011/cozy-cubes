// Design data and approval status (Design Studio).
// Layers, later wins:
//   1. the placeholder models built in code (catalog.js) - always Draft
//   2. the project's Studio file, src/models/designs.json: every design edit, status, rename, move,
//      new or deleted group, sketch. This is the one source of truth.
//   3. only where there is no dev server (GitHub Pages, the phone, a dist file): edits made in that
//      browser, kept in its localStorage and shown with a note that they stay there.
// Ben: changes lived in one browser at one address, so other ports, the phone and the work PC showed the
// old setup. On the dev server (localhost or the office link) every Studio change is now written straight
// into designs.json (tools/studio-save-plugin.mjs), so every port agrees and a commit + push carries it.
// Only Approved designs reach players (capsules, shelf collection). Discarded ones sit in the Studio's Discarded folder.
import baked from './designs.json' with { type: 'json' };

const KEY = 'cozycubes.designs';
export const DRAFT = 'draft';
export const APPROVED = 'approved';
export const DISCARDED = 'discarded'; // moved to the Studio's Discarded folder: kept, never shown to players

// Fill in missing parts (older files had deletedGroups as a list).
function normalise(o) {
  o = o && typeof o === 'object' ? o : {};
  o.format = 1;
  o.designs = o.designs || {};
  o.names = o.names || {};
  o.names.models = o.names.models || {};
  o.names.series = o.names.series || {};
  o.sketches = o.sketches || [];
  o.custom = o.custom || []; // designs made from sketches: [{ id, series, name }]
  o.groups = o.groups || {}; // designs moved to another group (series): id -> series id
  o.newGroups = o.newGroups || []; // groups Ben made in the Studio: [{ id, name }]
  o.deleted = o.deleted || {}; // groups deleted (true) or brought back (false)
  for (const id of o.deletedGroups || []) if (o.deleted[id] === undefined) o.deleted[id] = true;
  delete o.deletedGroups;
  o.discardedWith = o.discardedWith || {}; // group id -> { design id: status before } discarded with it
  return o;
}

// Is there a dev server with the Studio save endpoint? Then read the file as it is on disk now.
function getJSON(url) {
  try {
    const x = new XMLHttpRequest();
    x.open('GET', url, false); // once, at start, dev server only
    x.send();
    return x.status === 200 ? JSON.parse(x.responseText) : null;
  } catch {
    return null;
  }
}
const devState = typeof window !== 'undefined' && import.meta.env && import.meta.env.DEV ? getJSON('/__studio/state') : null;
export const savesToProject = !!devState;
const base = normalise(devState || JSON.parse(JSON.stringify(baked)));
const committed = savesToProject ? normalise(getJSON('/__studio/committed')) : null;

// This browser's own edits (only where there is no dev server). On the dev server the store IS the file.
let local = null;
function store() {
  if (savesToProject) return base;
  if (local) return local;
  try {
    local = JSON.parse(localStorage.getItem(KEY) || '{}');
  } catch {
    local = {};
  }
  return (local = normalise(local));
}
// Save: on the dev server, the whole state goes to designs.json (one write at a time, in order).
let saving = Promise.resolve();
function persist() {
  if (savesToProject) {
    const body = JSON.stringify(base);
    saving = saving.then(() => fetch('/__studio/save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }))
      .then((r) => { if (!r.ok) throw new Error(`save failed (${r.status})`); })
      .catch((e) => {
        console.error('Could not save the Studio file', e);
        try { localStorage.setItem(`${KEY}.unsaved`, body); } catch {}
      });
  } else {
    try {
      localStorage.setItem(KEY, JSON.stringify(store()));
    } catch (e) {
      console.warn('Could not save designs', e);
    }
  }
  listeners.forEach((fn) => fn());
}
export const flushSaves = () => saving;
const listeners = new Set();
export const onDesignsChange = (fn) => listeners.add(fn);

const toMap = (obj) => new Map(Object.entries(obj));
const sortCubes = (cubes) => Object.fromEntries([...cubes].sort((a, b) => (a[0] < b[0] ? -1 : 1)));
const same = (a, b) => JSON.stringify(a || null) === JSON.stringify(b || null);
// This browser's layer (null on the dev server, where everything is in the file).
const mine = () => (savesToProject ? null : store());

// What a design is right now: { cubes: Map|null (null = use the code placeholder), status, edited, official }
// edited: on the dev server, changed since the last commit; elsewhere, changed in this browser.
export function designOf(id) {
  const b = base.designs[id];
  const l = mine() && mine().designs[id];
  const cubes = l && l.cubes ? toMap(l.cubes) : b && b.cubes ? toMap(b.cubes) : null;
  const status = (l && l.status) || (b && b.status) || DRAFT;
  const edited = savesToProject ? !same(b, committed.designs[id]) : !!l;
  return { cubes, status, edited, official: b && b.cubes ? 'baked' : 'placeholder' };
}

export function officialCubes(id) {
  const b = (savesToProject ? committed : base).designs[id];
  return b && b.cubes ? toMap(b.cubes) : null;
}

function entry(id) {
  const d = store().designs;
  return (d[id] = d[id] || {});
}

// Save edited cubes as this design's draft. Any edit puts an approved design back to Draft.
export function saveDraft(id, cubes) {
  const e = entry(id);
  e.cubes = sortCubes(cubes);
  e.status = DRAFT;
  persist();
}
export function setStatus(id, status) {
  entry(id).status = status;
  persist();
}
// Revert: on the dev server, back to how the design was at the last commit; elsewhere, throw away this
// browser's changes (back to the project's version).
export function revert(id) {
  if (savesToProject) {
    if (committed.designs[id]) base.designs[id] = JSON.parse(JSON.stringify(committed.designs[id]));
    else delete base.designs[id];
  } else delete store().designs[id];
  persist();
}
// Names Ben gives in the Studio: kind is 'models' (a design's title) or 'series' (its group).
export function nameOf(kind, id, fallback) {
  return (mine() && mine().names[kind][id]) || base.names[kind][id] || fallback;
}
export function setName(kind, id, name) {
  store().names[kind][id] = name;
  persist();
}
export const localNames = () => JSON.parse(JSON.stringify({ models: { ...base.names.models, ...(mine() ? mine().names.models : {}) }, series: { ...base.names.series, ...(mine() ? mine().names.series : {}) } }));

// Free mode sketches (Ben: "make a free mode in the design studio so i can try things freely").
// Anything goes: all colours, no rules. Discarded ones go to the Discarded folder.
// Off the dev server, the project's sketches show too; changing one copies it into this browser.
export const sketches = () => (mine() ? [...mine().sketches, ...base.sketches.filter((b) => !mine().sketches.some((s) => s.id === b.id))] : base.sketches);
function ownSketch(id) {
  let s = store().sketches.find((x) => x.id === id);
  if (!s && mine()) {
    const b = base.sketches.find((x) => x.id === id);
    if (b) store().sketches.push((s = JSON.parse(JSON.stringify(b))));
  }
  return s;
}
export function newSketch() {
  const s = { id: `s${Date.now().toString(36)}`, name: `Sketch ${sketches().length + 1}`, cubes: {}, updated: Date.now() };
  store().sketches.unshift(s);
  persist();
  return s;
}
export function saveSketch(id, cubes) {
  const s = ownSketch(id);
  if (!s) return;
  s.cubes = sortCubes(cubes);
  s.updated = Date.now();
  persist();
}
export function updateSketch(id, fields) {
  const s = ownSketch(id);
  if (s) Object.assign(s, fields);
  persist();
}

// Ben: "add the make this a design button". A sketch becomes a new Draft design in a group, with its
// own cubes; it then works like any other design (Edit, Test, Approve, rename, Discard).
export const customDesigns = () => (mine() ? [...base.custom.filter((b) => !mine().custom.some((c) => c.id === b.id)), ...mine().custom] : base.custom);
export function makeDesign(sketch, seriesId) {
  const id = `c${Date.now().toString(36)}`;
  store().custom.push({ id, series: seriesId, name: sketch.name });
  store().designs[id] = { cubes: { ...sketch.cubes }, status: DRAFT };
  persist();
  return id;
}

// Ben: "i want to move a design to a different category". Which group a design is in: this browser's
// move (off the dev server), else the project's, else where the code put it.
export function groupOf(id, fallback) {
  const l = mine();
  const lc = l && l.custom.find((x) => x.id === id);
  if (lc) return lc.series;
  if (l && l.groups[id]) return l.groups[id];
  const bc = base.custom.find((x) => x.id === id);
  if (bc) return bc.series;
  return base.groups[id] || fallback;
}
export function moveDesign(id, seriesId) {
  const c = store().custom.find((x) => x.id === id);
  if (c) c.series = seriesId;
  else store().groups[id] = seriesId;
  persist();
}

// Ben: "i want to be able to create a new category too". New groups made in the Studio.
export function newGroups() {
  const out = [...base.newGroups];
  for (const g of mine() ? mine().newGroups : []) if (!out.some((x) => x.id === g.id)) out.push(g);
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
// moved to another group or discarded first (Studio).
export function groupDeleted(id) {
  const l = mine() ? mine().deleted[id] : undefined;
  return l === undefined ? !!base.deleted[id] : !!l;
}
// discarded: the designs discarded along with it, which come back with it on Restore, each in the
// status it had (Approved stays Approved).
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
  const was = { ...(base.discardedWith[id] || {}), ...((mine() && mine().discardedWith[id]) || {}) };
  for (const [d, status] of Object.entries(was)) {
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

// Edits saved in this browser before the Studio saved into the project (dev server only). The Studio
// offers once to move them into the project, or to set them aside. Either way the old copy is kept
// in this browser under another name, so nothing is lost.
function readOld() {
  if (!savesToProject) return null;
  try {
    const o = JSON.parse(localStorage.getItem(KEY) || 'null');
    return o && typeof o === 'object' ? normalise(o) : null;
  } catch {
    return null;
  }
}
export function oldLocalEdits() {
  const o = readOld();
  if (!o) return null;
  const n = { designs: Object.keys(o.designs).length, renames: Object.keys(o.names.models).length + Object.keys(o.names.series).length, moves: Object.keys(o.groups).length,
    groups: o.newGroups.length, sketches: o.sketches.length, deleted: Object.keys(o.deleted).length };
  return Object.values(n).some((v) => v) ? n : null;
}
function setAside(suffix) {
  try {
    localStorage.setItem(`${KEY}.${suffix}-${new Date().toISOString().slice(0, 10)}`, localStorage.getItem(KEY));
    localStorage.removeItem(KEY);
  } catch {}
}
export function moveOldEdits() {
  const o = readOld();
  if (!o) return;
  for (const [id, d] of Object.entries(o.designs)) base.designs[id] = { ...(base.designs[id] || {}), ...d };
  for (const kind of ['models', 'series']) Object.assign(base.names[kind], o.names[kind]);
  Object.assign(base.groups, o.groups);
  Object.assign(base.deleted, o.deleted);
  Object.assign(base.discardedWith, o.discardedWith);
  for (const key of ['newGroups', 'custom', 'sketches']) {
    for (const x of o[key]) {
      const i = base[key].findIndex((y) => y.id === x.id);
      if (i >= 0) base[key][i] = x;
      else base[key].push(x);
    }
  }
  persist();
  setAside('moved');
}
export function ignoreOldEdits() {
  setAside('set-aside');
  listeners.forEach((fn) => fn());
}
