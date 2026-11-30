import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

/**
 * The dev server only watches its own folder. The pictures and sounds lie outside it, so without
 * this a new one would stay unknown to the game until the server is restarted.
 */
const watchAssets: Plugin = {
  name: 'watch-assets',
  configureServer(server) {
    for (const folder of ['webp', 'sound']) {
      server.watcher.add(fileURLToPath(new URL(`../../assets/${folder}`, import.meta.url)));
    }
  },
};

export default defineConfig({
  plugins: [react(), watchAssets],
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
  // The board chunk is PixiJS itself (~200 kB gzipped) and is lazy-loaded after the menu; the
  // initial chunk stays well under the default 500 kB.
  build: { chunkSizeWarningLimit: 650 },
});
