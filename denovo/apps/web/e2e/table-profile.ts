/** Time the production grid in isolation, without shipping a test route. */
import { chromium } from '@playwright/test';
import { build, preview } from 'vite';
import { resolve } from 'node:path';

const outDir = 'e2e/.results/grid';
await build({ publicDir: false, build: { outDir, sourcemap: false, rollupOptions: { input: resolve('e2e/table-profile.html') } } });
const server = await preview({ build: { outDir } });
const browser = await chromium.launch(process.env.DENOVO_PROFILE_CHROME === '1'
  ? { channel: 'chrome', headless: false }
  : process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
try {
  console.log('browser', browser.version(), process.platform, process.arch);
  const page = await browser.newPage();
  page.on('pageerror', console.error);
  await page.goto('http://localhost:4173/game/de-novo/e2e/table-profile.html');
  await page.getByRole('grid').waitFor();
  const figures = await page.evaluate(async () => {
    const header = Array.from(document.querySelectorAll<HTMLElement>('[role=columnheader]')).find(h => h.textContent?.includes('Deposits'));
    const filter = document.querySelector<HTMLInputElement>('input');
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    if (!header || !filter || !set) throw Error('Missing grid');
    const time = async (run: () => void) => {
      const start = performance.now();
      run();
      await new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done())));
      return Math.round(performance.now() - start);
    };
    const change = (value: string) => {
      set.call(filter, value);
      filter.dispatchEvent(new Event('input', {bubbles: true}));
    };
    const runs = [];
    for (let i = 0; i < 7; i++) {
      const sort = await time(() => header.click());
      const order = header.getAttribute('aria-sort');
      if (order !== 'descending') throw Error('Unexpected order ' + order);
      const ms = await time(() => change('Bank 137'));
      if (document.querySelector('[role=grid]')?.getAttribute('aria-rowcount') !== '276') throw Error('Incorrect match count');
      runs.push({sort, filter: ms});
      await time(() => change(''));
      await time(() => header.click());
      await time(() => header.click());
    }
    return runs;
  });
  console.log(figures);
} finally {
  await browser.close();
  await server.close();
}
