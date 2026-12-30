import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { bankConfig } from '@denovo/config';
import { createEngine, readSaveHeader, type GameState } from '@denovo/sim';
import { marketAssets } from '../test/business-games';
import { businessGame, goToBusiness, openBusinesses } from './business-saves';
import { rail } from './support';
import { holdBack, letThrough, stopAt, waiting, wired } from './wire';

/** Orders of a business when something breaks (Stage 35, H1): the engine stops as one is signed, the browser cannot write the save, an answer comes after what it was asked for has changed, the projection fails; and a game that was exported, reloaded and imported goes on as one that never was. */
const orders = (page: Page) => page.getByRole('region', { name: 'Orders for this business' });
const signed = (page: Page) => page.getByRole('region', { name: /^Signed for / });
const stands = (page: Page) => page.getByRole('region', { name: 'Where it stands' });
const banner = (page: Page) => page.getByRole('banner');
const saved = (page: Page) => expect(banner(page).getByText('Saved', { exact: true })).toBeVisible();
const button = (page: Page, name: string | RegExp) => orders(page).getByRole('button', { name, ...(typeof name === 'string' ? { exact: true } : {}) });
async function play(page: Page, times = 1) {
  const month = banner(page).getByText(/^[A-Z][a-z]+ 20\d\d$/).first();
  for (let i = 0; i < times; i++) {
    const was = (await month.textContent()) ?? '';
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect(month).not.toHaveText(was);
  }
}
/** The page has drawn whatever it has been told. */
const heard = (page: Page) => page.evaluate(() => new Promise((drawn) => { requestAnimationFrame(() => requestAnimationFrame(drawn)); }));
/** Closes the page and opens the game again from where the browser has it. */
async function again(page: Page, game: Readonly<GameState>) {
  await page.reload();
  await page.getByRole('button', { name: new RegExp(`^Continue ${game.setup.bankName}`) }).click();
  await expect(page.getByRole('navigation', { name: 'Sections' })).toBeVisible();
}
/** Orders the closing of the business whose page is open. */
async function close(page: Page) {
  await button(page, 'Close it').press('Enter');
  await button(page, /^Order the closing in /).press('Enter');
}
async function download(page: Page): Promise<string> {
  await rail(page, 'Settings').click();
  const file = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download a save file' }).click();
  return (await file).path();
}

for (const [when, done] of [['before it has the order', false], ['with the order taken and its answer lost', true]] as const)
  test(`the engine stops as a closing is signed, ${when}: it is said, nothing of it is kept, and it is signed again once`, async ({ page }) => {
    await wired(page);
    const game = await openBusinesses(page, 'atWork');
    await goToBusiness(page, game, 'muniDealer');
    await stopAt(page, 'submitDecisions', done);
    await close(page);
    const told = page.getByRole('dialog');
    await expect(told).toContainText('The game engine stopped and was started again. The game has been returned to its last autosave');
    await expect(told).toContainText('What came after that was not kept.');
    await page.keyboard.press('Escape');
    await expect(told).toHaveCount(0);
    // Nothing says that it is signed, on the page as it stands and after a reload.
    await expect(signed(page)).toHaveCount(0);
    await expect(orders(page).getByRole('status').filter({ hasText: 'Signed for' })).toHaveCount(0);
    await saved(page);
    if (done) {
      await again(page, game);
      await goToBusiness(page, game, 'muniDealer');
    }
    await expect(stands(page)).toContainText('Open');
    await expect(signed(page)).toHaveCount(0);
    // The form is open still where the page was not left: it is signed from there.
    if (done) await close(page);
    else await button(page, /^Order the closing in /).press('Enter');
    await expect(signed(page).getByRole('row', { name: /Close it\./ })).toHaveCount(1);
    await play(page);
    await expect(stands(page)).toContainText('Winding down');
  });

test('a closing whose save cannot be written stands in the game, is said not to be saved, and is there after a reload once it is', async ({ page }) => {
  const game = await openBusinesses(page, 'atWork');
  await goToBusiness(page, game, 'muniDealer');
  await page.evaluate(() => {
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (...args) {
      if (this.name === 'saves') throw new DOMException('Storage full', 'QuotaExceededError');
      return add.apply(this, args);
    };
    window.addEventListener('restore-storage', () => { IDBObjectStore.prototype.add = add; });
  });
  await close(page);
  await expect(signed(page)).toContainText('Close it.');
  await expect(banner(page)).toContainText('Not saved');
  expect(await page.evaluate(() => window.dispatchEvent(new Event('beforeunload', { cancelable: true })))).toBe(false);
  // Withdrawn and signed again while nothing can be written: the order stands once.
  await signed(page).getByRole('button', { name: /^Withdraw the order/ }).press('Enter');
  await page.getByRole('dialog').getByRole('button', { name: 'Withdraw the order' }).press('Enter');
  await expect(signed(page).getByRole('button')).toHaveCount(0);
  // The game is again exactly what its last save holds: that is not written a second time, and it is saved.
  await saved(page);
  await close(page);
  await expect(signed(page).getByRole('row', { name: /Close it\./ })).toHaveCount(1);
  await expect(banner(page)).toContainText('Not saved');
  await rail(page, 'Settings').click();
  await page.evaluate(() => window.dispatchEvent(new Event('restore-storage')));
  await page.getByRole('button', { name: 'Retry autosave' }).click();
  await saved(page);
  await again(page, game);
  await goToBusiness(page, game, 'muniDealer');
  await expect(signed(page).getByRole('row', { name: /Close it\./ })).toHaveCount(1);
  await play(page);
  await expect(stands(page)).toContainText('Winding down');
  await saved(page);
});

