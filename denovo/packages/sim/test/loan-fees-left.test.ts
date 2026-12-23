/** Capital where the loans left of a kind owe less than the fees taken on it and not yet earned (10 §3): a large loan sold
 * takes none of the kind's fees with it. Invented figures. */
import { bankConfig } from '@denovo/config';
import { expect, it } from 'vitest';
import { credit, debit, openPeriod, post } from '../src/accounting/ledger';
import { cents } from '../src/core/money';
import { createEngine } from '../src/index';
import { markets, setup } from '../bin/treasury';
import { fixtureAssets } from './macro-fixture';
import { industryFixture } from './industry-fixture';

it('counts what the fees come to over the loans at no weight, and the exposures add up to the balance sheet', () => {
  const engine = createEngine(bankConfig, { checkInvariants: true, assets: { ...fixtureAssets(), industry: industryFixture(), markets } }), { catalog: c } = engine;
  const s = engine.newGame({ ...setup, seed: 'FEES-LEFT' }), p = c.loans.findIndex(x => x.id === 'ci_term'), product = String(c.loans[p]?.id);
  for (let m = 0; m < 4; m++) engine.advanceMonth(s);
  const { ledger, loans } = s.bank, perProduct = loans.grid.tiers * loans.grid.buckets;
  const owed = loans.grid.balance.slice(p * perProduct, (p + 1) * perProduct).reduce((a, b) => a + b, 0);
  expect(owed).toBeGreaterThan(0);
  // Fees of twice what is owed on the kind.
  const more = owed * 2 + 5_000_000 - Number(loans.deferredFees[p]);
  loans.deferredFees[p] = Number(loans.deferredFees[p]) + more;
  post(c.chart, ledger, { period: openPeriod(ledger), phase: 'originations', source: 'test', lines: [debit(c.roles.cash, cents(more), { product }), credit(c.roles.deferredLoanFees, cents(more), { product })] });
  engine.advanceMonth(s);
  const items = s.bank.capital?.items ?? [];
  expect(items.find(x => x.id === `loan:${product}`)?.exposure).toBeGreaterThanOrEqual(0);
  const over = items.find(x => x.id === `deferredFees:${product}`);
  expect(over?.exposure).toBeLessThan(0);
  expect(over?.weight).toBe(0);
});
