import { expect, test } from '@playwright/test';
import { checkpoint, existingBank, foundOpening } from './opening';
import { playMonth } from './support';

for (const markets of [false, true]) {
  test(`restoring the opening preserves the first month (markets ${markets})`, async ({ page, browser }) => {
    const opening = await test.step('Found bank', () => foundOpening(page, { markets }));
    await playMonth(page);
    const first = await checkpoint(page, 1);

    const copy = await browser.newPage();
    try {
      await test.step('Restore opening', () => existingBank(copy, { markets, theme: 'ledger', density: 'compact' }));
      expect((await checkpoint(copy, 0)).hash).toBe(opening);
      await playMonth(copy);
      expect((await checkpoint(copy, 1)).hash).toBe(first.hash);
    } finally {
      await copy.close();
    }
  });
}
