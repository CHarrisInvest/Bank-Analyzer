/** The other banks' trades with each other through whole game months: made,
 * paid for, serviced to discharge, and carried through their holders'
 * failures. Invented banks. Every invariant is asserted at every month end. */
import { bankConfig, type BankConfig, type BusinessTerms } from '@denovo/config';
import { describe, expect, it, vi } from 'vitest';
import { markets, setup } from '../bin/treasury';
import { consensusPath, createEngine, industryFailures, type DecisionPatch, type GameState } from '../src/index';
import type { advanceLoanMonth, LoanAttempt } from '../src/game/loan-attempt';
import type { LoanJournal } from '../src/game/month/loans';
import { positionBalances } from '../src/industry/matched-loans';
import { fixtureAssets } from './macro-fixture';
import { last, mandate, need } from './syndication-fixture';
import { lockTermPipeline, participantIndustry } from './syndication-funding';

/** The month played over from its start on a refusal, as it is where the
 * player leads: what clearing again at the month's end must come to. */
const replay = vi.hoisted(() => ({ on: false, attempts: 0 }));
vi.mock('../src/game/loan-attempt', async (load) => {
  const real = await load<{ advanceLoanMonth: typeof advanceLoanMonth }>();
  return { ...real, advanceLoanMonth: ((state, runner, market) => real.advanceLoanMonth(state, runner, market && { ...market, ...(replay.on && { alone: false }), build(attempt) {
    replay.attempts++;
    if (!replay.on) return market.build(attempt);
    let bids: ReturnType<LoanAttempt['clear']>;
    return market.build({ ...attempt,
      clear: ctx => bids = attempt.clear(ctx),
      trade(ctx, order) {
        const deliveries = attempt.deliver(ctx, new Map());
        return { bids, deliveries, result: attempt.fund(ctx, order(deliveries)) };
      } });
  } })) as typeof advanceLoanMonth };
});

const ELM = 4, FIR = 5, GROVE = 6;
const still: BankConfig = { ...bankConfig, loanMarket: { ...bankConfig.loanMarket, smallestCents: Number.MAX_SAFE_INTEGER } };

/** Elm and Fir filed with fewer business loans than they hold now, and Grove
 * with more, so each wants its book back where it was. The books, and so
 * every tie with the counties, are as the game made them. */
function open(o: { county?: boolean; config?: BankConfig; seed?: string } = {}) {
  const journals: LoanJournal[] = [];
  const engine = createEngine(o.config ?? bankConfig, { checkInvariants: true, observeLoanJournal: rows => journals.push(rows),
    assets: { ...fixtureAssets(), industry: participantIndustry(), ...(o.county !== false && { markets }) } });
  const model = need(engine.industry), L = model.sheet.count, B = model.books.length;
  const s = engine.newGame({ ...setup, seed: o.seed ?? 'TRADES-1' });
  for (const [bank, more] of [[ELM, -400e6], [FIR, -300e6], [GROVE, 300e6]] as const) {
    const ci = model.column('loanCi'), homes = model.column('loanMortgage');
    ci[bank] = Number(ci[bank]) + more;
    homes[bank] = Number(homes[bank]) - more;
  }
  const rights = (g = s) => g.industry?.matched?.rights ?? [];
  const line = (g: GameState, bank: number, book: number) => Number(need(g.industry).sheet[bank * L + need(model.books[book]).line]);
  const held = (g: GameState, bank: number) => rights(g).reduce((n, { loan }) => {
    const parts = positionBalances(loan);
    return n + loan.shares.reduce((x, p, i) => x + (p.owner === bank ? Number(parts[i]) : 0), 0);
  }, 0);
  const go = (n = 1) => { for (let i = 0; i < n; i++) engine.advanceMonth(s); };
  /** Its capital gone, and owed to someone: closed at this month's end. */
  function ruin(bank: number) {
    const { sheet } = need(s.industry), at = bank * L, owed = at + model.sheet.columns.indexOf('otherLiabilities');
    const equity = model.sheet.equity.reduce((n, x) => n + Number(sheet[at + x]), 0) + 50e6;
    sheet[at + model.sheet.retainedEarnings] = Number(sheet[at + model.sheet.retainedEarnings]) - equity;
    sheet[owed] = Number(sheet[owed]) + equity;
    // The others are fit to bid.
    need(s.industry).camels.fill(2);
  }
  return { engine, model, s, B, journals, rights, line, held, go, ruin };
}

