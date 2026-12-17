import { publicExpenses, type Access } from './access';
import { groupConfig } from '@denovo/config';
import { credit, debit, openPeriod, post } from '../accounting/ledger';
import { ledgerBalance } from '../bank/bank';
import type { Catalog } from '../bank/catalog';
import { cents, fromDollars } from '../core/money';
import { MONTHS_PER_YEAR } from '../core/time';
import { priceLevel } from '../game/compliance';
import type { Parent } from './books';

export function parentCosts(catalog: Catalog, month: number, suspended: boolean, ratingFee = 0, publicCost?: Access) {
  const terms = groupConfig.operations;
  const monthly = (annual: number) => fromDollars((annual * priceLevel(catalog, month)) / MONTHS_PER_YEAR);
  const line = (id: string) => {
    const account = catalog.config.opex.lines.find((l) => l.id === id)?.account;
    if (!account) throw new Error('Missing parent expense line ' + id);
    return account;
  };
  return [
    ...(publicCost ? publicExpenses(catalog, publicCost) : []),
    ...(ratingFee ? [{ kind: 'rating', account: line('professional'), amount: cents(ratingFee) }] : []),
    { kind: 'professional', account: line('professional'), amount: monthly(terms.professional) },
    { kind: 'administration', account: line('other'), amount: monthly(terms.administration) },
    { kind: 'compliance', account: line('professional'), amount: monthly(terms.compliance) },
    { kind: 'support', account: line('dataProcessing'), amount: suspended ? cents(0) : monthly(terms.support) },
  ];
}

/** Sweep available external cash to outstanding bills, oldest first. No credit line.
 * Mandatory retainer obligations continue in default. Optional support stops. */
export function operateParent(catalog: Catalog, parent: Parent, month: number, ratingFee = 0, publicCost?: Access) {
  const { chart, roles } = catalog;
  const { ledger } = parent;
  if (openPeriod(ledger) !== month || parent.settledThrough !== month)
    throw new Error('Parent expenses outside settlement');
  const due = roles.accruedExpenses;
  const prior = -ledgerBalance(catalog, ledger, due);
  const cash = ledgerBalance(catalog, ledger, roles.cash);
  if (cash < 0 || prior < 0) throw new Error('Invalid opening liquidity');
  const age = month - (parent.unpaidSince ?? month);
  const suspended = age >= groupConfig.operations.termsMonths && cash < prior;
  for (const cost of parentCosts(catalog, month, suspended, ratingFee, publicCost)) {
    post(chart, ledger, {
      period: month,
      phase: 'corporate',
      source: 'parent.' + cost.kind,
      lines: [debit(cost.account, cost.amount), credit(due, cost.amount)],
    });
  }
  const paid = cents(Math.min(cash, -ledgerBalance(catalog, ledger, due)));
  post(chart, ledger, {
    period: month,
    phase: 'corporate',
    source: 'parent.paid',
    lines: [debit(due, paid), credit(roles.cash, paid)],
  });
  const unpaid = 0 - ledgerBalance(catalog, ledger, due);
  parent.unpaidSince = !unpaid ? null : paid >= prior ? month : parent.unpaidSince;
  return { unpaid, suspended, firstDefault: suspended && age === groupConfig.operations.termsMonths };
}
