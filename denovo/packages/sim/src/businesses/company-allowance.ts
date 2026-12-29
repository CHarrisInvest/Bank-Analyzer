import { leafOf } from '../accounting/coa';
import { periodRecord } from '../accounting/ledger';
import type { Catalog } from '../bank/catalog';
import type { EntityBooks } from './books';

/**
 * The allowance on the loans of the companies the group owns, at the close of `period`, cents: it joins Tier 2 under the limit (10 §2) at
 * the bank for the companies the bank owns, and in the group's capital for all of them. A financial subsidiary is no part of the bank's.
 */
export function companyAllowance(c: Catalog, books: EntityBooks | undefined, period: number, scope: 'bank' | 'group'): number {
  let set = 0;
  for (const x of books?.children ?? []) {
    if (x.since > period || (scope === 'bank' && (x.owner !== 1 || x.kind === 'financial_sub'))) continue;
    set -= Number(periodRecord(x.ledger, period).closing[leafOf(c.chart, c.roles.allowance)]);
  }
  return set;
}
