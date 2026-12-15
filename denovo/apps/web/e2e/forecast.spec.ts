import { expect, test } from '@playwright/test';
import { boundaryBank } from '../test/forecast-fixture';
import { fixtureAssets, openSave, prepare, rail } from './support';

test('the closing statement and guidance agree through edits, discard and Apply', async ({ page }) => {
  const { engine, game } = boundaryBank(undefined, undefined, await fixtureAssets());
  await prepare(page);
  await openSave(page, Buffer.from(engine.save(game)));
  await rail(page, 'Plan').click();
  const horizon = page.getByRole('radio', { name: '12 months' });
  await horizon.check();
  const failure = page.getByText(/closed in June 2027 for lack of cash/);
  await expect(failure).toContainText('month 12 of 12');
  await page.getByRole('radio', { name: 'Statement' }).check();
  await expect(page.getByRole('columnheader', { name: 'Q2 2027' })).toBeVisible();
  await expect(failure).toBeVisible();
  await page.getByRole('radio', { name: '60 months' }).check();
  await page.getByRole('radio', { name: '36 months' }).check();
  await expect(failure).toContainText('month 12 of 36');
  await expect(page.getByRole('columnheader', { name: /2028/ })).toHaveCount(0);
  await rail(page, 'Deposits').click();
  const rate = page.getByLabel('Money market accounts rate, percent');
  const avoids = page.getByText(/The change avoids closure/);
  await rate.fill('0');
  await expect(page.getByText(/Both paths close in the same month/)).toBeVisible();
  await rate.fill('4.50');
  await expect(avoids).toContainText('current plan the bank closes in month 12 for lack of cash');
  await expect.soft(page.getByRole('complementary', { name: 'Guidance' })).toContainText('Realized securities gains and losses');
  await page.getByRole('button', { name: 'Discard changes' }).click();
  await expect(avoids).toHaveCount(0);
  await rate.fill('0');
  await rate.fill('4.50');
  await expect(avoids).toBeVisible();
  await page.getByRole('button', { name: 'Set deposit pricing' }).click();
  await expect(page.getByText('No changes to apply.')).toBeVisible();
  await rate.fill('0');
  await expect(page.getByText(/The change introduces a closure/)).toContainText('closes in month 12 for lack of cash');
  await rail(page, 'Plan').click();
  await horizon.check();
  await expect(page.getByText(/bank stays open for all 12 months/)).toBeVisible();
  await expect(failure).toHaveCount(0);
});

test('a first-month closure has a statement but no survivor range', async ({ page }) => {
  const { engine, game } = boundaryBank(2_500_000, undefined, await fixtureAssets());
  await prepare(page, { theme: 'ledger', density: 'compact' });
  await openSave(page, Buffer.from(engine.save(game)));
  await rail(page, 'Plan').click();
  await expect(page.getByText(/closed in July 2026 for lack of cash/)).toBeVisible();
  await page.getByRole('button', { name: 'Show the range of outcomes' }).click();
  await expect(page.getByText(/closed in 50 of 50 random economies/)).toBeVisible();
  await expect(page.getByText(/There is no range to show/)).toBeVisible();
  await page.getByText('When and why banks closed').click();
  await expect(page.getByText(/50 for lack of cash. 0 still open/)).toBeVisible();
  await expect(page.getByText(/July 2026 at closure/)).toBeVisible();
  await page.getByRole('radio', { name: 'Statement' }).check();
  await expect(page.getByRole('columnheader', { name: 'Q3 2026, 1 mo' })).toBeVisible();
  await rail(page, 'Treasury').click();
  await page.getByRole('link', { name: 'Interest-rate risk', exact: true }).click();
  await page.getByRole('button', { name: 'Show as the forecast has the bank grow' }).click();
  await expect(page.getByRole('row', { name: /^Unmoved/ }).first()).toContainText('Bank closes in month 1 for lack of cash');
});

test('a stopped forecast worker can retry the same request without replacing the live game', async ({ page }) => {
  await prepare(page);
  await page.addInitScript(() => {
    const send = Worker.prototype.postMessage;
    let stop = true;
    Worker.prototype.postMessage = function (message, options?: StructuredSerializeOptions | Transferable[]) {
      if (stop && message.path?.[0] === 'forecast') {
        stop = false;
        this.dispatchEvent(new Event('messageerror'));
        return;
      }
      Reflect.apply(send, this, [message, options]);
    };
  });
  const { engine, game } = boundaryBank(undefined, undefined, await fixtureAssets());
  await openSave(page, Buffer.from(engine.save(game)));
  await rail(page, 'Plan').click();
  await page.getByRole('button', { name: 'Retry forecast' }).click();
  await expect(page.getByText(/closed in June 2027 for lack of cash/)).toBeVisible();
  await rail(page, 'Home').click();
  await expect(page.getByRole('button', { name: 'Continue', exact: true })).toBeEnabled();
});
