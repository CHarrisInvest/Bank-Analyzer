/** What the player signs to sell, and which of it the loan market takes
 * (07 §§10–11). A paying loan of a kind the other banks hold is listed for
 * every bank to bid on, and settled on both books at the month's end. What
 * is left keeps the sales desk's own terms: loans in default, guaranteed
 * loans, loans of which a part was sold at closing, and kinds no other bank
 * keeps a book of. */
import type { Catalog } from '../bank/catalog';
import { assessLoans } from '../bank/loan-book';
import { gradeOf, PAYING, type LoanAction } from '../bank/material';
import type { BookConditions } from '../credit/conditions';
import { createLossRates } from '../credit/losses';
import type { LoanListing } from '../industry/loan-bids';
import { marketBook, type LoanLot } from '../industry/loan-market';
import type { PoolSale } from '../bank/loan-book';
import type { GameState } from './state';

function listed(c: Catalog, s: Pick<GameState, 'entityBooks'>, product: number) {
  const p = c.loans[product];
  return !!p && marketBook(c, product) !== undefined && !s.entityBooks?.trusts?.some(d => d.pending?.issue?.product === p.id);
}

/** Settled as of the prior close: the same for every attempt at the month. */
export function marketSales(c: Catalog, s: Pick<GameState, 'bank' | 'entityBooks'>) {
  const files = new Map(s.bank.loans.material.loans.map(x => [x.id, x]));
  return {
    pool: (x: PoolSale) => x.kind === 'paying' && listed(c, s, x.product),
    file(x: Pick<LoanAction, 'loan' | 'action'>) {
      const loan = files.get(x.loan);
      if (!loan || loan.stage !== PAYING || loan.modified || loan.lead || loan.sbaSold || !listed(c, s, loan.product)) return false;
      // Whole so far, or with other lenders the bank already collects for.
      return x.action === 'participate' ? loan.agent !== undefined || loan.titled || loan.share === 1 : x.action === 'sell' && loan.agent === undefined && loan.share === 1;
    },
  };
}
export type MarketSales = ReturnType<typeof marketSales>;

/** Whether the player has signed anything the market is to sell. */
export function hasLoanSales(c: Catalog, s: GameState) {
  const { poolSales, loanActions } = s.settings;
  if (!poolSales.length && !loanActions.length) return false;
  const on = marketSales(c, s);
  return poolSales.some(on.pool) || loanActions.some(on.file);
}

/** The signed lots as every bidder sees them. Each is priced on what the
 * player's own credit model expected of its cohort at the prior close.
 * The loans of one book count as one borrower, as they do on the tape.
 * Investors outside banking stand behind every sale at its reserve. */
export function saleListings(c: Catalog, s: GameState, lots: readonly LoanLot[], month: number, conditions: BookConditions): LoanListing[] {
  const on = marketSales(c, s), { grid, material } = s.bank.loans;
  const files = new Map(material.loans.map(x => [x.id, x]));
  const least = c.config.loanMarket.smallestPlayerCents;
  const wanted = lots.filter(lot => lot.material === undefined ? lot.principal >= least && on.pool({ product: lot.product, kind: 'paying', share: 1 }) :
    on.file({ loan: lot.material, action: lot.whole ? 'sell' : 'participate' }));
  if (!wanted.length) return [];
  const rates = createLossRates(grid);
  // Collateral is grown on a copy: this only reads the close.
  assessLoans(c, { ...s.bank.loans, grid: structuredClone(grid) }, conditions, rates);
  return wanted.map((lot) => {
    const file = lot.material === undefined ? undefined : files.get(lot.material);
    // Only a bank can join the lenders of a credit: what none of them takes the player keeps.
    return { month, lot, right: lot.whole ? 'whole' : 'part', outside: lot.whole, monthlyLoss: Number(rates.month[lot.cell]),
      borrower: file ? file.borrower : `pool:player:${marketBook(c, lot.product)}`,
      ...(file && { grade: gradeOf(c.config.material, c.tiers, file) }) };
  });
}
