/** The month's tape of the other banks' own loans (07 §§10–11, 14 §4.2).
 * Read at lock from the prior close. Nothing is drawn or written.
 */
import type { Catalog } from '../bank/catalog';
import { scheduledPrincipalShare } from '../kernels/loan-kernels';
import type { LoanListing } from './loan-bids';
import { instId } from '../core/ids';
import { industryLots, successor, type BankOrders, type Claims, type LoanLot } from './loan-market';
import type { LoanEstimate } from './matched-credit';
import { monthlyPrepayment, type IndustryModel } from './model';
import type { IndustryState } from './state';

/** The loans of a pooled slice have no names, and nothing shows that two
 * slices of one book are of different borrowers. Count them as one: a
 * buyer's limit then holds what it takes of any one bank's book, however
 * many slices and months it is bought in. The loans cannot be told apart
 * by bucket or tier either, since they move between those. */
export function pooledBorrower(model: IndustryModel, lot: Pick<LoanLot, 'owner'>, book: number) {
  return `pool:${lot.owner}:${model.books[book]?.id}`;
}

/** The same borrower as the banks stand now. A bank that took over the whole
 * of a failed one goes on selling the loans of both under its own name, so
 * what a buyer has of the failed bank's book counts with what it takes of
 * the heir's. The title keeps the name it was sold under. */
export function currentBorrower(s: Pick<IndustryState, 'closed' | 'failures'>, borrower: string) {
  if (!s.failures.length || !borrower.startsWith('pool:')) return borrower;
  const [, owner, ...book] = borrower.split(':'), seller = Number(owner);
  if (!Number.isInteger(seller) || s.closed[seller] === -1) return borrower;
  const heir = successor(s, instId(seller));
  return heir === null ? borrower : ['pool', heir, ...book].join(':');
}

/** Business loans are sold in part: the seller keeps the customer, a share
 * and the servicing. Homes and installment loans go whole, to anyone. So
 * does commercial real estate once its seller has no room under the
 * guidance, when it has to be off the books and not only shared. */
function rightOf(plan: BankOrders, lot: LoanLot, cre: boolean): LoanListing['right'] {
  return lot.partial > 0 && !(cre && plan.creRoom === 0) ? 'part' : 'whole';
}

/** What each slice on order is likely to lose before it is delivered at the
 * month's end, added to the claims on it: a month's scheduled principal and
 * prepayment at the pass's own pace (month.ts), and a little for loans that
 * fall behind or are written off. Bid on what is left. A slice sold to its
 * last cent at lock could never be delivered. */
export function reserveRunoff(c: Catalog, model: IndustryModel, s: IndustryState, plans: readonly BankOrders[],
  month: number, claims: Claims): Claims {
  const { reserve, smallestCents } = c.config.loanMarket;
  const held = new Map([...claims].map(([cell, row]) => [cell, new Map(row)]));
  for (const plan of plans) for (const { book, sell } of plan.orders) if (sell >= smallestCents) {
    const source = model.books[book];
    if (!source) throw new RangeError('Invalid market book');
    // The slices are as deep as the bank has them: an order can stop short.
    const orders = plan.orders.map(o => o.book === book ? { ...o, sell: Number.MAX_SAFE_INTEGER } : o);
    const deep = { ...plan, saleRoom: Number.MAX_SAFE_INTEGER, orders };
    const prepaid = monthlyPrepayment(source);
    for (const { cell, tier, coupon, remaining, principal } of industryLots(c, model, s, deep, book, month, claims)) {
      const due = scheduledPrincipalShare(coupon, remaining);
      const share = Math.min(1, due + (1 - due) * prepaid + reserve);
      const row = held.get(cell) ?? new Map<number, number>();
      held.set(cell, row);
      row.set(tier, (row.get(tier) ?? 0) + Math.ceil(principal * share));
    }
  }
  return held;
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
