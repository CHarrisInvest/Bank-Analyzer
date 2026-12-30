import { readFile } from 'node:fs/promises';
import { readSaveHeader } from '@denovo/sim';
import { expect, test, type Page } from '@playwright/test';
import { existingBank } from './opening';
import { playMonth, rail } from './support';

/** A part of the game that cannot be loaded or drawn takes only its own place (the review of Phase 9, finding 4.3). */
const banner = (page: Page) => page.getByRole('banner');
/** A mark on the page, which goes if anything loads the page again. */
const mark = (page: Page) => page.evaluate(() => { document.documentElement.dataset.mark = 'here'; });
const marked = (page: Page) => page.evaluate(() => document.documentElement.dataset.mark === 'here');
async function download(page: Page) {
  await rail(page, 'Settings').click();
  const file = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download a save file' }).click();
  return readSaveHeader(new Uint8Array(await readFile(await (await file).path())));
}

test('a missing map file leaves the game: the list at once, play and export, and a refresh the player chooses', async ({ page }) => {
  await existingBank(page, { markets: true });
  await page.route('**/CountyMap-*.js', (route) => route.abort());
  await mark(page);
  await rail(page, 'Markets').click();
  await expect(page.getByText('The map could not be loaded, so here is the list')).toBeVisible();
  const counties = page.getByRole('grid', { name: 'County markets' });
  await expect(counties.getByRole('row')).toHaveCount(4);
  await expect(page.getByRole('heading', { name: 'Who holds the deposits', exact: true })).toBeVisible();
  // The game goes on around it, and on this page.
  await playMonth(page);
  await expect(counties).toBeVisible();
  await page.getByRole('link', { name: 'List', exact: true }).click();
  await expect(counties).toBeVisible();
  await rail(page, 'Home').click();
  await expect(page.getByRole('heading', { name: 'Home', exact: true })).toBeVisible();
  expect((await download(page)).monthIndex).toBe(1);
  expect(await marked(page)).toBe(true);
  // The file is served again: the player refreshes, and comes back to the game as it was.
  await page.unroute('**/CountyMap-*.js');
  await rail(page, 'Markets').click();
  await page.getByRole('button', { name: 'Refresh the page' }).click();
  await page.getByRole('button', { name: /^Continue Quarry Lane Bank, August 2026/ }).click();
  await rail(page, 'Markets').click();
  await expect(page.getByRole('img', { name: /^Map of counties/ }).locator('canvas')).toBeVisible();
});

test('a browser that cannot draw says so where the map would be, with the rest of the page as it is', async ({ page }) => {
  await existingBank(page, { markets: true });
  await page.evaluate(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
    OffscreenCanvas.prototype.getContext = () => null;
  });
  await mark(page);
  await rail(page, 'Markets').click();
  await expect(page.getByText('This browser could not draw the map. Every county is in the List tab, with the same figures.')).toBeVisible();
  await expect(page.getByText('The map could not be loaded')).toHaveCount(0);
  await expect(page.getByRole('list', { name: 'Deposits, by shade' })).toBeVisible();
  await playMonth(page);
  await page.getByRole('link', { name: 'List', exact: true }).click();
  await expect(page.getByRole('grid', { name: 'County markets' }).getByRole('row')).toHaveCount(4);
  expect(await marked(page)).toBe(true);
});

test('a screen that fails is said to have failed in its own place, and is tried again when the player asks', async ({ page }) => {
  // The page's figures come in a shape it cannot draw, once.
  await page.addInitScript(() => {
    const listen = Worker.prototype.addEventListener as (this: Worker, ...args: unknown[]) => void, post = Worker.prototype.postMessage as (this: Worker, ...args: unknown[]) => void;
    let id = '';
    Worker.prototype.postMessage = function (this: Worker, ...args: unknown[]) {
      const message = args[0] as { id?: string; path?: string[] };
      if (message.path?.[0] === 'statement' && !id) id = message.id ?? '';
      post.apply(this, args);
    };
    Worker.prototype.addEventListener = function (this: Worker, ...args: unknown[]) {
      const [type, heard, ...rest] = args as [string, (event: unknown) => void, ...unknown[]];
      if (type !== 'message') return listen.apply(this, args);
      listen.call(this, type, (event: MessageEvent<{ id?: string }>) => { heard.call(this, id && event.data.id === id ? { data: { id, type: 'RAW', value: 7 } } : event); }, ...rest);
    } as typeof Worker.prototype.addEventListener;
  });
  await existingBank(page);
  await mark(page);
  await rail(page, 'Bank').click();
  const trouble = page.getByRole('region', { name: 'This page could not be shown' });
  await expect(trouble).toContainText('Your game is still open, and the other pages work as before.');
  // The fault's own words are for a report, and are not read as part of the page's.
  await expect(trouble.getByRole('code')).toBeHidden();
  await trouble.getByText('What to send with a report of this fault').click();
  await expect(trouble.getByRole('code')).not.toBeEmpty();
  await expect(banner(page)).toContainText('Quarry Lane Bank');
  const file = page.waitForEvent('download');
  await trouble.getByRole('button', { name: 'Download a save file' }).click();
  await file;
  await trouble.getByRole('button', { name: 'Try again' }).click();
  await expect(trouble).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Bank', exact: true })).toBeVisible();
  await rail(page, 'Home').click();
  await expect(page.getByRole('heading', { name: 'Opening position' })).toBeVisible();
  expect(await marked(page)).toBe(true);
});
