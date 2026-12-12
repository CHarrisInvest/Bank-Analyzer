/**
 * Walks the Network screen against the real data assets and saves screenshots, for a person to
 * look over: an office is added, queued and opened. Start the app first
 * (`pnpm --filter @denovo/web dev`).
 *
 *   pnpm --filter @denovo/web exec tsx e2e/network-look.ts <output folder> [base url]
 */
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const out = resolve(process.argv[2] ?? 'network-shots');
const base = process.argv[3] ?? 'http://localhost:5173/game/de-novo/';
mkdirSync(out, { recursive: true });

let browser;
for (const channel of ['msedge', 'chrome'] as const) {
  try {
    browser = await chromium.launch({ channel });
    break;
  } catch {
    // Try the next browser.
  }
}
if (!browser) {
  console.error('network-look: no Edge or Chrome found on this machine.');
  process.exit(1);
}
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
await context.addInitScript(() => localStorage.setItem('de-novo.display', JSON.stringify({ theme: 'vault', density: 'comfortable' })));
const page = await context.newPage();
const problems: string[] = [];
page.on('console', (message) => {
  if (message.type() === 'error') problems.push(message.text());
});
page.on('pageerror', (error) => problems.push(String(error)));

let n = 0;
const shot = async (name: string, fullPage = false) => {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  n += 1;
  const file = resolve(out, `${String(n).padStart(2, '0')}-${name}.png`);
  await page.screenshot({ path: file, fullPage });
  console.log(file);
};
/** One panel of the screen, wherever the page is scrolled to. */
const part = async (title: string, name: string) => {
  n += 1;
  const file = resolve(out, `${String(n).padStart(2, '0')}-${name}.png`);
  const panel = page.locator('section').filter({ has: page.getByRole('heading', { name: title, exact: true }) }).first();
  await panel.scrollIntoViewIfNeeded();
  await panel.screenshot({ path: file });
  console.log(file);
};
const next = () => page.getByRole('button', { name: /^Next:/ }).click();
const play = async (months: number) => {
  for (let i = 0; i < months; i++) {
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.getByRole('banner').getByText('Saved', { exact: true }).waitFor({ timeout: 60_000 });
  }
};

await page.goto(base);
await page.getByRole('button', { name: 'Found a new bank' }).click();
await page.getByRole('heading', { name: 'When and how you will run it' }).waitFor();
for (let i = 0; i < 6; i++) await next();
await page.getByRole('button', { name: 'Open the bank' }).click();
await page.getByRole('button', { name: /^Begin/ }).click();
await play(2);

await page.goto(`${base}#/play/network/offices`);
await page.getByRole('heading', { name: 'Network' }).waitFor();
await page.getByText('Fit-out, paid at once and depreciated').waitFor();
await shot('network-opening');

// A branch in the largest county on the list, and a loan production office in the next.
const rows = page.getByRole('grid', { name: 'Counties' }).getByRole('row');
await rows.nth(1).click();
await page.getByText('Fit-out, paid at once and depreciated').waitFor();
await page.getByRole('button', { name: 'Add to this month’s list' }).click();
await rows.nth(2).click();
await page.getByRole('radio', { name: 'Loan production office' }).click();
await page.getByRole('button', { name: 'Add to this month’s list' }).click();
await page.getByText('Over the next 12 months, against leaving things as they are.').waitFor({ timeout: 30_000 });
await shot('network-list', true);
await part('The bank with these offices, and without', 'network-five-years');
await part('To be started this month', 'network-to-start');
await page.getByRole('button', { name: 'Queue these offices' }).click();
await page.getByText('No changes to apply.').waitFor();
await play(3);
await page.goto(`${base}#/play/network/offices`);
await page.getByText('Being opened').waitFor();
await shot('network-under-way', true);
await part('Your offices', 'network-yours');
await part('Being opened', 'network-being-opened');
await page.getByRole('button', { name: /^Changes/ }).click();
await shot('changes');
await page.keyboard.press('Escape');
await play(5);
await page.goto(`${base}#/play/network/offices`);
await page.getByRole('heading', { name: 'Network' }).waitFor();
await shot('network-open', true);
await part('Your offices', 'network-yours-open');

console.log(problems.length === 0 ? 'No errors in the page.' : `Errors in the page:\n  ${problems.join('\n  ')}`);
await browser.close();
