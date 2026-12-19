// Where each finished model stands: on the island (the lobby) or in a cabinet. Ben: "from the cabinet you can
// tap on a model and send to the island. from the island, you can tap on the model and send to the cabinet
// (you can send to specific cabinets if you have multiple)."
//
// Every finished copy is one figure, "<id>" for the first and "<id>#2", "<id>#3" … for more copies. It is
// either on the island (st.island[figure] = { x, z, a } or {} until it gets a spot) or on a cabinet shelf,
// never both. New figures go to the island while there's room, else to a cabinet (syncShelves in screens.js
// puts anything that isn't on the island onto a shelf).
import { load, save } from './save.js';
import * as eco from './economy.js';
import { liveModels, getSeries } from '../models/catalog.js';

export const ISLAND_MAX = 20; // Ben: "make it big enough for about 20 models to move around"
const PER_SHELF = 5; // as in screens.js

// every finished figure, newest first (the order models were first built, then their copies)
export function figures() {
  const st = load();
  const live = new Map(liveModels().map((m) => [m.id, m]));
  const out = [];
  for (const id of Object.keys(st.built)) {
    const m = live.get(id);
    if (!m) continue;
    for (let k = 1; k <= eco.finishedCopies(id); k++) out.push({ fig: k === 1 ? id : `${id}#${k}`, m, k });
  }
  return out.reverse();
}
export const modelOf = (fig) => liveModels().find((m) => m.id === fig.split('#')[0]);
export const onIsland = (fig) => !!(load().island || {})[fig];
export const islandCount = () => Object.keys(load().island || {}).length;
export const islandFull = () => islandCount() >= ISLAND_MAX;
const onAShelf = (st, fig) => (st.shelves || []).some((q) => q.items.includes(fig));
const offShelves = (st, fig) => { for (const q of st.shelves || []) q.items = q.items.map((x) => (x === fig ? null : x)); };

// Keep st.island in step with the save. Called before the shelves are sorted out (syncShelves).
export function syncIsland() {
  const st = load();
  const all = figures();
  const valid = new Set(all.map((f) => f.fig));
  if (!st.island) {
    // an older save: the newest finished models (up to 20) move from the cabinet to the island
    st.island = {};
    for (const f of all.slice(0, ISLAND_MAX)) { st.island[f.fig] = {}; offShelves(st, f.fig); }
    // close up the gaps they left: each cabinet's shelves keep their order, packed from the top
    for (const cabId of new Set((st.shelves || []).map((q) => q.cabinet))) {
      const mine = st.shelves.filter((q) => q.cabinet === cabId);
      const items = mine.flatMap((q) => q.items).filter(Boolean);
      mine.forEach((q, k) => { q.items = Array.from({ length: PER_SHELF }, (_, i) => items[k * PER_SHELF + i] ?? null); });
      const keep = Math.max(1, Math.ceil(items.length / PER_SHELF));
      st.shelves = st.shelves.filter((q) => q.cabinet !== cabId || mine.indexOf(q) < keep);
    }
    st.islandSeen = [...valid];
  }
  for (const fig of Object.keys(st.island)) if (!valid.has(fig)) delete st.island[fig];
  // a figure we haven't seen before was just finished: to the island if there's room (oldest first)
  const seen = new Set(st.islandSeen || []);
  for (const f of [...all].reverse()) {
    if (seen.has(f.fig)) continue;
    seen.add(f.fig);
    if (!st.island[f.fig] && !onAShelf(st, f.fig) && !islandFull()) st.island[f.fig] = {};
  }
  st.islandSeen = [...seen];
  save();
}

export function cabinets() {
  const st = load();
  return st.cabinets && st.cabinets.length ? st.cabinets : [{ id: 'main', name: 'My cabinet' }];
}

// Off the island and onto the first free spot of a cabinet (a new shelf in it if they're all full).
export function sendToCabinet(fig, cabId = cabinets()[0].id) {
  const st = load();
  st.cabinets = cabinets();
  st.shelves = st.shelves || [];
  delete st.island[fig];
  offShelves(st, fig);
  let sh = st.shelves.find((q) => q.cabinet === cabId && q.items.includes(null));
  if (!sh) {
    sh = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: 'My shelf', tag: '', cabinet: cabId, items: Array(PER_SHELF).fill(null) };
    st.shelves.push(sh);
  }
  sh.items[sh.items.indexOf(null)] = fig;
  save();
}

// Out of the cabinet and onto the island (false if the island is full).
export function sendToIsland(fig) {
  const st = load();
  if (islandFull()) return false;
  offShelves(st, fig);
  st.island[fig] = {};
  save();
  return true;
}

// Where it stands on the island (x, z in island units, a = the way it faces); saved so a reload keeps it.
export function setSpot(fig, x, z, a) {
  const st = load();
  if (!st.island[fig]) return;
  st.island[fig] = { x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, a: Math.round(a * 100) / 100 };
}
export const saveSpots = () => save();

// For the info card: name, group, the day it was finished (kept from now on) and its piece count.
export function figureInfo(fig) {
  const m = modelOf(fig);
  if (!m) return null;
  const at = (load().finishedAt || {})[fig];
  const k = +(fig.split('#')[1] || 1);
  return {
    m,
    name: m.name,
    series: getSeries(m.series)?.name || '',
    built: at ? new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '',
    pieces: m.pieces,
    copy: k > 1 ? k : 0,
  };
}
