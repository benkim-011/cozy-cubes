import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { studioSave } from './tools/studio-save-plugin.mjs';
import { buildStamp } from './tools/build-stamp.mjs';

// Blocky style test app: builds blocky.html into one file, dist/blocky.html, next to the game's
// dist/index.html (run after the game build: npm run build does both), so the phone link has both.
export default defineConfig({
  assetsInclude: ['**/*.glb'], // Ben's 3D capsule (ui/capsule3d.js)
  plugins: [viteSingleFile(), studioSave(), buildStamp()], // studioSave: dev server only, Studio changes go into designs.json
  build: { outDir: 'dist', emptyOutDir: false, assetsInlineLimit: 100000000, chunkSizeWarningLimit: 5000, rollupOptions: { input: 'blocky.html' } },
});
