import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/** The game is served from /game/de-novo/ on the site; `DENOVO_BASE` overrides it for other hosts. */
export default defineConfig({
  root: import.meta.dirname,
  base: process.env.DENOVO_BASE ?? '/game/de-novo/',
  plugins: [react()],
  worker: { format: 'es' },
  // The map's libraries are met only when the map is first opened; naming them here keeps the development server from reloading the page then.
  optimizeDeps: { include: ['@deck.gl/core', '@deck.gl/layers', 'topojson-client'] },
  // Saves grow with play; the data folder is large. Neither belongs in the size warning. The site's deploy builds without source maps (`DENOVO_SOURCEMAP=false`).
  build: { target: 'es2022', sourcemap: process.env.DENOVO_SOURCEMAP !== 'false', chunkSizeWarningLimit: 1200 },
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
});
