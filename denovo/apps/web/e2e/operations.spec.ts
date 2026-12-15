/** Phase 7's screens: Customers, Marketing, Operations, the Network's tabs, Bank > KPIs and the new game's opening setup (23_roadmap.md Phase 7: "screens complete"). */
import { expect, test, type Page } from '@playwright/test';
import { next, playMonth, prepare, rail, walkSection } from './support';
import { existingBank } from './opening';

const tab = (page: Page, name: string) => page.getByRole('link', { name, exact: true }).click();
const applied = (page: Page) => expect(page.getByText('No changes to apply.')).toBeVisible();
const who = (page: Page, area: string) => page.getByRole('radiogroup', { name: `Who decides ${area}` });

test('sets staffing, technology, the back office, fees and features, and marketing, each in the month’s changes', async ({ page }) => {
  test.setTimeout(180_000);
  await existingBank(page);
  await playMonth(page);
  const guidance = page.getByRole('complementary', { name: 'Guidance' });

  // Staffing opens with department heads in the Balanced style: taken by hand, one function run lean and hiring frozen.
  await rail(page, 'Operations').click();
  await expect(page.getByRole('heading', { name: 'By function' })).toBeVisible();
  await expect(who(page, 'staffing').getByRole('radio', { name: 'Delegated' })).toBeChecked();
  await who(page, 'staffing').getByRole('radio', { name: 'Manual' }).click();
  const posture = page.getByRole('combobox', { name: 'Branches and offices: posture' });
  await posture.focus();
  await expect(guidance.getByRole('heading', { name: 'A function’s posture' })).toBeVisible();
  await posture.click();
  await page.getByRole('option', { name: 'Lean' }).click();
  await page.getByRole('checkbox', { name: /^Freeze hiring/ }).check();
  await expect(page.getByText('Over the next 12 months, against leaving things as they are.')).toBeVisible();
  await page.getByRole('button', { name: 'Set staffing' }).click();
  await applied(page);
  await expect(posture).toContainText('Lean');

  // Technology by policy: the core on standard (the player's in every mode), the data warehouse bought, refreshes at five years.
  await tab(page, 'Technology and systems');
  await who(page, 'technology and the back office').getByRole('radio', { name: 'Policy' }).click();
  await page.getByRole('combobox', { name: 'Core system: tier' }).click();
  await page.getByRole('option', { name: 'Standard' }).click();
  await page.getByRole('checkbox', { name: 'Buy data warehouse and analytics' }).check();
  await page.getByRole('combobox', { name: 'Refreshes' }).click();
  await page.getByRole('option', { name: 'Leading edge' }).click();
  await expect(guidance.getByRole('heading', { name: 'The refresh policy' })).toBeVisible();
  await page.getByRole('button', { name: 'Set technology' }).click();
  await applied(page);

  // The back office: sourced as set, internal audit brought in-house.
  await tab(page, 'Back office and outsourcing');
  await page.getByRole('combobox', { name: 'Sourcing' }).click();
  await page.getByRole('option', { name: 'As you set' }).click();
  await page.getByRole('combobox', { name: 'Internal audit: how it is done' }).click();
  await page.getByRole('option', { name: 'Run in-house' }).click();
  await page.getByRole('button', { name: 'Set the back office' }).click();
  await applied(page);

  // Fees and features by policy: a floor on satisfaction, a feature bought, a schedule's control set by hand.
  await rail(page, 'Customers').click();
  await tab(page, 'Fees and features');
  const floor = page.getByRole('textbox', { name: 'The least satisfaction fees are held to' });
  await floor.fill('99');
  await expect(page.getByRole('status').filter({ hasText: 'Enter a whole score from 30 to 80.' })).toBeVisible();
  await floor.fill('60');
  await page.getByRole('checkbox', { name: 'Offer card controls' }).check();
  const overdraft = page.getByRole('textbox', { name: 'Overdraft fee' });
  await overdraft.focus();
  await expect(guidance.getByRole('heading', { name: 'A fee schedule, control by control' })).toBeVisible();
  await overdraft.fill('20');
  await expect(page.getByRole('combobox', { name: 'Household checking: fee level' })).toContainText('Set control by control');
  await page.getByRole('button', { name: 'Set fees and features' }).click();
  await applied(page);

  // Marketing by policy: the budget, its emphasis and the ceiling on payback; a channel's creative refreshed.
  await rail(page, 'Marketing').click();
  const budget = page.getByRole('textbox', { name: 'A year’s budget, of the bank’s assets' });
  await budget.fill('0.2');
  await page.getByRole('combobox', { name: 'Emphasis' }).click();
  await page.getByRole('option', { name: 'Deposit growth' }).click();
  await page.getByRole('textbox', { name: 'The most months a customer won at the margin may take to pay back' }).fill('36');
  await page.getByRole('button', { name: 'Set marketing' }).click();
  await applied(page);
  await expect(budget).toHaveValue('0.2');
  await tab(page, 'Campaigns');
  await page.getByRole('checkbox', { name: 'Refresh Paid search' }).check();
  await page.getByRole('button', { name: 'Set the creative' }).click();
  await applied(page);

  await playMonth(page);
  await page.getByRole('button', { name: /^Changes/ }).click();
  const changes = page.getByRole('dialog', { name: 'Changes in August 2026' });
  for (const row of [/Branches and offices: posture/, /Hiring freeze/, /Core system: tier/, /Upgrade: data warehouse and analytics/, /Internal audit/, /Digital feature: card controls/, /Household checking: overdraft fee/, /Marketing budget, a year over assets/, /Marketing emphasis/, /Creative refreshed: paid search/]) {
    await expect(changes.getByRole('row', { name: row }).first()).toBeVisible();
  }
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Delegation's rows lead to the areas' screens.
  await rail(page, 'Delegation').click();
  await page.getByRole('link', { name: 'Staffing', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'By function' })).toBeVisible();
});