describe('trades between the other banks in the game', () => {
  it.each([true, false])('makes and pays for them on both sides in the month of the trade, county markets %s', county => {
    const x = open({ county }), twin = open({ county, config: still });
    x.go();
    twin.go();
    const s = x.s, banks = need(s.industry);
    expect(twin.rights()).toEqual([]);
    expect(x.rights().length).toBeGreaterThan(3);
    expect(industryFailures(x.model, banks)).toEqual([]);
    const moved = new Map<string, number>();
    const move = (bank: number, book: number, cents: number) => moved.set(bank + ':' + book, (moved.get(bank + ':' + book) ?? 0) + cents);
    let bought = 0;
    for (const { book, loan } of x.rights()) {
      const seller = Number(loan.listing.lot.owner), part = loan.listing.right === 'part';
      const parts = positionBalances(loan);
      expect(loan.month).toBe(0);
      expect(parts.reduce((a, b) => a + b, 0)).toBe(loan.balance);
      loan.shares.forEach((p, i) => {
        if (part && !i) {
          expect(p).toMatchObject({ owner: seller, basis: 0 });
          return;
        }
        const face = Number(parts[i]);
        expect(p.owner).not.toBe(seller);
        move(seller, book, -face);
        if (typeof p.owner === 'number') {
          move(p.owner, book, face + p.basis);
          bought += face + p.basis;
        }
      });
    }
    expect(bought).toBeGreaterThan(0);
    // The same month with no market but for what changed hands.
    for (const [at, cents] of moved) {
      const [bank = NaN, book = NaN] = at.split(':').map(Number);
      const sold = need(x.journals[0]).find(r => r.bank === bank && r.book === book);
      expect(sold).toBeDefined();
      if (cents > 0) expect(x.line(s, bank, book) - x.line(twin.s, bank, book)).toBeCloseTo(cents / 100, 1);
      else expect(x.line(twin.s, bank, book) - x.line(s, bank, book)).toBeGreaterThanOrEqual(-cents / 100 - 0.05);
    }
    // Every cent a bank paid was received by another, and what is left over came from outside.
    const rows = need(x.journals[0]);
    expect(rows.reduce((n, r) => n + r.spent, 0)).toBe(bought);
    expect(rows.reduce((n, r) => n + r.cash, 0)).toBeGreaterThanOrEqual(0);
    for (const r of rows) {
      const p = need(need(banks.matched).positions[r.bank * x.B + r.book] ?? { face: 0, basis: 0, ordinary: x.line(s, r.bank, r.book) });
      expect(banks.sheet[r.line]).toBe(p.ordinary + (p.face + p.basis) / 100);
    }
    // The player had no part in it.
    expect(s.bank).toEqual(twin.s.bank);
  });

  it('services every title each month until it is discharged, and keeps trading', () => {
    const x = open(), seen = new Map<string, number>(), gone = new Set<string>(), traded = new Set<number>();
    for (let m = 0; m < 48; m++) {
      x.go();
      const now = new Set(x.rights().map(r => r.loan.id));
      for (const { loan } of x.rights()) {
        if (!seen.has(loan.id)) traded.add(m);
        expect(loan.balance).toBeGreaterThan(0);
        expect(gone.has(loan.id)).toBe(false);
        const before = seen.get(loan.id);
        if (before !== undefined) expect(loan.balance).toBeLessThan(before);
        seen.set(loan.id, loan.balance);
      }
      for (const id of seen.keys()) if (!now.has(id)) gone.add(id);
      expect(x.journals).toHaveLength(m + 1);
    }
    expect(seen.size).toBeGreaterThan(20);
    expect(gone.size).toBeGreaterThan(0);
    expect(traded.size).toBeGreaterThan(8);
    // Orders are worked in every month they are in force, not in the first alone.
    expect([...traded].some(m => m % 3)).toBe(true);
  });

  it('comes to the same on the same seed, and through a save in the middle', () => {
    const a = open(), b = open(), other = open({ seed: 'TRADES-2' });
    a.go(7);
    const copy = a.engine.load(a.engine.save(a.s));
    expect(a.engine.hash(copy)).toBe(a.engine.hash(a.s));
    a.go(7);
    for (let i = 0; i < 7; i++) a.engine.advanceMonth(copy);
    b.go(14);
    other.go(14);
    expect(a.rights().length).toBeGreaterThan(8);
    expect(a.engine.hash(copy)).toBe(a.engine.hash(a.s));
    expect(b.engine.hash(b.s)).toBe(a.engine.hash(a.s));
    expect(other.engine.hash(other.s)).not.toBe(a.engine.hash(a.s));
  });
});

