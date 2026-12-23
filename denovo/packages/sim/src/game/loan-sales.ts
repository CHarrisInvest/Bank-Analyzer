/** What the player signs to sell, and which of it the loan market takes
 * (07 §§10–11). A paying loan of a kind the other banks hold is listed for
 * every bank to bid on, and settled on both books at the month's end. What
 * is left keeps the sales desk's own terms: loans in default, guaranteed
 * loans, loans of which a part was sold at closing, and kinds no other bank
 * keeps a book of. */
import type { Catalog } from '../bank/catalog';
import { assessLoans } from '../bank/loan-book';
import { canRestructure, gradeOf, PAYING, type LoanAction } from '../bank/material';
import { ownTitle, titleListing } from '../bank/title-sales';
import { roundHalfAway } from '../core/money';
import type { BookConditions } from '../credit/conditions';
import { createLossRates } from '../credit/losses';
import type { LoanListing } from '../industry/loan-bids';
import { marketBook, type LoanLot } from '../industry/loan-market';
import type { PoolSale } from '../bank/loan-book';
import type { PlayerDecisions } from './decisions';
import type { ValidationIssue } from './decisions/types';
import type { GameState } from './state';

function listed(c: Catalog, s: Pick<GameState, 'entityBooks'>, product: number) {
  const p = c.loans[product];
  return !!p && marketBook(c, product) !== undefined && !s.entityBooks?.trusts?.some(d => d.pending?.issue?.product === p.id);
}

/** Settled as of the prior close: the same for every attempt at the month. */
export function marketSales(c: Catalog, s: Pick<GameState, 'bank' | 'entityBooks'> & Partial<Pick<GameState, 'industry'>>) {
  const files = new Map(s.bank.loans.material.loans.map(x => [x.id, x]));
  function title(id: string) {
    const held = ownTitle(s, id);
    return !!held && listed(c, s, held.loan.listing.lot.product);
  }
  return {
    pool: (x: PoolSale) => x.kind === 'paying' && listed(c, s, x.product),
    file(x: Pick<LoanAction, 'loan' | 'action' | 'title'>) {
      if (x.title !== undefined) return x.action === 'sell' && title(x.title);
      const loan = files.get(x.loan);
      if (!loan || loan.stage !== PAYING || loan.modified || loan.lead || loan.sbaSold || !listed(c, s, loan.product)) return false;
      // Whole so far, or with other lenders the bank already collects for.
      return x.action === 'participate' ? loan.agent !== undefined || loan.titled || loan.share === 1 : x.action === 'sell' && loan.agent === undefined && (loan.titled || loan.share === 1);
    },
  };
}
export type MarketSales = ReturnType<typeof marketSales>;

/** The actions on single loans that are the desk's to do: all but the player's own sales that the market takes. The last of the list are the rule's. */
export function deskActions(d: Pick<PlayerDecisions, 'loanActions' | 'ruledLoanActions'>, market: MarketSales | undefined): readonly LoanAction[] {
  const own = d.loanActions.length - (d.ruledLoanActions ?? 0);
  return market ? d.loanActions.filter((x, at) => at >= own || !market.file(x)) : d.loanActions;
}

/** Why an order to sell a loan or a part of one can never be done, as it is submitted; null where all of them may be. A loan is
 * sold once a month. The piece the bank keeps of a credit it leads is not sold whole while others share it, nor in part but while it
 * pays on its own terms. A loan is sold as it stands: a borrower who pays and is asked for more collateral may take it
 * elsewhere first,
 * and the others who share a loan would not hear of new terms. Without the other banks there is no one to refuse on behalf of: the desk leaves such an order undone. */
export function loanOrderIssue(c: Catalog, s: GameState, orders: readonly LoanAction[]): ValidationIssue | null {
  const on = marketSales(c, s), files = new Map(s.bank.loans.material.loans.map(x => [x.id, x])), seen = new Set<number | string>();
  for (const [i, x] of orders.entries()) {
    if (x.action !== 'sell' && x.action !== 'participate') continue;
    const what = x.title ?? x.loan;
    if (seen.has(what)) return { control: `loanActions.${i}.again`, code: 'notAllowed' };
    seen.add(what);
    if (s.industry && x.title !== undefined && !on.file(x)) return { control: `loanActions.${i}.title`, code: 'unknown' };
    if (!s.industry || x.title !== undefined) continue;
    const file = files.get(x.loan);
    if (!file) return { control: `loanActions.${i}.loan`, code: 'unknown' };
    if (file.agent !== undefined && !on.file(x)) return { control: `loanActions.${i}.led`, code: 'notAllowed' };
    const eased = orders.some(y => y.loan === x.loan && y.action === 'restructure');
    // Only a borrower who pays can take the loan to another lender (actOnLoans), and the orders are carried out in turn.
    let { stage, secured } = file, leaves = false;
    for (const y of orders) if (y.loan === x.loan) {
      if (canRestructure(c, { stage, product: file.product }, y)) stage = PAYING;
      if (y.action !== 'secure' || secured || file.lead !== '') continue;
      if (stage === PAYING) leaves = true;
      secured = true;
    }
    if (x.action === 'participate' && !(Math.min(file.balance - 1, roundHalfAway(file.balance * Number(x.share))) > 0)) return { control: `loanActions.${i}.nothing`, code: 'notAllowed' };
    if (x.action === 'sell' && (leaves || (file.titled && eased))) return { control: `loanActions.${i}.asItStands`, code: 'notAllowed' };
    // Orders are carried out in turn: nothing is left to restructure or to secure once the loan is sold.
    if (x.action === 'sell' && orders.slice(i + 1).some(y => y.loan === x.loan && (y.action === 'restructure' || y.action === 'secure'))) return { control: `loanActions.${i}.afterSale`, code: 'notAllowed' };
    // Another part of a loan already shared goes through the market alone. A loan that is behind is shared only once it is restructured.
    const pays = file.stage === PAYING || orders.slice(0, i).some(y => y.loan === x.loan && canRestructure(c, file, y));
    if (x.action === 'participate' && (file.lead !== '' || (file.titled ? !on.file(x) : !pays))) return { control: `loanActions.${i}.part`, code: 'notAllowed' };
  }
  return null;
}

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
  const wanted = lots.filter(lot => lot.title !== undefined || (lot.material === undefined ? lot.principal >= least && on.pool({ product: lot.product, kind: 'paying', share: 1 }) :
    on.file({ loan: lot.material, action: lot.whole ? 'sell' : 'participate' })));
  if (!wanted.length) return [];
  const rates = createLossRates(grid);
  // Collateral is grown on a copy: this only reads the close.
  assessLoans(c, { ...s.bank.loans, grid: structuredClone(grid) }, conditions, rates);
  return wanted.map((lot) => {
    const title = titleListing(c, s, lot, month);
    if (title) return title;
    const file = lot.material === undefined ? undefined : files.get(lot.material);
    // Only a bank can join the lenders of a credit: what none of them takes the player keeps.
    return { month, lot, right: lot.whole ? 'whole' : 'part', outside: lot.whole, monthlyLoss: Number(rates.month[lot.cell]),
      borrower: file ? file.borrower : `pool:player:${marketBook(c, lot.product)}`,
      ...(file && { grade: gradeOf(c.config.material, c.tiers, file) }) };
  });
}
