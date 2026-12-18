import {corporateSave} from './corporate-fixture';
/**
 * Screenshots of every screen (19_ui_ux_spec.md §11): all of them in both themes at the default
 * density, and the three densest screens again in compact and touch. Update the committed
 * images with `pnpm --filter @denovo/web e2e:update` after an intended change, and look at them.
 */
import { expect, test, type Page } from '@playwright/test';
import { marketClosureSave, closedBankSave, removalSave, next, openSave, playMonth, prepare, rail, settle, type Setup } from './support';
import { existingBank } from './opening';

const THEMES = ['vault', 'ledger'] as const;
const DENSITIES = ['compact', 'touch'] as const;

async function shot(page: Page, name: string, setup: Required<Pick<Setup, 'theme' | 'density'>>, mask: Parameters<Page['locator']>[0][] = []) {
  await settle(page);
  await expect.soft(page).toHaveScreenshot(`${setup.theme}-${setup.density}-${name}.png`, { mask: mask.map((selector) => page.locator(selector)), maskColor: '#7f8a84' });
}

async function visit(page: Page, section: string, tab?: string) {
  await rail(page, section).click();
  if (tab) await page.getByRole('link', { name: tab, exact: true }).click();
  await expect(page.getByRole('heading', { name: section, exact: true })).toBeVisible();
}

