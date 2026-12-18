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
  for (const i of catalog.chart.members.get(accountClass) ?? []) total += balances[i] as number;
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
  for (const i of catalog.chart.pretax) debits += balances[i] as number;
  return 0 - debits;
}

function accountsTotal(balances: ArrayLike<number>, indices: readonly number[]): number {
  let total = 0;
  for (const i of indices) total += balances[i] as number;
  return total;
}

/** Loans before the allowance. */
export function grossLoans(catalog: Catalog, balances: ArrayLike<number>): number {
  return accountsTotal(balances, catalog.loanLeaves);
}

export function totalDeposits(catalog: Catalog, balances: ArrayLike<number>): number {
  return 0 - accountsTotal(balances, catalog.depositLeaves);
}
