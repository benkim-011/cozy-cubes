// The designs file Ben sends to the builder from "Export all"; tools/bake-designs.mjs reads it.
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
