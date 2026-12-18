// Coins, capsules, dust and sets. Soft currency only: nothing here ever uses real money.
import { allModels, liveModels, getModel, getSeries, SERIES, allSeries, SIZES, STARTER_COLORS } from '../models/catalog.js';
import { load, save, today } from './save.js';
import { CAPSULE_PALETTE } from '../ui/capsule3d.js';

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
// Ben: "You can choose to build repeats which will still give coins, or discard which will give you less
// coins back (still thinking on this system)". Recycling a repeat gives back this share of the bin price.
export const RECYCLE_SHARE = 0.4;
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
    st.copies[pick.id] = 1;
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
// The free daily capsule comes from the cheapest bin with something new in it (else the cheapest bin).
export function dailyBin() {
  let best = null;
  for (const x of SERIES) for (const size of Object.keys(CAPSULES)) {
    const pool = capsulePool(x.id, size);
    if (!pool.length) continue;
    const fresh = capsuleAvailable(x.id, size);
    const price = binPrice(x.id, size);
    if (!best || (fresh && !best.fresh) || (fresh === best.fresh && price < best.price)) best = { seriesId: x.id, size, price, fresh };
  }
  return best;
}

// Ben: "if a duck in the series is blue, then the duck model will always have a blue capsule. Colors can't be
// repeated within a capsule machine, but can be repeated beyond the capsule machine." Each model prefers a
// colour picked from its id (so it never changes), and models in the same machine, taken smallest number
// first, move on to the next free colour if theirs is taken.
export function binColors(seriesId, size) {
  const pool = [...capsulePool(seriesId, size)].sort((a, b) => a.number - b.number);
  const used = new Set();
  const out = new Map();
  for (const m of pool) {
    let k = [...m.id].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) >>> 0, 7) % CAPSULE_PALETTE.length;
    for (let t = 0; t < CAPSULE_PALETTE.length && used.has(k); t++) k = (k + 1) % CAPSULE_PALETTE.length;
    used.add(k);
    out.set(m.id, CAPSULE_PALETTE[k]);
  }
  return out;
}
export const capsuleColor = (m) => binColors(m.series, m.size).get(m.id) || CAPSULE_PALETTE[0];

export const coins = () => s().coins;
export const dust = () => s().dust;
export const owns = (id) => !!s().owned[id];
export const hasBuilt = (id) => !!s().built[id];
export const copiesOf = (id) => s().copies[id] || 0;
export const unopened = () => s().capsules;
export const recycleValue = (seriesId, size) => Math.max(5, Math.round((binPrice(seriesId, size) * RECYCLE_SHARE) / 5) * 5);
export const dailyReady = () => s().lastDaily !== today();

export function addCoins(n) {
  s().coins += n;
  save();
}

export function canAfford(seriesId, size) {
  const price = binPrice(seriesId, size);
  return price !== null && s().coins >= price;
}

// Buy a capsule from a machine (free = the daily one). Any model in the machine can come out, repeats
// included; it waits on the shelf until opened.
export function buyCapsule(seriesId, size, free = false) {
  const st = s();
  const pool = capsulePool(seriesId, size);
  if (!pool.length) return null;
  if (free) {
    if (!dailyReady()) return null;
    st.lastDaily = today();
  } else {
    if (!canAfford(seriesId, size)) return null;
    st.coins -= binPrice(seriesId, size);
  }
  const model = pool[Math.floor(Math.random() * pool.length)];
  const cap = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, modelId: model.id, seriesId, size };
  st.capsules.push(cap);
  save();
  return cap;
}

const takeCapsule = (capId) => {
  const st = s();
  const i = st.capsules.findIndex((c) => c.id === capId);
  return i < 0 ? null : st.capsules.splice(i, 1)[0];
};

// Open a capsule. A new model is yours straight away; a repeat waits for keepRepeat or recycle.
export function openStored(capId) {
  const st = s();
  const cap = st.capsules.find((c) => c.id === capId);
  if (!cap) return null;
  const model = getModel(cap.modelId);
  if (!model) { takeCapsule(capId); save(); return null; }
  const repeat = !!st.owned[model.id];
  if (!repeat) {
    takeCapsule(capId);
    st.owned[model.id] = true;
    st.copies[model.id] = (st.copies[model.id] || 0) + 1;
    save();
  }
  return { cap, model, repeat };
}
// A repeat you want to build again (it pays coins again).
export function keepRepeat(capId) {
  const cap = takeCapsule(capId);
  if (!cap) return false;
  s().copies[cap.modelId] = (s().copies[cap.modelId] || 0) + 1;
  save();
  return true;
}
// A repeat you don't want: some coins back.
export function recycle(capId) {
  const cap = takeCapsule(capId);
  if (!cap) return 0;
  const v = recycleValue(cap.seriesId, cap.size);
  s().coins += v;
  save();
  return v;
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

// Called when a model is finished. A copy from a capsule pays the finish bonus (first build or repeat);
// rebuilding for fun pays nothing. Returns what was earned.
export function finishModel(modelId) {
  const st = s();
  const m = getModel(modelId);
  const first = !st.built[modelId];
  const paid = (st.copies[modelId] || 0) > 0;
  st.built[modelId] = true;
  delete st.progress[modelId];
  if (st.paid) delete st.paid[modelId];
  const out = { bonus: 0, setComplete: null };
  if (paid) {
    st.copies[modelId] -= 1;
    if (!st.copies[modelId]) delete st.copies[modelId];
    out.bonus = completionBonus(m.pieces);
    st.coins += out.bonus;
  }
  if (first) {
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

// The model to suggest next: a copy in progress, else a copy waiting to be built.
export function nextModel() {
  const st = s();
  const ms = liveModels();
  return ms.find((m) => st.copies[m.id] && (st.progress[m.id] || []).length) || ms.find((m) => st.copies[m.id]) || null;
}

export { SIZES };
