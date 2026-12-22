/** The month's tape of the other banks' own loans (07 §§10–11, 14 §4.2).
 * Read at lock from the prior close. Nothing is drawn or written.
 */
import type { Catalog } from '../bank/catalog';
import type { LoanListing } from './loan-bids';
import { industryLots, type BankOrders, type Claims, type LoanLot } from './loan-market';
import type { LoanEstimate } from './matched-credit';
import type { IndustryModel } from './model';
import type { IndustryState } from './state';

/** The loans of a pooled slice have no names, and nothing shows that two
 * slices of one book are of different borrowers. Count them as one: a
 * buyer's limit then holds what it takes of any one bank's book, however
 * many slices and months it is bought in. The loans cannot be told apart
 * by bucket or tier either, since they move between those. */
export function pooledBorrower(model: IndustryModel, lot: Pick<LoanLot, 'owner'>, book: number) {
  return `pool:${lot.owner}:${model.books[book]?.id}`;
}

/** Business loans are sold in part: the seller keeps the customer, a share
 * and the servicing. Homes and installment loans go whole, to anyone. So
 * does commercial real estate once its seller has no room under the
 * guidance, when it has to be off the books and not only shared. */
function rightOf(plan: BankOrders, lot: LoanLot, cre: boolean): LoanListing['right'] {
  return lot.partial > 0 && !(cre && plan.creRoom === 0) ? 'part' : 'whole';
}

export function loanListings(c: Catalog, model: IndustryModel, s: IndustryState, plans: readonly BankOrders[],
  month: number, claims: Claims, estimate: LoanEstimate): LoanListing[] {
  const { smallestCents, mostListings } = c.config.loanMarket;
  const found: { readonly plan: BankOrders; readonly lot: LoanLot; readonly book: number; readonly cre: boolean }[] = [];
  for (const plan of plans) for (const { book, cre, sell } of plan.orders) if (sell >= smallestCents)
    for (const lot of industryLots(c, model, s, plan, book, month, claims))
      if (lot.principal >= smallestCents) found.push({ plan, lot, book, cre });
  // The largest move the most for each title that has to be kept.
  found.sort((a, b) => b.lot.principal - a.lot.principal || a.plan.bank - b.plan.bank || a.book - b.book ||
    a.lot.bucket - b.lot.bucket || a.lot.tier - b.lot.tier);
  return found.slice(0, mostListings).map(({ plan, lot, book, cre }) => {
    const right = rightOf(plan, lot, cre);
    return { month, lot, right, outside: right === 'whole', borrower: pooledBorrower(model, lot, book), monthlyLoss: estimate(lot) };
  });
}
