import { expect, test } from '@playwright/test';
import { existingBank } from './opening';
import { foundBank, playMonth, prepare, rail, settle } from './support';

test('first close gives context without a one-point trend or capped capital', async ({ page }) => {
  await existingBank(page, { markets: true });
  await playMonth(page);
  await expect(page.getByRole('heading', { name: 'Earnings' })).toBeVisible();
  await expect.soft(page.getByRole('main')).not.toContainText(/Over 1,?000%/);
  await expect(page.getByRole('main')).toContainText('First month');
});

for (const theme of ['vault', 'ledger'] as const) {
  for (const density of ['comfortable', 'compact', 'touch'] as const) {
    test(`dense tables keep their rows and controls inside the panel, ${theme}, ${density}`, async ({ page }) => {
      await existingBank(page, { markets: true, theme, density });
      await playMonth(page);
      for (const [section, tab, title] of [
        ['Lending', 'Workouts and OREO', 'Modifications, by loan type'],
        ['Lending', 'Pricing and standards', 'Loan types'],
        ['Deposits', 'Products and rates', 'Deposit accounts'],
        ['Treasury', 'Interest-rate risk', 'Repricing gap'],
        ['Industry', 'Failures', 'Banks closed by the FDIC'],
        ['Corporate', 'Structure', 'Structure'],
        ['Corporate', 'Capital actions', 'Listing tiers'],
        ['Corporate', 'Dividends', 'Dividends'],
        ['Corporate', 'Ratings', 'Ratings'],
        ['Corporate', 'Board', 'Board'],
        ['Corporate', 'Guidance & analysts', 'Guidance & analysts'],
        ['Corporate', 'Shareholders & stock', 'Ownership register'],
        ['Corporate', 'Debt & preferred', 'Contracts and service'],
        ['Plan', 'Capital plan', 'Capital planning'],
      ] as const) {
        await rail(page, section).click();
        await page.getByRole('link', { name: tab, exact: true }).click();
        const heading = page.getByRole('heading', { name: title, exact: true });
        await expect(heading).toBeVisible();
        await settle(page);
        for (const width of [1280, 1440]) {
          await page.setViewportSize({ width, height: width === 1280 ? 800 : 900 });
          await heading.scrollIntoViewIfNeeded();
          const overflow = await page.locator('main table').evaluateAll(tables => tables.map(t => t.parentElement ? t.parentElement.scrollWidth - t.parentElement.clientWidth : -1));
          if (section === 'Lending' || section === 'Deposits') expect.soft(overflow, tab + width).toEqual(overflow.map(() => 0));
          expect.soft(await page.locator('main > div:last-child').evaluate(el => el.scrollWidth - el.clientWidth), tab + width).toBe(0);
        }
        if (section === 'Treasury') {
          const box = page.getByRole('region', { name: 'Repricing buckets' });
          await box.focus();
          const row = box.getByRole('rowheader').first();
          const left = await row.evaluate(el => el.getBoundingClientRect().left);
          await page.keyboard.press('ArrowRight');
          await expect.poll(() => box.evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
          expect(await row.evaluate(el => el.getBoundingClientRect().left)).toBeCloseTo(left, 0);
        }
      }
    });
  }
}

test('keyboard grid focus stays in view, including at double text size', async ({ page }) => {
  await existingBank(page, { markets: true });
  await rail(page, 'Industry').click();
  const grid = page.getByRole('grid', { name: 'Banks', exact: true });
  for (const size of ['100%', '200%']) {
    await page.evaluate(value => { document.documentElement.style.fontSize = value; }, size);
    await grid.getByRole('rowheader').first().focus();
    await page.keyboard.press('End');
    const last = grid.getByRole('row').nth(1).getByRole('gridcell').last();
    await expect(last).toBeFocused();
    await expect.soft(last).toBeInViewport({ ratio: 0.98, timeout: 1000 });
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowRight');
    const second = grid.getByRole('row').nth(1).getByRole('gridcell').first();
    await expect(second).toBeFocused();
    expect.soft(await second.evaluate(el => el.getBoundingClientRect().left >= (el.previousElementSibling?.getBoundingClientRect().right ?? Infinity) - 1)).toBe(true);
  }
});

test('the cell in use stays in view as the text grows', async ({ page }) => {
  await existingBank(page, { markets: true });
  await rail(page, 'Industry').click();
  const grid = page.getByRole('grid', { name: 'Banks', exact: true });
  await grid.getByRole('rowheader').first().focus();
  await page.keyboard.press('End');
  const last = grid.getByRole('row').nth(1).getByRole('gridcell').last();
  await expect(last).toBeInViewport({ ratio: 0.98 });
  // Nothing is pressed after it: the table brings the cell back by itself.
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  await expect.poll(() => grid.evaluate((box) => box.scrollWidth)).toBeGreaterThan(3000);
  await expect(last).toBeInViewport({ ratio: 0.98 });
  await expect(last).toBeFocused();
});

test('long name, reduced motion, dialog return and chart alternative at double text size', async ({ page }) => {
  await prepare(page, { theme: 'ledger', density: 'touch' });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await foundBank(page, 'Quarry Lane Community Bank of the Lower River Valley');
  await page.addStyleTag({ content: 'html { font-size: 200% }' });
  const changes = page.getByRole('button', { name: /^Changes/ });
  await changes.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveCSS('animation-duration', '0s');
  await page.keyboard.press('Tab');
  await expect(dialog.locator(':focus')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(changes).toBeFocused();
  await expect(changes).toHaveCSS('outline-style', 'solid');
  await rail(page, 'Plan').click();
  await page.getByRole('button', { name: 'Show data table' }).press('Enter');
  await expect(page.getByRole('table').first()).toContainText('Net income a month');
  await expect(page.getByRole('banner')).toBeInViewport({ ratio: 1 });
  await page.goto('');
  await page.addStyleTag({ content: 'html { font-size: 200% }' });
  const resume = page.getByRole('button', { name: /^Continue Quarry Lane Community Bank/ });
  await expect(resume).toBeVisible();
  expect(await resume.evaluate(el => el.getBoundingClientRect().right <= document.documentElement.clientWidth)).toBe(true);
});
