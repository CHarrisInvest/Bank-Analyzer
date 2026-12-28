import { expect, test, type Page } from '@playwright/test';
import { openBusinesses } from './business-saves';
import { goTo } from './every-screen';
import { holdBack, letThrough, waiting, wired } from './wire';

/** Continue pressed before the engine has the settings just applied: it asks, since they may still be refused, and what the open question says follows what the engine does with them. */
const asked = (page: Page, title: string) => page.getByRole('dialog', { name: title }), NOT = 'Changes on this screen are not in force', NOW = 'Your changes are in force';
// Behind an open question the bar is hidden from roles, and is read as it stands.
const month = (page: Page) => page.locator('header').getByText(/^[A-Z][a-z]+ 20\d\d$/).first(), manual = (page: Page) => page.getByRole('main').getByRole('radio', { name: 'Manual', exact: true });

/** Takes deposit pricing by hand, applies it and presses Continue at once; then the engine's answer comes. Gives the month on the bar. */
async function atOnce(page: Page): Promise<string> {
  await wired(page);
  await openBusinesses(page, 'partnered');
  await goTo(page, 'deposits/rates');
  await expect(manual(page)).not.toBeChecked();
  const was = (await month(page).textContent()) ?? '';
  await manual(page).check();
  await holdBack(page, 'submitDecisions');
  await page.getByRole('main').getByRole('button', { name: 'Discard changes' }).locator('xpath=following-sibling::button[1]').press('Enter');
  await expect.poll(() => waiting(page, 'submitDecisions')).toBe(1);
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(asked(page, NOT)).toContainText(`Continuing now plays ${was} without them.`);
  await holdBack(page);
  await letThrough(page, 'first');
  await expect(asked(page, NOW)).toContainText(`Continuing now plays ${was} with them.`);
  await expect(page.getByRole('dialog')).not.toContainText('without them');
  // Nothing is played until the player says so.
  await expect(month(page)).toHaveText(was);
  return was;
}

test('a question asked while a setting is on its way says that it is in force once the engine has it, and the month is played with it', async ({ page }) => {
  const was = await atOnce(page);
  await asked(page, NOW).getByRole('button', { name: 'Continue with them' }).press('Enter');
  await expect(month(page)).not.toHaveText(was);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(manual(page)).toBeChecked();
});

test('from such a question the player goes back to the screen, with the setting in force and no month played', async ({ page }) => {
  const was = await atOnce(page);
  await asked(page, NOW).getByRole('button', { name: 'Go back to the screen' }).press('Enter');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(month(page)).toHaveText(was);
  await expect(manual(page)).toBeChecked();
  await expect(page.getByRole('main').getByRole('button', { name: 'Discard changes' })).toBeDisabled();
});
