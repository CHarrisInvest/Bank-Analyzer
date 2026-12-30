/** The room for new loans at a bank whose desks have promised lines (08 §7.2; the review of Phase 9, 2.5): what may still be drawn is covered by what the bank could raise, and what is asked for already by what the board's limits leave. */
import { expect, it } from 'vitest';
import * as ndfi from '../bin/ndfi';
import * as warehouse from '../bin/warehouse';
import type { GameState } from '../src/index';

/** Plays month by month: what was turned away for the floor, and the least liquid assets were over it at a month's end, as shares of assets. */
function follow(desk: typeof ndfi | typeof warehouse, s: GameState, months: number) {
  let turned = 0, least = Infinity, unused = 0;
  for (let m = 0; m < months; m++) {
    desk.play(s);
    turned += s.alerts.filter((a) => a.kind === 'loansTurnedAway' && a.limit === 'liquidity').reduce((n, a) => n + (a.amount ?? 0), 0);
    const limit = desk.engine.funding(s).limits.find((l) => l.id === 'liquidity');
    if (!limit || limit.value === null) throw Error('No measure of liquidity');
    least = Math.min(least, limit.value - limit.limit);
    const h = s.entityBooks?.services?.desks[0]?.history.at(-1);
    unused = Math.max(unused, h?.ndfi?.unused ?? h?.warehouse?.unused ?? 0);
  }
  return { turned, least, unused };
}

it.each([['finance companies', ndfi], ['mortgage warehouses', warehouse]] as const)('turns nobody away for the floor while only lines to %s are undrawn, and stays well over it', (_, desk) => {
  const run = follow(desk, desk.opening(), 12);
  // Millions promised and not drawn, at a bank that ends every month with more than 19% of assets liquid against a floor of 15%.
  expect(run.unused).toBeGreaterThan(5e8);
  expect(run.turned).toBe(0);
  expect(run.least).toBeGreaterThan(0.04);
});

it.each([['finance companies', ndfi], ['mortgage warehouses', warehouse]] as const)('still holds such a bank to a floor it would pass: %s', (_, desk) => {
  const s = desk.opening();
  desk.play(s, 8);
  // The board then asks for as much as the bank has, in whole percents.
  const now = desk.engine.funding(s).limits.find((l) => l.id === 'liquidity')?.value ?? 0;
  desk.sign(s, { liquidityLimits: { liquidity: Math.floor(now * 100) / 100 } });
  const run = follow(desk, s, 12);
  expect(run.turned).toBeGreaterThan(0);
  expect(run.least).toBeGreaterThanOrEqual(0);
});
