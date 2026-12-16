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
  projects: [], // free-build projects
  muted: false,
});

let data = null;
export function load() {
  if (data) return data;
  try {
    data = { ...fresh(), ...JSON.parse(localStorage.getItem(KEY) || '{}') };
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
