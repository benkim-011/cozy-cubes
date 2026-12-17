import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Blocky style test app: builds blocky.html into one file, dist-blocky/blocky.html.
export default defineConfig({
  plugins: [viteSingleFile()],
  build: { outDir: 'dist-blocky', assetsInlineLimit: 100000000, chunkSizeWarningLimit: 5000, rollupOptions: { input: 'blocky.html' } },
});