describe('a trade that cannot be made', () => {
  // With nothing held back, a slice sold to its last cent is short by the month's own payments.
  const tight: BankConfig = { ...bankConfig, loanMarket: { ...bankConfig.loanMarket, reserve: 1e-12 } };
  // A buyer that would have to borrow to pay: commit everything it has.
  const eager: BankConfig = { ...bankConfig, loanMarket: { ...bankConfig.loanMarket, cashShare: 1, adjustment: 1 } };

  it.each([['stock', tight], ['cash', eager]] as const)('is cleared again as if the month were played over, short of %s', (_, config) => {
    const play = (on: boolean) => {
      replay.on = on;
      replay.attempts = 0;
      try {
        const x = open({ config });
        x.go(4);
        return { x, attempts: replay.attempts, hash: x.engine.hash(x.s) };
      } finally {
        replay.on = false;
      }
    };
    const again = play(true), here = play(false);
    expect(again.attempts).toBeGreaterThan(here.attempts);
    expect(here.x.rights().length).toBeGreaterThan(0);
    expect(here.x.rights()).toEqual(again.x.rights());
    expect(here.hash).toBe(again.hash);
  });

  it('refuses a title that does not tie', () => {
    const x = open();
    x.go(3);
    const prior = need(need(x.s.industry).matched);
    const first = need(prior.rights[0]);
    need(x.s.industry).matched = { ...prior, rights: [{ ...first, loan: { ...first.loan, balance: first.loan.balance + 1 } }, ...prior.rights.slice(1)] };
    expect(() => x.go()).toThrow();
    expect(x.s.meta.monthIndex).toBe(3);
  });
});

const payoff: BankConfig = { ...bankConfig, resolution: { ...bankConfig.resolution, bidders: { ...bankConfig.resolution.bidders, most: 0 } } };
// Birch, the one bank large enough to bid, has 7% of capital once it has taken one of the others.
const bid: BankConfig = { ...bankConfig, resolution: { ...bankConfig.resolution, bidders: { ...bankConfig.resolution.bidders, proFormaLeverage: 0.06 } } };

describe('titles whose holder fails', () => {
  const cases = [['a buyer', GROVE], ['a seller that kept its share', ELM]] as const;

  it.each(cases)('moves them to the bank that assumes %s', (_, bank) => {
    const x = open({ config: bid });
    x.go(2);
    expect(x.held(x.s, bank)).toBeGreaterThan(0);
    x.ruin(bank);
    const twin = x.engine.load(x.engine.save(x.s));
    x.go();
    const failed = need(need(x.s.industry).failures.find(f => f.bank === bank));
    expect(failed.kind).toBe('wholeBank');
    expect(failed.buyer).toBeGreaterThanOrEqual(0);
    expect(x.held(x.s, bank)).toBe(0);
    expect(x.held(x.s, failed.buyer)).toBeGreaterThan(0);
    const book = new Map(x.rights().map(r => [r.loan.id, r.loan.balance]));
    expect(book.size).toBeGreaterThan(0);
    x.go(12);
    for (const { loan } of x.rights()) if (book.has(loan.id)) expect(loan.balance).toBeLessThan(Number(book.get(loan.id)));
    expect(industryFailures(x.model, need(x.s.industry))).toEqual([]);
    for (let i = 0; i < 13; i++) x.engine.advanceMonth(twin);
    expect(x.engine.hash(twin)).toBe(x.engine.hash(x.s));
  });

  it.each(cases)('leaves them with the receiver of %s that is paid off', (_, bank) => {
    const x = open({ config: payoff });
    x.go(2);
    const before = x.held(x.s, bank), ids = x.rights().filter(r => r.loan.shares.some(p => p.owner === bank)).map(r => r.loan.id);
    expect(before).toBeGreaterThan(0);
    x.ruin(bank);
    x.go();
    expect(need(need(x.s.industry).failures.find(f => f.bank === bank)).buyer).toBe(-1);
    expect(x.held(x.s, bank)).toBe(0);
    for (const { loan } of x.rights()) {
      expect(loan.shares.some(p => p.owner === bank)).toBe(false);
      expect(loan.shares.some(p => p.owner !== 'outside')).toBe(true);
      if (ids.includes(loan.id)) expect(loan.shares.some(p => p.owner === 'outside')).toBe(true);
    }
    x.go(12);
    expect(industryFailures(x.model, need(x.s.industry))).toEqual([]);
    const copy = x.engine.load(x.engine.save(x.s));
    expect(x.engine.hash(copy)).toBe(x.engine.hash(x.s));
  });
});

