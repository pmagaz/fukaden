import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
  // The board chunk is PixiJS itself (~170 kB gzipped) and is lazy-loaded after the menu; the
  // initial chunk stays well under the default 500 kB.
  build: { chunkSizeWarningLimit: 600 },
});
