import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { studioSave } from './tools/studio-save-plugin.mjs';
import { buildStamp } from './tools/build-stamp.mjs';

// Builds everything (code, font, styles) into one dist/index.html that opens straight from a file.
export default defineConfig({
  assetsInclude: ['**/*.glb'], // Ben's 3D capsule (ui/capsule3d.js)
  plugins: [viteSingleFile(), studioSave(), buildStamp()], // studioSave: dev server only, Studio changes go into designs.json
  build: { assetsInlineLimit: 100000000, chunkSizeWarningLimit: 5000 },
});
