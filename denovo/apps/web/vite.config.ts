import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/** The game is served from /game/de-novo/ on the site; `DENOVO_BASE` overrides it for other hosts. */
export default defineConfig({
  root: import.meta.dirname,
  base: process.env.DENOVO_BASE ?? '/game/de-novo/',
  plugins: [react()],
  worker: { format: 'es' },
  // Saves grow with play; the data folder is large. Neither belongs in the size warning.
  build: { target: 'es2022', sourcemap: true, chunkSizeWarningLimit: 1200 },
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
});
