/**
 * Walks the app against the real data assets and saves a screenshot of every screen, for a
 * person to look over. Start the app first (`pnpm --filter @denovo/web dev`).
 *
 *   pnpm --filter @denovo/web exec tsx e2e/tour.ts <output folder> [base url] [theme] [density]
 */
import { chromium, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const out = resolve(process.argv[2] ?? 'tour-shots');
const base = process.argv[3] ?? 'http://localhost:5173/game/de-novo/';
const theme = process.argv[4] ?? 'vault';
const density = process.argv[5] ?? 'comfortable';
mkdirSync(out, { recursive: true });

let browser = process.env.CHROMIUM
  ? await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
  : undefined;
for (const channel of ['msedge', 'chrome'] as const) {
  if (browser) break;
  try {
    browser = await chromium.launch({ channel });
    break;
  } catch {
    // Try the next browser.
  }
}
if (!browser) {
  console.error('tour: no Edge or Chrome found. Set CHROMIUM to the local executable path.');
  process.exit(1);
}

const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
await context.addInitScript(([t, d]) => localStorage.setItem('de-novo.display', JSON.stringify({ theme: t, density: d })), [theme, density]);
const page = await context.newPage();
const problems: string[] = [];
page.on('console', (message) => {
  if (message.type() === 'error') problems.push(message.text());
});
page.on('pageerror', (error) => problems.push(String(error)));

let n = 0;
async function shot(name: string, target: Page = page) {
  await target.evaluate(() => document.fonts.ready);
  await target.waitForTimeout(250);
  n += 1;
  const file = resolve(out, `${String(n).padStart(2, '0')}-${name}.png`);
  await target.screenshot({ path: file });
  console.log(file);
}
const next = () => page.getByRole('button', { name: /^Next:/ }).click();

await page.goto(base);
await shot('title');
await page.getByRole('button', { name: 'Found a new bank' }).click();
await page.getByRole('heading', { name: 'When and how you will run it' }).waitFor();
await shot('new-setup');
await next();
await page.getByRole('heading', { name: 'Where the bank opens' }).waitFor();
await shot('new-county');
await next();
await shot('new-charter');
await next();
await shot('new-model');
await next();
await page.getByRole('heading', { name: 'How it opens' }).waitFor();
await page.getByRole('columnheader', { name: 'Paid a year' }).waitFor({ timeout: 20_000 });
await shot('new-opening');
await next();
await page.getByText(/required of a new bank/).waitFor();
await shot('new-capital');
await next();
await page.getByRole('table').first().waitFor();
await shot('new-plan');
await next();
await shot('new-certificate');
await page.getByRole('button', { name: 'Open the bank' }).click();
await page.getByRole('dialog').waitFor();
await shot('founding');
await page.getByRole('button', { name: /^Begin/ }).click();
await shot('home-opening');

const visit = async (hash: string, name: string) => {
  await page.goto(`${base}#${hash}`);
  // A screen is drawn once the engine has answered: its first panel is the sign of it. While a save of every bank is being written the engine answers late.
  await page.getByRole('main').locator('section > header > :is(h2, h3), section > h3').first().waitFor({ timeout: 20_000 }).catch(() => undefined);
  await page.waitForTimeout(300);
  await shot(name);
};
await visit('/play/deposits/rates', 'deposits-before');
await visit('/play/lending/products', 'lending-products');
await visit('/play/lending/pricing', 'lending');
await visit('/play/treasury/securities', 'securities');
await visit('/play/treasury/funding', 'funding');
await visit('/play/delegation', 'delegation');

await page.goto(`${base}#/play/home`);
for (let i = 0; i < 3; i++) {
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'closed' }).waitFor();
}
await shot('home-3-months');
await page.getByRole('button', { name: 'More ways to continue' }).click();
await page.getByRole('menuitem', { name: 'Play 12 months' }).click();
await page.getByRole('dialog', { name: '12 months played' }).waitFor({ timeout: 60_000 });
await shot('recap');
await page.getByRole('dialog').getByRole('button', { name: 'Close' }).first().click();
await shot('home-15-months');
await page.getByRole('button', { name: /^Changes/ }).click();
await shot('changes');
await page.keyboard.press('Escape');
await visit('/play/bank/balance-sheet', 'balance-sheet');
await page.getByRole('button', { name: /Show entries/ }).first().click();
await page.getByRole('dialog').getByRole('table').waitFor();
await shot('postings');
await page.keyboard.press('Escape');
await visit('/play/bank/income-statement', 'income-statement');
await page.getByRole('radio', { name: 'Quarterly' }).check();
await page.waitForTimeout(300);
await shot('income-statement-quarterly');
await visit('/play/deposits/rates', 'deposits');
await visit('/play/deposits/survey', 'deposits-survey');
await visit('/play/deposits/composition', 'deposits-composition');
await visit('/play/deposits/betas', 'deposits-betas');
await visit('/play/deposits/uninsured', 'deposits-uninsured');
await visit('/play/deposits/fees', 'deposits-fees');
await visit('/play/bank/liquidity', 'bank-liquidity');
await visit('/play/bank/capital', 'bank-capital');
await visit('/play/treasury/securities', 'treasury-securities');
await visit('/play/treasury/trade', 'treasury-trade');
await visit('/play/treasury/rate-risk', 'treasury-rate-risk');
await visit('/play/treasury/hedges', 'treasury-hedges');
await visit('/play/treasury/funding', 'treasury-funding');
await visit('/play/treasury/contingency', 'treasury-contingency');
await visit('/play/treasury/alco', 'treasury-alco');
for(const tab of ['structure','capital','stock','dividends','debt','ratings','board','guidance'])await visit('/play/corporate/'+tab,'corporate-'+tab);
await page.goto(base+'#/play/plan/capital');
await page.getByText('Baseline peak gap').waitFor();
await shot('capital-plan');
await visit('/play/reports/statements','reports');
await page.getByLabel('Statement',{exact:true}).selectOption('flows');
await shot('cash-flows');
await visit('/play/risk/status', 'risk-status');
await visit('/play/risk/exams', 'risk-exams');
await visit('/play/risk/limits', 'risk-limits');
await visit('/play/risk/concentrations', 'risk-concentrations');
await visit('/play/risk/cra', 'risk-cra');
await visit('/play/risk/compliance', 'risk-compliance');
await visit('/play/risk/applications', 'risk-applications');
await visit('/play/lending/pricing', 'lending-pricing');
await visit('/play/lending/tiers', 'lending-tiers');
await visit('/play/lending/pipeline', 'lending-pipeline');
await visit('/play/lending/credit-quality', 'lending-credit-quality');
await visit('/play/lending/material-loans', 'lending-material-loans');
await visit('/play/lending/workouts', 'lending-workouts');
await visit('/play/lending/sales', 'lending-sales');
await visit('/play/lending/programs', 'lending-programs');
await visit('/play/lending/participations', 'lending-participations');
for (const tab of ['catalog', 'active', 'add-ons', 'partnerships', 'performance', 'health']) await visit(`/play/businesses/${tab}`, `businesses-${tab}`);
await visit('/play/businesses/start/treasury', 'businesses-start');
await visit('/play/settings/saves', 'saves');
await visit('/play/settings/display', 'display');

