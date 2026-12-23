/** Banks that fail with a part in the loan market (07 §§9–11, 14 §5): in the
 * month of the trade and in the last month of the loan, taken over whole,
 * sold for their deposits alone, or paid off; and the player's own bank. */
import { bankConfig, type BankConfig } from '@denovo/config';
import { describe, expect, it, vi } from 'vitest';
import { credit, debit, post } from '../src/accounting/ledger';
import { consensusPath, industryFailures, money, scenarioPath, type GameState } from '../src/index';
import type * as resolution from '../src/industry/resolution';
import { positionBalances } from '../src/industry/matched-loans';
import { need } from './syndication-fixture';
import { agent, buyer, ELM, FIR, GROVE, open } from './loan-live-fixture';

/** What befalls a bank between the month's trades and its resolution. */
const fate = vi.hoisted(() => ({ strike: null as ((industry: never) => void) | null }));
vi.mock('../src/industry/resolution', async original => {
  const real = await original<typeof resolution>();
  return { ...real, createIndustryResolution: ((...args) => {
    const made = real.createIndustryResolution(...args);
    return { ...made, step(state, markets, env) {
      fate.strike?.(state as never);
      fate.strike = null;
      return made.step(state, markets, env);
    } };
  }) as typeof real.createIndustryResolution };
});

type Game = ReturnType<typeof open>;
type Resolution = BankConfig['resolution'];
const resolved = (r: Partial<Resolution>): BankConfig => ({ ...bankConfig, resolution: { ...bankConfig.resolution, ...r } });
const { bidders, bids } = bankConfig.resolution;
/** What becomes of a failed bank, by what the FDIC is offered for it. */
const WAYS = {
  payoff: resolved({ bidders: { ...bidders, most: 0 } }),
  wholeBank: resolved({ bidders: { ...bidders, proFormaLeverage: 0.06 } }),
  // Buyers want the deposits and nearly give the loans away.
  deposits: resolved({ bidders: { ...bidders, proFormaLeverage: 0.06 }, bids: { ...bids, margin: { calm: 0.9, crisis: 0.9, spread: 0 } } }),
};
type Way = keyof typeof WAYS;

/** The failed bank holds nothing, whoever has its parts holds the same cents, and all goes on to tie. */
function settled(x: Game, bank: number, way: Way, before: ReadonlyMap<string, number>, g: GameState = x.s) {
  const failed = need(need(g.industry).failures.find(f => f.bank === bank));
  if (way === 'deposits') expect(['allDeposits', 'insuredDeposits']).toContain(failed.kind);
  else expect(failed.kind).toBe(way);
  const heir = failed.kind === 'wholeBank' ? failed.buyer : 'outside', month = g.meta.monthIndex - 1;
  let moved = 0;
  for (const { loan } of x.rights(g)) {
    expect(loan.shares.some(p => p.owner === bank)).toBe(false);
    const parts = positionBalances(loan);
    loan.shares.forEach((p, i) => {
      if (p.original !== bank) return;
      expect(p.owner).toBe(heir);
      moved++;
      if (loan.month === month && before.has(loan.id)) expect(Number(parts[i])).toBeLessThanOrEqual(Number(before.get(loan.id)));
    });
  }
  expect(industryFailures(x.model, need(g.industry))).toEqual([]);
  return moved;
}

/** Twice over the months after, once through a save. */
function goesOn(x: Game, months = 4, g: GameState = x.s) {
  const copy = x.engine.load(x.engine.save(g));
  x.go(months, g);
  x.go(months, copy);
  expect(x.engine.hash(copy)).toBe(x.engine.hash(g));
}