describe('months that are not the game', () => {
  it('follows a given economy with no new trade and services what there is', () => {
    const x = open();
    x.go(3);
    const before = new Map(x.rights().map(r => [r.loan.id, r.loan.balance])), rng = structuredClone(x.s.meta.rng);
    x.engine.playAlong(x.s, consensusPath(need(x.s.macro).outlook), 4);
    expect(x.s.meta.rng).toEqual(rng);
    expect(x.s.loanMandates).toMatchObject({ plans: [], made: 0 });
    expect(x.rights().length).toBeGreaterThan(0);
    for (const { loan } of x.rights()) expect(loan.balance).toBeLessThan(Number(before.get(loan.id)));
    expect(x.journals).toHaveLength(3);
    x.go(3);
  });

  it('forecasts with no other banks, no trades and no mark on the game', () => {
    const x = open({ county: false }), twin = open({ county: false, config: still });
    x.go();
    twin.go();
    const hash = x.engine.hash(x.s), n = x.journals.length;
    const copy = x.engine.forecastState(x.s);
    expect(copy.industry).toBeNull();
    expect(copy.loanMandates).toBeUndefined();
    expect(x.engine.project(x.s, 12)).toEqual(twin.engine.project(twin.s, 12));
    expect(x.engine.hash(x.s)).toBe(hash);
    expect(x.journals).toHaveLength(n);
  });
});

describe('beside a credit the player leads', () => {
  it.each([['assumed', bid], ['paid off', payoff]] as const)('settles both in one batch and services both, a participant %s', (_, config) => {
    const terms: BusinessTerms = { line: 'syndications', syndication: mandate,
      route: { mode: 'partner', counterparty: 'agentPartner', bankShare: 0.6, setupCents: 500_000 } };
    const x = open({ seed: 'TERM-16134', config }), { engine, s, model } = x, c = engine.catalog;
    const ci = model.column('loanCi'), homes = model.column('loanMortgage');
    // Fir and Grove keep their usual appetite for business loans.
    for (const [bank, back] of [[FIR, 300e6], [GROVE, -300e6]] as const) {
      ci[bank] = Number(ci[bank]) + back;
      homes[bank] = Number(homes[bank]) - back;
    }
    const submit = (patch: DecisionPatch) => expect(engine.submitDecisions(s, patch).ok).toBe(true);
    submit({ modes: { securities: 'manual' } });
    x.go();
    submit({ business: { month: 1, id: 1, action: 'launch', terms } });
    while (need(s.businesses.cases[0]).status !== 'effective') {
      expect(s.meta.monthIndex).toBeLessThan(30);
      if (need(s.businesses.cases[0]).status === 'expired') submit({ business: { month: s.meta.monthIndex, id: 1, action: 'renew' } });
      x.go();
    }
    submit({ entityOrders: [{ id: 1, action: 'commit', month: s.meta.monthIndex, amount: 500_000 }] });
    x.go();
    submit({ modes: { staffing: 'manual' } });
    let both = 0;
    for (let k = 0; k < 6; k++) {
      const legal = Number(BigInt(need(s.bank.capital).totalCapital) * 15n / 100n);
      const product = c.loans.findIndex(l => l.id === 'ci_term'), month = s.meta.monthIndex;
      lockTermPipeline(c, s, product);
      s.bank.loans.material.forming[product] = 3 * legal;
      s.bank.loans.material.pending[product] = 3 * legal;
      x.go();
      const made = x.rights().filter(r => r.loan.month === month);
      if (made.some(r => r.loan.primary) && made.some(r => !r.loan.primary)) both++;
    }
    expect(both).toBeGreaterThan(0);
    expect(last(s).stock).toBeGreaterThan(0);
    const id = need(x.rights().find(r => r.loan.primary)).loan.id;
    const buyer = need(x.rights().find(r => r.loan.id === id)).loan.shares.slice(1).map(p => p.owner).find(p => typeof p === 'number' && p >= ELM);
    x.go(3);
    expect(x.rights().some(r => r.loan.id === id)).toBe(true);
    // A participant fails: its part is the assuming bank's, and the player goes on collecting for it.
    x.ruin(Number(buyer));
    x.go();
    expect(need(s.industry).closed[Number(buyer)]).not.toBe(-1);
    const after = need(x.rights().find(r => r.loan.id === id));
    expect(after.loan.shares.some(p => p.owner === buyer)).toBe(false);
    if (config === payoff) expect(after.loan.shares.some(p => p.owner === 'outside')).toBe(true);
    // What the desk keeps of the credit says the same, and why, in the save too.
    expect(last(s).assumed).toEqual([{ from: buyer, to: config === payoff ? 'outside' : need(need(s.industry).failures.at(-1)).buyer }]);
    const copy = engine.load(engine.save(s));
    expect(engine.hash(copy)).toBe(engine.hash(s));
    x.go(6);
    for (let i = 0; i < 6; i++) engine.advanceMonth(copy);
    expect(engine.hash(copy)).toBe(engine.hash(s));
    expect(last(s).principal).toBeGreaterThan(0);
    expect(engine.project(s, 3)).toHaveLength(3);
  });
});
