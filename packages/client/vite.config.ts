import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

/**
 * The dev server only watches its own folder. The pictures and sounds lie outside it, so without
 * this a new one would stay unknown to the game until the server is restarted. A replaced one keeps
 * its address, so only a reload of the page shows it.
 */
const watchAssets: Plugin = {
  name: 'watch-assets',
  configureServer(server) {
    const folders = ['webp', 'sound'].map((folder) =>
      fileURLToPath(new URL(`../../assets/${folder}/`, import.meta.url)),
    );
    server.watcher.add(folders);
    server.watcher.on('change', (file) => {
      if (folders.some((folder) => file.startsWith(folder)))
        server.ws.send({ type: 'full-reload' });
    });
  },
};

/** The client calls the match server at `/api` on its own origin, as on the live site. */
const apiProxy = {
  '/api': {
    target: 'http://localhost:2567',
    ws: true,
    rewrite: (path: string) => path.replace(/^\/api/, ''),
  },
};

export default defineConfig({
  plugins: [react(), watchAssets],
  server: { port: 5173, strictPort: true, proxy: apiProxy },
  preview: { port: 4173, strictPort: true, proxy: apiProxy },
  // The board chunk is PixiJS itself (~200 kB gzipped) and is lazy-loaded after the menu; the
  // initial chunk stays well under the default 500 kB.
  build: { chunkSizeWarningLimit: 650 },
});
