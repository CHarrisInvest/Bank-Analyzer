import { expect, test, type Page } from '@playwright/test';
import { formatMoneyFull } from '../../../packages/ui/src/format/format';
import { corporateSave } from './corporate-fixture';
import { prepare, openSave, rail, playMonth, removalSave } from './support';
const tab = async (p: Page, name: string) =>
  p.getByRole('navigation', { name: 'Corporate pages' }).getByRole('link', { name, exact: true }).click();
async function submit(p: Page) {
  const review = p.getByRole('button', { name: 'Review terms' });
  await expect(review).toBeEnabled({ timeout: 12000 });
  await review.click();
  const d = p.getByRole('dialog');
  await d.getByRole('button', { name: 'Authorize instruction' }).click();
  await expect(d).toHaveCount(0);
}

test('explicit bank instructions, refusal, cancellation and continuing authority', async ({ page }) => {
  await prepare(page);
  await openSave(page, (await corporateSave()).bytes);
  await rail(page, 'Corporate').click();
  await page.getByRole('button', { name: 'Form BHC' }).click();
  await expect(page.getByText(/Owner vote/)).toBeVisible();
  const review = page.getByRole('button', { name: 'Review terms' });
  await review.press('Enter');
  await page.keyboard.press('Escape');
  await expect(review).toBeFocused();
  await submit(page);
  await expect(page.getByText(/^The application for a bank holding company is signed/)).toBeVisible();
  await page.getByRole('button', { name: 'Withdraw queued corporate filings' }).click();
  await submit(page);
  await expect(page.getByText(/^No application is signed/)).toBeVisible();
  await tab(page, 'Board');
  await page.getByText('Change credit ceiling').click();
  await page.getByLabel('Nonperforming loans (%)').fill('25');
  await expect(page.getByText(/It would let too many loans fall behind\./)).toBeVisible();
  await review.click();
  await page.getByText('Submit for the record').click();
  await expect(page.getByRole('dialog', { name: 'Decision declined' })).toBeVisible();
  await page.keyboard.press('Escape');
  // The board's record tells it by Home's words, with the terms it would take.
  await expect(page.getByRole('region', { name: 'Consent and shareholder votes' })).toContainText(/The board asked for other terms for new limits on risk\. It would let too many loans fall behind\. Credit Limit [\d.]+%\./);
  await tab(page, 'Capital actions');
  const action = page.getByLabel('Capital instruction');
  await action.selectOption('ipo');
  await expect(page.getByText(/falls short/)).toBeVisible();
  await action.selectOption('placement');
  await submit(page);
  await expect(page.getByText(/^Waiting: /)).toBeVisible();
  await action.selectOption('cancel');
  await submit(page);
  await expect(page.getByText('Withdrawn', { exact: true })).toBeVisible();
  await action.selectOption('rights');
  await submit(page);
  await expect(page.getByText(/^Waiting: /)).toBeVisible();
  await playMonth(page);
  await expect(page.getByText(/^Waiting: /)).toBeVisible();
});

test('an identical special dividend cannot pass review until the original is withdrawn', async ({ page }) => {
  await prepare(page);
  await openSave(page, (await corporateSave()).bytes);
  await rail(page, 'Corporate').click();
  await tab(page, 'Dividends');
  const action = page.getByLabel('Dividend instruction');
  const review = page.getByRole('button', { name: 'Review terms' });
  await action.selectOption('special');
  await submit(page);
  await expect(page.getByText('Scheduled', { exact: true })).toHaveCount(1);
  await action.selectOption('special');
  await expect(page.getByText(/Unavailable on these terms/)).toBeVisible();
  await expect(review).toBeDisabled();
  await action.selectOption('cancel');
  await submit(page);
  await expect(page.getByText('Withdrawn', { exact: true })).toBeVisible();
  await action.selectOption('special');
  await submit(page);
  await expect(page.getByText('Scheduled', { exact: true })).toHaveCount(1);
  await expect(page.getByText('Withdrawn', { exact: true })).toHaveCount(1);
});

