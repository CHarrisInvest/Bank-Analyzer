import { expect, test, type Page } from '@playwright/test';
import { openBusinesses } from './business-saves';
import { goTo, PAGES, settled } from './every-screen';

/**
 * Applying a draft, or discarding it, disables the button that was pressed. The focus stays on the page all the same, on the line that says what is
 * left to apply, and the next Tab goes on from there (19 §8): on every screen that decides something, by the keyboard alone.
 */
const main = (page: Page) => page.getByRole('main'), discard = (page: Page) => main(page).getByRole('button', { name: 'Discard changes' }).first();
/** The button beside it, which puts the draft in force under a name of the screen's own. */
const apply = (page: Page) => discard(page).locator('xpath=following-sibling::button[1]');

/** Changes one thing after another with the keyboard, from the control at `from` on, until something waits to be applied. The first of the page's controls is as a rule who decides. Gives the place of the one changed; null where none is open to a change that could be applied. */
async function change(page: Page, from: number): Promise<number | null> {
  // A trade is typed and then added to those of the month.
  if (page.url().endsWith('/treasury/trade') && from === 0) {
    await main(page).getByRole('textbox', { name: 'Amount' }).fill('0.1');
    await main(page).getByRole('button', { name: 'Add to orders' }).press('Enter');
    return 0;
  }
  // So is an office.
  if (page.url().endsWith('/network/planner') && from === 0) {
    await main(page).getByRole('button', { name: 'Add to this month’s list' }).press('Enter');
    return 0;
  }
  // Terms are changed for the businesses chosen in the list.
  if (page.url().endsWith('/businesses/active') && from === 0) await main(page).getByRole('button', { name: 'Choose all shown' }).press('Enter');
  const controls = discard(page).locator('xpath=ancestor::div[2]').locator('input[type="radio"]:checked:enabled, [role="checkbox"]:enabled, input[type="checkbox"]:enabled, [role="slider"], input[inputmode]:enabled, [role="combobox"]:enabled');
  for (const [at, control] of (await controls.all()).slice(0, 14).entries()) {
    if (at < from) continue;
    if (!(await control.isVisible())) continue;
    const kind = await control.evaluate((el) => (el instanceof HTMLInputElement ? el.type : (el.getAttribute('role') ?? '')));
    await control.focus();
    if (kind === 'radio') await page.keyboard.press('ArrowRight');
    else if (kind === 'checkbox') await page.keyboard.press('Space');
    else if (kind === 'slider') await page.keyboard.press((await control.getAttribute('aria-valuenow')) === (await control.getAttribute('aria-valuemax')) ? 'ArrowLeft' : 'ArrowRight');
    else if (kind === 'combobox') {
      await page.keyboard.press('Enter');
      // The list takes the focus a moment after it opens, and moves it a moment after each key.
      const chosen = page.locator('[role="option"]:focus'), end = page.getByRole('option').last();
      await expect(chosen).toHaveCount(1);
      const first = await end.evaluate((option) => option === document.activeElement);
      await page.keyboard.press(first ? 'Home' : 'End');
      await expect(first ? page.getByRole('option').first() : end).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page.getByRole('option')).toHaveCount(0);
    } else {
      const is = Number((await control.inputValue()).replaceAll(',', ''));
      await control.fill(Number.isFinite(is) && is > 0 ? (is * 0.9).toFixed(is < 1 ? 2 : is < 1000 ? 1 : 0) : '1');
    }
    // A page may ask the engine what of the change can be had, before it can be applied.
    await page.evaluate(() => new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); }));
    if (!(await discard(page).isEnabled())) continue;
    await expect(discard(page).locator('xpath=preceding-sibling::p[1]')).not.toContainText('Asking', { timeout: 15_000 });
    if (await apply(page).isEnabled()) return at;
    await discard(page).press('Enter');
  }
  return null;
}

const PARTS = 2;
for (let part = 0; part < PARTS; part++)
  test(`the focus stays on the page after a draft is applied or discarded, part ${String(part + 1)} of ${String(PARTS)}`, async ({ page }) => {
    test.setTimeout(170_000);
    await openBusinesses(page, 'partnered');
    const decide: string[] = [];
    for (const path of [...PAGES, 'businesses/line/2', 'businesses/line/5'].filter((_, i) => i % PARTS === part)) {
      if (path === 'risk/cra') {
        // What a department head decides there is open once the player has taken compliance by hand.
        await goTo(page, 'risk/compliance');
        const manual = main(page).getByRole('radio', { name: 'Manual' }).first();
        if (!(await manual.isChecked())) { await manual.press('Space'); await apply(page).press('Enter'); await expect(main(page).getByText('No changes to apply.')).toBeFocused(); }
      }
      await goTo(page, path);
      if ((await discard(page).count()) === 0) continue;
      const left = discard(page).locator('xpath=preceding-sibling::p[1]');
      expect(await change(page, 0), `${path} has something to change`).not.toBeNull();
      await discard(page).press('Enter');
      await expect(left, path).toHaveText('No changes to apply.');
      await expect.soft(left, `${path}, after discarding`).toBeFocused();
      // What the engine refuses stays a draft and a window says why: another control is tried.
      for (let from = 0, done = false; !done; ) {
        const at = await change(page, from);
        if (at === null) throw new Error(`nothing can be applied on ${path}`);
        await apply(page).press('Enter');
        const refused = page.getByRole('dialog');
        await expect(left.filter({ hasText: 'No changes to apply.' }).or(refused).first(), path).toBeVisible({ timeout: 10_000 });
        done = (await refused.count()) === 0;
        if (done) await expect.soft(left, `${path}, after applying`).toBeFocused();
        else {
          await page.keyboard.press('Escape');
          await expect(refused).toHaveCount(0);
          await discard(page).press('Enter');
          await expect(left, path).toHaveText('No changes to apply.');
          from = at + 1;
        }
      }
      // The next Tab goes on from there, and does not start again at the top.
      await page.keyboard.press('Tab');
      expect.soft(await page.evaluate(() => document.activeElement?.closest('main') !== null), path).toBe(true);
      await settled(page);
      decide.push(path);
    }
    // Each screen that decides something was tried, so a page that no longer shows its bar is noticed.
    expect(decide.length).toBeGreaterThanOrEqual(17);
  });
