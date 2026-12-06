import { expect, type Page } from '@playwright/test';
import { buildFixtureData, buildMarketFixtureData } from '../test/fixture-data';

const files = buildFixtureData();
const marketFiles = buildMarketFixtureData();

export interface Setup {
  readonly theme?: 'vault' | 'ledger';
  readonly density?: 'compact' | 'comfortable' | 'touch';
  /** Leave the data folder empty, as on a site deployed without it. */
  readonly noData?: boolean;
  /** Serve the invented data set that has the other banks and the county markets in it: three counties. */
  readonly markets?: boolean;
}

/** Serves the invented data set, fixes the page's random numbers, and sets the display. */
export async function prepare(page: Page, setup: Setup = {}): Promise<void> {
  // The app's data folder only: source files under src/data are left alone.
  await page.route('**/game/de-novo/data/**', async (route) => {
    const path = new URL(route.request().url()).pathname.split('/game/de-novo/data/')[1] ?? '';
    const file = setup.noData ? undefined : (setup.markets ? marketFiles : files).get(path);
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
