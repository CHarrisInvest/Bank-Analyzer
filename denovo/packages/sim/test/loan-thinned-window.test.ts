/** The counties of a remote pool that a failed bank's receiver has thinned
 * (07 §9): what one is short of a title comes from the others in the month
 * after the closing, and in no other month. Invented banks. */
import { bankConfig, type BankConfig } from '@denovo/config';
import { describe, expect, it, vi } from 'vitest';
import type { GameState } from '../src/index';
import type * as resolution from '../src/industry/resolution';
import type { MarketState } from '../src/markets/state';
import { agent, ELM } from './loan-live-fixture';
import { need } from './syndication-fixture';

/** What is done to the counties between the month's lending and its resolution. */
const before = vi.hoisted(() => ({ resolution: null as ((markets: never) => void) | null }));
vi.mock('../src/industry/resolution', async original => {
  const real = await original<typeof resolution>();
  return { ...real, createIndustryResolution: ((...args) => {
    const made = real.createIndustryResolution(...args);
    return { ...made, step(state, markets, env) {
      before.resolution?.(markets as never);
      return made.step(state, markets, env);
    } };
  }) as typeof real.createIndustryResolution };
});

/** The receiver keeps every failed bank's loans. */
const { resolution: r } = bankConfig, payoff: BankConfig = { ...bankConfig, resolution: { ...r, bidders: { ...r.bidders, most: 0 } } };

/** A credit whose banks hold it away from any office, in one county of three. */
function credit() {
  const x = agent({ config: payoff }), model = need(x.engine.markets), M = model.loanMarkets.length, C = model.counties;
  x.submit({ loanActions: [] });
  const m = model.loanMarkets.findIndex(k => k.id === 'ci'), id = need(x.led()[0]).loan.id;
  const title = (g: GameState) => need(x.led(g).find(t => t.loan.id === id)).loan;
  const county = Number(x.s.bank.loans.material.loans.find(f => f.id === title(x.s).primary?.loan)?.county);
  const remote = (s: MarketState) => Array.from({ length: C }, (_, c) => Number(s.loanRemote[c * M + m]));
  /** Dollars of it in the county's part of the pool. */
  const placed = (g: GameState) => title(g).shares.slice(1).reduce((sum, p) => sum +
    (typeof p.owner === 'number' && (g.participantPairs ?? []).some(l => l.id === id && l.member === p.original && l.pair === -1) ? p.face / 100 : 0), 0);
  /** Leaves the county so many dollars of the pool, and the others the rest. */
  function leave(s: MarketState, dollars: number) {
    const rest = remote(s).reduce((a, b) => a + b, 0) - dollars;
    for (let c = 0; c < C; c++) s.loanRemote[c * M + m] = c === county ? dollars : rest / (C - 1);
  }
  expect(x.led()).toHaveLength(1);
  expect(placed(x.s)).toBeGreaterThan(1e6);
  return { ...x, title, placed, leave, here: (g: GameState) => Number(remote(need(g.markets))[county]) };
}

describe('a county a receiver has thinned', () => {
  it('has the rest from the others the month after, and needs nothing in the months that follow', () => {
    const x = credit(), { s } = x;
    // Every month ends with no more in the county than is titled there, so that any shortfall would show.
    before.resolution = markets => x.leave(markets, x.placed(s));
    try {
      x.go(2);
      expect(x.here(s)).toBeCloseTo(x.placed(s), 6);
      x.ruin(ELM);
      x.go();
      expect(need(s.industry).closed[ELM]).toBe(s.meta.monthIndex - 1);
      expect(x.here(s)).toBeLessThan(x.placed(s) * 0.9);
      const copy = x.engine.load(x.engine.save(s)), start = x.title(s).balance;
      for (let k = 0; k < 8; k++) {
        x.go();
        expect(x.here(s)).toBeCloseTo(x.placed(s), 6);
      }
      expect(x.title(s).balance).toBeLessThan(start);
      before.resolution = markets => x.leave(markets, x.placed(copy));
      x.go(8, copy);
      expect(x.engine.hash(copy)).toBe(x.engine.hash(s));
    } finally {
      before.resolution = null;
    }
  });

  it('is refused a shortfall no closing explains, once the month after it is over', () => {
    const x = credit(), { s } = x;
    x.ruin(ELM);
    x.go();
    expect(need(s.industry).closed[ELM]).toBe(s.meta.monthIndex - 1);
    const short = (g: GameState) => { x.leave(need(g.markets), x.placed(g) / 2); return g; };
    x.go(1, short(x.engine.load(x.engine.save(s))));
    x.go();
    expect(() => x.engine.advanceMonth(short(x.engine.load(x.engine.save(s))))).toThrow('Invalid participant geography');
    x.go(3);
  });
});
