/** The Deposits and Treasury screens and Bank > Liquidity (23_roadmap.md Phase 5: "Treasury screens complete"). */
import { expect, test } from '@playwright/test';
import { playMonth, rail, walkSection } from './support';
import { existingBank } from './opening';

const tab = (page: Parameters<typeof rail>[0], name: string) => page.getByRole('link', { name, exact: true }).click();
const applied = (page: Parameters<typeof rail>[0]) => expect(page.getByText('No changes to apply.')).toBeVisible();

test('prices deposits by a posture in the survey of its markets, sets fees and offers another account', async ({ page }) => {
  test.setTimeout(120_000);
  // The data set with the other banks and the county markets in it: only there is there a survey to place a posture in.
  await existingBank(page, { markets: true });
  await playMonth(page);
  const guidance = page.getByRole('complementary', { name: 'Guidance' });
  await rail(page, 'Deposits').click();

  // Deposit pricing runs by policy from the start, every kind of account at the middle bank of the survey.
  await expect(page.getByRole('radiogroup', { name: 'Who decides deposit pricing' }).getByRole('radio', { name: 'Policy' })).toBeChecked();
  const posture = page.getByRole('combobox', { name: 'Savings: posture' });
  await expect(posture).toContainText('The middle of the market');
  await posture.focus();
  await expect(guidance.getByRole('heading', { name: 'Posture against the market' })).toBeVisible();
  await posture.press('Enter');
  await page.getByRole('option', { name: 'Top of the market' }).click();
  await expect(page.getByText('Over the next 12 months, against leaving things as they are.')).toBeVisible();
  // The most the policy pays on an account, and the preference for new money.
  const most = page.getByRole('textbox', { name: 'Savings: pay no more than, percent' });
  await most.focus();
  await expect(guidance.getByRole('heading', { name: 'Savings: the most the policy pays' })).toBeVisible();
  await most.fill('abc');
  await expect(page.getByRole('alert').filter({ hasText: 'Savings: enter the most the policy pays' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Set deposit pricing' })).toBeDisabled();
  await most.fill('4');
  await page.getByRole('checkbox', { name: /^Pay what the need for funding adds on new money alone/ }).check();
  // Pricing beyond the rates: a tier of the money market account, and a special.
  await page.getByRole('textbox', { name: 'From $100K' }).fill('20');
  await page.getByRole('checkbox', { name: /^Offer a certificate special/ }).check();
  await page.getByRole('textbox', { name: 'Term of the special' }).fill('7');
  // An account the bank does not offer yet.
  await page.getByRole('checkbox', { name: 'Offer Business interest checking' }).check();
  await page.getByRole('button', { name: 'Set deposit pricing' }).click();
  await applied(page);
  await expect(posture).toContainText('Top of the market');
  await expect(most).toHaveValue('4.00');

  // The survey: what the banks of its counties pay, and where each of its accounts is priced.
  await tab(page, 'Rate survey');
  await expect(page.getByRole('columnheader', { name: 'Middle bank' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Account by account' }).getByRole('row', { name: /^Savings/ })).toContainText('Top of the market');
  await expect(page.getByRole('region', { name: 'Certificates sold across the country' }).getByRole('row', { name: /^1 year/ })).toContainText('%');

  // Fees: shown on Deposits, set on Customers > Fees and features, a level for households' checking with what it comes to.
  await tab(page, 'Fees');
  await expect(page.getByRole('heading', { name: 'Debit cards' })).toBeVisible();
  await rail(page, 'Customers').click();
  await tab(page, 'Fees and features');
  const fee = page.getByRole('combobox', { name: 'Household checking: fee level' });
  await fee.focus();
  await expect(guidance.getByRole('heading', { name: 'Fee level' })).toBeVisible();
  await fee.press('Enter');
  await page.getByRole('option', { name: 'High' }).click();
  await expect(page.getByText(/points lower/).first()).toBeVisible();
  await page.getByRole('button', { name: 'Set fees and features' }).click();
  await applied(page);
  await rail(page, 'Deposits').click();

  await playMonth(page);
  // The change list has the fee, the special and the new account.
  await page.getByRole('button', { name: /^Changes/ }).click();
  const changes = page.getByRole('dialog', { name: 'Changes in August 2026' });
  await expect(changes.getByRole('row', { name: /Household checking: fee level/ })).toContainText('High');
  await expect(changes.getByRole('row', { name: /Now offering Business interest checking/ })).toBeVisible();
  await expect(changes.getByRole('row', { name: /^Deposit pricing Certificate special / }).first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Whose the deposits are, what they cost and what is over the insurance limit.
  await tab(page, 'Composition and segments');
  await expect(page.getByRole('region', { name: 'By kind of depositor', exact: true }).getByRole('row', { name: /^Household checking/ })).toContainText('$');
  await tab(page, 'Betas');
  await expect(page.getByRole('region', { name: 'By account', exact: true }).getByRole('row', { name: /^Money market accounts/ })).toContainText('%');
  await tab(page, 'Uninsured and concentration');
  await expect(page.getByText(/Over the insurance limit of \$250K a depositor/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'The reciprocal network' })).toBeVisible();
  // The banks run on, under Industry.
  await rail(page, 'Industry').click();
  await tab(page, 'Deposit runs');
  await expect(page.getByText('Your own run score')).toBeVisible();
});

test('runs the treasury by hand: trades securities, borrows, orders the contingency plan, hedges and sets the board’s limits', async ({ page }) => {
  test.setTimeout(180_000);
  await existingBank(page);
  const guidance = page.getByRole('complementary', { name: 'Guidance' });
  // Membership of the Home Loan Bank is an application of its months; asked for before the bank opens, it comes with the charter.
  await rail(page, 'Treasury').click();
  await tab(page, 'Funding');
  const join = page.getByRole('checkbox', { name: /^Join the Federal Home Loan Bank, buying/ });
  await join.focus();
  await expect(guidance.getByRole('heading', { name: 'Membership of the Federal Home Loan Bank' })).toBeVisible();
  await join.check();
  await page.getByRole('button', { name: 'Set funding' }).click();
  await applied(page);
  for (let i = 0; i < 2; i++) await playMonth(page);
  await rail(page, 'Treasury').click();

  await expect(page.getByRole('row', { name: /^Treasury bills/ }).filter({ hasText: 'Taxable on both returns' })).toBeVisible();
  await expect(page.getByRole('row', { name: /^Municipal revenue bonds/ }).filter({ hasText: 'Exempt from federal tax' })).toBeVisible();

  // The investing rule on a ladder, and the investment policy's longest duration.
  const method = page.getByRole('combobox', { name: 'How maturities are chosen' });
  await method.focus();
  await expect(guidance.getByRole('heading', { name: 'How maturities are chosen' })).toBeVisible();
  await method.press('Enter');
  await page.getByRole('option', { name: 'A ladder of maturities' }).click();
  await expect(page.getByRole('textbox', { name: 'Months between rungs' })).toBeVisible();
  const duration = page.getByRole('textbox', { name: 'Longest duration of the portfolio, years' });
  await duration.focus();
  await expect(guidance.getByRole('heading', { name: 'The investment policy' })).toBeVisible();
  await duration.fill('4');
  await page.getByRole('button', { name: 'Set investments' }).click();
  await applied(page);
  await expect(method).toContainText('A ladder of maturities');

  // The trade ticket: a purchase, and a sale that is thought better of.
  await tab(page, 'Trade ticket');
  await page.getByRole('textbox', { name: 'Amount' }).fill('1');
  await page.getByRole('button', { name: 'Add to orders' }).click();
  const orders = page.getByRole('region', { name: 'Orders for the coming month' });
  await expect(orders.getByRole('row', { name: /^Buy \$1\.00M of treasury notes, 3 years, available for sale/ })).toBeVisible();
  await page.getByRole('radio', { name: 'Sell', exact: true }).click();
  await expect(guidance.getByRole('heading', { name: 'Selling securities' })).toBeVisible();
  await expect(page.getByText(/At today’s prices the sale fetches about \$/)).toBeVisible();
  await page.getByRole('button', { name: 'Add to orders' }).click();
  // Once it is queued there is nothing of them left to sell again; taken out of the queue, there is.
  await expect(page.getByText(/^Nothing of them is left to sell/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add to orders' })).toBeDisabled();
  await orders.getByRole('button', { name: /^Remove the order: Sell all of the treasury notes/ }).click();
  await expect(page.getByText(/At today’s prices the sale fetches about \$/)).toBeVisible();
  await expect(orders.getByRole('row')).toHaveCount(2);
  // A purchase beyond the cash there is may be ordered, and the ticket says how far it goes.
  await page.getByRole('radio', { name: 'Buy', exact: true }).click();
  await page.getByRole('textbox', { name: 'Amount' }).fill('900');
  await expect(page.getByText(/^There is cash today for \$.* of it, and no more is bought\./)).toBeVisible();
  await page.getByRole('textbox', { name: 'Amount' }).fill('');
  await page.getByRole('button', { name: 'Place orders' }).click();
  await applied(page);

  // Funding: take an advance as a member, and sell brokered certificates.
  await tab(page, 'Funding');
  await page.getByRole('textbox', { name: 'Amount' }).fill('2');
  await page.getByRole('combobox', { name: 'Term, at a fixed rate' }).click();
  await page.getByRole('option', { name: /^2 years at/ }).click();
  await page.getByRole('button', { name: 'Add the advance' }).click();
  await expect(page.getByText('$2.00M for 2 years')).toBeVisible();
  await page.getByRole('textbox', { name: 'Brokered certificates of deposit: sell in the coming month, millions of dollars' }).fill('1');
  await page.getByRole('button', { name: 'Set funding' }).click();
  await applied(page);

  // The contingency plan: sales of securities before repurchase agreements, and a longer advance.
  await tab(page, 'Contingency plan');
  await page.getByRole('button', { name: 'Move sale of securities earlier' }).click();
  await expect(page.getByRole('rowheader').nth(2)).toContainText('3. Sale of securities');
  const term = page.getByRole('textbox', { name: 'An advance the plan takes runs for' });
  await term.focus();
  await expect(guidance.getByRole('heading', { name: 'Terms of what the waterfall takes' })).toBeVisible();
  await term.fill('6');
  await page.getByRole('button', { name: 'Set the contingency plan' }).click();
  await applied(page);
  await expect(page.getByText(/In a run other banks lend nothing on their lines/)).toBeVisible();

  // A swap on a quarter of what is held at fixed rates, with what it would do to the limits before it is ordered.
  await tab(page, 'Hedges');
  await page.getByRole('button', { name: 'Add the swap' }).click();
  await expect(guidance.getByRole('heading', { name: 'What the orders would do to the limits' })).toBeVisible();
  await expect(guidance.getByText(/^Net interest income, 2 points/)).toBeVisible();
  await page.getByRole('button', { name: 'Place hedge orders' }).click();
  await applied(page);

  // Interest-rate risk by hand, with a tighter limit.
  await tab(page, 'Interest-rate risk');
  await page.getByRole('radiogroup', { name: 'Who decides interest-rate risk' }).getByRole('radio', { name: 'Manual' }).click();
  const limit = page.getByRole('textbox', { name: 'The most a move of 2 points may take off net interest income over 12 months, percent' });
  await limit.focus();
  await expect(guidance.getByRole('heading', { name: 'The board’s limits on interest-rate risk' })).toBeVisible();
  await limit.fill('12');
  await page.getByRole('button', { name: 'Set interest-rate risk' }).click();
  await applied(page);

  // The board's floor under liquid assets.
  await rail(page, 'Bank').click();
  await tab(page, 'Liquidity');
  await page.getByRole('textbox', { name: 'Liquid assets, of assets: at least' }).fill('20');
  await page.getByRole('button', { name: 'Set the limits' }).click();
  await applied(page);
  await expect(page.getByRole('row', { name: /^Deposits over the insurance limit that nothing secures/ })).toContainText('of deposits');

  await playMonth(page);
  // The month did what was ordered.
  await page.getByRole('button', { name: /^Changes/ }).click();
  const changes = page.getByRole('dialog', { name: 'Changes in September 2026' });
  await expect(changes.getByRole('row', { name: /Bought Treasury notes/ })).toContainText('$1.00M');
  await expect(changes.getByRole('row', { name: /Advance taken from the Federal Home Loan Bank/ })).toContainText('$2.00M');
  await expect(changes.getByRole('row', { name: /Struck: pay-fixed swap/ })).toBeVisible();
  await expect(changes.getByRole('row', { name: /Limit: least liquid assets, of assets/ })).toContainText('20.0%');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await rail(page, 'Treasury').click();
  await tab(page, 'Funding');
  await expect(page.getByText('Stock held')).toBeVisible();
  await expect(page.getByRole('row', { name: /^Federal Home Loan Bank, for a term/ })).toContainText('$2.00M');
  await expect(page.getByRole('row', { name: /^Brokered certificates of deposit/ })).toContainText('$1.00M');
  // The swap is in the book, and can be marked to be closed.
  await tab(page, 'Hedges');
  const book = page.getByRole('region', { name: 'The book' });
  await expect(book.getByRole('row', { name: /^Pay-fixed swap/ })).toContainText('$');
  await book.getByRole('checkbox', { name: /^Close the pay-fixed swap/ }).check();
  await expect(page.getByRole('region', { name: 'Orders for the coming month' }).getByRole('row', { name: /^Close the pay-fixed swap/ })).toBeVisible();
  await page.getByRole('button', { name: 'Discard changes' }).click();
  // The measures as the forecast has the bank grow, on request.
  await tab(page, 'Interest-rate risk');
  await page.getByRole('button', { name: 'Show as the forecast has the bank grow' }).click();
  await expect(page.getByRole('columnheader', { name: 'As the forecast has it, 12 months' })).toBeVisible({ timeout: 60_000 });
  // The committee's page sets it all side by side.
  await tab(page, 'ALCO summary');
  await expect(page.getByRole('heading', { name: 'For the committee, after September 2026' })).toBeVisible();
  await expect(page.getByRole('row', { name: /^Liquid assets, of assets: at least/ })).toContainText('20%');
});

test('hands interest-rate risk to a rule, and reads what the rule would order', async ({ page }) => {
  test.setTimeout(120_000);
  await existingBank(page);
  await playMonth(page);
  await rail(page, 'Treasury').click();
  await tab(page, 'Interest-rate risk');
  const guidance = page.getByRole('complementary', { name: 'Guidance' });
  // A bank opens with the area run by policy: the rule says what it would do were the position reviewed today.
  await expect(page.getByRole('radiogroup', { name: 'Who decides interest-rate risk' }).getByRole('radio', { name: 'Policy' })).toBeChecked();
  await expect(page.getByText(/^Reviewed today, the rule would order nothing/)).toBeVisible();
  // A standing hedge of half of what is held at fixed rates: the rule would write the swap for it, and the limits are shown with it.
  const least = page.getByRole('textbox', { name: 'Keep hedged at least' });
  await least.focus();
  await expect(guidance.getByRole('heading', { name: 'The hedging rule' })).toBeVisible();
  await least.fill('150');
  await expect(page.getByRole('alert').filter({ hasText: 'Enter two shares from 0% to 100%' })).toBeVisible();
  await least.fill('50');
  await page.getByRole('button', { name: 'Set interest-rate risk' }).click();
  await applied(page);
  await expect(least).toHaveValue('50');
  // What the bank assumes of its deposits is the board's too: every kind of depositor set back to what a bank opens assuming.
  await page.getByRole('combobox', { name: 'Set what is assumed of every kind of depositor' }).click();
  await page.getByRole('option', { name: 'As a bank opens assuming' }).click();
  await expect(guidance.getByRole('heading', { name: 'What is assumed of deposits without a term' })).toBeVisible();
});

test('works every Deposits, Treasury and Bank tab by keyboard: each control can be reached, has a name, and is explained', async ({ page }) => {
  test.setTimeout(240_000);
  await existingBank(page);
  for (let i = 0; i < 3; i++) await playMonth(page);
  await walkSection(page, 'Deposits', ['Products and rates', 'Rate survey', 'Composition and segments', 'Betas', 'Uninsured and concentration', 'Fees'], ['Rate survey', 'Composition and segments', 'Betas', 'Uninsured and concentration', 'Fees']);
  await walkSection(page, 'Treasury', ['Securities', 'Trade ticket', 'Interest-rate risk', 'Hedges', 'Funding', 'Contingency plan', 'ALCO summary'], ['ALCO summary']);
  await walkSection(page, 'Bank', ['Liquidity']);
});
