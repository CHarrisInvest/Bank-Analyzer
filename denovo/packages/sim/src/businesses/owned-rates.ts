/**
 * What the companies the bank itself owns earn interest on, as the bank's interest-rate risk sees it (09 §4): looked through, as their assets are in
 * its risk weights (`books.ts`, `companyDebts`). A leasing company's leases and a community development corporation's loans and deposits are the only
 * balances of theirs that pay a rate: the offices for card settlement, securitization and swaps hold cash, which earns them nothing, and what they
 * arrange stands on the bank's own books; an investment adviser holds no loan. None of them owes a debt that pays interest but to the bank.
 *
 * These are read for the gap report, the simulation of net interest income and the economic value of equity, and for the board's limits on both.
 * They are no part of what the bank may hedge, nor of its own income: the tax outlook and the valuation have the companies' earnings already.
 */
import type { Catalog } from '../bank/catalog';
import { addCommunity, addLeases, type Position } from '../bank/rate-positions';
import type { GameState } from '../game/state';
import { bookOf } from './community';
import { payingLeases } from './equipment';

export function ownedPositions(catalog: Catalog, state: Pick<GameState, 'entityBooks' | 'rates'>, nextMonth: number): Position[] {
  const out: Position[] = [], { entityBooks: books, rates } = state;
  const add = (position: Position) => { if (position.amount > 0) out.push(position); };
  for (const child of books?.children ?? []) {
    if (child.owner !== 1) continue;
    for (const d of books?.leases ?? []) if (d.id === child.scope) addLeases(catalog, payingLeases(d), rates, add);
    for (const d of books?.communities ?? []) if (d.id === child.scope) addCommunity(catalog, bookOf(d), rates, nextMonth, add);
  }
  return out;
}
