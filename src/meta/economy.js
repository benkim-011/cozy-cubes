// Coins, capsules and sets. Soft currency only: nothing here ever uses real money.
import { allModels, liveModels, getModel, getSeries, SERIES, allSeries, SIZES, STARTER_COLORS } from '../models/catalog.js';
import { load, save, today } from './save.js';
import { CAPSULE_PALETTE } from '../ui/capsule3d.js';
import { BRUSHES } from '../models/brushes.js';

// ---------- Economy test (friends' playtests, 2026-12-19): how coins come in ----------
// The A/B switch. 'wheel': a free spin every hour pays the coins, and finishing a model pays nothing (a
// finished set still pays SET_BONUS). 'build': no wheel, every finished model pays completionBonus (the
// coins-per-build setup from before). 'both': wheel and finishing pay. A link can pick one for a tester with
// ?earn=wheel / ?earn=build / ?earn=both; it sticks on that phone until another link changes it.
export const EARN_MODE = 'wheel';
// The free spin wheel. Aim: about 5 models' worth of coins an hour from the free spins alone. Capsules cost
// 1-3 coins (2.4 on average across the machines on 2026-12-19), so 5 models = about 12 coins an hour.
// Ben: "i think an hour is too long. make it 30 minutes" (2026-12-19): a spin every 30 minutes, so each spin
// pays half what it did. The slices below average 6.1 coins a spin (sum of coins x weight / sum of weights),
// about 2.5 capsules, so two spins an hour still make about 5 models.
export const SPIN_EVERY_MIN = 30;
export const WHEEL = [
  { coins: 3, weight: 22 },
  { coins: 4, weight: 20 },
  { coins: 5, weight: 18 },
  { coins: 6, weight: 14 },
  { coins: 8, weight: 12 },
  { coins: 10, weight: 8 },
  { coins: 15, weight: 4 },
  { coins: 25, weight: 2 },
];
// "Watch an ad to spin again": a placeholder only, a fake AD_SECONDS countdown, no ad SDK. Each free spin
// allows this many extra spins after an "ad" (so up to about 24 coins an hour with it).
export const AD_SPINS = 1;
export const AD_SECONDS = 3;
// The coin shop: placeholder packs only. Phase 1 sells nothing for real money; the buttons say "Coming soon".
export const COIN_PACKS = [
  { coins: 25, label: 'Handful', price: '$0.99' },
  { coins: 150, label: 'Pouch', price: '$4.99', tag: 'Popular' },
  { coins: 400, label: 'Chest', price: '$9.99', tag: 'Best value' },
];

// ---------- Levels and unlocks (friends' playtests, 2026-12-19; spec 1b) ----------
// XP for each model finished from a capsule; going from level L to L+1 takes LEVEL_XP x L.
export const xpOf = (m) => 10 + Math.round(m.pieces / 10);
export const LEVEL_XP = 50;
// Ben: "i want the starting machines to be farm life, cars, and shapes." Those are open from the start (a
// machine only shows once it has approved models); the rest, ranked by their models' average size, smallest
// first, each need UNLOCK_STEP more models completed (different models built) than the one before.
export const STARTER_MACHINES = ['farm', 'cars', 'shapes'];
export const UNLOCK_STEP = 3;

