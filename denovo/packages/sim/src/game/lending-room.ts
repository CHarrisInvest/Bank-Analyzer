/** The money a bank may lend, or pay out on what it has promised, at a point of the month: its cash, what it could sell and what its lines would lend it. */
import type { LiquidityLimit } from '@denovo/config';
import { cashBalance } from '../bank/bank';
import type { Catalog } from '../bank/catalog';
import { fundingAhead, lendingSources, operatingMinimum } from '../bank/funding';
import { fundingMix, lendingWithinLimits } from '../bank/liquidity';
import { totalDeposits } from '../bank/measures';
import { holdingsOf, pledge, securedBorrowing } from '../bank/pledging';
import { roundHalfAway } from '../core/money';
import type { PlayerDecisions } from './decisions';
import { fundingStandingOf } from './sales';
import type { GameState } from './state';

/**
 * Above its operating minimum, cents (`lendingSources`). While funding is not run by hand it goes no further than leaves the bank inside the
 * board's limits on liquidity once the month's funding has run (26 §1; 08 §7.2), and `held` names the one that held it, or `growth` where the month's hold did; `asked` is what the
 * borrowers of its desks have asked for and are paid as the next month opens, which is to leave it inside the floor too. `cover` is what stands
 * behind lines still undrawn: what its liquid assets are over the floor, and all its credit lines would lend it. `borrowRoom` is what the
 * month's hold on the bank's growth leaves (enforcement, prompt corrective action, its business plan): then it pays out of its own cash and no
 * further than that room, and what it would raise by selling securities counts against the room too, for the waterfall may borrow it first.
 */
export function moneyToLend(c: Catalog, s: GameState, chosen: PlayerDecisions, borrowRoom: number, asked = 0): { readonly capacity: number; readonly held: LiquidityLimit | 'growth' | null; readonly cover: number } {
  const { bank, rates } = s;
  const minimumCash = roundHalfAway(totalDeposits(c, bank.ledger.balances) * chosen.minimumCashShareOfDeposits), standing = fundingStandingOf(c, s);
  const holdings = holdingsOf(c, bank, rates, standing.facility === true), position = pledge(holdings, securedBorrowing(bank));
  const sources = lendingSources(c, bank, rates, minimumCash, standing, chosen.waterfall, position);
  let cover = Math.max(0, Math.floor(sources.cash + sources.borrowed));
  let capacity = cover, held: LiquidityLimit | 'growth' | null = null;
  if (chosen.limitsBind) {
    const mix = fundingMix(c, bank, rates, position), limits = chosen.liquidityLimits, over = Math.max(0, mix.liquidAssets - limits.liquidity * mix.totalAssets);
    const ahead = fundingAhead(c, bank, rates, operatingMinimum(c, bank, chosen.minimumCashShareOfDeposits), standing, chosen.waterfall, holdings);
    ({ capacity, held } = lendingWithinLimits(mix, limits, sources.cash, sources.borrowed, { ...ahead, liquid: ahead.liquid - asked }));
    cover = lendingWithinLimits(mix, { ...limits, liquidity: 0 }, Math.min(sources.cash, over), sources.borrowed).capacity;
  }
  if (Number.isFinite(borrowRoom)) {
    const own = cashBalance(c, bank) - minimumCash;
    const most = Math.max(0, Math.floor(own + Math.min(Math.max(0, sources.cash - own) + sources.borrowed, borrowRoom)));
    if (most < capacity) [capacity, held] = [most, 'growth'];
    cover = Math.min(cover, most);
  }
  return { capacity, held, cover };
}
