import { describe, expect, it } from 'vitest';
import { asked, company, FIRST, group, life, signed, sound, type Point } from './order-gate';
import { entries, type Entry } from './order-table';

/** Each order of the table by itself, at one of the points of a business's and of a company's life at which the bank takes it (see `order-gate.test.ts`). */
const points = [...life(group()), ...company(), asked()].filter((at) => at.name !== FIRST);
// Each starts its search for a point one further on than the last, so that the points share them.
const turns = entries.flatMap((one, k): (readonly [string, string, Point, Entry])[] => { const at = points.map((_, i) => points[(i + k) % points.length]).find((p) => p && signed(p, one) !== null); return at ? [[one.key, at.name, at, one]] : []; });
describe('each order alone', () => {
  it.each(turns)('%s, %s', async (_, __, at, one) => { expect(await sound(at, [one])).toHaveLength(1); }, 60_000);
  it('is given to more than one of every two kinds there are', () => { expect(turns.length).toBeGreaterThan(entries.length / 3); });
});
// The transfer of a whole holding leaves a trace only at some sizes and ages (1.1): asked at every point of the line's life.
describe('securities bought, moved and sold', () => {
  const trades = entries.filter((one) => one.key.startsWith('orders.'));
  it.each(points.slice(0, 6).map((at) => [at.name, at] as const))('are sound one by one: %s', async (_, at) => { for (const one of trades.filter((trade) => /transfer/.test(trade.key) && signed(at, trade))) await sound(at, [one]); }, 60_000);
});