test('works every Customers, Marketing and Operations tab, and Bank > KPIs, by keyboard: each control can be reached, has a name, and is explained', async ({ page }) => {
  test.setTimeout(300_000);
  await existingBank(page);
  for (let i = 0; i < 3; i++) await playMonth(page);
  await walkSection(page, 'Customers', ['Satisfaction', 'Segments and households', 'Cross-sell', 'Fees and features'], ['Satisfaction', 'Segments and households', 'Cross-sell']);
  await walkSection(page, 'Marketing', ['Overview', 'Budget planner', 'Campaigns', 'Brand', 'Results and attribution'], ['Brand', 'Results and attribution']);
  await walkSection(page, 'Operations', ['Staffing', 'Technology and systems', 'Back office and outsourcing', 'Vendors', 'Incidents'], ['Vendors', 'Incidents']);
  await walkSection(page, 'Bank', ['KPIs'], ['KPIs']);
});

test('opens a bank on a bought branch and better platforms, works its network by keyboard, plans a line of marketing and remodels an office, with the county markets', async ({ page }) => {
  test.setTimeout(300_000);
  await prepare(page, { markets: true });
  await page.goto('#/new');
  await page.getByLabel('Seed').fill('E2E-7');
  await page.getByRole('radio', { name: /Hands-on/ }).check();
  await next(page);
  await next(page);
  await page.getByLabel('Bank name').fill('Quarry Lane Bank');
  await next(page);
  await next(page);
  // The opening setup: the first branch bought, digital banking on premium, with the team it opens with.
  await expect(page.getByRole('heading', { name: 'How it opens' })).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Paid a year' })).toBeVisible();
  await page.getByRole('radio', { name: /Buy a building and fit it out/ }).check();
  await page.getByRole('radio', { name: 'digital banking: Premium' }).check();
  await next(page);
  await expect(page.getByText(/required of a new bank/)).toBeVisible();
  await next(page);
  await expect(page.getByRole('columnheader', { name: /Year 3/ })).toBeVisible();
  await next(page);
  await page.getByRole('button', { name: 'Open the bank' }).click();
  await page.getByRole('button', { name: /^Begin/ }).click();
  await playMonth(page);

  await rail(page, 'Operations').click();
  await tab(page, 'Technology and systems');
  await expect(page.getByRole('row', { name: /^Digital banking/ })).toContainText('On premium');
  await rail(page, 'Network').click();
  await expect(page.getByRole('row', { name: /^Full-service branch/ })).toContainText('Owned');

  await walkSection(page, 'Network', ['Branches and offices', 'Expansion planner', 'Facilities and HQ', 'ATMs'], ['ATMs']);

  // An office remodelled this month, with what it would do to the next twelve months.
  await tab(page, 'Branches and offices');
  const office = page.getByRole('combobox', { name: /^Full-service branch in .*: this month$/ });
  await office.click();
  await page.getByRole('option', { name: 'Remodel' }).click();
  await expect(page.getByText(/Remodelled over 3 months/)).toBeVisible();
  await expect(page.getByText('Over the next 12 months, against leaving things as they are.')).toBeVisible();
  await page.getByRole('button', { name: 'Set the branch network' }).click();
  await applied(page);

  // A planned line of marketing, set by hand in the advanced settings.
  await rail(page, 'Marketing').click();
  await tab(page, 'Budget planner');
  await page.getByRole('radio', { name: 'Advanced' }).click();
  await page.getByRole('button', { name: 'Add a line' }).click();
  await page.getByRole('textbox', { name: 'Line 1: dollars a month' }).fill('2500');
  await page.getByRole('button', { name: 'Set the marketing budget' }).click();
  await applied(page);

  await playMonth(page);
  await page.getByRole('button', { name: /^Changes/ }).click();
  const changes = page.getByRole('dialog', { name: 'Changes in August 2026' });
  await expect(changes.getByRole('row', { name: /Marketing settings/ }).first()).toBeVisible();
  await expect(changes.getByRole('row', { name: /Full-service branch being remodelled/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await rail(page, 'Network').click();
  await expect(page.getByRole('row', { name: /^Full-service branch/ })).toContainText('Remodelled by');
});

test('reconciles the KPI drill-down with the peer basis and labels the reporting period', async ({ page }) => {
  await existingBank(page, { markets: true });
  await playMonth(page);
  await rail(page, 'Bank').click();
  await tab(page, 'KPIs');
  await expect(page.getByText(/Your last 1 month\./)).toBeVisible();
  await page.getByText('Period totals and average balances').click();
  for (const label of ['Gross charge-offs', 'Recoveries', 'Average earning assets', 'Tax-equivalent adjustment']) {
    await expect(page.getByText(label, { exact: true })).toBeVisible();
  }
  const loss = page.getByRole('row', { name: /^Net charge-offs over loans/ });
  const yours = await loss.getByRole('cell').nth(1).innerText();
  await rail(page, 'Industry').click();
  await tab(page, 'Peer group');
  await expect(loss.getByRole('cell').first()).toHaveText(yours);
  await expect(loss).toContainText('ending loans');
});
