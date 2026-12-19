import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { studioSave } from './tools/studio-save-plugin.mjs';
import { buildStamp } from './tools/build-stamp.mjs';

// The playable version: builds play.html into one file, dist/play.html (npm run build does all three).
export default defineConfig({
  assetsInclude: ['**/*.glb'], // Ben's 3D capsule (ui/capsule3d.js)
  plugins: [viteSingleFile(), studioSave(), buildStamp()],
  build: { outDir: 'dist', emptyOutDir: false, assetsInlineLimit: 100000000, chunkSizeWarningLimit: 5000, rollupOptions: { input: 'play.html' } },
});
