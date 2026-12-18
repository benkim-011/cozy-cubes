// Everything the player has, kept in this browser's localStorage.
const KEY = 'cozycubes.v2';

const fresh = () => ({
  coins: 0,
  dust: 0,
  owned: {}, // modelId -> true (pulled from a capsule or the starter gift)
  built: {}, // modelId -> true (finished at least once)
  progress: {}, // modelId -> [placed cube keys]
  setsDone: {}, // seriesId -> true
  lastDaily: '', // 'YYYY-MM-DD' of the last free capsule
  capsules: [], // unopened capsules on the shelf: { id, modelId, seriesId, size }
  copies: {}, // modelId -> copies paid for and not built yet (each one pays coins when built)
  projects: [], // free-build projects
  muted: false,
});

let data = null;
export function load() {
  if (data) return data;
  try {
    data = { ...fresh(), ...JSON.parse(localStorage.getItem(KEY) || '{}') };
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