test('an answer that comes late changes nothing: a projection of an order no longer open, and a page read before the month was played', async ({ page }) => {
  await wired(page);
  const game = await openBusinesses(page, 'atWork');
  await goToBusiness(page, game, 'muniDealer');
  const comes = orders(page).getByText(/the bank’s net income changes by/), calculating = orders(page).getByText('Calculating');
  // Five years are asked for and then twelve months again: the five years come after the twelve months.
  await button(page, 'Close it').press('Enter');
  await expect(comes).toContainText('Over the next 12 months');
  const closing = await comes.innerText();
  await holdBack(page, 'previewImpact');
  await orders(page).getByRole('radio', { name: '5 years' }).click();
  await expect.poll(() => waiting(page, 'previewImpact')).toBe(1);
  await expect(comes).toHaveCount(0);
  await orders(page).getByRole('radio', { name: '12 months' }).click();
  await expect.poll(() => waiting(page, 'previewImpact')).toBe(2);
  await letThrough(page, 'last');
  await expect(comes).toHaveText(closing);
  await letThrough(page, 'last');
  // Asked of the page after the late answer has been heard.
  await heard(page);
  await expect(comes).toHaveText(closing);
  // One of an order put aside for another says nothing of that other.
  await button(page, 'Hand it to an outside company').press('Enter');
  await expect.poll(() => waiting(page, 'previewImpact')).toBe(1);
  await button(page, 'Close it').press('Enter');
  await expect.poll(() => waiting(page, 'previewImpact')).toBe(2);
  await letThrough(page, 'last');
  await expect(comes).toHaveText(closing);
  await letThrough(page, 'last');
  await heard(page);
  await expect(comes).toHaveText(closing);
  // One asked for before the month is played says nothing of the month after.
  await orders(page).getByRole('radio', { name: '5 years' }).click();
  await expect.poll(() => waiting(page, 'previewImpact')).toBe(1);
  await play(page);
  await expect.poll(() => waiting(page, 'previewImpact')).toBe(2);
  await letThrough(page, 'first');
  await heard(page);
  await expect(comes).toHaveCount(0);
  await expect(calculating.first()).toBeVisible();
  await letThrough(page, 'last');
  await expect(comes).toHaveCount(1);
  await holdBack(page);
  // The page as it was before the month comes after the page as it is.
  await holdBack(page, 'businesses');
  await button(page, /^Order the closing in /).press('Enter');
  await expect(signed(page)).toContainText('Close it.');
  await expect.poll(() => waiting(page, 'businesses')).toBeGreaterThan(0);
  const before = await waiting(page, 'businesses');
  await play(page);
  await expect.poll(() => waiting(page, 'businesses')).toBeGreaterThan(before);
  await letThrough(page, 'last');
  await expect(stands(page)).toContainText('Winding down');
  for (let left = await waiting(page, 'businesses'); left > 0; left--) await letThrough(page, 'last');
  await heard(page);
  await expect(stands(page)).toContainText('Winding down');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('a projection of an order that fails is asked for again where it stands, and the order is signed after it', async ({ page }) => {
  await wired(page);
  const game = await openBusinesses(page, 'atWork');
  await goToBusiness(page, game, 'muniDealer');
  await stopAt(page, 'previewImpact', false);
  await button(page, 'Close it').press('Enter');
  await orders(page).getByRole('button', { name: /^(Retry|Try again)/ }).press('Enter');
  await expect(orders(page).getByText(/the bank’s net income changes by/)).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await button(page, /^Order the closing in /).press('Enter');
  await expect(signed(page).getByRole('row', { name: /Close it\./ })).toHaveCount(1);
  await saved(page);
});

test('a game with businesses goes on alike, reloaded, exported and imported, or never saved at all', async ({ page }) => {
  test.setTimeout(120_000);
  const game = await openBusinesses(page, 'atWork'), MONTHS = 4;
  const month = game.meta.monthIndex, dealer = await goToBusiness(page, game, 'muniDealer');
  await close(page);
  await expect(signed(page)).toContainText('Close it.');
  await saved(page);
  const file = await download(page), hashOf = async (path: string) => readSaveHeader(new Uint8Array(await readFile(path))).stateHash;
  await again(page, game);
  await play(page, MONTHS);
  const reloaded = await hashOf(await download(page));
  await page.locator('input[type=file]').setInputFiles(file);
  await expect(page.getByRole('heading', { name: 'Home', exact: true })).toBeVisible();
  await play(page, MONTHS);
  const imported = await hashOf(await download(page));
  // The same orders and months by the engine alone: from the file, and from the game itself.
  const engine = createEngine(bankConfig, { checkInvariants: true, assets: await marketAssets() });
  const opened = engine.load(new Uint8Array(await readFile(file))), never = structuredClone((await businessGame('atWork')).game);
  expect(engine.submitDecisions(never, { business: { id: dealer, month, action: 'runoff' } }).ok).toBe(true);
  for (let i = 0; i < MONTHS; i++) for (const s of [opened, never]) engine.advanceMonth(s);
  expect([reloaded, imported, engine.hash(opened)]).toEqual(Array(3).fill(engine.hash(never)));
});
