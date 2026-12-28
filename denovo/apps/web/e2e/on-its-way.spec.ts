import { expect, test, type Page } from '@playwright/test';
import { openBusinesses } from './business-saves';
import { goTo } from './every-screen';
import { holdBack, letThrough, waiting, wired } from './wire';

/**
 * The question Continue asks stays open while the engine answers and while the screen under it changes. Whatever becomes of the changes it asked about (taken, dropped, left
 * behind), it says only what is so: whether changes wait on the screen, and what Continue plays. It never says of a change that it is in force.
 */
const question = (page: Page) => page.getByRole('dialog'), WAIT = 'Changes on this screen are not in force', NONE = 'No changes on this screen wait to be applied';
// Behind an open question the page is hidden from roles, and the bar is read as it stands.
const month = (page: Page) => page.locator('header').getByText(/^[A-Z][a-z]+ 20\d\d$/).first(), mode = (page: Page, name: string) => page.getByRole('main').getByRole('radio', { name, exact: true });
const apply = (page: Page) => page.getByRole('main').getByRole('button', { name: 'Discard changes' }).locator('xpath=following-sibling::button[1]'), forward = (page: Page) => page.getByRole('button', { name: 'Continue', exact: true });

/** Drafts that deposit pricing is decided by hand. Gives the month on the bar. */
async function drafted(page: Page): Promise<string> {
  await wired(page);
  await openBusinesses(page, 'partnered');
  await goTo(page, 'deposits/rates');
  await expect(mode(page, 'Manual')).not.toBeChecked();
  await mode(page, 'Manual').check();
  return (await month(page).textContent()) ?? '';
}
/** Applies what is drafted, and the engine's answer waits. */
async function applied(page: Page): Promise<void> {
  await holdBack(page, 'submitDecisions');
  await apply(page).press('Enter');
  await expect.poll(() => waiting(page, 'submitDecisions')).toBe(1);
}
async function answered(page: Page): Promise<void> {
  await holdBack(page);
  await letThrough(page, 'first');
}
/** The question once no changes wait: nothing of them is claimed, and nothing is played. */
async function noneWait(page: Page, was: string, plays: string): Promise<void> {
  await expect(page.getByRole('dialog', { name: NONE })).toContainText(`Continuing now plays ${plays}.`);
  await expect(question(page)).not.toContainText(/in force|taken|with them|without/);
  await expect(month(page)).toHaveText(was);
}

test('a question asked while a setting is on its way says that no changes wait once the engine has it, and the month is played with it', async ({ page }) => {
  const was = await drafted(page);
  await applied(page);
  await forward(page).click();
  await expect(page.getByRole('dialog', { name: WAIT })).toContainText(`Continuing now plays ${was}, with only what you have applied.`);
  await answered(page);
  await noneWait(page, was, was);
  await question(page).getByRole('button', { name: 'Continue', exact: true }).press('Enter');
  await expect(month(page)).not.toHaveText(was);
  await expect(question(page)).toHaveCount(0);
  await expect(mode(page, 'Manual')).toBeChecked();
});

test('from such a question the player goes back to the screen, with the setting in force and no month played', async ({ page }) => {
  const was = await drafted(page);
  await applied(page);
  await forward(page).click();
  await answered(page);
  await noneWait(page, was, was);
  await question(page).getByRole('button', { name: 'Go back to the screen' }).press('Enter');
  await expect(question(page)).toHaveCount(0);
  await expect(month(page)).toHaveText(was);
  await expect(mode(page, 'Manual')).toBeChecked();
  await expect(page.getByRole('main').getByRole('button', { name: 'Discard changes' })).toBeDisabled();
});

test('changes never applied and left behind by the browser’s Back are not said to be in force, and are not', async ({ page }) => {
  const was = await drafted(page);
  await forward(page).click();
  await expect(page.getByRole('dialog', { name: WAIT })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/play\/home/);
  await noneWait(page, was, was);
  await question(page).getByRole('button', { name: 'Go back to the screen' }).press('Enter');
  await goTo(page, 'deposits/rates');
  await expect(mode(page, 'Manual')).not.toBeChecked();
});

test('what is changed after Apply and dropped by the engine’s answer is not said to be in force', async ({ page }) => {
  const was = await drafted(page);
  await applied(page);
  await mode(page, 'Delegated').check();
  await forward(page).click();
  await expect(page.getByRole('dialog', { name: WAIT })).toBeVisible();
  await answered(page);
  await noneWait(page, was, was);
  await question(page).getByRole('button', { name: 'Go back to the screen' }).press('Enter');
  await expect(mode(page, 'Manual')).toBeChecked();
});

test('the question says how far it plays, and pressed before the engine’s answer it plays what was applied', async ({ page }) => {
  const was = await drafted(page);
  for (const [item, says] of [['Play 12 months', '12 months'], ['Play to the quarter end', 'to the quarter end']] as const) {
    await page.getByRole('button', { name: 'More ways to continue' }).click();
    await page.getByRole('menuitem', { name: item }).click();
    await expect(question(page)).toContainText(`Continuing now plays ${says}, with only what you have applied.`);
    await question(page).getByRole('button', { name: 'Go back to the changes' }).press('Enter');
    await expect(question(page)).toHaveCount(0);
  }
  await applied(page);
  await forward(page).click();
  await question(page).getByRole('button', { name: 'Continue anyway' }).press('Enter');
  await answered(page);
  await expect(month(page)).not.toHaveText(was);
  await expect(mode(page, 'Manual')).toBeChecked();
});
