// Everything the player has, kept in this browser's localStorage.
const KEY = 'cozycubes.v2';

const fresh = () => ({
  coins: 1000, // Ben: "make the test 1000 coins default for now" (testing only)
  owned: {}, // modelId -> true (pulled from a capsule or the starter gift)
  built: {}, // modelId -> true (finished at least once)
  finished: {}, // modelId -> how many copies have been finished (each stands on the shelf); older saves: 1 per built model
  progress: {}, // modelId -> [placed cube keys]
  setsDone: {}, // seriesId -> true
  lastDaily: '', // 'YYYY-MM-DD' of the last free capsule
  capsules: [], // unopened capsules on the shelf: { id, modelId, machine }
  copies: {}, // modelId -> copies paid for and not built yet (each one pays coins when built)
  projects: [], // free-build projects
  muted: false,
  coinScale: 2, // 2 = few coins per capsule (Ben, 2026-12-18)
  tut: 0, // first-time tutorial step (ui/coach.js)
  brushes: {}, // shape brush id -> true (from the brush machine)
  tips: {}, // one-time tips already shown (ui/coach.js tip): 'wrong', 'hole'
});

let data = null;
export function load() {
  if (data) return data;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
    data = { ...fresh(), ...saved };
    // older saves that already have models skip the tutorial
    if (saved.tut === undefined && Object.keys(saved.owned || {}).length) data.tut = 99;
    // older saves: coins from the old scale (hundreds per model) become the new few-coins scale
    if (!data.coinScale) {
      data.coins = Math.ceil((data.coins || 0) / 150);
      data.coinScale = 2;
    }
    // older saves: every owned model not built yet is one copy waiting to be built
    if (!data.copies || !Object.keys(data.copies).length) {
      data.copies = data.copies || {};
      for (const id of Object.keys(data.owned)) if (!data.built[id]) data.copies[id] = 1;
    }
  } catch {
    data = fresh();
  }
  return data;
}
export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch (e) {
    console.warn('Could not save', e);
  }
}
export function reset() {
  data = fresh();
  save();
}
export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
