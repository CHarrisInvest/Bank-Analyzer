/**
 * How the month's securities orders are filled (09_securities_alm_irr.md §2): one by one, in the
 * order they were queued, each on what the ones before it left.
 *
 * An order names holdings by how they are held as the queue is filled. A sale out of held to
 * maturity of anything not about to come due, or giving it up altogether, closes held to maturity
 * from that order on: what is bought after it is for sale, and nothing more is moved in. What is
 * left there is made available for sale once the last order is filled, so that a holding for sale
 * and one held to maturity, due in the same month, stay apart for as long as orders tell them apart.
 */
import type { PlayerBank } from '../bank/bank';
import type { Catalog, SecurityDesignation } from '../bank/catalog';
import { ladderPurchases, ladderRungs } from '../bank/investing';
import type { MarketRates } from '../bank/market-rates';
import { collateralPosition } from '../bank/pledging';
import { buySecurities, heldToMaturityOpen, lotsMarketValue, securitiesCost, sellSecurities, taintHeldToMaturity, taintsHeldToMaturity, transferToHeldToMaturity } from '../bank/securities-book';
import type { SecurityOrder } from './decisions';

/** What became of one order, cents. */
export interface SecurityFill {
  readonly order: SecurityOrder;
  readonly bought: number;
  /** Cash a sale raised, and the gain or loss on it. */
  readonly raised: number;
  readonly gain: number;
  /** Par moved into held to maturity. */
  readonly moved: number;
  /** True where this order gave up held to maturity. */
  readonly gaveUp: boolean;
}

export interface FilledOrders {
  readonly fills: readonly SecurityFill[];
  /** Par left in held to maturity that became available for sale; null where it was not given up. */
  readonly reclassified: number | null;
}

const NOTHING = { bought: 0, raised: 0, gain: 0, moved: 0, gaveUp: false };

export function fillSecurityOrders(catalog: Catalog, bank: PlayerBank, period: number, rates: MarketRates, orders: readonly SecurityOrder[]): FilledOrders {
  const { securities: book, ledger } = bank;
  let givenUp = false;
  const open = () => !givenUp && heldToMaturityOpen(book, period);
  // What the bank would hold to maturity while it may not is bought for sale.
  const designated = (designation: SecurityDesignation): SecurityDesignation => (designation === 'htm' && !open() ? 'afs' : designation);

  const sell = (order: Extract<SecurityOrder, { kind: 'sell' }>): SecurityFill => {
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
    return { ...NOTHING, order, raised, gain: book.month.realized - before, gaveUp };
  };

  const fills = orders.map((order): SecurityFill => {
    switch (order.kind) {
      case 'buy':
        buySecurities(catalog, book, ledger, period, rates, { ...order, designation: designated(order.designation) });
        return { ...NOTHING, order, bought: order.amount };
      case 'ladder':
        for (const purchase of ladderPurchases(catalog, book, order.classIndex, designated(order.designation), ladderRungs(catalog, order.classIndex, order.stepMonths, order.longestMonths), order.amount)) buySecurities(catalog, book, ledger, period, rates, purchase);
        return { ...NOTHING, order, bought: order.amount };
      case 'sell':
        return sell(order);
      case 'transfer': {
        if (order.to === 'htm') return { ...NOTHING, order, moved: open() ? transferToHeldToMaturity(catalog, book, ledger, period, rates, order.classIndex, order.share, order) : 0 };
        const gaveUp = !givenUp && securitiesCost(catalog, book).htm > 0;
        if (gaveUp) givenUp = true;
        return { ...NOTHING, order, gaveUp };
      }
    }
  });
  return { fills, reclassified: givenUp ? taintHeldToMaturity(catalog, book, ledger, period) : null };
}
