import { wipe } from '../../../packages/sim/test/wipe-equity';
import { createEngine, money, credit, debit, post } from '@denovo/sim';
import { expect, type Page } from '@playwright/test';
import { bankConfig, ENFORCEMENT_ACTIONS } from '@denovo/config';
import { loadGameData } from '../src/data/assets';
import { buildFixtureData, buildMarketFixtureData } from '../test/fixture-data';

const files = buildFixtureData();
const marketFiles = buildMarketFixtureData();
/** Made where a test asks for them: the same with clients for the businesses that serve them for a fee. */
let clientFiles: ReturnType<typeof buildMarketFixtureData> | null = null;

export interface Setup {
  readonly theme?: 'vault' | 'ledger';
  readonly density?: 'compact' | 'comfortable' | 'touch';
  /** Leave the data folder empty, as on a site deployed without it. */
  readonly noData?: boolean;
  /** Serve the invented data set that has the other banks and the county markets in it: three counties. */
  readonly markets?: boolean;
  /** With `markets`: the counties have clients for the businesses that serve them for a fee. */
  readonly clients?: boolean;
}

/** Serves the invented data set, fixes the page's random numbers, and sets the display. */
export async function prepare(page: Page, setup: Setup = {}): Promise<void> {
  // The app's data folder only: source files under src/data are left alone.
  await page.route('**/game/de-novo/data/**', async (route) => {
    const path = new URL(route.request().url()).pathname.split('/game/de-novo/data/')[1] ?? '';
    const file = setup.noData ? undefined : (setup.markets ? (setup.clients ? (clientFiles ??= buildMarketFixtureData(true)) : marketFiles) : files).get(path);
    if (!file) return route.fulfill({ status: 404, contentType: 'text/html', body: '<!doctype html><title>Not found</title>' });
    return route.fulfill({ status: 200, contentType: file.contentType, body: Buffer.from(file.body) });
  });
  await page.addInitScript(
    ([theme, density]) => {
      // The seed and charter number offered to a new bank are drawn at random: make the draw repeatable.
      let state = 20260701;
      crypto.getRandomValues = ((array: Uint32Array) => {
        for (let i = 0; i < array.length; i++) {
          state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
          array[i] = state;
        }
        return array;
      }) as typeof crypto.getRandomValues;
      if (theme && !localStorage.getItem('de-novo.display')) localStorage.setItem('de-novo.display', JSON.stringify({ theme, density }));
    },
    [setup.theme ?? null, setup.density ?? 'comfortable'] as const,
  );
}

export const next = (page: Page) => page.getByRole('button', { name: /^Next:/ }).click();

/** Founds a bank with every default and reads the founding message. */
export async function foundBank(page: Page, name = 'Quarry Lane Bank'): Promise<void> {
  await page.goto('#/new');
  await page.getByLabel('Seed').fill('E2E-1');
  await next(page);
  await next(page);
  await page.getByLabel('Bank name').fill(name);
  await next(page);
  await next(page);
  await expect(page.getByRole('heading', { name: 'How it opens' })).toBeVisible();
  await next(page);
  await expect(page.getByText(/required of a new bank/)).toBeVisible();
  await next(page);
  await expect(page.getByRole('columnheader', { name: /Year 3/ })).toBeVisible();
  await next(page);
  await page.getByRole('button', { name: 'Open the bank' }).click();
  await page.getByRole('button', { name: /^Begin/ }).click();
  await expect(page.getByRole('heading', { name: 'Opening position' })).toBeVisible();
}

/** Plays one month and waits for it to close. */
export async function playMonth(page: Page): Promise<void> {
  const month = (await page.getByRole('banner').getByText(/^(January|February|March|April|May|June|July|August|September|October|November|December) \d{4}$/).textContent()) ?? '';
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: `${month} closed` })).toBeVisible();
  // The month is saved a moment after it closes; months played faster than that share a save.
  await expect(page.getByRole('banner').getByText('Saved', { exact: true })).toBeVisible();
}

export async function settle(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
}

/** A section's link in the rail. */
export const rail = (page: Page, section: string) => page.getByRole('navigation', { name: 'Sections' }).getByRole('link', { name: new RegExp(`^${section}`) });

/** The heading of the first panel or step of a page: the page has it once it has been drawn. Its level is by what stands over it. */
export const firstHeading = (page: Page) => page.getByRole('main').locator('section > header > :is(h2, h3), section > h3').first();

