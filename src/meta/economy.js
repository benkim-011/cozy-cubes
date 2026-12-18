// Coins, capsules, dust and sets. Soft currency only: nothing here ever uses real money.
import { allModels, liveModels, getModel, getSeries, SERIES, allSeries, SIZES, STARTER_COLORS } from '../models/catalog.js';
import { load, save, today } from './save.js';

// Starting numbers from the spec; easy to tune here.
export const CAPSULES = {
  S: { name: 'Small', price: 100 },
  M: { name: 'Medium', price: 300 },
  L: { name: 'Large', price: 800 },
};
export const COIN_PER_CUBE = 1;
// Ben: "capsule bins labeled by its category. Some bins are cheaper and some bins are more expensive ...
// Obviously the coin earned needs to be more than the coin spent so that they can save and go to the
// next bin." A bin (one category, one size) costs PRICE_PER_PIECE coins per piece of the SMALLEST model
// it can hold. Building any model pays 1.5 coins per piece (1 per cube + the finish bonus), so every
// model earns back its bin price with at least 85% to spare, saved towards the next, pricier bin.
export const PRICE_PER_PIECE = 0.8;
export const completionBonus = (pieces) => Math.ceil(pieces * 0.5);
export const DUST_FOR_DUPLICATE = { S: 25, M: 75, L: 200 };
export const DUST_TO_MAKE = { S: 75, M: 225, L: 600 }; // three duplicates of the same size
export const SET_BONUS = 1000;
export const STARTER_MODEL = 'duck';

const s = () => load();

// The free first model. Only approved designs reach players (Design Studio): if the duck isn't
// approved, the first approved Small model is given instead; with none approved, nothing yet.
export function ensureStarter() {
  const st = s();
  const live = liveModels();
  if (live.some((m) => st.owned[m.id])) return;
  const pick = live.find((m) => m.id === STARTER_MODEL) || live.find((m) => m.size === 'S') || live[0];
  if (pick) {
    st.owned[pick.id] = true;
    save();
  }
}

// Approved models in one series and size: what a capsule can hold.
export const capsulePool = (seriesId, size) => liveModels().filter((m) => m.series === seriesId && m.size === size);
// What a bin can still give you: no duplicates, so every coin spent brings a new model.
export const binLeft = (seriesId, size) => capsulePool(seriesId, size).filter((m) => !s().owned[m.id]);
export const capsuleAvailable = (seriesId, size) => binLeft(seriesId, size).length > 0;
export function binPrice(seriesId, size) {
  const pool = capsulePool(seriesId, size);
  if (!pool.length) return null;
  const smallest = Math.min(...pool.map((m) => m.pieces));
  return Math.max(10, Math.round((smallest * PRICE_PER_PIECE) / 10) * 10);
}
// The free daily capsule comes from the cheapest bin that still has something new.
export function dailyBin() {
  let best = null;
  for (const x of SERIES) for (const size of Object.keys(CAPSULES)) {
    if (!capsuleAvailable(x.id, size)) continue;
    const price = binPrice(x.id, size);
    if (!best || price < best.price) best = { seriesId: x.id, size, price };
  }
  return best;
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

export function canAfford(seriesId, size) {
  const price = binPrice(seriesId, size);
  return price !== null && s().coins >= price;
}

// Open a capsule from one series. free = the daily capsule (always Small).
export function openCapsule(seriesId, size, free = false) {
  const st = s();
  const pool = binLeft(seriesId, size);
  if (!pool.length) return null; // "coming soon", or everything in this bin is already yours
  if (free) {
    if (!dailyReady()) return null;
    st.lastDaily = today();
  } else {
    if (!canAfford(seriesId, size)) return null;
    st.coins -= binPrice(seriesId, size);
  }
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
  if (!m.approved || st.owned[modelId] || st.dust < cost) return false;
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
    // A set is every approved design now in the group (Studio moves and discards included).
    const series = getSeries(m.series);
    if (!st.setsDone[series.id] && liveModels().filter((x) => x.series === series.id).every((x) => st.built[x.id])) {
      st.setsDone[series.id] = true;
      st.coins += SET_BONUS;
      out.setComplete = series;
    }
  }
  save();
  return out;
}

export function seriesStats(seriesId) {
  const ms = allModels().filter((m) => m.series === seriesId && m.status !== 'discarded'); // discarded designs never reach players
  const live = ms.filter((m) => m.approved);
  return { total: ms.length, live: live.length, owned: live.filter((m) => owns(m.id)).length, built: live.filter((m) => hasBuilt(m.id)).length, done: !!s().setsDone[seriesId] };
}

// Colour sets the player can use in free build.
export function colorSets() {
  return [
    { ...STARTER_COLORS, unlocked: true, how: '' },
    // A colour set already won stays even if its group was deleted in the Studio.
    ...allSeries().filter((x) => SERIES.includes(x) || s().setsDone[x.id]).map((x) => ({ ...x.colorSet, unlocked: !!s().setsDone[x.id], how: `Finish the ${x.name} set` })),
  ];
}
export const ownedColors = () => colorSets().filter((c) => c.unlocked).flatMap((c) => c.colors);

// The model to suggest next: one in progress, else an owned one not built yet.
export function nextModel() {
  const st = s();
  const ms = liveModels();
  return ms.find((m) => st.owned[m.id] && !st.built[m.id] && (st.progress[m.id] || []).length) || ms.find((m) => st.owned[m.id] && !st.built[m.id]) || null;
}

export { SIZES };