test('worker interruption, retry, superseded price and signed funding', async ({ page }) => {
  await prepare(page);
  await page.addInitScript(() => {
    const post = Worker.prototype.postMessage;
    let first = true;
    Worker.prototype.postMessage = function (msg, options?: StructuredSerializeOptions | Transferable[]) {
      if (first && msg.path?.[0] === 'review') {
        first = false;
        this.dispatchEvent(new Event('messageerror'));
        return;
      }
      Reflect.apply(post, this, [msg, options]);
    };
  });
  await openSave(page, (await corporateSave()).bytes);
  await rail(page, 'Corporate').click();
  await tab(page, 'Debt & preferred');
  await page.getByLabel('Financing instruction').selectOption('issue');
  await page.getByText('Retry preview').click();
  await expect(page.getByText(/matched months/)).toBeVisible();
  await page.getByLabel(/Face or facility/).fill('');
  await expect(page.getByText(/matched months/)).toHaveCount(0);
  await page.getByLabel(/Face or facility/).fill('1000000');
  await submit(page);
  await expect(page.getByText(/^Waiting: /)).toBeVisible();
  await tab(page, 'Dividends');
  await page.getByLabel('Dividend instruction').selectOption('policy');
  await page.getByLabel('Execution', { exact: true }).selectOption('delegated');
  await submit(page);
  await expect(page.getByText('Delegated', { exact: true }).first()).toBeVisible();
  await tab(page, 'Ratings');
  await page.getByText('Request coverage').click();
  await submit(page);
  await expect(page.getByText('Withdraw coverage')).toBeDisabled();
  await playMonth(page);
  await rail(page, 'Delegation').click();
  await expect(page.getByText(/Bank dividend.*Delegated.*Payout/)).toBeVisible();
  await page.getByRole('button', { name: 'Set all to Policy' }).click();
  await page.getByRole('button', { name: 'Set control modes' }).click();
  await expect(page.getByText(/Bank dividend.*Delegated.*Payout/)).toBeVisible();
});

for (const kind of ['group', 'otc', 'national', 'premier'] as const)
  test('financial scopes, planning and market access · ' + kind, async ({ page }) => {
    await prepare(page);
    const fixture = await corporateSave(kind);
    await openSave(page, fixture.bytes);
    await rail(page, 'Reports').click();
    await expect(
      page.getByText(formatMoneyFull(fixture.report.balance.totalAssets / 100), { exact: true }).first(),
    ).toBeVisible();
    await page.getByLabel('Statement', { exact: true }).selectOption('forms');
    await expect(page.getByText(/Quarter-end filing/)).toBeVisible();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export CSV' }).first().click();
    expect((await download).suggestedFilename()).toContain('Regulatory');
    if (kind === 'group') {
      await page.getByLabel('Reporting scope').selectOption('parent');
      await expect(page.getByText('Double leverage')).toBeVisible();
      await page.getByLabel('Reporting scope').selectOption('consolidated');
      await expect(page.getByText(/^FR Y-9C\. /)).toBeVisible();
      await page.getByLabel('Through', { exact: true }).selectOption('5');
      await expect(page.getByText(/No parent for this close/)).toBeVisible();
    }
    await rail(page, 'Plan').click();
    await page.getByRole('link', { name: 'Capital plan', exact: true }).click();
    await page.getByLabel('Path', { exact: true }).selectOption('severe');
    await expect(
      page.getByText(formatMoneyFull((fixture.plan.severelyAdverse?.peak ?? 0) / 100), { exact: true }).first(),
    ).toBeVisible();
    await rail(page, 'Corporate').click();
    if (kind === 'group') {
      await tab(page, 'Ratings');
      await page.getByLabel('Legal entity').selectOption('1');
      await expect(page.getByRole('heading', { name: / on the bank$/ }).first()).toBeVisible();
      await tab(page, 'Dividends');
      await expect(page.getByLabel('Legal entity')).toHaveValue('1');
      await expect(page.getByText('Upstream to parent')).toBeVisible();
      await tab(page, 'Debt & preferred');
      await page.getByLabel('Legal entity').selectOption('2');
      await page.getByLabel('Financing instruction').selectOption('issue');
      await page.getByLabel('Instrument', { exact: true }).selectOption('senior');
      await expect(page.getByText(/No usable quote/)).toBeVisible();
      await expect(page.getByRole('button', { name: 'Review terms' })).toBeDisabled();
      await page.getByLabel('Instrument', { exact: true }).selectOption('line');
      await submit(page);
      await expect(page.getByText(/^Waiting: /)).toBeVisible();
    } else {
      await tab(page, 'Shareholders & stock');
      await expect(page.getByText(fixture.stock.count.toLocaleString('en-US'), { exact: true }).first()).toBeVisible();
      await tab(page, 'Guidance & analysts');
      await page.getByLabel('Disclosure', { exact: true }).selectOption('issue');
      await page.getByLabel('EPS ($) low').fill('0.1');
      await page.getByLabel('EPS ($) high').fill('0.5');
      await submit(page);
      await playMonth(page);
      await tab(page, 'Capital actions');
      await page.getByLabel('Capital instruction').selectOption('split');
      await expect(page.getByText(/Adjusted EPS change/)).toBeVisible();
      await submit(page);
      await expect(page.getByText(/^Waiting: /)).toBeVisible();
    }
  });

