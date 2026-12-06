import { defineConfig } from '@playwright/test';

/**
 * End-to-end and visual tests. They run in a browser already on the machine (Edge on Windows,
 * Chrome elsewhere; set DENOVO_BROWSER to choose), against a production build of the app, with an
 * invented data set served in place of the real one, so they need neither a browser download nor
 * the data pipeline's output. The build has the accounting invariants switched on.
 *
 * Screenshots depend on the machine's font rendering. The committed ones were taken with Edge
 * on Windows; elsewhere, and in CI, they are not compared.
 */
const PORT = 5174;
const base = `http://localhost:${PORT}/game/de-novo/`;
const channel = process.env.DENOVO_BROWSER ?? (process.platform === 'win32' ? 'msedge' : 'chrome');

export default defineConfig({
  testDir: 'e2e',
  testMatch: '*.spec.ts',
  outputDir: 'e2e/.results',
  snapshotPathTemplate: '{testDir}/snapshots/{arg}{ext}',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  timeout: 60_000,
  ignoreSnapshots: Boolean(process.env.CI) || process.platform !== 'win32',
  expect: { toHaveScreenshot: { animations: 'disabled', maxDiffPixelRatio: 0.002 } },
  use: {
    baseURL: base,
    channel,
    // A machine with no graphics card draws the map in software, which newer Chrome allows only when asked.
    launchOptions: { args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    locale: 'en-US',
    timezoneId: 'UTC',
  },
  webServer: {
    command: `pnpm exec vite build --outDir e2e/.dist --emptyOutDir && pnpm exec vite preview --outDir e2e/.dist --port ${PORT} --strictPort`,
    env: { VITE_CHECK_INVARIANTS: '1' },
    cwd: import.meta.dirname,
    url: base,
    // Always a fresh build: a server left running would serve an old one.
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
