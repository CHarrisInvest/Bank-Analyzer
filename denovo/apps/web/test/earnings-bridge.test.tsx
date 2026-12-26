import type { ImpactView } from '@denovo/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { EarningsBridge } from '../src/components/EarningsBridge';

const outcome = { requestedMonths: 12, simulatedMonths: 12, failure: null };
const flat: ImpactView = {
  organization: { baseline: null, changed: null },
  baseline: outcome, changed: outcome, months: 12, closesBank: false, driver: 'none',
  netIncome: 0, netInterestIncome: 0, provision: 0, noninterestIncome: 0, securitiesGains: 0,
  noninterestExpense: 0, incomeTax: 0, depositFees: 0, releaseBenefit: 0,
  loans: 0, deposits: 0, leverageRatio: 0, netInterestMargin: null, cashToDeposits: 0, hasDepositBase: false,
};
// A signed figure is held together at a line's end by a span of its own: what is asked here is the text.
const show = (change: Partial<ImpactView>) => renderToStaticMarkup(<EarningsBridge view={{ ...flat, ...change }} />).replace(/<span class="[^"]*whole[^"]*">([^<]*)<\/span>/g, '$1');

it('shows the signed earnings side of all six changes in cents, separating memo amounts', () => {
  const html = show({ netIncome: 8.01, driver: 'incomeTax', netInterestIncome: 1, provision: 2, noninterestIncome: 3,
    depositFees: 2.01, securitiesGains: -4, noninterestExpense: 5, incomeTax: -15.01, releaseBenefit: 17 });
  expect(html).toContain('Change in book net income +$8.01. Income tax has the largest effect, +$15.01.');
  expect(html).toContain('+$2.01 from deposit service charges');
  expect(html).toContain('+$17.00 in the deferred benefit');
  expect([...html.matchAll(/<dd>(.*?)<\/dd>/g)].map(match => match[1])).toEqual(['+$1.00', '−$2.00', '+$3.00', '−$4.00', '−$5.00', '+$15.01']);
});

it('distinguishes exact offsets from no changes and never assumes a tax cut is a release', () => {
  expect(show({})).toContain('All six earnings lines are unchanged');
  const offset = show({ incomeTax: -100, provision: 100 });
  expect(offset).toContain('offset exactly');
  expect(offset).not.toContain('deferred benefit');
  expect(offset).not.toContain('largest effect');
});

it('reports partial lending capacity in full-time equivalents', async () => {
  const { alertText } = await import('../src/labels');
  expect(alertText({ kind: 'operationalIncident', severity: 'amber', month: 3, policy: 'keyPerson:home', ratio: 0.3 })).toContain('0.3 full-time equivalents');
});
