import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { AUTO_ADS_ENABLED, stripAdTags } from './src/ads/adsense.js';

/**
 * With automatic ads off (src/ads/adsense.js), index.html loses its ad tags
 * in the build and on the dev server alike, so no page loads them.
 */
const autoAds = () => ({
  name: 'banksift-auto-ads',
  transformIndexHtml: (html) => (AUTO_ADS_ENABLED ? html : stripAdTags(html)),
});

/**
 * A short fingerprint of the bank list (public/data/banks.json). The app asks
 * for the list by it, so the browser can keep a copy until the data changes
 * (each data update rebuilds the site) instead of downloading it every visit.
 */
function banksVersion() {
  try {
    return createHash('sha256').update(readFileSync(new URL('./public/data/banks.json', import.meta.url))).digest('hex').slice(0, 12);
  } catch {
    return String(Date.now());
  }
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), autoAds()],
// Base path for custom domain (banksift.org)
  base: '/',
  define: {
    'import.meta.env.VITE_BANKS_VERSION': JSON.stringify(banksVersion()),
  },
  build: {
    outDir: 'dist',
    // Which built files each page needs, for the code preloads that
    // scripts/prerender.mjs writes into pre-rendered pages
    manifest: true,
    sourcemap: false,
    minify: 'esbuild',
  },
  server: {
    port: 3000,
    open: true,
  },
});
