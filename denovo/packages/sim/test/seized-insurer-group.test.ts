/** The group carries the whole deficit of an insurer its state has taken over until the hand-over, though its parent owes none of it (STATUS, item 42; the
 * owner, 24 December 2026: kept). Two groups alike but for the size of one storm are set beside each other month by month. */
import { beforeEach, expect, it, vi } from 'vitest';
import { child, desk, last, partner, terms } from '../bin/insurer';
import { marketBench, need } from '../bin/insurer-market';
import type { Pair } from '../src/businesses/insurer-book';
import { classTotal } from '../src/bank/measures';
import type { GameState } from '../src/index';

// Storms written by hand, as in `insurer-support`.
let storms: Record<number, Pair[]> = {};
vi.mock('../src/businesses/insurer-catastrophe', () => ({ stormsOf: (_p: unknown, _s: unknown, _d: unknown, month: number, draws: unknown) => (draws ? storms[month] ?? [] : []) }));
beforeEach(() => { storms = {}; });

const M = 100_000_000, b = marketBench(), { engine, c } = b;
const play = (s: GameState) => { s.compliance.strength.fill(0.95); s.supervision.ratings.fill(1); s.supervision.nextExam = 400; s.supervision.reportDue = -1; s.cra.ratings[0] = 1; b.play(s); return s; };
const worth = (s: GameState) => classTotal(c, child(s).ledger.balances, 'equity');
const group = (s: GameState) => need(s.organization.parent?.review).capital;
/** The group's common equity before it leaves out, for as long as it has the insurer, the capital the state asks of it (9.29): that ends with the company, whatever it lacked. */
const own = (s: GameState) => group(s).cet1 + (group(s).insurance?.tier1 ?? 0);

it('all of it counts against the group’s common equity in the months between, none against the bank, and it is gone with the company', () => {
  const start = b.writer({ ...terms, route: partner }, 200 * M / 100, { premium: 8 * M }, { mode: 'manual' });
  for (let m = 0; m < 4; m++) play(start);
  const from = start.meta.monthIndex, saved = engine.save(start);
  const after = (loss: number) => { const s = engine.load(saved); storms = { [from]: [[loss, loss]] }; return play(s); };
  const some = after(12 * M), more = after(13 * M);
  const seen = { between: 0, handedOver: 0 };
  for (let m = 0; m < 60; m++) {
    const open = [some, more].filter((s) => desk(s).completed === undefined);
    if (!open.length) break;
    for (const s of open) expect(worth(s)).toBeLessThan(0);
    // To the cent: what one company lacks more than the other is what its group's common equity is lower by, whoever owes it; and once one is handed
    // over, the whole of the other's.
    expect(own(some) - own(more)).toBe(worth(some) - worth(more));
    if (open.length === 2) { expect(worth(more)).toBeLessThan(worth(some)); expect([desk(some).seized, desk(more).seized]).toEqual([from, from]); seen.between++; } else seen.handedOver++;
    // The bank's own capital knows nothing of it.
    expect(need(more.bank.capital).cet1).toBe(need(some.bank.capital).cet1);
    expect(need(more.bank.capital).riskWeightedAssets).toBe(need(some.bank.capital).riskWeightedAssets);
    play(some); play(more);
  }
  expect(seen.between).toBeGreaterThan(1);
  expect(seen.handedOver).toBeGreaterThan(0);
  for (const s of [some, more]) { expect(desk(s).completed).toBeDefined(); expect(last(s).estate).toBeDefined(); expect(worth(s)).toBe(0); engine.load(engine.save(s)); }
  expect(group(more).cet1).toBe(group(some).cet1);
});
