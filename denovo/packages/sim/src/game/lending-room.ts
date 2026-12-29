/** The money a bank may lend, or pay out on what it has promised, at a point of the month: its cash, what it could sell and what its lines would lend it. */
import type { LiquidityLimit } from '@denovo/config';
import { cashBalance } from '../bank/bank';
import type { Catalog } from '../bank/catalog';
import { lendingCapacity, lendingSources } from '../bank/funding';
import { fundingMix, lendingWithinLimits } from '../bank/liquidity';
import { totalDeposits } from '../bank/measures';
import { collateralPosition } from '../bank/pledging';
import { roundHalfAway } from '../core/money';
import type { PlayerDecisions } from './decisions';
import { fundingStandingOf } from './sales';
import type { GameState } from './state';

/**
 * Above its operating minimum, cents (`lendingCapacity`). While funding is not run by hand it goes no further than keeps the bank inside the
 * board's limits on liquidity (26 §1; 08 §7.2), and `held` names the one that held it. `borrowRoom` is what the month's hold on the bank's
 * growth leaves (enforcement, prompt corrective action, its business plan): then it pays out of its own cash and no further than that room,
 * and what it would raise by selling securities counts against the room too, for the waterfall may borrow it first.
 */
export function moneyToLend(c: Catalog, s: GameState, chosen: PlayerDecisions, borrowRoom: number): { readonly capacity: number; readonly held: LiquidityLimit | null } {
  const { bank, rates } = s;
  const minimumCash = roundHalfAway(totalDeposits(c, bank.ledger.balances) * chosen.minimumCashShareOfDeposits), standing = fundingStandingOf(c, s);
  let capacity: number, held: LiquidityLimit | null = null;
  if (chosen.limitsBind) {
    const position = collateralPosition(c, bank, rates, undefined, standing.facility === true);
    const sources = lendingSources(c, bank, rates, minimumCash, standing, chosen.waterfall, position);
    ({ capacity, held } = lendingWithinLimits(fundingMix(c, bank, rates, position), chosen.liquidityLimits, sources.cash, sources.borrowed));
  } else capacity = lendingCapacity(c, bank, rates, minimumCash, standing, chosen.waterfall);
  if (Number.isFinite(borrowRoom)) {
    const sources = lendingSources(c, bank, rates, minimumCash, standing, chosen.waterfall), own = cashBalance(c, bank) - minimumCash;
    capacity = Math.min(capacity, Math.max(0, Math.floor(own + Math.min(Math.max(0, sources.cash - own) + sources.borrowed, borrowRoom))));
  }
  return { capacity, held };
}
