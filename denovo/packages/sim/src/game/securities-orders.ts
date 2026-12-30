/**
 * How the month's securities orders are filled (09_securities_alm_irr.md §2): one by one, in the
 * order they were queued, each on what the ones before it left.
 *
 * A purchase is cut to the cash there: what the bank holds above its operating minimum when the
 * order is reached, the proceeds of the sales before it included, and then what it has lent to
 * other banks overnight, called back as far as the purchase needs it. So a purchase never leads to
 * borrowing by itself, since the month's funding step borrows to restore that minimum. A bank that
 * means to buy with borrowed money orders the advance or the certificates, which come in earlier
 * in the month.
 *
 * An order names holdings by how they are held as the queue is filled. A sale out of held to
 * maturity of anything not about to come due, or giving it up altogether, closes held to maturity
 * from that order on: what is bought after it is for sale, and nothing more is moved in. What is
 * left there is made available for sale once the last order is filled, so that a holding for sale
 * and one held to maturity, due in the same month, stay apart for as long as orders tell them apart.
 */
import { cashBalance, type PlayerBank } from '../bank/bank';
import type { Catalog, SecurityDesignation } from '../bank/catalog';
import { callFedFunds, operatingMinimum } from '../bank/funding';
import { ladderPurchases, ladderRungs } from '../bank/investing';
import type { MarketRates } from '../bank/market-rates';
import { collateralPosition } from '../bank/pledging';
import { beginSecuritiesMonth, buySecurities, heldToMaturityOpen, lotsMarketValue, securitiesCost, sellSecurities, taintHeldToMaturity, taintsHeldToMaturity, transferToHeldToMaturity } from '../bank/securities-book';
import type { SecurityOrder } from './decisions';
import { minimumCashShare } from './decisions/funding';
import type { GameState } from './state';

/** What became of one order, cents. */
export interface SecurityFill {
  readonly order: SecurityOrder;
  readonly bought: number;
  /** What of a purchase there was no cash for. */
  readonly cut: number;
  /** Cash a sale raised. */
  readonly raised: number;
  /** What was sold, or moved into held to maturity, was worth over (below zero: under) its cost: realized on a sale, frozen in equity on a transfer. */
  readonly gain: number;
  /** Par moved into held to maturity. */
  readonly moved: number;
  /** True where this order gave up held to maturity. */
  readonly gaveUp: boolean;
  /** Cash and money lent overnight above the operating minimum once the order is filled, below zero where the bank is short of it; and what is still lent overnight. */
  readonly free: number;
  readonly lentOvernight: number;
}

export interface FilledOrders {
  readonly fills: readonly SecurityFill[];
  /** Par left in held to maturity that became available for sale; null where it was not given up. */
  readonly reclassified: number | null;
  /** Cash and money lent overnight above the operating minimum before the first order, and what of the latter the purchases called back. */
  readonly free: number;
  readonly calledBack: number;
}

const NOTHING = { bought: 0, cut: 0, raised: 0, gain: 0, moved: 0, gaveUp: false };
type Filled = Omit<SecurityFill, 'order' | 'free' | 'lentOvernight'>;

