/**
 * Totals read straight from ledger balances (debit-positive, as stored), for engine steps that
 * need a figure mid-month. Each takes either the live balances or a closed period's.
 */
import type { AccountClass } from '@denovo/config';
import { naturalSign } from '../accounting/coa';
import type { Catalog } from './catalog';

/** Total of an account class in the sign statements show. */
export function classTotal(catalog: Catalog, balances: ArrayLike<number>, accountClass: AccountClass): number {
  let total = 0;
  for (const account of catalog.chart.leaves) if (account.class === accountClass) total += balances[account.leaf] as number;
  // Adding zero turns −0 (an empty credit-side class) into 0.
  return naturalSign(accountClass) * total + 0;
}

export function totalAssets(catalog: Catalog, balances: ArrayLike<number>): number {
  return classTotal(catalog, balances, 'asset');
}

/** Assets less liabilities: equity including any income not yet closed into it. */
export function netAssets(catalog: Catalog, balances: ArrayLike<number>): number {
  return totalAssets(catalog, balances) - classTotal(catalog, balances, 'liability');
}

/** Income before income taxes held in the income accounts: the open month's, or a closed period's activity. */
export function pretaxIncome(catalog: Catalog, balances: ArrayLike<number>): number {
  let debits = 0;
  for (const account of catalog.chart.leaves) {
    const c = account.class;
    if (c === 'asset' || c === 'liability' || c === 'equity' || c === 'incomeTax' || c === 'oci') continue;
    debits += balances[account.leaf] as number;
  }
  return 0 - debits;
}

function accountsTotal(catalog: Catalog, balances: ArrayLike<number>, codes: readonly string[]): number {
  let total = 0;
  for (const code of new Set(codes)) total += balances[catalog.chart.leafByCode.get(code) as number] as number;
  return total;
}

/** Loans before the allowance. */
export function grossLoans(catalog: Catalog, balances: ArrayLike<number>): number {
  return accountsTotal(catalog, balances, catalog.loans.map((p) => p.ledger.balance));
}

export function totalDeposits(catalog: Catalog, balances: ArrayLike<number>): number {
  return 0 - accountsTotal(catalog, balances, catalog.deposits.map((p) => p.ledger.balance));
}
