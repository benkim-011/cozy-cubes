// The designs file Ben sends to the builder (same format as "Export all"; tools/bake-designs.mjs reads it).
// Ben: "how do i save the design that i edited?" - Save writes this file for him:
//  - Chrome / Edge on a computer: the first Save asks once for the Game Factory \ designs folder
//    (remembered in IndexedDB); later Saves overwrite cozy-cubes-designs.json there directly.
//  - Everywhere else (phones, Firefox, or if the browser refuses): the file is downloaded instead.
import { allModels } from './catalog.js';

export const FILE_NAME = 'cozy-cubes-designs.json';

export function designsExport() {
  const designs = {};
  for (const m of allModels()) {
    designs[m.id] = { name: m.name, series: m.series, slot: m.number, status: m.status, pieces: m.pieces, cubes: Object.fromEntries([...m.cubes].sort()) };
  }
  return { format: 1, game: 'cozy-cubes', exported: new Date().toISOString(), designs };
}
const fileText = () => JSON.stringify(designsExport(), null, 1);

export function downloadDesigns(name = FILE_NAME) {
  const blob = new Blob([fileText()], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  setTimeout(() => (URL.revokeObjectURL(a.href), a.remove()), 1000);
}

// ---------- the remembered folder (IndexedDB keeps the folder handle between visits) ----------
const DB = 'cozycubes-files', STORE = 'handles', KEY = 'designsFolder';
function db() {
  return new Promise((ok, no) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
}
async function idb(mode, fn) {
  const d = await db();
  return new Promise((ok, no) => {
    const tx = d.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => (d.close(), ok(req && req.result));
    tx.onerror = () => (d.close(), no(tx.error));
  });
}
const getFolder = () => idb('readonly', (s) => s.get(KEY)).catch(() => null);
const putFolder = (h) => idb('readwrite', (s) => s.put(h, KEY));
export const forgetFolder = () => idb('readwrite', (s) => s.delete(KEY)).catch(() => {});

// Can this browser write into a folder Ben picks? (Chrome / Edge on a computer.)
export const canWriteFolder = () => typeof window.showDirectoryPicker === 'function' && typeof indexedDB !== 'undefined';
// The remembered folder's name, or null.
export async function folderName() {
  if (!canWriteFolder()) return null;
  const f = await getFolder();
  return f ? f.name : null;
}

async function pickFolder() {
  const f = await window.showDirectoryPicker({ id: 'cozy-cubes-designs', mode: 'readwrite', startIn: 'documents' });
  await putFolder(f).catch(() => {});
  return f;
}

// Write the designs file. Must be called from a tap/click (the browser asks permission then).
// Returns { how: 'folder', folder } | { how: 'download' } | { how: 'cancelled' }.
export async function writeDesignsFile({ choose = false } = {}) {
  if (!canWriteFolder()) {
    downloadDesigns();
    return { how: 'download' };
  }
  try {
    let folder = choose ? null : await getFolder();
    if (folder) {
      const opts = { mode: 'readwrite' };
      if ((await folder.queryPermission(opts)) !== 'granted' && (await folder.requestPermission(opts)) !== 'granted') folder = null;
    }
    if (!folder) folder = await pickFolder();
    const file = await folder.getFileHandle(FILE_NAME, { create: true });
    const w = await file.createWritable();
    await w.write(fileText());
    await w.close();
    return { how: 'folder', folder: folder.name };
  } catch (e) {
    if (e && e.name === 'AbortError') return { how: 'cancelled' };
    console.warn('Could not write the designs file; downloading instead', e);
    downloadDesigns();
    return { how: 'download' };
  }
}
