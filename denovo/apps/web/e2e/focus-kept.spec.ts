import { expect, test, type Locator, type Page } from '@playwright/test';
import { openBusinesses } from './business-saves';
import { goTo, PAGES, settled, textAt } from './every-screen';

/**
 * Applying a draft, or discarding it, disables the button that was pressed. The focus stays on the page all the same, on the line that says what is
 * left to apply, and the next Tab goes on from there (19 §8). The page stays where it was, so that what was being changed is still in view: on every
 * screen that decides something, by the keyboard and with the mouse, with text at its usual size and doubled.
 */
const main = (page: Page) => page.getByRole('main'), discard = (page: Page) => main(page).getByRole('button', { name: 'Discard changes' }).first();
/** The button beside it, which puts the draft in force under a name of the screen's own. */
const apply = (page: Page) => discard(page).locator('xpath=following-sibling::button[1]');

/** Changes one thing after another with the keyboard, from the control at `from` on, until something waits to be applied. The first of the page's controls is as a rule who decides. Gives the place of the one changed, counted from the end where it began there (`last`); null where none is open to a change that could be applied. */
async function change(page: Page, from: number, last = false): Promise<number | null> {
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
  const all = await controls.all();
  for (const [at, control] of (last ? all.reverse() : all).slice(0, 14).entries()) {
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

type Marked = Window & { seen?: { readonly scrolls: HTMLElement; readonly down: number; /** How far down the page could stand when it was at its shortest since. */ most: number; readonly places: readonly { readonly one: Element; readonly at: number }[] } };
/** Notes how far down the page stands, and where all of it is that the player sees but for what is held at an edge of the window: the bar and the guidance. */
const look = (page: Page) => discard(page).evaluate((button) => {
  let scrolls = button as HTMLElement;
  while (scrolls.parentElement && !/auto|scroll/.test(getComputedStyle(scrolls).overflowY)) scrolls = scrolls.parentElement;
  const held = (one: Element | null): boolean => one !== null && one !== scrolls && (getComputedStyle(one).position === 'sticky' || held(one.parentElement)), { top, bottom } = scrolls.getBoundingClientRect();
  const places = [...scrolls.querySelectorAll('*')].flatMap((one) => { const box = one.getBoundingClientRect(); return box.height > 0 && box.top >= top && box.bottom <= bottom && !held(one) ? [{ one, at: box.top }] : []; });
  const seen = { scrolls, down: scrolls.scrollTop, most: Infinity, places }, shortest = () => { seen.most = Math.min(seen.most, scrolls.scrollHeight - scrolls.clientHeight); };
  (window as Marked).seen = seen;
  shortest();
  new MutationObserver(shortest).observe(scrolls, { subtree: true, childList: true, characterData: true, attributes: true });
  return places.length;
});
/**
 * How far the page has been moved since, in px. A page that says more or less than before moves what stands under that, and the browser may scroll to hold what is
 * seen where it was: it was moved where it was scrolled and nothing seen stands where it stood. Two things it may do: stand at its end where it has been too short
 * to stay, and bring the line that has the focus to the edge of the window it had left.
 */
const moved = (line: Locator) => line.evaluate((one) => {
  const { seen } = window as Marked;
  if (!seen) return NaN;
  const { scrolls, down, most, places } = seen, edge = scrolls.getBoundingClientRect(), box = one.getBoundingClientRect();
  if (getComputedStyle(one.parentElement ?? one).position === 'static' && (Math.abs(box.top - edge.top) <= 1 || Math.abs(box.bottom - edge.top - scrolls.clientHeight + parseFloat(getComputedStyle(scrolls).scrollPaddingBottom)) <= 1)) return 0;
  return Math.round(Math.min(Math.abs(scrolls.scrollTop - Math.min(down, most)), ...places.filter((place) => place.one.isConnected).map((place) => Math.abs(place.one.getBoundingClientRect().top - place.at))));
});
type Way = 'by the keyboard' | 'with the mouse';
/** Presses a button of the bar, having looked at the page. */
async function press(page: Page, button: Locator, way: Way): Promise<void> {
  if (way === 'by the keyboard') {
    await button.focus();
    expect(await look(page)).toBeGreaterThan(0);
    await page.keyboard.press('Enter');
    return;
  }
  await expect(button).toBeEnabled();
  // With larger text the bar stands at the end of the controls, and the player goes down to it.
  const seen = async () => { const box = await button.boundingBox(); return box !== null && box.y >= 0 && box.y + box.height <= (page.viewportSize()?.height ?? 0); };
  if (!(await seen())) await button.scrollIntoViewIfNeeded();
  expect(await look(page)).toBeGreaterThan(0);
  const box = await button.boundingBox();
  await page.mouse.click((box?.x ?? 0) + (box?.width ?? 0) / 2, (box?.y ?? 0) + (box?.height ?? 0) / 2);
}

const EACH = [...PAGES, 'businesses/line/2', 'businesses/line/5'];
const WAYS = ['by the keyboard', 'with the mouse'] as const, SIZES = ['100%', '200%'] as const, PARTS = 3;
/** Screens that take one order a month: it is given the one way or the other, and the form goes with it. On a desk's page the bar goes too, and the line that says the order is signed has the focus. */
const ONE_A_MONTH: ReadonlySet<string> = new Set(['network/boxes', 'businesses/line/5']), GOES = 'businesses/line/5';
/** Every screen that decides something. */
const DECIDE: ReadonlySet<string> = new Set([
  'bank/capital', 'bank/liquidity', 'lending/products', 'lending/pricing', 'lending/tiers', 'lending/credit-quality', 'lending/material-loans', 'lending/workouts', 'lending/sales', 'lending/programs', 'lending/participations',
  'deposits/rates', 'treasury/securities', 'treasury/trade', 'treasury/rate-risk', 'treasury/hedges', 'treasury/funding', 'treasury/contingency', 'businesses/active', 'businesses/line/2', 'businesses/line/5',
  'network/offices', 'network/planner', 'network/facilities', 'network/boxes', 'marketing/overview', 'marketing/planner', 'marketing/campaigns', 'customers/fees', 'operations/staffing', 'operations/technology', 'operations/back-office',
  'risk/compliance', 'risk/cra', 'risk/applications', 'delegation',
]);
test('every screen named here is one of the game’s', () => expect([...DECIDE].filter((path) => !EACH.includes(path))).toEqual([]));
for (const size of SIZES) for (let part = 0; part < PARTS; part++)
  test(`the focus stays on the page, and the page where it is, after a draft is applied or discarded, text at ${size}, part ${String(part + 1)} of ${String(PARTS)}`, async ({ page }) => {
    test.setTimeout(170_000);
    await openBusinesses(page, 'partnered');
    await textAt(page, size);
    for (const path of EACH.filter((_, i) => i % PARTS === part)) {
      if (path === 'risk/cra') {
        // What a department head decides there is open once the player has taken compliance by hand.
        await goTo(page, 'risk/compliance');
        const manual = main(page).getByRole('radio', { name: 'Manual' }).first();
        if (!(await manual.isChecked())) { await manual.press('Space'); await apply(page).press('Enter'); await expect(main(page).getByText('No changes to apply.')).toBeFocused(); }
      }
      await goTo(page, path);
      if (!DECIDE.has(path)) {
        expect.soft(await discard(page).count(), `${path} decides something and is not named here`).toBe(0);
        continue;
      }
      await expect(discard(page), path).toBeVisible();
      const left = discard(page).locator('xpath=preceding-sibling::p[1]');
      const stays = async (way: Way, where: string, formGoes = false) => {
        // The page asks the engine again for what is in force.
        await settled(page);
        await expect.soft(left, where).toBeFocused();
        // By the keyboard the button is reached first, and the browser scrolls to it: the page is no longer where it was, and who decides, changed there, brings another page over it.
        if (way === WAYS[1] && !formGoes) expect.soft(await moved(left), `${where}: px the page moved`).toBeLessThanOrEqual(1);
        await expect.soft(left, where).toBeInViewport({ ratio: 0.9 });
      };
      for (const way of WAYS) {
        expect(await change(page, 0, way === WAYS[1]), `${path} has something to change`).not.toBeNull();
        await press(page, discard(page), way);
        await expect(left, path).toHaveText('No changes to apply.');
        await stays(way, `${path}, after discarding ${way}`);
      }
      // What the engine refuses stays a draft and a window says why: another control is tried.
      for (const way of ONE_A_MONTH.has(path) ? [size === '100%' ? WAYS[0] : WAYS[1]] : WAYS) for (let at = 0, done = false; !done; ) {
        const changed = await change(page, at, way === WAYS[1]);
        if (changed === null) throw new Error(`nothing can be applied on ${path}`);
        await press(page, apply(page), way);
        const refused = page.getByRole('dialog');
        const signed = main(page).getByRole('status').filter({ hasText: /^Signed for / });
        await expect((path === GOES ? signed : left.filter({ hasText: 'No changes to apply.' })).or(refused).first(), path).toBeVisible({ timeout: 10_000 });
        done = (await refused.count()) === 0;
        if (done && path === GOES) {
          await settled(page);
          await expect.soft(signed, `${path}, after applying ${way}`).toBeFocused();
          await expect.soft(signed, `${path}, after applying ${way}`).toBeInViewport({ ratio: 0.9 });
        } else if (done) await stays(way, `${path}, after applying ${way}`, ONE_A_MONTH.has(path));
        else {
          await page.keyboard.press('Escape');
          await expect(refused).toHaveCount(0);
          await discard(page).press('Enter');
          await expect(left, path).toHaveText('No changes to apply.');
          at = changed + 1;
        }
      }
      // The next Tab goes on from there, and does not start again at the top.
      await page.keyboard.press('Tab');
      expect.soft(await page.evaluate(() => document.activeElement?.closest('main') !== null), path).toBe(true);
      await settled(page);
    }
  });

/** Changes something of a page near the end of its controls and puts it in force with the mouse. Gives the line that has the focus then. */
async function applied(page: Page, path: string): Promise<Locator> {
  const line = discard(page).locator('xpath=preceding-sibling::p[1]');
  expect(await change(page, 0, true), `${path} has something to change`).not.toBeNull();
  await press(page, apply(page), WAYS[1]);
  await expect(line, path).toHaveText('No changes to apply.');
  await expect(line, path).toBeFocused();
  return line;
}
/** How far down the page stands. */
const down = (page: Page) => page.locator('main > div:last-child').evaluate((one) => Math.round(one.scrollTop));

/** Waits until the page has come to rest: a key scrolls it over several frames. */
const rests = async (page: Page) => { let last = -1; await expect.poll(async () => { const now = await down(page), same = now === last; last = now; return same; }, { intervals: [100] }).toBe(true); };

/** Pages on which a month, or a late answer of the engine, changes how tall the controls are. */
const READ = ['treasury/funding', 'treasury/rate-risk', 'operations/staffing', 'operations/technology', 'delegation'];
for (const [text, width, height] of [['100%', 1024, 768], ['125%', 1280, 800], ['200%', 1280, 800]] as const)
  test(`a page that is read after a draft is applied stays where the reader has taken it, text at ${text}, ${String(width)} by ${String(height)}`, async ({ page }) => {
    test.setTimeout(170_000);
    await page.setViewportSize({ width, height });
    await openBusinesses(page, 'partnered');
    await textAt(page, text);
    const stays = async (line: Locator, where: string) => {
      const before = await down(page);
      await expect.soft(line, where).not.toBeInViewport();
      return async () => {
        await settled(page);
        await expect.soft(line, where).not.toBeInViewport();
        // The browser itself may follow what is read as what stands over it grows.
        expect.soft(Math.abs((await down(page)) - before), `${where}: px the page moved`).toBeLessThan(300);
      };
    };
    for (const path of READ) {
      for (const way of ['the wheel', 'the keyboard']) {
        await goTo(page, path);
        const line = await applied(page, path);
        await settled(page);
        if (way === 'the wheel') { await page.mouse.move(width / 2, height / 2); await page.mouse.wheel(0, -1500); } else for (let k = 0; k < 3; k++) { await page.keyboard.press('PageUp'); await rests(page); }
        await rests(page);
        const check = await stays(line, `${path}, a month after ${way}`);
        const banner = page.getByRole('banner'), month = /[A-Z][a-z]+ 20\d\d/.exec(await banner.innerText())?.[0] ?? '';
        expect(month).not.toBe('');
        await page.keyboard.press('Control+Enter');
        await expect(banner).toContainText(`${month} closed`, { timeout: 15_000 });
        await check();
      }
    }
    // The engine answers a moment after the draft has gone, and the reader has gone on by then.
    await goTo(page, 'treasury/rate-risk');
    const line = await applied(page, 'treasury/rate-risk');
    await page.mouse.wheel(0, -1500);
    await rests(page);
    await (await stays(line, 'a late answer'))();
  });

test('the line left with the focus is brought back where the page alone took it out of the window, and only there', async ({ page }) => {
  test.setTimeout(90_000);
  await openBusinesses(page, 'partnered');
  await textAt(page, '200%');
  await goTo(page, 'operations/staffing');
  const bar = discard(page).locator('xpath=..');
  /** What stands over the bar grows or goes, as with a late answer. */
  const over = async (px: number) => { await bar.evaluate((one, to) => { one.style.marginTop = `${String(to)}px`; }, px); await rests(page); }
  const DOES: readonly (readonly [string, () => Promise<unknown>, boolean])[] = [
    ['nothing', () => Promise.resolve(), true],
    ['turns the wheel', async () => { await page.mouse.move(600, 400); await page.mouse.wheel(0, -1); }, false],
    ['presses a key', () => page.keyboard.press('Shift'), false],
    // As a finger does, which leaves the focus where it is.
    ['touches the page', () => page.getByRole('main').dispatchEvent('pointerdown'), false],
    ['changes the window', () => page.setViewportSize({ width: 1280, height: 790 }), false],
    // As a reading aid does, or the bar at the side of the page.
    ['is taken elsewhere', () => page.locator('main > div:last-child').evaluate((one) => { one.scrollTop -= 900; }), false],
    ['is given the focus elsewhere', () => page.getByRole('complementary', { name: 'Guidance' }).evaluate((one: HTMLElement) => { one.focus({ preventScroll: true }); }), false],
  ];
  for (const [does, act, back] of DOES) {
    const line = await applied(page, 'operations/staffing');
    await settled(page);
    await expect(line, does).toBeInViewport({ ratio: 0.9 });
    await act();
    await rests(page);
    const before = await down(page);
    await over(1500);
    if (back) await expect.soft(line, does).toBeInViewport({ ratio: 0.9 });
    else {
      await expect.soft(line, does).not.toBeInViewport();
      expect.soft(await down(page), does).toBe(before);
    }
    await over(0);
  }
});