/** Every control of the page open now: it has a name, the keyboard can get to it, and with `decides` the guidance panel explains each that sets something. */
export async function walkPage(page: Page, name: string, decides: boolean): Promise<void> {
  const guide = page.getByRole('complementary', { name: 'Guidance' });
  // Everything on the screen that can be worked: it has a name, and the keyboard can get to it.
  const controls = await page.getByRole('main').evaluate((main) => {
    const found = [...main.querySelectorAll<HTMLElement>('button, a[href], input, select, textarea, [role="button"], [role="radio"], [role="combobox"], [role="checkbox"], [role="switch"], [role="slider"], [role="spinbutton"], [role="tab"]')];
    return found
      .filter((el) => {
        const box = el.getBoundingClientRect();
        return box.width > 0 && box.height > 0 && !(el as HTMLButtonElement).disabled && el.getAttribute('aria-disabled') !== 'true' && el.getAttribute('aria-hidden') !== 'true' && (el as HTMLInputElement).type !== 'hidden';
      })
      .map((el, at) => {
        el.setAttribute('data-walk', String(at));
        const labelled = (el.getAttribute('aria-labelledby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent ?? '').join(' ');
        const name = (el.getAttribute('aria-label') ?? '') || labelled || ((el as HTMLInputElement).labels?.[0]?.textContent ?? '') || (el.textContent ?? '') || el.title;
        const group = el.closest('[role="radiogroup"], [role="tablist"], [role="toolbar"]');
        // A table's filter shows and hides rows: it sets nothing of the bank's.
        const setting = el.matches('input:not([type="search"]), select, textarea, [role="radio"], [role="combobox"], [role="checkbox"], [role="switch"], [role="slider"], [role="spinbutton"]');
        return { at, tag: `${el.tagName.toLowerCase()}${el.getAttribute('role') ? `[${el.getAttribute('role') ?? ''}]` : ''}`, name: name.trim().slice(0, 80), reachable: el.tabIndex >= 0 || Boolean(group?.querySelector('[tabindex="0"]')), setting };
      });
  });
  expect(controls.filter((control) => control.name === '').map((control) => `${name}: ${control.tag} has no name`)).toEqual([]);
  expect(controls.filter((control) => !control.reachable).map((control) => `${name}: ${control.name} cannot be reached by keyboard`)).toEqual([]);
  const unexplained: string[] = [];
  for (const control of decides ? controls.filter((entry) => entry.setting) : []) {
    await page.locator(`[data-walk="${control.at}"]`).focus();
    const explained = (await guide.getByRole('heading', { level: 2 }).count()) === 1 && (await guide.locator('p').first().textContent())?.trim() !== '' && (await guide.getByRole('heading', { name: 'What it affects' }).count()) === 1;
    if (!explained) unexplained.push(`${name}: ${control.name}`);
  }
  expect(unexplained).toEqual([]);
}

/**
 * Walks a section by keyboard alone: the section from the rail, then each of its tabs. On every
 * tab, everything that can be worked has a name and can be reached (by Tab, or by the arrow keys
 * within its group); and on a tab that decides something, every setting says what it is and what
 * it affects once it has the focus (19_ui_ux_spec.md §6, §8). `shows` are the tabs that only show
 * the bank: they have no guidance and nothing to apply.
 */
export async function walkSection(page: Page, section: string, tabs: readonly string[], shows: readonly string[] = [], bank = 'Quarry Lane Bank'): Promise<void> {
  await rail(page, section).focus();
  await page.keyboard.press('Enter');
  const guide = page.getByRole('complementary', { name: 'Guidance' });
  for (const tab of tabs) {
    await page.getByRole('navigation', { name: `${section} pages` }).getByRole('link', { name: tab, exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveTitle(`${tab}, ${section} – ${bank} – De Novo`);
    const decides = !shows.includes(tab);
    if (decides) {
      await expect(guide).toBeVisible();
    } else {
      await expect(firstHeading(page)).toBeVisible();
      await expect(guide).toHaveCount(0);
      await expect(page.getByRole('main').getByRole('button', { name: 'Discard changes' })).toHaveCount(0);
    }
    await walkPage(page, tab, decides);
  }
}

// Generate imported files against the exact browser release, including its regional columns.
export async function fixtureAssets(markets = false) {
  const data = await loadGameData(async path => {
    const file = (markets ? marketFiles : files).get(path);
    if (!file) throw new Error(path);
    return new Response(file.body.slice().buffer, { headers: { 'content-type': file.contentType } });
  });
  return { ...(data.industry && data.markets ? { industry: data.industry, markets: data.markets } : {}), macro: data.macro, dataVersion: data.dataVersion, ...(data.regional ? { regional: data.regional } : {}) };
}

/** A small bank closed by its regulator, using the same rules as its reader. */
export async function closedBankSave(): Promise<Buffer> {
  const engine = createEngine(bankConfig, { checkInvariants: true, assets: await fixtureAssets() });
  const game = engine.newGame({
    seed: 'POST-MORTEM',
    bankName: 'Doomed Bank',
    homeState: 'CA',
    countyDeposits: 2_000_000_000,
    commonStock: money.fromDollars(300_000),
    surplus: money.fromDollars(2_700_000),
    preOpeningCosts: money.fromDollars(1_500_000),
  });
  // No business plan: what holds a new bank to its plan is not what this save is for.
  game.plan = null;
  for (let month = 0; month < 120 && game.status === 'active'; month++) engine.advanceMonth(game);
  if (game.status !== 'failed') throw new Error('the bank meant to fail is still open');
  return Buffer.from(engine.save(game, '2026-12-09T00:00:00.000Z'));
}

/** Opens a save from the title screen, as a file. */
export async function openSave(page: Page, bytes: Buffer): Promise<void> {
  await page.goto('');
  await page.locator('input[type=file]').setInputFiles({ name: 'saved.denovo', mimeType: 'application/octet-stream', buffer: bytes });
}

/** Exercise the resolution engine and read its full closure row in the browser. */
export async function marketClosureSave() {
  const engine = createEngine(bankConfig, { checkInvariants: true, assets: await fixtureAssets(true) });
  const game = engine.newGame({
    seed: 'RESOLUTION-1', bankName: 'Sycamore Bank', homeState: 'CA', countyName: 'Larch', homeCounty: 1, countyDeposits: 316_000_000,
    commonStock: money.fromDollars(3_000_000), surplus: money.fromDollars(27_000_000), preOpeningCosts: money.fromDollars(1_500_000),
  });
  engine.advanceMonth(game);
  wipe(game, 2, engine); // Cedar Bank
  engine.advanceMonth(game);
  return Buffer.from(engine.save(game));
}

/** An otherwise solvent bank takes a material loss under a consent order. */
export async function removalSave(): Promise<Buffer> {
  const engine = createEngine(bankConfig, { checkInvariants: true, assets: await fixtureAssets() });
  const game = engine.newGame({
    seed: 'BOARD-1', bankName: 'Larch Bank', homeState: 'CA', countyDeposits: 2_000_000_000,
    commonStock: money.fromDollars(3_000_000), surplus: money.fromDollars(27_000_000), preOpeningCosts: money.fromDollars(1_500_000),
  });
  engine.advance(game, { target: { months: 2 }, stopOn: [] });
  game.enforcement.action = ENFORCEMENT_ACTIONS.indexOf('consent');
  const amount = money.fromDollars(7_000_000);
  post(engine.catalog.chart, game.bank.ledger, {
    source: 'test.loss', period: 2, phase: 'opex', lines: [debit('8390', amount), credit(engine.catalog.roles.cash, amount)],
  });
  engine.advanceMonth(game);
  if (game.status !== 'removed' || game.failure) throw Error('Expected dismissal in September');
  return Buffer.from(engine.save(game, '2026-12-16T00:00:00.000Z'));
}

/** What a filing of a fee given in dollars of the start costs in the month on the banner, as a screen writes it: whole dollars at that month's prices. */
export async function feeNow(page: Page, fee: number): Promise<string> {
  const [name = '', year = ''] = ((await page.getByRole('banner').getByText(/^[A-Z][a-z]+ 20\d\d$/).first().textContent()) ?? '').split(' ');
  const month = (Number(year) - 2026) * 12 + new Date(`${name} 1, ${year} UTC`).getUTCMonth() - 6;
  return `$${Math.round(fee * (1 + bankConfig.opex.annualGrowth) ** (month / 12)).toLocaleString('en-US')}`;
}