describe.each(Object.keys(WAYS) as Way[])('a bank resolved by %s', way => {
  it.each([['bought', GROVE], ['sold', ELM]] as const)('in the month it %s', (did, bank) => {
    const x = open({ config: WAYS[way] });
    let trades = 0;
    for (let m = 0; m < 9 && !trades; m++) {
      const g = x.engine.load(x.engine.save(x.s));
      x.go();
      const at = x.s.meta.monthIndex - 1;
      const mine = x.rights().filter(({ loan }) => loan.listing.month === at && (did === 'sold' ? loan.listing.lot.owner === bank :
        loan.shares.some(p => p.owner === bank && p.owner !== loan.listing.lot.owner)));
      if (!mine.length) continue;
      // A bank in trouble trades nothing: this one is well as the month's trades are paid for, and gone before its end.
      fate.strike = industry => x.ruin(bank, { ...g, industry });
      const journals = x.journals.length;
      x.go(1, g);
      expect(need(g.industry).closed[bank]).toBe(at);
      expect(x.journals.length).toBe(journals + 1);
      const traded = x.rights(g).filter(r => r.loan.listing.month === at && r.loan.shares.some(p => p.original === bank) &&
        (did === 'sold') === (r.loan.listing.lot.owner === bank));
      trades += traded.length;
      // The other side of the trade has what it paid for all the same.
      for (const { loan } of traded) expect(loan.shares.some(p => typeof p.owner === 'number')).toBe(true);
      settled(x, bank, way, new Map(mine.map(r => [r.loan.id, r.loan.balance])), g);
      goesOn(x, 4, g);
    }
    expect(trades).toBeGreaterThan(0);
  });

  it('months after it took part in a credit the player leads, and as that is paid off', () => {
    const { actions } = bankConfig.material;
    const x = agent({ config: { ...WAYS[way], material: { ...bankConfig.material, actions: { ...actions, secure: { ...actions.secure, leaves: 1 } } } } }), { s, engine } = x, { after: { loan } } = x.selldown();
    x.submit({ loanActions: [] });
    const bank = Number(need(loan.shares.slice(1).find(p => Number(p.owner) > 3)).owner), id = loan.id, title = (g: GameState) => x.led(g).find(r => r.loan.id === id)?.loan;
    x.go(2);
    const later = x.engine.load(x.engine.save(s)), before = new Map([[id, need(title(later)).balance]]);
    x.ruin(bank, later);
    x.go(1, later);
    expect(settled(x, bank, way, before, later)).toBeGreaterThan(0);
    goesOn(x, 3, later);
    // The month the borrower, asked for more collateral, pays the rest and goes: the bank fails at its end.
    x.submit({ loanActions: [{ loan: Number(loan.primary?.loan), action: 'secure' }] });
    const last = engine.load(engine.save(s));
    x.go();
    expect(title(s)).toBeUndefined();
    x.ruin(bank, last);
    x.go(1, last);
    expect(title(last)).toBeUndefined();
    settled(x, bank, way, new Map(), last);
    goesOn(x, 3, last);
  });
});

describe('the player’s bank', () => {
  /** A loss of more than its capital. */
  function ruin({ s, c }: Game) {
    const loss = money.cents(Math.round(need(s.bank.capital).totalCapital * 1.2));
    post(c.chart, s.bank.ledger, { period: s.meta.monthIndex, phase: 'opex', source: 'test.loss', lines: [debit('8390', loss), credit(c.roles.cash, loss)] });
  }
  it.each([['holding loans it bought', () => buyer()], ['leading credits', () => agent()]] as const)('fails %s, with every title as it stood and the last month settled', (_, make) => {
    const x: Game = make(), { s, engine } = x, titles = x.rights().length;
    expect(titles).toBeGreaterThan(0);
    ruin(x);
    x.go();
    expect(s.status).toBe('failed');
    expect(industryFailures(x.model, need(s.industry))).toEqual([]);
    // The month was played to its end: each title has had it, and the save of the closed bank is whole.
    for (const { loan } of x.rights()) expect(loan.month).toBe(s.meta.monthIndex - 1);
    expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
    expect(() => x.go()).toThrow();
  });
});

describe('months that follow a given economy', () => {
  it('closes banks in a severe recession with titles among them, and every title ties', () => {
    const x = open({ config: WAYS.wholeBank }), { s, engine } = x;
    x.go(3);
    const path = scenarioPath(engine.catalog.macro, need(s.macro), { month: s.meta.monthIndex, monthOfYear: engine.calendar.monthOfYear(s.meta.monthIndex) }, 12, 'severelyAdverse');
    const before = x.rights().length, rng = structuredClone(s.meta.rng);
    expect(before).toBeGreaterThan(0);
    for (const bank of [GROVE, FIR]) x.ruin(bank);
    engine.playAlong(s, path, 1, { failures: true });
    const middle = engine.load(engine.save(s));
    for (const g of [s, middle]) for (let m = 1; m < 12; m++) engine.playAlong(g, { ...path, start: path.start + m }, 1, { failures: true });
    expect(engine.hash(middle)).toBe(engine.hash(s));
    for (const bank of [GROVE, FIR]) expect(need(s.industry).closed[bank]).not.toBe(-1);
    // Nothing is sold and nothing drawn in a replay: the same titles, run down.
    expect(s.meta.rng).toEqual(rng);
    expect(x.rights().length).toBeLessThanOrEqual(before);
    expect(x.rights().every(r => r.loan.listing.month < 3)).toBe(true);
    x.go(2);
  });

  it('is the same in a backtest whatever the loan market would allow', () => {
    const still: BankConfig = { ...bankConfig, loanMarket: { ...bankConfig.loanMarket, smallestCents: Number.MAX_SAFE_INTEGER } };
    const played = [bankConfig, still].map(config => {
      const x = open({ config });
      x.engine.playAlong(x.s, consensusPath(need(x.s.macro).outlook), 12);
      expect([x.rights().length, x.s.loanMandates, x.s.participantPairs, x.journals.length]).toEqual([0, undefined, undefined, 0]);
      return x.engine.hash(x.s);
    });
    expect(played[0]).toBe(played[1]);
  });
});
