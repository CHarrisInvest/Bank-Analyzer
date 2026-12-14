import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from '@playwright/test';

/**
 * End-to-end and visual tests. They run in a browser already on the machine (Edge on Windows,
 * Chrome elsewhere; set DENOVO_BROWSER to choose), against a production build of the app, with an
 * invented data set served in place of the real one, so they need neither a browser download nor
 * the data pipeline's output. The build has the accounting invariants switched on. A machine
 * with neither Chrome nor a packaged Chromium (a cloud session) uses Playwright's own Chromium,
 * which `tools/session-start.sh` downloads.
 *
 * Screenshots depend on the machine's font rendering. The committed ones were taken with Edge
 * on Windows; elsewhere, and in CI, they are not compared. To look at the screens on another
 * machine, set DENOVO_LOOK to a folder outside the repository and run the visual tests with
 * `--update-snapshots`: that machine's screenshots are written there, and the committed ones
 * are left alone.
 */
const PORT = 5174;
const base = `http://localhost:${PORT}/game/de-novo/`;
/** Where Chrome is installed, as Playwright's `chrome` channel looks for it. */
const CHROME = ['/opt/google/chrome/chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
/** A Chromium packaged by the system, which no channel names. */
const PACKAGED = ['/usr/bin/chromium', '/usr/bin/chromium-browser'];
const packaged = PACKAGED.find((path) => existsSync(path));
const browser: { channel?: string; executablePath?: string } = process.env.DENOVO_BROWSER
  ? { channel: process.env.DENOVO_BROWSER }
  : process.platform === 'win32'
    ? { channel: 'msedge' }
    : CHROME.some((path) => existsSync(path))
      ? { channel: 'chrome' }
      : packaged
        ? { executablePath: packaged }
        : { channel: 'chromium' };
const look = process.env.DENOVO_LOOK ? resolve(process.env.DENOVO_LOOK) : null;

export default defineConfig({
  testDir: 'e2e',
  testMatch: '*.spec.ts',
  outputDir: 'e2e/.results',
  snapshotPathTemplate: look ? `${look}/{arg}{ext}` : '{testDir}/snapshots/{arg}{ext}',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  timeout: 60_000,
  ignoreSnapshots: look ? false : Boolean(process.env.CI) || process.platform !== 'win32',
  expect: { toHaveScreenshot: { animations: 'disabled', maxDiffPixelRatio: 0.002 } },
  use: {
    baseURL: base,
    screenshot: 'only-on-failure',
    ...(browser.channel ? { channel: browser.channel } : {}),
    // A machine with no graphics card draws the map in software, which newer Chrome allows only when asked.
    launchOptions: { args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], ...(browser.executablePath ? { executablePath: browser.executablePath } : {}) },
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
    // Let Vite remove its preview lock even in containers that retain dead processes.
    gracefulShutdown: { signal: 'SIGTERM', timeout: 3000 },
    timeout: 120_000,
  },
});
