import { expect, test, type Page } from '@playwright/test';
import { foundBank, playMonth, prepare, rail } from './support';

const rate = (page: Page) => page.getByLabel('Money market accounts rate, percent');
const saved = (page: Page) => page.getByRole('banner').getByText('Saved', { exact: true });
const manual = (page: Page) => page.getByRole('radio', { name: 'Manual', exact: true });
const august = /^Load Quarry Lane Bank, August 2026, autosave/;

async function setRate(page: Page) {
  await rail(page, 'Deposits').click();
  await manual(page).click();
  await rate(page).fill('4.50');
  await page.getByRole('button', { name: 'Set deposit pricing' }).click();
  await expect(page.getByText('No changes to apply.')).toBeVisible();
  await expect(rate(page)).toHaveValue('4.50');
}

async function checkRate(page: Page) {
  await expect(page.getByRole('heading', { name: 'Home', exact: true })).toBeVisible();
  await rail(page, 'Deposits').click();
  await expect(manual(page)).toBeChecked();
  await expect(rate(page)).toHaveValue('4.50');
}

test.beforeEach(async ({ page }) => {
  await prepare(page, { markets: true });
  await foundBank(page);
  await playMonth(page);
});

test('import keeps the file on Policy and the original August game on Manual at 4.50%', async ({ page }) => {
  await rail(page, 'Settings').click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download a save file' }).click();
  const path = await (await download).path();
  await setRate(page);
  await rail(page, 'Settings').click();
  await page.locator('input[type=file]').setInputFiles(path);
  await expect(page.getByRole('heading', { name: 'Home', exact: true })).toBeVisible();
  await rail(page, 'Deposits').click();
  await expect(page.getByRole('radio', { name: 'Policy', exact: true })).toBeChecked();
  await rail(page, 'Settings').click();
  // Newest first: imported file, original after applying, original before applying.
  const games = page.getByRole('button', { name: august });
  await expect(games).toHaveCount(3);
  await expect(games.first()).toHaveAccessibleName(/, this game/);
  await expect(games.nth(1)).not.toHaveAccessibleName(/, this game/);
  await games.nth(1).click();
  await checkRate(page);
});

test('reload keeps applied changes and leaves out a later draft', async ({ page }) => {
  await setRate(page);
  await expect(saved(page)).toBeVisible();
  await rate(page).fill('5.00');
  await expect(page.getByText(/Not yet in force/)).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Continue Quarry Lane Bank, August 2026' }).click();
  await checkRate(page);
});

test('founding another bank keeps the original decisions', async ({ page }) => {
  await setRate(page);
  await foundBank(page, 'Second Bank');
  await rail(page, 'Settings').click();
  await page.getByRole('button', { name: august }).first().click();
  await expect(page.getByRole('banner')).toContainText('Quarry Lane Bank');
  await checkRate(page);
});

test('ordinary load of July preserves the applied August rate in local storage', async ({ page }) => {
  await setRate(page);
  await rail(page, 'Settings').click();
  await page.getByRole('button', { name: /Load Quarry Lane Bank, July/ }).click();
  await expect(page.getByRole('heading', { name: 'Home', exact: true })).toBeVisible();
  await expect(page.getByRole('banner')).toContainText('July 2026');
  await rail(page, 'Deposits').click();
  await expect(page.getByRole('radio', { name: 'Policy', exact: true })).toBeChecked();
  await rail(page, 'Settings').click();
  const slots = page.getByRole('button', { name: august });
  await expect(slots).toHaveCount(2);
  await slots.first().click();
  await checkRate(page);
});

test('a failed checkpoint stops a load and offers export and retry', async ({ page }) => {
  await page.evaluate(() => {
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (...args) {
      if (this.name === 'saves') throw new DOMException('Storage full', 'QuotaExceededError');
      return add.apply(this, args);
    };
    window.addEventListener('restore-storage', () => { IDBObjectStore.prototype.add = add; });
  });
  await setRate(page);
  await rail(page, 'Settings').click();
  await page.getByRole('button', { name: /Load Quarry Lane Bank, July/ }).click();
  await expect(page.getByText(/current game could not be saved/i)).toBeVisible();
  await expect(page.getByRole('banner')).toContainText('August 2026');
  await expect(saved(page)).toBeHidden();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download a save file' }).click();
  const path = await (await download).path();
  await page.evaluate(() => window.dispatchEvent(new Event('restore-storage')));
  await page.getByRole('button', { name: 'Retry autosave' }).click();
  await expect(saved(page)).toBeVisible();
  await page.getByRole('button', { name: /Load Quarry Lane Bank, July/ }).click();
  await expect(page.getByRole('heading', { name: 'Home', exact: true })).toBeVisible();
  await expect(page.getByRole('banner')).toContainText('July 2026');
  await rail(page, 'Settings').click();
  await page.locator('input[type=file]').setInputFiles(path);
  await expect(page.getByRole('banner')).toContainText('August 2026');
  await checkRate(page);
});

test('cancelling a file selection leaves the game open and a failed save requires explicit discard', async ({ page }) => {
  await rail(page, 'Settings').click();
  await page.locator('input[type=file]').setInputFiles([]);
  await expect(page.getByRole('banner')).toContainText('August 2026');
  await page.evaluate(() => {
    IDBObjectStore.prototype.add = () => { throw new DOMException('Storage full', 'QuotaExceededError'); };
  });
  await setRate(page);
  await expect(page.getByRole('banner')).toContainText('Not saved');
  const blocked = await page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })));
  expect(blocked).toBe(true);
  await rail(page, 'Settings').click();
  await page.getByRole('button', { name: 'Return to the title screen' }).click();
  await page.getByRole('button', { name: 'Save and leave' }).click();
  await page.getByRole('button', { name: 'Leave without saving' }).click();
  await expect(page.getByRole('heading', { name: 'De Novo' })).toBeVisible();
  await page.getByRole('button', { name: 'Continue Quarry Lane Bank, August 2026' }).click();
  await rail(page, 'Deposits').click();
  await expect(page.getByRole('radio', { name: 'Policy', exact: true })).toBeChecked();
});
