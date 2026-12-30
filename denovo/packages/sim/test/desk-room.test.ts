/** The room for new loans at a bank whose desks have promised lines (08 §7.2; the review of Phase 9, 2.5): what may still be drawn is covered by what the bank could raise, and what is asked for already by what the board's limits leave. */
import { expect, it } from 'vitest';
import * as abl from '../bin/abl';
import * as ndfi from '../bin/ndfi';
import * as warehouse from '../bin/warehouse';
import type { GameState } from '../src/index';

/** Plays month by month: what was turned away for the floor, or for want of cover for the lines, and the least liquid assets were over it at a month's end, as shares of assets. */
function follow(desk: typeof ndfi | typeof warehouse, s: GameState, months: number) {
  let turned = 0, least = Infinity, unused = 0;
  for (let m = 0; m < months; m++) {
    desk.play(s);
    turned += s.alerts.filter((a) => a.kind === 'loansTurnedAway' && (a.limit === 'liquidity' || a.policy === 'undrawnLines')).reduce((n, a) => n + (a.amount ?? 0), 0);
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

it('keeps a bank whose desk lends on bills and stock inside its board’s floor, and its desk at work', () => {
  // As it opens, with the floor at 15% of assets and the cap on wholesale funding at 25%. Under the rule before the review of Phase 9 it was under the
  // floor at 32 of these 40 month ends, at 8.7% at the lowest, and over the cap at two; and it lent on.
  const s = abl.opening();
  let turned = 0;
  for (let m = 0; m < 40; m++) {
    abl.play(s);
    const limits = abl.engine.funding(s).limits;
    expect(limits.find((l) => l.id === 'liquidity')).toMatchObject({ limit: 0.15, breached: false });
    expect(limits.find((l) => l.id === 'wholesale')).toMatchObject({ limit: 0.25, breached: false });
    if (s.alerts.some((a) => a.kind === 'loansTurnedAway' && a.limit === 'liquidity')) turned += 1;
  }
  expect(turned).toBeGreaterThan(10);
  // The desk is not starved for it: it opens its first line a month sooner than it did, and has eight at the end, where it had nine.
  const lines = abl.row(s)?.abl?.book.lines ?? [];
  expect(lines[0]).toMatchObject({ id: 1, opened: 20 });
  expect(lines).toHaveLength(8);
});