for (const theme of THEMES) {
  test(`corporate workspace, ${theme}`, async ({page})=>{
    test.setTimeout(120_000);
    const setup={theme,density:'comfortable'} as const;
    await prepare(page,setup);
    await openSave(page,(await corporateSave('premier')).bytes);
    await rail(page,'Corporate').click();
    for(const [id,name] of Object.entries({structure:'Structure',capital:'Capital actions',stock:'Shareholders & stock',dividends:'Dividends',debt:'Debt & preferred',ratings:'Ratings',board:'Board',guidance:'Guidance & analysts'})){
      await page.getByRole('navigation',{name:'Corporate pages'}).getByRole('link',{name,exact:true}).click();
      await expect(page.getByRole('main').getByRole('heading',{level:3}).first()).toBeVisible();
      await shot(page,'corporate-'+id,setup);
    }
    await visit(page,'Corporate','Board');
    await page.getByText('Change credit ceiling').click();
    await page.getByLabel('Nonperforming loans (%)').fill('25');
    await page.getByText(/Excessive delinquency/).scrollIntoViewIfNeeded();
    await shot(page,'corporate-counter',setup);
    await visit(page,'Corporate','Ratings');
    await page.getByText('Request coverage').click();
    await page.getByText('Review terms').click();
    await shot(page,'corporate-confirm',setup);
    await page.keyboard.press('Escape');
    await visit(page,'Plan','Capital plan');
    await expect(page.getByText('Baseline peak gap')).toBeVisible();
    await shot(page,'capital-plan',setup);
    await page.getByLabel('Path',{exact:true}).selectOption('severe');
    await page.getByRole('grid',{name:'Capital constraints'}).scrollIntoViewIfNeeded();
    await shot(page,'capital-stress',setup);
    await rail(page,'Reports').click();
    for(const id of ['balance','income','equity','flows','returns','common','forms','metrics']){
      await page.getByLabel('Statement',{exact:true}).selectOption(id);
      await expect(page.getByText('Closing cash',{exact:true})).toBeVisible();
      await shot(page,'reports-'+id,setup);
    }
  });
  test(`group decisions, ${theme}`,async({page})=>{
    const setup={theme,density:'comfortable'} as const;
    await prepare(page,setup);
    await openSave(page,(await corporateSave('group')).bytes);
    await rail(page,'Corporate').click();
    await expect(page.getByText('Parent cash',{exact:true})).toBeVisible();
    await shot(page,'corporate-parent',setup);
    await visit(page,'Corporate','Debt & preferred');
    await page.getByLabel('Financing instruction').selectOption('issue');
    await page.getByLabel('Instrument',{exact:true}).selectOption('line');
    await page.getByText(/matched months|Unavailable on these terms/).scrollIntoViewIfNeeded();
    await shot(page,'corporate-facility',setup);
    await visit(page,'Corporate','Dividends');
    await page.getByLabel('Legal entity').selectOption('1');
    await page.getByLabel('Dividend instruction').selectOption('policy');
    await page.getByLabel('Execution',{exact:true}).selectOption('policy');
    await page.getByText(/matched months|Unavailable on these terms/).scrollIntoViewIfNeeded();
    await shot(page,'corporate-upstream',setup);
    await rail(page,'Reports').click();
    await page.getByLabel('Reporting scope').selectOption('parent');
    await page.getByLabel('Statement',{exact:true}).selectOption('forms');
    await expect(page.getByText('Double leverage')).toBeVisible();
    await shot(page,'reports-parent',setup);
  });
  test(`every screen, ${theme}`, async ({ page }) => {
    test.setTimeout(300_000);
    const setup = { theme, density: 'comfortable' } as const;
    await prepare(page, setup);
    await page.goto('');
    await shot(page, 'title', setup);

    await page.getByRole('button', { name: 'Found a new bank' }).click();
    await page.getByLabel('Seed').fill('VISUAL-1');
    await shot(page, 'new-1-start', setup);
    await next(page);
    await expect(page.getByText('12 rows')).toBeVisible();
    await shot(page, 'new-2-county', setup);
    await next(page);
    await page.getByLabel('Bank name').fill('Quarry Lane Bank');
    await expect(page.getByRole('heading', { name: 'The charters compared' })).toBeVisible();
    await shot(page, 'new-3-name-and-charter', setup);
    await next(page);
    await shot(page, 'new-4-business-model', setup);
    await next(page);
    await expect(page.getByRole('columnheader', { name: 'Paid a year' })).toBeVisible();
    await shot(page, 'new-4-opening-setup', setup);
    await next(page);
    await expect(page.getByText(/required of a new bank/)).toBeVisible();
    await shot(page, 'new-5-capital', setup);
    await next(page);
    await expect(page.getByRole('columnheader', { name: /Year 3/ })).toBeVisible();
    await shot(page, 'new-6-business-plan', setup);
    await page.getByRole('heading', { name: 'Quarter by quarter, as the regulator approves it' }).scrollIntoViewIfNeeded();
    await shot(page, 'new-6-business-plan-quarters', setup);
    await next(page);
    await shot(page, 'new-7-charter', setup);
    await page.getByRole('button', { name: 'Open the bank' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await shot(page, 'founding-message', setup);
    await page.getByRole('button', { name: /^Begin/ }).click();
    await expect(page.getByRole('banner').getByText('Saved', { exact: true })).toBeVisible();
    await shot(page, 'home-at-opening', setup);

    await playMonth(page);
    await expect(page.getByText('First month', { exact: true }).first()).toBeVisible();
    await shot(page, 'home-first-close', setup);
    for (let i = 1; i < 4; i++) await playMonth(page);
    await page.getByRole('heading', { name: 'Home' }).click();
    await shot(page, 'home', setup);
    await page.getByRole('button', { name: /^Changes/ }).click();
    await shot(page, 'changes', setup);
    await page.keyboard.press('Escape');

    await visit(page, 'Bank');
    await shot(page, 'balance-sheet', setup);
    await page.getByRole('button', { name: /^Interest-bearing balances at the Federal Reserve, Oct 2026/ }).click();
    await expect(page.getByRole('dialog').getByRole('table')).toBeVisible();
    await shot(page, 'ledger-entries', setup);
    await page.keyboard.press('Escape');
    await visit(page, 'Bank', 'Income statement');
    await shot(page, 'income-statement', setup);

    await visit(page, 'Lending');
    await page.getByRole('checkbox', { name: 'Offer Jumbo mortgages' }).check();
    await expect(page.getByText(/adds no platform cost/)).toBeVisible();
    await expect(page.getByText('Calculating')).toHaveCount(0);
    await shot(page, 'lending-products', setup);
    await page.getByRole('button', { name: 'Discard changes' }).click();
    await visit(page, 'Lending', 'Pricing and standards');
    await page.getByRole('combobox', { name: 'Auto loans (direct) pricing' }).click();
    await page.getByRole('option', { name: 'Aggressive' }).click();
    await expect(page.getByText('Over the next 12 months, against leaving things as they are.')).toBeVisible();
    await expect(page.getByText('Calculating')).toHaveCount(0);
    await shot(page, 'lending', setup);
    const guide = page.getByRole('complementary', { name: 'Guidance' });
    const effects = guide.getByLabel('Contributions to the change in book net income');
    // Scroll only the guidance pane. Centering the list on the page can crop the banner.
    await effects.evaluate(el => {
      const pane = el.closest('aside');
      if (!pane) throw new Error('Missing guidance pane');
      const list = el.getBoundingClientRect();
      const box = pane.getBoundingClientRect();
      pane.scrollTop += list.top - box.top + (list.height - box.height) / 2;
    });
    await expect(page.getByRole('banner')).toBeInViewport({ ratio: 1 });
    await expect(guide.getByText(/^Change in book net income/)).toBeInViewport({ ratio: 1 });
    await expect(effects.locator('dd')).toHaveCount(6);
    await expect(effects).toBeInViewport({ ratio: 1 });
    await shot(page, 'earnings-bridge', setup);
    await guide.getByText('Consensus forecast limits').click();
    await guide.evaluate(el => { el.scrollTop = el.scrollHeight; });
    await shot(page, 'earnings-detail', setup);
    await page.getByRole('button', { name: 'Discard changes' }).click();
    // The term sheet of a loan type, its borrowers by tier and what a new loan returns.
    await expect(page.getByRole('heading', { name: /what a loan made today is expected to return/ })).toBeVisible();
    await page.getByRole('combobox', { name: 'Loan to value' }).click();
    await page.getByRole('option', { name: 'High' }).click();
    await expect(page.getByText(/more lost on a default/)).toBeVisible();
    await expect(page.getByText('Calculating')).toHaveCount(0);
    await page.getByRole('heading', { name: /term sheet$/ }).scrollIntoViewIfNeeded();
    await shot(page, 'lending-term-sheet', setup);
    await page.getByRole('button', { name: 'Discard changes' }).click();
    await visit(page, 'Lending', 'Tier allocation');
    await page.getByRole('textbox', { name: 'Limit on tier T5 for every loan type' }).fill('0');
    await expect(page.getByText('Over the next 12 months, against leaving things as they are.')).toBeVisible();
    await expect(page.getByText('Calculating')).toHaveCount(0);
    await shot(page, 'lending-tiers', setup);
    await page.getByRole('button', { name: 'Discard changes' }).click();
    await visit(page, 'Lending', 'Pipeline');
    await expect(page.getByRole('heading', { name: 'What the bank’s lenders can close' })).toBeVisible();
    await shot(page, 'lending-pipeline', setup);
    await visit(page, 'Lending', 'Credit quality');
    await expect(page.getByRole('heading', { name: 'What is moving losses' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'By loan type' })).toBeVisible();
    // The allowance handed to a rule of the player's own, chosen and not yet applied.
    await page.getByRole('radiogroup', { name: 'Who decides the allowance' }).getByRole('radio', { name: 'Policy' }).click();
    await page.getByRole('combobox', { name: 'Rule' }).click();
    await page.getByRole('option', { name: 'Cautious' }).click();
    await expect(page.getByText('Over the next 12 months, against leaving things as they are.')).toBeVisible();
    await expect(page.getByText('Calculating')).toHaveCount(0);
    await shot(page, 'lending-credit-quality', setup);
    await page.getByRole('button', { name: 'Discard changes' }).click();
    await visit(page, 'Lending', 'Portfolio and vintages');
    await expect(page.getByRole('heading', { name: 'By credit tier' })).toBeVisible();
    await expect(page.locator('.uplot canvas')).toHaveCount(1);
    await shot(page, 'lending-portfolio', setup);
    await visit(page, 'Deposits');
    await expect(page.getByRole('heading', { name: 'Deposit accounts' })).toBeVisible();
    await shot(page, 'deposits', setup);
    await visit(page, 'Treasury');
    await expect(page.getByRole('heading', { name: 'The securities portfolio' })).toBeVisible();
    await shot(page, 'securities', setup);
    await visit(page, 'Treasury', 'Funding');
    await expect(page.getByRole('heading', { name: 'What the bank owes its lenders' })).toBeVisible();
    await shot(page, 'funding', setup);
    await visit(page, 'Delegation');
    await shot(page, 'delegation', setup);

    // The economy and the forecast. A chart is drawn once its plotting code has loaded.
    const drawn = (count: number) => expect(page.locator('.uplot canvas')).toHaveCount(count);
    await visit(page, 'Economy');
    await expect(page.getByRole('heading', { name: 'What is driving this' })).toBeVisible();
    await drawn(1);
    await shot(page, 'economy-national', setup);
    await visit(page, 'Economy', 'Rates and curve');
    await drawn(1);
    await shot(page, 'economy-rates', setup);
    await visit(page, 'Economy', 'Consensus outlook');
    await drawn(1);
    await shot(page, 'economy-consensus', setup);
    await visit(page, 'Economy', 'Fed');
    await drawn(1);
    await shot(page, 'economy-fed', setup);
    await visit(page, 'Economy', 'Regional');
    await expect(page.getByRole('heading', { name: 'Alder County, AR' })).toBeVisible();
    await shot(page, 'economy-regional', setup);
    await visit(page, 'Economy', 'Disasters');
    await expect(page.getByRole('heading', { name: 'Alder County, AR' })).toBeVisible();
    await shot(page, 'economy-disasters', setup);
    await visit(page, 'Plan');
    await drawn(1);
    await page.getByRole('button', { name: 'Show the range of outcomes' }).click();
    await expect(page.getByText(/random economies\. The band covers/)).toBeVisible({ timeout: 30_000 });
    await shot(page, 'plan-forecast', setup);
    await page.getByRole('radio', { name: 'Statement' }).check();
    await expect(page.getByRole('row', { name: /^Net interest income/ })).toBeVisible();
    await shot(page, 'plan-forecast-statement', setup);
    await visit(page, 'Settings');
    await expect(page.getByRole('row', { name: /Autosave/ }).first()).toBeVisible();
    // The time a save was made is today's: the cell is masked, and its text is replaced first, since its width moves every column beside it.
    await page.locator('tbody td:nth-child(4)').evaluateAll((cells) => cells.forEach((cell) => (cell.textContent = 'Dec 5, 2026, 12:00 PM')));
    await shot(page, 'saves', setup, ['tbody td:nth-child(4)']);
    await visit(page, 'Settings', 'Display');
    await shot(page, 'display', setup);

    // A run of several months ends in its recap.
    await page.getByRole('button', { name: 'More ways to continue' }).click();
    await page.getByRole('menuitem', { name: 'Play to the quarter end' }).click();
    await expect(page.getByRole('dialog', { name: '2 months played' })).toBeVisible();
    await shot(page, 'recap', setup);
  });

  test(`material loans, ${theme}`, async ({ page }) => {
    test.setTimeout(120_000);
    const setup = { theme, density: 'comfortable' } as const;
    await prepare(page, setup);
    // A commercial bank, two years in: it has made business loans large enough to be kept one by one.
    await page.goto('#/new');
    await page.getByLabel('Seed').fill('VISUAL-2');
    await next(page);
    await next(page);
    await page.getByLabel('Bank name').fill('Quarry Lane Bank');
    await next(page);
    await page.getByRole('radio', { name: /Commercial bank/ }).check();
    await next(page);
    await next(page);
    await expect(page.getByText(/required of a new bank/)).toBeVisible();
    await next(page);
    await expect(page.getByRole('columnheader', { name: /Year 3/ })).toBeVisible();
    await next(page);
    await page.getByRole('button', { name: 'Open the bank' }).click();
    await page.getByRole('button', { name: /^Begin/ }).click();
    for (let year = 0; year < 2; year++) {
      await page.getByRole('button', { name: 'More ways to continue' }).click();
      await page.getByRole('menuitem', { name: 'Play 12 months' }).click();
      await page.getByRole('dialog', { name: '12 months played' }).waitFor({ timeout: 60_000 });
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
    await visit(page, 'Lending', 'Material loans');
    await expect(page.getByRole('heading', { name: 'The loans' })).toBeVisible();
    await shot(page, 'lending-material-loans', setup);
    // The first loan's file, with a review and a place on the watch list ticked for it.
    await page.getByRole('grid', { name: 'Loans kept one by one' }).getByRole('row').nth(1).click();
    await page.getByRole('checkbox', { name: /^Review/ }).check();
    await page.getByRole('checkbox', { name: /^Put on watch/ }).check();
    await expect(page.getByText(/Not yet in force/)).toBeVisible();
    await expect(page.getByText('Calculating')).toHaveCount(0);
    await shot(page, 'lending-material-loans-file', setup);
    // Workouts, two years in, with a program chosen for home loans and not yet applied.
    await page.getByRole('button', { name: 'Discard changes' }).click();
    await visit(page, 'Lending', 'Workouts and OREO');
    await expect(page.getByRole('heading', { name: 'The programs' })).toBeVisible();
    await page.getByRole('radiogroup', { name: 'Who decides credit administration' }).getByRole('radio', { name: 'Policy' }).click();
    await page.getByRole('combobox', { name: 'Workout stance' }).click();
    await page.getByRole('option', { name: 'Patient' }).click();
    await expect(page.getByText(/Not yet in force/)).toBeVisible();
    await expect(page.getByText('Calculating')).toHaveCount(0);
    await shot(page, 'lending-workouts', setup);
  });

  test(`loan sales, programs and participations, ${theme}`, async ({ page }) => {
    const setup = { theme, density: 'comfortable' } as const;
    await existingBank(page, setup);
    // Partners are looked for from the first month, so that the quarter's end brings their offers.
    await visit(page, 'Lending', 'Programs');
    await page.getByRole('combobox', { name: 'Finding partners' }).click();
    await page.getByRole('option', { name: 'Active' }).click();
    await page.getByRole('checkbox', { name: 'Apply to be SBA 7(a) lender' }).check();
    await page.getByRole('button', { name: 'Set programs' }).click();
    await expect(page.getByText('No changes to apply.')).toBeVisible();
    for (let i = 0; i < 4; i++) await playMonth(page);
    // Loan sales, with every 30-year mortgage to be made for sale and not yet applied.
    await visit(page, 'Lending', 'Loan sales');
    await page.getByRole('combobox', { name: /30-year fixed.*: share made to be sold/ }).click();
    await page.getByRole('option', { name: 'Make them all to be sold' }).click();
    await expect(page.getByText(/Not yet in force/)).toBeVisible();
    await expect(page.getByText('Calculating')).toHaveCount(0);
    await shot(page, 'lending-sales', setup);
    await page.getByRole('button', { name: 'Discard changes' }).click();
    // Programs, with an approval applied for; then the first partner's offer ticked.
    await visit(page, 'Lending', 'Programs');
    await expect(page.getByRole('heading', { name: 'What each guarantee gives' })).toBeVisible();
    await shot(page, 'lending-programs', setup);
    await page.getByRole('region', { name: 'Offers' }).getByRole('checkbox', { name: /^Take on / }).first().check();
    await expect(page.getByText(/Not yet in force/)).toBeVisible();
    await expect(page.getByText('Calculating')).toHaveCount(0);
    await page.getByRole('heading', { name: 'Offers' }).scrollIntoViewIfNeeded();
    await shot(page, 'lending-programs-offers', setup);
    await page.getByRole('button', { name: 'Discard changes' }).click();
    // Participations; then the first part of a loan on offer to be bought.
    await visit(page, 'Lending', 'Participations');
    await expect(page.getByRole('heading', { name: 'Sell part of a loan' })).toBeVisible();
    await shot(page, 'lending-participations', setup);
    await page.getByRole('combobox', { name: /: how much to buy$/ }).first().click();
    await page.getByRole('option', { name: /^Buy \$/ }).last().click();
    await expect(page.getByText(/Not yet in force/)).toBeVisible();
    await expect(page.getByText('Calculating')).toHaveCount(0);
    await page.getByRole('heading', { name: 'Parts of other banks’ loans on offer' }).scrollIntoViewIfNeeded();
    await shot(page, 'lending-participations-offers', setup);
  });

  test(`deposits, treasury and liquidity, ${theme}`, async ({ page }) => {
    test.setTimeout(240_000);
    const setup = { theme, density: 'comfortable' } as const;
    await existingBank(page, setup);
    for (let i = 0; i < 4; i++) await playMonth(page);
    const previewed = async () => {
      await expect(page.getByText(/Not yet in force/)).toBeVisible();
      await expect(page.getByText('Calculating')).toHaveCount(0);
    };
    await visit(page, 'Bank', 'Liquidity');
    await expect(page.getByRole('heading', { name: 'How depositors read the bank' })).toBeVisible();
    await shot(page, 'bank-liquidity', setup);
    await page.getByRole('heading', { name: 'How depositors read the bank' }).scrollIntoViewIfNeeded();
    await shot(page, 'bank-liquidity-runs', setup);

    // Deposits: the pricing beyond the rates, with a relationship rate typed and not yet applied; then the screens that show.
    await visit(page, 'Deposits');
    await page.getByRole('textbox', { name: 'Added for relationship customers' }).fill('15');
    await previewed();
    await page.getByRole('heading', { name: 'Pricing beyond the rates' }).scrollIntoViewIfNeeded();
    await shot(page, 'deposits-pricing', setup);
    await page.getByRole('button', { name: 'Discard changes' }).click();
    await visit(page, 'Deposits', 'Rate survey');
    await expect(page.getByRole('heading', { name: 'Account by account' })).toBeVisible();
    await shot(page, 'deposits-survey', setup);
    await visit(page, 'Deposits', 'Composition and segments');
    await expect(page.getByRole('heading', { name: 'By account and depositor' })).toBeVisible();
    await shot(page, 'deposits-composition', setup);
    await visit(page, 'Deposits', 'Betas');
    await expect(page.getByRole('heading', { name: 'What the deposits cost' })).toBeVisible();
    await shot(page, 'deposits-betas', setup);
    await visit(page, 'Deposits', 'Uninsured and concentration');
    await expect(page.getByRole('heading', { name: 'Insured and uninsured' })).toBeVisible();
    await shot(page, 'deposits-uninsured', setup);
    await visit(page, 'Deposits', 'Fees');
    await expect(page.getByRole('heading', { name: 'Debit cards' })).toBeVisible();
    await shot(page, 'deposits-fees', setup);

    // Treasury: the investment policy, a purchase on the ticket, the limits and the gap, a swap on order, what is raised in Treasury, the plan and the summary.
    await visit(page, 'Treasury');
    await page.getByRole('heading', { name: 'The investment policy' }).scrollIntoViewIfNeeded();
    await shot(page, 'treasury-investment-policy', setup);
    await page.getByRole('heading', { name: 'Selling and buying again' }).scrollIntoViewIfNeeded();
    await shot(page, 'treasury-holdings', setup);
    await visit(page, 'Treasury', 'Trade ticket');
    await page.getByRole('textbox', { name: 'Amount' }).fill('2');
    await page.getByRole('button', { name: 'Add to orders' }).click();
    await previewed();
    await shot(page, 'treasury-trade', setup);
    await page.getByRole('button', { name: 'Discard changes' }).click();
    await page.getByRole('radio', { name: 'Sell', exact: true }).click();
    await expect(page.getByText(/At today’s prices the sale fetches/)).toBeVisible();
    await shot(page, 'treasury-trade-sale', setup);
    await visit(page, 'Treasury', 'Interest-rate risk');
    await expect(page.getByRole('heading', { name: 'Repricing gap' })).toBeVisible();
    await shot(page, 'treasury-rate-risk', setup);
    await page.getByRole('heading', { name: 'What a move in rates would do' }).scrollIntoViewIfNeeded();
    await shot(page, 'treasury-rate-risk-moves', setup);
    await page.getByRole('heading', { name: 'Repricing gap' }).scrollIntoViewIfNeeded();
    await shot(page, 'treasury-rate-risk-gap', setup);
    await visit(page, 'Treasury', 'Hedges');
    await page.getByRole('button', { name: 'Add the swap' }).click();
    await expect(page.getByRole('heading', { name: 'What the orders would do to the limits' })).toBeVisible();
    await previewed();
    await shot(page, 'treasury-hedges', setup);
    await page.getByRole('heading', { name: 'Order a hedge' }).scrollIntoViewIfNeeded();
    await shot(page, 'treasury-hedges-ticket', setup);
    await page.getByRole('button', { name: 'Discard changes' }).click();
    await visit(page, 'Treasury', 'Funding');
    await page.getByRole('heading', { name: 'Federal Home Loan Bank' }).scrollIntoViewIfNeeded();
    await shot(page, 'treasury-funding-lenders', setup);
    // The heading below the one wanted, so that the panel is clear of the bar at the foot of the screen.
    await page.getByRole('heading', { name: 'Collateral' }).scrollIntoViewIfNeeded();
    await shot(page, 'treasury-funding-deposits', setup);
    await visit(page, 'Treasury', 'Contingency plan');
    await page.getByRole('button', { name: 'Move sale of securities earlier' }).click();
    await previewed();
    await shot(page, 'treasury-contingency', setup);
    await page.getByRole('button', { name: 'Discard changes' }).click();
    await visit(page, 'Treasury', 'ALCO summary');
    await expect(page.getByRole('heading', { name: 'The board’s limits' })).toBeVisible();
    await shot(page, 'treasury-alco', setup);
  });

  test(`the network, with the county markets, ${theme}`, async ({ page }) => {
    const setup = { theme, density: 'comfortable' } as const;
    // The data set with the other banks and the county markets in it.
    await existingBank(page, { ...setup, markets: true });
    await playMonth(page);
    await visit(page, 'Network');
    await expect(page.getByRole('heading', { name: 'Offices', exact: true })).toBeVisible();
    await shot(page, 'network', setup);
    await visit(page, 'Network', 'Expansion planner');
    await expect(page.getByText('Fit-out, paid at once and depreciated')).toBeVisible();
    await shot(page, 'network-planner', setup);
    // An office on the list, with what it costs and what it brings.
    await page.getByRole('grid', { name: 'Counties' }).getByRole('row').nth(1).click();
    await page.getByRole('button', { name: 'Add to this month’s list' }).click();
    await expect(page.getByText('Over the next 12 months, against leaving things as they are.')).toBeVisible();
    await expect(page.getByText('Calculating')).toHaveCount(0);
    await page.getByRole('heading', { name: 'The bank with these offices, and without' }).scrollIntoViewIfNeeded();
    await shot(page, 'network-plan', setup);
    // The same data shows what the banks of the county pay, where deposits are priced.
    await visit(page, 'Deposits');
    await expect(page.getByRole('heading', { name: 'Deposit accounts' })).toBeVisible();
    await shot(page, 'deposits-with-markets', setup);
    await visit(page, 'Deposits', 'Rate survey');
    await expect(page.getByRole('columnheader', { name: 'Middle bank' })).toBeVisible();
    await shot(page, 'deposits-survey-with-markets', setup);
    await visit(page, 'Markets');
    await expect(page.getByRole('img', { name: /^Map of counties/ }).locator('canvas')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Who holds the deposits' })).toBeVisible();
    await shot(page, 'markets-map', setup);
    await visit(page, 'Markets', 'List');
    await expect(page.getByRole('heading', { name: 'Who holds the deposits' })).toBeVisible();
    await shot(page, 'markets', setup);
    await page.getByRole('heading', { name: 'Who holds the deposits' }).scrollIntoViewIfNeeded();
    await shot(page, 'markets-county', setup);
    await visit(page, 'Industry');
    await expect(page.getByRole('grid', { name: 'Banks' })).toBeVisible();
    await shot(page, 'industry-competitors', setup);
    await visit(page, 'Industry', 'Peer group');
    await expect(page.getByRole('row', { name: /^Net interest margin/ })).toBeVisible();
    await shot(page, 'industry-peers', setup);
    await visit(page, 'Industry', 'Deposit runs');
    await expect(page.getByRole('heading', { name: 'Depositors everywhere' })).toBeVisible();
    await shot(page, 'industry-runs', setup);
    await visit(page, 'Industry', 'Failures');
    await expect(page.getByRole('heading', { name: 'Banks closed by the FDIC' })).toBeVisible();
    await shot(page, 'industry-failures', setup);
    await visit(page, 'Industry', 'Supervision');
    await expect(page.getByRole('heading', { name: 'The Deposit Insurance Fund' })).toBeVisible();
    await shot(page, 'industry-supervision', setup);
  });

  test(`board removal leaves the bank open for inspection, ${theme}`, async ({ page }) => {
    const setup = { theme, density: 'comfortable' } as const;
    await prepare(page, setup);
    await openSave(page, await removalSave());
    const banner = page.getByRole('banner');
    await expect(banner).toContainText('The board removed the CEO.');
    await expect(banner).toContainText('September 2026');
    await expect(page.getByRole('button', { name: 'Continue', exact: true })).toBeDisabled();
    await expect(page.getByRole('dialog', { name: /has been closed/ })).toHaveCount(0);
    await rail(page, 'Plan').click();
    await expect(page.getByText('The board removed the CEO. Forecasts have ended.')).toBeVisible();
    await shot(page, 'board-removal', setup);
    await visit(page, 'Settings');
    await expect(page.getByRole('cell', { name: /^CEO removed,/ })).toHaveText('CEO removed, September 2026');
    await expect(page.getByLabel('Name for the save')).toHaveAttribute('placeholder', 'September 2026');
  });

  test(`a closed bank's post-mortem, ${theme}`, async ({ page }) => {
    const setup = { theme, density: 'comfortable' } as const;
    await prepare(page, setup);
    await openSave(page, await closedBankSave());
    await expect(page.getByRole('dialog', { name: 'Doomed Bank has been closed' })).toBeVisible();
    await shot(page, 'closed', setup);
    await page.getByRole('button', { name: 'Read the post-mortem' }).click();
    await expect(page.getByRole('heading', { name: 'What went wrong' })).toBeVisible();
    await shot(page, 'post-mortem', setup);
    await page.getByRole('heading', { name: 'What the record shows' }).scrollIntoViewIfNeeded();
    await shot(page, 'post-mortem-record', setup);
  });

  test(`risk and capital, ${theme}`, async ({ page }) => {
    test.setTimeout(240_000);
    const setup = { theme, density: 'comfortable' } as const;
    await existingBank(page, setup);
    for (let i = 0; i < 4; i++) await playMonth(page);
    const previewed = async () => {
      await expect(page.getByText(/Not yet in force/)).toBeVisible();
      await expect(page.getByText('Calculating')).toHaveCount(0);
    };
    await visit(page, 'Bank', 'Capital');
    await page.getByRole('textbox', { name: 'Target for the tier 1 leverage ratio, percent' }).fill('12');
    await previewed();
    await shot(page, 'bank-capital', setup);
    await page.getByRole('button', { name: 'Discard changes' }).click();
    await page.getByRole('heading', { name: 'Risk-weighted assets' }).scrollIntoViewIfNeeded();
    await shot(page, 'bank-capital-risk-weighted', setup);
    await visit(page, 'Risk');
    await expect(page.getByRole('heading', { name: 'What holds the bank in the coming month' })).toBeVisible();
    await shot(page, 'risk-status', setup);
    await page.getByRole('heading', { name: 'Size thresholds' }).scrollIntoViewIfNeeded();
    await shot(page, 'risk-status-thresholds', setup);
    await visit(page, 'Risk', 'Exams and findings');
    await expect(page.getByRole('heading', { name: 'What an exam today would measure' })).toBeVisible();
    await shot(page, 'risk-exams', setup);
    await visit(page, 'Risk', 'Limits and risk appetite');
    await expect(page.getByRole('heading', { name: 'Interest-rate risk' })).toBeVisible();
    await shot(page, 'risk-limits', setup);
    await visit(page, 'Risk', 'Concentrations');
    await expect(page.getByRole('heading', { name: 'The lending policy’s cap' })).toBeVisible();
    await shot(page, 'risk-concentrations', setup);
    await visit(page, 'Risk', 'CRA');
    await expect(page.getByRole('heading', { name: 'The assessment area' })).toBeVisible();
    await shot(page, 'risk-cra', setup);
    await visit(page, 'Risk', 'Compliance programs');
    await page.getByRole('radiogroup', { name: 'Who decides compliance' }).getByRole('radio', { name: 'Policy' }).click();
    await page.getByRole('textbox', { name: 'IT and cybersecurity: level, percent of the standard' }).fill('125');
    await previewed();
    await shot(page, 'risk-compliance', setup);
    await page.getByRole('button', { name: 'Discard changes' }).click();
    await visit(page, 'Risk', 'Applications');
    await expect(page.getByRole('heading', { name: 'What each would take, filed today' })).toBeVisible();
    await shot(page, 'risk-applications', setup);
  });

  test(`customers, marketing, operations and the network’s facilities, with the county markets, ${theme}`, async ({ page }) => {
    test.setTimeout(240_000);
    const setup = { theme, density: 'comfortable' } as const;
    await existingBank(page, { ...setup, markets: true });
    for (let i = 0; i < 4; i++) await playMonth(page);
    const screens: readonly (readonly [string, string, string, string])[] = [
      ['Network', 'Facilities and HQ', 'The head office', 'network-facilities'],
      ['Network', 'ATMs', 'The bank’s ATMs', 'network-atms'],
      ['Marketing', 'Overview', 'Marketing, last month', 'marketing-overview'],
      ['Marketing', 'Budget planner', 'Budget lines', 'marketing-planner'],
      ['Marketing', 'Campaigns', 'Each channel’s creative', 'marketing-campaigns'],
      ['Marketing', 'Brand', 'How well the bank is known', 'marketing-brand'],
      ['Marketing', 'Results and attribution', 'What marketing brought, as measured', 'marketing-results'],
      ['Customers', 'Satisfaction', 'Where customers stand', 'customers-satisfaction'],
      ['Customers', 'Segments and households', 'By kind of customer', 'customers-segments'],
      ['Customers', 'Cross-sell', 'What speeds selling to customers', 'customers-cross-sell'],
      ['Customers', 'Fees and features', 'Service charges', 'customers-fees'],
      ['Operations', 'Staffing', 'By function', 'operations-staffing'],
      ['Operations', 'Technology and systems', 'The platforms', 'operations-technology'],
      ['Operations', 'Back office and outsourcing', 'The back office', 'operations-back-office'],
      ['Operations', 'Vendors', 'By expense line', 'operations-vendors'],
      ['Operations', 'Incidents', 'Operational losses', 'operations-incidents'],
      ['Bank', 'KPIs', 'The bank’s figures', 'bank-kpis'],
    ];
    for (const [section, tab, heading, name] of screens) {
      await visit(page, section, tab);
      await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible();
      await shot(page, name, setup);
    }
  });

  test(`closure table and export, ${theme}`, async ({ page }) => {
    const setup = { theme, density: 'comfortable', markets: true } as const;
    await prepare(page, setup);
    await openSave(page, await marketClosureSave());
    await visit(page, 'Industry', 'Failures');
    const grid = page.getByRole('grid', { name: 'Banks closed' });
    const name = grid.getByRole('rowheader', { name: 'Cedar Bank' });
    await expect(name).toBeVisible();
    await grid.getByRole('columnheader', { name: 'Assets' }).click();
    await page.getByRole('searchbox', { name: 'Filter by bank' }).fill('Cedar');
    for (const width of [1280, 1440]) {
      await page.setViewportSize({ width, height: width === 1280 ? 800 : 900 });
      await name.focus();
      await page.keyboard.press('End');
      await expect(grid.getByRole('gridcell').last()).toBeFocused();
      await expect(name).toBeInViewport();
      await shot(page, `closure-cost-${width}`, setup);
    }
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export CSV' }).click();
    expect((await download).suggestedFilename()).toBe('closed-banks.csv');
  });

  for (const density of DENSITIES) {
    test(`dense screens, ${theme}, ${density}`, async ({ page }) => {
      const setup = { theme, density } as const;
      await existingBank(page, setup);
      for (let i = 0; i < 4; i++) await playMonth(page);
      await page.getByRole('heading', { name: 'Home' }).click();
      await shot(page, 'home', setup);
      await visit(page, 'Bank');
      await shot(page, 'balance-sheet', setup);
      await visit(page, 'Deposits');
      await expect(page.getByRole('heading', { name: 'Deposit accounts' })).toBeVisible();
      await shot(page, 'deposits', setup);
      await visit(page, 'Lending', 'Workouts and OREO');
      await page.getByRole('radio', { name: 'Manual', exact: true }).first().check();
      await expect(page.getByText('Over the next 12 months, against leaving things as they are.')).toBeVisible();
      // The heading can already be visible with every data row behind the sticky action bar.
      const rows = page.getByRole('table').filter({
        has: page.getByRole('columnheader', { name: 'Program for loans 60 days late' }),
      }).getByRole('row');
      await rows.first().evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await expect(page.getByRole('heading', { name: 'Modifications, by loan type' })).toBeInViewport({ ratio: 1 });
      await expect(rows.first()).toBeInViewport({ ratio: 1 });
      await expect(rows.nth(1)).toBeInViewport({ ratio: 1 });
      await expect(rows.nth(1).getByRole('combobox')).toBeVisible();
      await expect(page.getByRole('banner')).toBeInViewport({ ratio: 1 });
      await shot(page, 'modifications', setup);
      await page.setViewportSize({ width: 1440, height: 900 });
      await visit(page, 'Lending', 'Pricing and standards');
      await page.getByRole('heading', { name: 'Loan types', exact: true }).scrollIntoViewIfNeeded();
      await shot(page, 'loan-pricing-wide', setup);
      await visit(page, 'Treasury', 'Interest-rate risk');
      await page.getByRole('heading', { name: 'Repricing gap' }).scrollIntoViewIfNeeded();
      await shot(page, 'gap-wide', setup);
    });
  }
}
