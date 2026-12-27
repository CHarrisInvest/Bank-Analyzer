import { homeUi } from '@denovo/config';
import { expect, test, type Page } from '@playwright/test';
import { openBusinesses } from './business-saves';
import { rail } from './support';

/** The stop a player may choose for playing several months: off as a game opens, chosen beside the ways to play on, and in the month a business comes to need an answer it says what, once, and leads there. */
const more = (page: Page) => page.getByRole('button', { name: 'More ways to continue' });
const box = (page: Page) => page.getByRole('menuitemcheckbox', { name: homeUi.stop.setting });
const months = async (page: Page) => { await more(page).press('Enter'); await page.getByRole('menuitem', { name: 'Play 12 months' }).click(); };
const recap = (page: Page) => page.getByRole('dialog', { name: /^\d+ months? played$/ });

test('stops where a payment falls due while months run, leads to its page, and does not stop for it again', async ({ page }) => {
  test.setTimeout(150_000);
  await openBusinesses(page, 'payments');
  // By keyboard alone. The choice stays in the menu, which stays open.
  await more(page).press('Enter');
  await expect(box(page)).toHaveAttribute('aria-checked', 'false');
  await expect(box(page)).toContainText(homeUi.stop.says);
  await page.keyboard.press('End');
  await expect(box(page)).toBeFocused();
  await page.keyboard.press('Space');
  await expect(box(page)).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
  await months(page);
  await expect(recap(page)).toHaveAccessibleName('3 months played');
  await expect(recap(page)).toContainText('Stopped because a business needs your answer.');
  await expect(recap(page).getByRole('heading', { name: homeUi.stop.title })).toBeVisible();
  const what = recap(page).getByRole('listitem').filter({ hasText: 'to set it up' });
  await expect(what).toContainText(/The bank is to pay \$[\d,]+ to set it up\./);
  expect(await recap(page).innerText()).not.toMatch(/[·→_{}]|#\d|undefined|\bcents\b/);
  await what.getByRole('link', { name: /^Go to / }).press('Enter');
  await expect(recap(page)).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'What waits' })).toContainText('to set it up');
  // Home lists the same, and it still waits: playing on does not stop for it again.
  await rail(page, 'Home').click();
  await expect(page.getByRole('region', { name: homeUi.waits.title, exact: true })).toContainText('to set it up');
  await months(page);
  await expect(recap(page)).toBeVisible({ timeout: 60_000 });
  await expect(recap(page).getByRole('heading', { name: homeUi.stop.title })).toHaveCount(0);
  await expect(recap(page)).not.toHaveAccessibleName('1 month played');
  await page.keyboard.press('Escape');
  // The choice is kept in this browser.
  await page.reload();
  expect(await page.evaluate(() => (JSON.parse(localStorage.getItem('de-novo.display') ?? '{}') as { answerStop?: boolean }).answerStop)).toBe(true);
});

test('plays on past it where the player has not chosen the stop', async ({ page }) => {
  test.setTimeout(120_000);
  await openBusinesses(page, 'payments');
  await months(page);
  await expect(recap(page)).toBeVisible({ timeout: 60_000 });
  await expect(recap(page)).not.toHaveAccessibleName('3 months played');
  await expect(recap(page).getByRole('heading', { name: homeUi.stop.title })).toHaveCount(0);
});