// Starting numbers from the spec; easy to tune here.
// Ben: "470 coins is too many and doesnt work with the concept of a gacha machine. it should only be a few
// coins. just start with 1 to 3 coins for now. maybe later we can go up to 10 coins." Coins are few and
// precious, like real coins in a gacha machine:
// - a machine (one per category) costs 1 coin per PIECES_PER_COIN pieces of its average model, 1 to MAX_PRICE;
// - finishing a model pays back its capsule price plus a size bonus: 1 coin per EARN_PER_COIN pieces
//   (rounded up), capped so the whole reward buys at most 3 capsules. Ben: "i should get more coins than the
//   price of the capsule" / "bigger models should get more coins, but it should only allow them to buy like
//   one or two or 3 capsules more". Parked: the economy gets a proper balance pass later.
export const COIN_PER_CUBE = 0;
export const PIECES_PER_COIN = 150;
export const MAX_PRICE = 3;
export const EARN_PER_COIN = 300;
export const completionBonus = (m) => {
  const price = machineOf(m.id)?.price || 1;
  return price + Math.min(2 * price, Math.ceil(m.pieces / EARN_PER_COIN));
};
export const SET_BONUS = 5;
// Ben: "You can choose to build repeats which will still give coins, or discard which will give you less
// coins back (still thinking on this system)". Recycling a repeat gives back this share of the bin price.
export const RECYCLE_SHARE = 0.4;
export const STARTER_MODEL = 'duck';

const s = () => load();

// The free first model. Only approved designs reach players (Design Studio): if the duck isn't
// approved, the first approved Small model is given instead; with none approved, nothing yet.
// A new player starts with one capsule holding the Duckling (the tutorial model) waiting in the tray.
export function ensureStarter() {
  const st = s();
  const live = liveModels();
  if (live.some((m) => st.owned[m.id]) || st.capsules.length) return;
  const pick = live.find((m) => m.id === STARTER_MODEL) || live.find((m) => m.size === 'S') || live[0];
  if (pick) {
    st.capsules.push({ id: 'starter', modelId: pick.id, machine: machineOf(pick.id)?.id || pick.series });
    save();
  }
}

// All capsule machines: one per category with approved designs. id = the category id.
export function machines() {
  const out = [];
  for (const x of SERIES) {
    const pool = liveModels().filter((m) => m.series === x.id).sort((a, b) => a.number - b.number);
    if (!pool.length) continue;
    const avg = pool.reduce((n, m) => n + m.pieces, 0) / pool.length;
    out.push({ id: x.id, seriesId: x.id, series: x, pool, avg, price: Math.min(MAX_PRICE, Math.max(1, Math.round(avg / PIECES_PER_COIN))) });
  }
  return out;
}
export const getMachine = (id) => machines().find((q) => q.id === id) || null;
export const machineOf = (modelId) => machines().find((q) => q.pool.some((m) => m.id === modelId)) || null;
// What a machine still has that you've never opened.
export const machineNew = (id) => (getMachine(id)?.pool || []).filter((m) => !s().owned[m.id] && !s().built[m.id]);
// The free daily capsule comes from the cheapest machine with something new in it (else the cheapest).
export function dailyMachine() {
  let best = null;
  for (const q of machines()) {
    if (machineLocked(q.id)) continue;
    const fresh = machineNew(q.id).length > 0;
    if (!best || (fresh && !best.fresh) || (fresh === best.fresh && q.price < best.price)) best = { ...q, fresh };
  }
  return best;
}