export function fillSecurityOrders(catalog: Catalog, bank: PlayerBank, period: number, rates: MarketRates, orders: readonly SecurityOrder[], minimumCash: number): FilledOrders {
  const { securities: book, ledger } = bank;
  let givenUp = false;
  const open = () => !givenUp && heldToMaturityOpen(book, period);
  // What the bank would hold to maturity while it may not is bought for sale.
  const designated = (designation: SecurityDesignation): SecurityDesignation => (designation === 'htm' && !open() ? 'afs' : designation);

  const sell = (order: Extract<SecurityOrder, { kind: 'sell' }>): Filled => {
    const designation: SecurityDesignation = order.designation ?? 'afs';
    const lots = { ...(order.dueFrom !== undefined ? { dueFrom: order.dueFrom } : {}), ...(order.dueTo !== undefined ? { dueTo: order.dueTo } : {}), designation };
    const breaks = designation === 'htm' && !givenUp && taintsHeldToMaturity(catalog, book, period, order.classIndex, lots);
    // What is pledged is not sold: an order is filled as far as the rest allows. A pledge takes no note of how a holding is kept, so what is held to maturity can go as far as there is collateral to spare.
    const held = lotsMarketValue(catalog, book, rates, period, order.classIndex, lots);
    const position = collateralPosition(catalog, bank, rates);
    const free = designation === 'afs' ? position.freeToSell : Math.max(0, position.spare);
    const share = held > 0 ? Math.min(order.share, free / held) : order.share;
    const before = book.month.realized;
    const raised = sellSecurities(catalog, book, ledger, period, rates, order.classIndex, share, lots, share < order.share);
    // An order that sold nothing breaks no promise.
    const gaveUp = breaks && raised > 0;
    if (gaveUp) givenUp = true;
    return { ...NOTHING, raised, gain: book.month.realized - before, gaveUp };
  };

  const opening = bank.borrowings.fedFundsSold;
  const free = () => cashBalance(catalog, bank) + bank.borrowings.fedFundsSold - minimumCash;
  const fill = (order: SecurityOrder): Filled => {
    switch (order.kind) {
      case 'buy':
      case 'ladder': {
        const amount = Math.min(order.amount, Math.max(0, Math.floor(free())));
        // The bank's own cash above its minimum goes first; the rest is called back before the purchase is paid for.
        if (amount > 0) callFedFunds(catalog, bank, period, Math.min(bank.borrowings.fedFundsSold, amount - (cashBalance(catalog, bank) - minimumCash)));
        const designation = designated(order.designation);
        // A ladder that is cut is a smaller ladder: spread over the same rungs as the whole of it would have been.
        const purchases = order.kind === 'buy' ? [{ classIndex: order.classIndex, designation, maturityMonths: order.maturityMonths, amount }] : ladderPurchases(catalog, book, order.classIndex, designation, ladderRungs(catalog, order.classIndex, order.stepMonths, order.longestMonths), amount);
        for (const purchase of purchases) buySecurities(catalog, book, ledger, period, rates, purchase);
        return { ...NOTHING, bought: amount, cut: order.amount - amount };
      }
      case 'sell':
        return sell(order);
      case 'transfer': {
        if (order.to === 'htm') {
          const before = book.frozenTotal;
          const moved = open() ? transferToHeldToMaturity(catalog, book, ledger, period, rates, order.classIndex, order.share, order) : 0;
          return { ...NOTHING, moved, gain: book.frozenTotal - before };
        }
        const gaveUp = !givenUp && securitiesCost(catalog, book).htm > 0;
        if (gaveUp) givenUp = true;
        return { ...NOTHING, gaveUp };
      }
    }
  };
  const start = free();
  const fills = orders.map((order): SecurityFill => ({ order, ...fill(order), free: free(), lentOvernight: bank.borrowings.fedFundsSold }));
  return { fills, reclassified: givenUp ? taintHeldToMaturity(catalog, book, ledger, period) : null, free: start, calledBack: opening - bank.borrowings.fedFundsSold };
}

const CENTS = 100;

/** What a queue of orders would do if the month's step filled it today: at today's prices, out of today's cash and what comes due as the month opens. Dollars. */
export interface SecurityQueueView {
  /** Cash and money lent overnight above the operating minimum before the first order; what is lent overnight; and the minimum. */
  readonly free: number;
  readonly lentOvernight: number;
  readonly minimumCash: number;
  /**
   * Advances and certificates ordered for the same month, which come in before the securities orders are filled. They are counted in nothing here:
   * how much of them is raised rests on what holds the bank's growth in the month, and that on the deposits the month itself brings.
   */
  readonly ordered: number;
  /** Order by order, as `SecurityFill` has them. */
  readonly fills: readonly Omit<SecurityFill, 'order'>[];
}

/** Fills `orders` on a copy of the bank's securities and accounts, by the rule the month fills them by. `monthOfYear` is the coming month's, from 1. */
export function securityQueueView(catalog: Catalog, state: GameState, orders: readonly SecurityOrder[], monthOfYear: number): SecurityQueueView {
  const { rates, settings, macro } = state;
  const period = state.meta.monthIndex;
  const { ledger } = state.bank;
  // What is written is copied; the rest of the bank is read as it stands. The past postings are left out: nothing here reads them, and the open month stays the open month.
  const bank = { ...state.bank, securities: structuredClone(state.bank.securities), borrowings: { ...state.bank.borrowings }, ledger: { ...ledger, balances: ledger.balances.slice(), journal: [], journalOffset: ledger.journalOffset + ledger.journal.length } };
  beginSecuritiesMonth(catalog, bank.securities, bank.ledger, period, { rates, economy: macro?.values ?? null, monthOfYear });
  const minimumCash = operatingMinimum(catalog, bank, minimumCashShare(catalog, settings));
  const { free, fills } = fillSecurityOrders(catalog, bank, period, rates, orders, minimumCash);
  return {
    free: free / CENTS,
    lentOvernight: state.bank.borrowings.fedFundsSold / CENTS,
    minimumCash: minimumCash / CENTS,
    ordered: [...settings.advanceOrders, ...settings.depositOrders].reduce((sum, order) => sum + order.amount, 0) / CENTS,
    fills: fills.map((fill) => ({ bought: fill.bought / CENTS, cut: fill.cut / CENTS, raised: fill.raised / CENTS, gain: fill.gain / CENTS, moved: fill.moved / CENTS, gaveUp: fill.gaveUp, free: fill.free / CENTS, lentOvernight: fill.lentOvernight / CENTS })),
  };
}
