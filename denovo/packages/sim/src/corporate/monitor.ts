import {debtDefault} from './terms';
import { groupConfig } from '@denovo/config';
import { ledgerBalance } from '../bank/bank';
import type { Catalog } from '../bank/catalog';
import { liquidityMeasures, shortWholesale } from '../bank/liquidity';
import { decisionsOf } from '../game/month/parts';
import { fundingStandingOf } from '../game/sales';
import type { GameState } from '../game/state';
import { predecessorWindow, requirements, type Books } from './capital';
import { reviewClose } from './supervision';

export function parentMaturities(state: GameState, month: number) {
  let short = 0;
  let long = 0;
  for (const i of state.bank.finance.issues) {
    if (i.terms.entity !== 2 || i.terms.kind === 'preferred' || i.retired !== null) continue;
    if (i.maturity !== null && i.maturity <= month + 1) short += i.par;
    if (i.maturity === null || i.maturity > month + 12) long += i.par;
  }
  return { short, long };
}

/** Called after failure determination, before the IDI rolls its quarter.
 * The first observation inherits the predecessor's available quarter ends. */
export function monitor(catalog: Catalog, state: GameState, books: Books, month: number, yearEnd: boolean) {
  const parent = state.organization.parent;
  const { bank } = state;
  if (!parent || !bank.capital || !bank.capitalBasis) throw new Error('Missing capital close');
  const prior = parent.review;
  const decisions = decisionsOf(state);
  const opening = prior?.window ?? predecessorWindow(catalog,bank.ledger,month);
  const liquidity = requirements(catalog,opening).category ?
    liquidityMeasures(catalog,bank,state.rates,fundingStandingOf(catalog,state),decisions.waterfall) : null;
  const coverage = liquidity?.coverageBasis;
  const unpaid = 0 - ledgerBalance(catalog,parent.ledger,catalog.roles.accruedExpenses);
  const stable = catalog.config.liquidity.coverage.stableFunding;
  const equityDelta = Math.max(0,books.consolidated.equity) - Math.max(0,books.bank.equity);
  const { short, long } = parentMaturities(state, month);
  const outflows = (coverage?.netOutflows ?? 0) + unpaid + short;
  const review = reviewClose(catalog, books, bank.capital, bank.capitalBasis, prior, {
    opening: prior ? null : opening, targets: { ...decisions.capitalTargets }, wholesale: shortWholesale(catalog,bank) + short,
    bankLcr: liquidity?.liquidityCoverage ?? null, bankNsfr: liquidity?.stableFunding ?? null,
    lcr: coverage && outflows > 0 ? (coverage.liquid + books.parent.cash) / outflows : null,
    nsfr: coverage && coverage.needed > 0 ? (coverage.available + long * stable.overOneYear + equityDelta * stable.equity) / coverage.needed : null,
    failed: state.status === 'failed', response: decisions.filings.find(f => f.kind === 'support')?.amount ?? null,
    unpaid,
    overdue: debtDefault(state.bank.finance,2) || parent.unpaidSince !== null && month - parent.unpaidSince >= groupConfig.operations.termsMonths,
  }, yearEnd);
  parent.review = review;
  function alert(policy: string, severity: 'amber' | 'red' = 'red') {
    state.alerts.push({ kind: 'organization', month, policy, severity });
  }
  if (review.request && !prior?.request) alert('The Federal Reserve requests bank capital support. Respond by month ' + review.request.due + '.');
  if (review.overdue && !prior?.overdue) alert('The bank still needs capital at the support deadline. Remediation required.');
  if (review.request && prior?.request && review.request.status !== prior.request.status)
    alert('Source of strength response ' + review.request.status + '.', 'amber');
  if (review.settled) alert('Parent capital settled in bank surplus.', 'amber');
  if (review.since === month) alert('File a parent remediation plan. Cure by month ' + review.due + '.');
  if (review.order && !prior?.order) alert('Federal Reserve order. Parent distributions restricted and expansion requires review.');
  if (review.escalation && !prior?.escalation) alert('Unresolved holding company order escalated. New financial activities suspended.');
  if (review.since === null && prior && prior.since !== null) alert('Parent deficiencies cured.', 'amber');
  if (review.plan.deficient && !prior?.plan.deficient) alert('Consolidated capital falls short of minimum requirements.');
  if (review.plan.bufferShort && !prior?.plan.bufferShort) alert('Holding company buffer restricts payouts.', 'amber');
  if (review.liquidityShort && !prior?.liquidityShort) alert('Liquidity below the applicable supervisory floor.');
  if (review.plan.stress?.month === month) alert('Supervisory stress test completed. Review the holding company capital plan.', 'amber');
  if (prior && (prior.size.category !== review.size.category || prior.size.small !== review.size.small))
    alert('Holding company capital requirements changed.', 'amber');
}