test('dismissal preserves records without corporate authority', async ({ page }) => {
  await prepare(page);
  await openSave(page, await removalSave());
  await rail(page, 'Corporate').click();
  await expect(page.getByText(/CEO dismissed/)).toBeVisible();
  await tab(page, 'Capital actions');
  await expect(page.getByLabel('Capital instruction')).toHaveCount(0);
  await rail(page, 'Reports').click();
  await expect(page.getByText('Closing cash')).toBeVisible();
});

test('corporate grid and decision review stay reachable with 200% text', async ({ page }) => {
  await prepare(page, { theme: 'ledger', density: 'touch' });
  await openSave(page, (await corporateSave('group')).bytes);
  await page.addStyleTag({ content: 'html { font-size: 200% }' });
  await rail(page, 'Corporate').click();
  await tab(page, 'Shareholders & stock');
  const grid = page.getByRole('grid', { name: 'Voting interests' });
  await expect(grid).toBeVisible();
  expect(await grid.getByRole('row').count()).toBeLessThan(82);
  await tab(page, 'Ratings');
  await page.getByLabel('Legal entity').selectOption('1');
  const request = page.getByRole('button', { name: 'Request coverage' });
  await request.focus();
  await expect(request).toBeFocused();
  await page.keyboard.press('Enter');
  const review = page.getByRole('button', { name: 'Review terms' });
  await expect(review).toBeEnabled();
  await review.press('Enter');
  const dialog = page.getByRole('dialog');
  const authorize = dialog.getByRole('button', { name: 'Authorize instruction' });
  await authorize.focus();
  await expect(authorize).toBeInViewport();
  await page.keyboard.press('Tab');
  await expect(dialog.locator(':focus')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(review).toBeFocused();
  expect(await page.locator('main > div:last-child').evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
});

test('a listing remains pending through review and settles on its authorized date', async ({ page }) => {
  await prepare(page);
  const fixture = await corporateSave('national');
  await openSave(page, fixture.beforeApplication);
  await rail(page, 'Corporate').click();
  await tab(page, 'Capital actions');
  await page.getByLabel('Capital instruction').selectOption('list');
  await page.getByLabel('Venue', { exact: true }).selectOption('national');
  await submit(page);
  for (let i = 0; i < 3; i++) {
    await expect(page.getByText(/^Waiting: /)).toBeVisible();
    await playMonth(page);
  }
  await expect(page.getByText('Settled', { exact: true })).toBeVisible();
  await expect(page.getByText(/^Waiting: /)).toHaveCount(0);
  await rail(page, 'Reports').click();
  await expect(
    page.getByText(formatMoneyFull(fixture.report.balance.totalEquity / 100), { exact: true }).first(),
  ).toBeVisible();
});