// The economy and the forecast. Charts load their plotting code on first use: give them a moment.
const chart = async (hash: string, name: string) => {
  await page.goto(`${base}#${hash}`);
  await page.waitForTimeout(1200);
  await shot(name);
};
await chart('/play/lending/portfolio', 'lending-portfolio');
await chart('/play/economy/national', 'economy-national');
await chart('/play/economy/rates', 'economy-rates');
await chart('/play/economy/consensus', 'economy-consensus');
await chart('/play/economy/fed', 'economy-fed');
await chart('/play/economy/regional', 'economy-regional');
await chart('/play/economy/disasters', 'economy-disasters');

// The county markets, the bank's offices and the other banks.
await visit('/play/markets/map', 'markets-map');
await visit('/play/markets/list', 'markets');
await page.getByRole('heading', { name: 'Who holds the deposits' }).scrollIntoViewIfNeeded();
await shot('markets-county');
await page.getByRole('heading', { name: 'Who lends here' }).scrollIntoViewIfNeeded();
await shot('markets-county-loans');
await visit('/play/network/offices', 'network');
await visit('/play/network/planner', 'network-planner');
await visit('/play/network/facilities', 'network-facilities');
await visit('/play/network/atms', 'network-atms');
await visit('/play/network/boxes', 'network-boxes');
await visit('/play/marketing/overview', 'marketing-overview');
await visit('/play/marketing/planner', 'marketing-planner');
await visit('/play/marketing/campaigns', 'marketing-campaigns');
await visit('/play/marketing/brand', 'marketing-brand');
await visit('/play/marketing/results', 'marketing-results');
await visit('/play/customers/satisfaction', 'customers-satisfaction');
await visit('/play/customers/segments', 'customers-segments');
await visit('/play/customers/cross-sell', 'customers-cross-sell');
await visit('/play/customers/fees', 'customers-fees');
await visit('/play/operations/staffing', 'operations-staffing');
await visit('/play/operations/technology', 'operations-technology');
await visit('/play/operations/back-office', 'operations-back-office');
await visit('/play/operations/vendors', 'operations-vendors');
await visit('/play/operations/incidents', 'operations-incidents');
await visit('/play/bank/kpis', 'bank-kpis');
await visit('/play/industry/competitors', 'industry-competitors');
await visit('/play/industry/peers', 'industry-peers');
await visit('/play/industry/businesses', 'industry-businesses');
await visit('/play/industry/runs', 'industry-runs');
await visit('/play/industry/failures', 'industry-failures');
await visit('/play/industry/supervision', 'industry-supervision');
await page.goto(`${base}#/play/plan/forecast`);
await page.locator('.uplot canvas').first().waitFor();
await shot('plan-forecast');
await page.getByRole('button', { name: 'Show the range of outcomes' }).click();
await page.getByText(/random economies\. The band covers/).waitFor({ timeout: 60_000 });
await shot('plan-forecast-range');
await page.getByRole('radio', { name: 'Statement' }).check();
await page.getByRole('row', { name: /^Net interest income/ }).waitFor();
await shot('plan-forecast-statement');

await browser.close();
if (problems.length > 0) {
  console.error(`tour: ${problems.length} console errors`);
  for (const p of problems) console.error(`  ${p}`);
  process.exit(1);
}