// Ben: "if a duck in the series is blue, then the duck model will always have a blue capsule. Colors can't be
// repeated within a capsule machine, but can be repeated beyond the capsule machine." Each model prefers a
// color picked from its id (so it never changes), and models in the same machine, taken smallest number
// first, move on to the next free color if theirs is taken.
export function machineColors(id) {
  const pool = [...(getMachine(id)?.pool || [])].sort((a, b) => a.number - b.number);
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
export const capsuleColor = (m) => (machineOf(m.id) && machineColors(machineOf(m.id).id).get(m.id)) || CAPSULE_PALETTE[0];

export const coins = () => s().coins;
export const owns = (id) => !!s().owned[id];
export const hasBuilt = (id) => !!s().built[id];
export const copiesOf = (id) => s().copies[id] || 0;
// copies finished so far (each one stands on the shelf); older saves count 1 for a model built before
export const finishedCopies = (id) => (s().finished || {})[id] || (s().built[id] ? 1 : 0);
export const unopened = () => s().capsules;
export const recycleValue = (modelId) => Math.max(1, Math.floor((machineOf(modelId)?.price || 0) * RECYCLE_SHARE));
export const dailyReady = () => s().lastDaily !== today();

export function addCoins(n) {
  s().coins += n;
  save();
}

export function canAfford(id) {
  const q = getMachine(id);
  return !!q && s().coins >= q.price;
}

// Buy a capsule from a machine (free = the daily one). Any model in the machine can come out, repeats
// included; it waits on the shelf until opened.
export function buyCapsule(id, free = false) {
  const st = s();
  const q = getMachine(id);
  if (!q || machineLocked(id)) return null;
  const pool = q.pool;
  if (free) {
    if (!dailyReady()) return null;
    st.lastDaily = today();
  } else {
    if (!canAfford(id)) return null;
    st.coins -= q.price;
  }
  const model = pool[Math.floor(Math.random() * pool.length)];
  const cap = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, modelId: model.id, machine: id };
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
// What's in a stored capsule, without opening it (you can see the model's colors through the lid).
export function peekCapsule(capId) {
  const st = s();
  const cap = st.capsules.find((c) => c.id === capId);
  if (!cap) return null;
  const model = getModel(cap.modelId);
  if (!model) { takeCapsule(capId); save(); return null; }
  return { cap, model, repeat: !!st.owned[model.id] };
}

// Ben: "if i got cars 6, opened it and stopped midway, then get another capsule with cars 6 and click build now, it
// takes me to the build that was midway. it should start from the beginning." A model can have more than one copy
// in progress: the one being built (progress[id]) and others set aside (parked[id], each its placed cubes). A new
// copy from a capsule sets the half-built one aside and starts from the first cube.
function freshCopy(modelId) {
  const st = s();
  const keys = st.progress[modelId] || [];
  if (keys.length) {
    st.parked = st.parked || {};
    (st.parked[modelId] = st.parked[modelId] || []).push(keys);
  }
  delete st.progress[modelId];
  if (st.paid) delete st.paid[modelId];
}
export const parkedOf = (id) => (s().parked || {})[id] || [];
// carry on with a copy that was set aside (the one being built, if started, is set aside in its place)
export function resumeParked(modelId, i) {
  const st = s();
  const list = parkedOf(modelId);
  if (!list[i]) return;
  const [keys] = list.splice(i, 1);
  const cur = st.progress[modelId] || [];
  if (cur.length) list.push(cur);
  st.progress[modelId] = keys;
  if (!list.length && st.parked) delete st.parked[modelId];
  save();
}

export function openStored(capId) {
  const st = s();
  const got = peekCapsule(capId);
  if (!got) return null;
  const { model, repeat } = got;
  if (!repeat) {
    takeCapsule(capId);
    freshCopy(model.id);
    st.owned[model.id] = true;
    st.copies[model.id] = (st.copies[model.id] || 0) + 1;
    save();
  }
  return got;
}
// A repeat you want to build again (it pays coins again).
export function keepRepeat(capId) {
  const cap = takeCapsule(capId);
  if (!cap) return false;
  freshCopy(cap.modelId);
  s().copies[cap.modelId] = (s().copies[cap.modelId] || 0) + 1;
  save();
  return true;
}
// A capsule you don't want: some coins back.
export function recycle(capId) {
  const cap = takeCapsule(capId);
  if (!cap) return 0;
  const v = recycleValue(cap.modelId);
  s().coins += v;
  save();
  return v;
}

// Called when a model is finished. A copy from a capsule pays the finish bonus (first build or repeat);
// rebuilding for fun pays nothing. Returns what was earned.
export function finishModel(modelId) {
  const st = s();
  const m = getModel(modelId);
  const first = !st.built[modelId];
  const paid = (st.copies[modelId] || 0) > 0;
  // before this model counts: what's locked, and the level (also fills in XP for older saves)
  const lockedBefore = machines().filter((q) => machineLocked(q.id)).map((q) => q.id);
  const levelBefore = level();
  // Ben: "when building the same model, i want it to show up again on the shelf." Every copy finished from a
  // capsule stands on the shelf as its own figure; the collection and sets still count the model once (built).
  if (first || paid) {
    st.finished = st.finished || {};
    st.finished[modelId] = finishedCopies(modelId) + 1;
    // the day each figure was finished, for its info card on the island or in the cabinet
    const n = st.finished[modelId];
    st.finishedAt = st.finishedAt || {};
    st.finishedAt[n === 1 ? modelId : `${modelId}#${n}`] = Date.now();
  }
  st.built[modelId] = true;
  delete st.progress[modelId];
  // a copy set aside half-built becomes the one you carry on with
  const parked = parkedOf(modelId);
  if (parked.length) {
    st.progress[modelId] = parked.shift();
    if (!parked.length) delete st.parked[modelId];
  }
  if (st.paid) delete st.paid[modelId];
  const out = { bonus: 0, setComplete: null, xp: 0, levelUp: 0, unlocked: [] };
  if (paid) {
    out.xp = xpOf(m);
    st.xp += out.xp;
    st.copies[modelId] -= 1;
    if (!st.copies[modelId]) delete st.copies[modelId];
    out.bonus = earnMode() === 'wheel' ? 0 : completionBonus(m);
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
  if (level() > levelBefore) out.levelUp = level();
  out.unlocked = lockedBefore.filter((id) => !machineLocked(id)).map((id) => getMachine(id).series.name);
  return out;
}

// ---------- levels and machine unlocks ----------
// XP so far (older saves: worked out once from the models already built)
export function totalXp() {
  const st = s();
  if (typeof st.xp !== 'number') st.xp = liveModels().filter((m) => st.built[m.id]).reduce((n, m) => n + xpOf(m), 0);
  return st.xp;
}
// level from XP: L to L+1 costs LEVEL_XP x L. Returns { level, into, need } (XP into this level, XP it takes).
export function levelInfo(xp = totalXp()) {
  let lv = 1;
  while (xp >= LEVEL_XP * lv) xp -= LEVEL_XP * lv++;
  return { level: lv, into: xp, need: LEVEL_XP * lv };
}
export const level = () => levelInfo().level;
export const modelsCompleted = () => liveModels().filter((m) => s().built[m.id]).length;
// models completed that a machine needs (0 = open from the start)
export function unlockAt(id) {
  if (STARTER_MACHINES.includes(id)) return 0;
  const ranked = machines().filter((q) => !STARTER_MACHINES.includes(q.id)).sort((a, b) => a.avg - b.avg);
  return (ranked.findIndex((q) => q.id === id) + 1) * UNLOCK_STEP;
}
// once open, always open (new groups getting approved can shift the ranking)
export function machineLocked(id) {
  const st = s();
  st.unlocked = st.unlocked || {};
  if (st.unlocked[id]) return false;
  if (modelsCompleted() >= unlockAt(id)) {
    st.unlocked[id] = true;
    save();
    return false;
  }
  return true;
}

export function seriesStats(seriesId) {
  const ms = allModels().filter((m) => m.series === seriesId && m.status !== 'discarded'); // discarded designs never reach players
  const live = ms.filter((m) => m.approved);
  return { total: ms.length, live: live.length, owned: live.filter((m) => owns(m.id)).length, built: live.filter((m) => hasBuilt(m.id)).length, done: !!s().setsDone[seriesId] };
}

// Color sets the player can use in free build.
export function colorSets() {
  return [
    { ...STARTER_COLORS, unlocked: true, how: '' },
    // A color set already won stays even if its group was deleted in the Studio.
    ...allSeries().filter((x) => SERIES.includes(x) || s().setsDone[x.id]).map((x) => ({ ...x.colorSet, unlocked: !!s().setsDone[x.id], how: `Finish the ${x.name} set` })),
  ];
}
export const ownedColors = () => colorSets().filter((c) => c.unlocked).flatMap((c) => c.colors);

// The model to suggest next: the one you last worked on (Ben: "when i press continue, i want to continue
// the last model i was previously working on"), else a copy in progress, else a copy waiting to be built.
export function nextModel() {
  const st = s();
  const ms = liveModels();
  const last = ms.find((m) => m.id === st.lastModel && st.copies[m.id]);
  return last || ms.find((m) => st.copies[m.id] && (st.progress[m.id] || []).length) || ms.find((m) => st.copies[m.id]) || null;
}

export { SIZES };

// ---------- shape brushes ----------
// Ben: "a capsule machine for brushes too, but they need to be expensive. like 15 coins". A repeat gives
// some coins back (Ben picked "some coins back").
export const BRUSH_PRICE = 15;
export const BRUSH_REFUND = 5;
export const BRUSH_MACHINE = 'brushes';
export const ownsBrush = (id) => !!(s().brushes || {})[id];
export const ownedBrushes = () => BRUSHES.filter((b) => ownsBrush(b.id));
// Turn the handle on the brush machine: you get one of the shapes at random. Returns { brush, repeat }.
export function buyBrush() {
  const st = s();
  if (st.coins < BRUSH_PRICE) return null;
  st.coins -= BRUSH_PRICE;
  const brush = BRUSHES[Math.floor(Math.random() * BRUSHES.length)];
  st.brushes = st.brushes || {};
  const repeat = !!st.brushes[brush.id];
  if (repeat) st.coins += BRUSH_REFUND;
  st.brushes[brush.id] = true;
  save();
  return { brush, repeat };
}

// ---------- the hourly wheel (economy test) ----------
const EARN_MODES = ['wheel', 'build', 'both'];
export function earnMode() {
  const st = s();
  const asked = typeof location !== 'undefined' && new URLSearchParams(location.search).get('earn');
  if (EARN_MODES.includes(asked) && st.earn !== asked) {
    st.earn = asked;
    save();
  }
  return EARN_MODES.includes(st.earn) ? st.earn : EARN_MODE;
}
export const wheelOn = () => earnMode() !== 'build';
// When the next free spin is ready (ms timestamp; 0 = now) and how many ad spins are left from the last one.
// A wait started under a longer cooldown (the old hour) is cut down to SPIN_EVERY_MIN from now.
export function spinReadyAt() {
  const st = s();
  const latest = Date.now() + SPIN_EVERY_MIN * 60 * 1000;
  if ((st.spinAt || 0) > latest) {
    st.spinAt = latest;
    save();
  }
  return st.spinAt || 0;
}
export const spinReady = () => wheelOn() && Date.now() >= spinReadyAt();
// whether the player has looked at (or been told about) the free spin that's ready now; once per ready
export const spinSeen = () => (s().spinSeenAt || -1) === spinReadyAt();
export function markSpinSeen() { if (spinReady()) { s().spinSeenAt = spinReadyAt(); save(); } }
export const spinNoticed = () => (s().spinNoticeAt || -1) === spinReadyAt();
export function markSpinNoticed() { s().spinNoticeAt = spinReadyAt(); save(); }
export const adSpinsLeft = () => (wheelOn() ? s().adSpins || 0 : 0);
// Spin: picks a slice by weight, pays it, starts the hour. ad = the extra spin after a (fake) ad.
// Returns { index, coins } or null if no spin is allowed now.
export function spinWheel(ad = false) {
  const st = s();
  if (!wheelOn()) return null;
  if (ad) {
    if (!(st.adSpins > 0)) return null;
    st.adSpins -= 1;
  } else {
    if (!spinReady()) return null;
    st.spinAt = Date.now() + SPIN_EVERY_MIN * 60 * 1000;
    st.adSpins = AD_SPINS;
  }
  let r = Math.random() * WHEEL.reduce((n, w) => n + w.weight, 0);
  let index = 0;
  while (index < WHEEL.length - 1 && (r -= WHEEL[index].weight) >= 0) index++;
  st.coins += WHEEL[index].coins;
  save();
  return { index, coins: WHEEL[index].coins };
}
