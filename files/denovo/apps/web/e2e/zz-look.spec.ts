import { test } from '@playwright/test';
import { goToBusiness, openBusinesses } from './business-saves';
const DIR = process.env.LOOK_DIR ?? '/tmp/look';
const themes = ['ledger', 'vault'] as const;
for (const theme of themes)
  test(`look ${theme}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1440, height: 1000 });
    const game = await openBusinesses(page, 'desks', { theme } as never);
    await page.evaluate(() => { location.hash = '#/play/businesses/active'; });
    await page.getByRole('grid').waitFor();
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${DIR}/active-${theme}.png` });
    await page.getByRole('button', { name: 'Choose all shown' }).click();
    await page.getByRole('combobox', { name: 'Price', exact: true }).click();
    await page.getByRole('option', { name: 'Premium' }).click();
    await page.getByRole('combobox', { name: 'Who decides' }).click();
    await page.getByRole('option', { name: 'Policy' }).click();
    await page.waitForTimeout(3000);
    await page.screenshot({ path: `${DIR}/active-draft-${theme}.png` });
    await page.getByRole('main').evaluate((m) => m.scrollTo(0, 99999));
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${DIR}/active-draft2-${theme}.png` });
    await page.getByRole('button', { name: 'Discard changes' }).click();
    await goToBusiness(page, game, 'treasury');
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${DIR}/ria-${theme}.png` });
    for (const name of ['Close it', 'Hand it to an outside company', 'Ask a price for it']) {
      const b = page.getByRole('button', { name, exact: true });
      if (await b.count()) { await b.click(); await page.waitForTimeout(2500); await page.getByRole('region', { name: 'Orders for this business' }).screenshot({ path: `${DIR}/ria-${name.split(' ')[0]}-${theme}.png` }); }
    }
    await page.getByRole('region', { name: 'Terms it works on' }).first().scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${DIR}/ria-terms-${theme}.png` });
    await page.getByRole('region', { name: 'Terms it works on' }).first().getByRole('radio', { name: 'Manual' }).click();
    await page.getByRole('combobox', { name: 'People who bring in customers' }).click(); await page.getByRole('option', { name: 'An exact number' }).click(); await page.getByRole('textbox', { name: 'Exact number' }).fill('30'); await page.waitForTimeout(500);
    await page.getByRole('region', { name: 'Terms it works on' }).first().screenshot({ path: `${DIR}/terms-manual-${theme}.png` });
    await page.getByRole('button', { name: 'Discard changes' }).click();
    await goToBusiness(page, game, 'abl');
    await page.waitForTimeout(3000);
    await page.screenshot({ path: `${DIR}/abl-${theme}.png`,  });
  });
