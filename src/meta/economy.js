// Coins, capsules, dust and sets. Soft currency only: nothing here ever uses real money.
import { allModels, getModel, getSeries, SERIES, SIZES, STARTER_COLORS } from '../models/catalog.js';
import { load, save, today } from './save.js';

// Starting numbers from the spec; easy to tune here.
export const CAPSULES = {
  S: { name: 'Small', price: 100 },
  M: { name: 'Medium', price: 300 },
  L: { name: 'Large', price: 800 },
};
export const COIN_PER_CUBE = 1;
export const completionBonus = (pieces) => Math.ceil(pieces * 0.5);
export const DUST_FOR_DUPLICATE = { S: 25, M: 75, L: 200 };
export const DUST_TO_MAKE = { S: 75, M: 225, L: 600 }; // three duplicates of the same size
export const SET_BONUS = 1000;
export const STARTER_MODEL = 'duck';

const s = () => load();

export function ensureStarter() {
  const st = s();
  if (!Object.keys(st.owned).length) {
    st.owned[STARTER_MODEL] = true;
    save();
  }
}

export const coins = () => s().coins;
export const dust = () => s().dust;
export const owns = (id) => !!s().owned[id];
export const hasBuilt = (id) => !!s().built[id];
export const dailyReady = () => s().lastDaily !== today();

export function addCoins(n) {
  s().coins += n;
  save();
}

export function canAfford(size) {
  return s().coins >= CAPSULES[size].price;
}

// Open a capsule from one series. free = the daily capsule (always Small).
export function openCapsule(seriesId, size, free = false) {
  const st = s();
  if (free) {
    if (!dailyReady()) return null;
    st.lastDaily = today();
  } else {
    if (!canAfford(size)) return null;
    st.coins -= CAPSULES[size].price;
  }
  const pool = allModels().filter((m) => m.series === seriesId && m.size === size);
  const model = pool[Math.floor(Math.random() * pool.length)];
  let result;
  if (st.owned[model.id]) {
    const d = DUST_FOR_DUPLICATE[size];
    st.dust += d;
    result = { model, duplicate: true, dust: d };
  } else {
    st.owned[model.id] = true;
    result = { model, duplicate: false };
  }
  save();
  return result;
}

// Spend dust to get a model you don't have yet.
export function makeWithDust(modelId) {
  const st = s();
  const m = getModel(modelId);
  const cost = DUST_TO_MAKE[m.size];
  if (st.owned[modelId] || st.dust < cost) return false;
  st.dust -= cost;
  st.owned[modelId] = true;
  save();
  return true;
}

// Called when a model is finished for the first time. Returns what was earned.
export function finishModel(modelId) {
  const st = s();
  const m = getModel(modelId);
  const first = !st.built[modelId];
  st.built[modelId] = true;
  delete st.progress[modelId];
  const out = { bonus: 0, setComplete: null };
  if (first) {
    out.bonus = completionBonus(m.pieces);
    st.coins += out.bonus;
    const series = getSeries(m.series);
    if (!st.setsDone[series.id] && series.models.every((x) => st.built[x.id])) {
      st.setsDone[series.id] = true;
      st.coins += SET_BONUS;
      out.setComplete = series;
    }
  }
  save();
  return out;
}

export function seriesStats(seriesId) {
  const ms = allModels().filter((m) => m.series === seriesId);
  return { total: ms.length, owned: ms.filter((m) => owns(m.id)).length, built: ms.filter((m) => hasBuilt(m.id)).length, done: !!s().setsDone[seriesId] };
}

// Colour sets the player can use in free build.
export function colorSets() {
  return [
    { ...STARTER_COLORS, unlocked: true, how: '' },
    ...SERIES.map((x) => ({ ...x.colorSet, unlocked: !!s().setsDone[x.id], how: `Finish the ${x.name} set` })),
  ];
}
export const ownedColors = () => colorSets().filter((c) => c.unlocked).flatMap((c) => c.colors);

// The model to suggest next: one in progress, else an owned one not built yet.
export function nextModel() {
  const st = s();
  const ms = allModels();
  return ms.find((m) => st.owned[m.id] && !st.built[m.id] && (st.progress[m.id] || []).length) || ms.find((m) => st.owned[m.id] && !st.built[m.id]) || null;
}

export { SIZES };
