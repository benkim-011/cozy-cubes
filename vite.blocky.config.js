import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Blocky style test app: builds blocky.html into one file, dist/blocky.html, next to the game's
// dist/index.html (run after the game build: npm run build does both), so the phone link has both.
export default defineConfig({
  plugins: [viteSingleFile()],
  build: { outDir: 'dist', emptyOutDir: false, assetsInlineLimit: 100000000, chunkSizeWarningLimit: 5000, rollupOptions: { input: 'blocky.html' } },
});
