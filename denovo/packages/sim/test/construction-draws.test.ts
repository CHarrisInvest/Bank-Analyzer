/** Home construction loans kept one by one are recorded at what is lent, and draw a twelfth of their own commitment each month they pay, to its last
 * cent (07 §5, §10; the owner, 25 December 2026). Each loan's course is reckoned here beside the books. */
import { bankConfig, type BankConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { setup } from '../bin/servicing';
import {
  accrueLoanInterest, actOnMaterialLoans, assessLoans, beginLoanMonth, buildCatalog, capitalize, cellOf, chargeOffLoans, checkBank, closePeriod, createClosings, createEngine, createLossRates, createPlayerBank, defaultWorkoutSettings, drawOnCommitments, formLoans,
  LATE, LATE_SLOTS, lendingLimits, loanParams, marketRatesFromMacro, materialThreshold, money, originateLoans, provideForLoans, Rng, runOffLoans, undrawnByProduct, type GameState, type MaterialLoan,
} from '../src/index';
import { PAYING } from '../src/bank/material';
import { commitmentsProblem } from '../src/bank/commitments';
import { openingLoanExposure } from '../src/game/loan-mandates';
import { need } from './syndication-fixture';

const $ = money.fromDollars, TIER = 2, HOMES = 'construction_1to4';
const c = buildCatalog(bankConfig), P = c.loans.length, p = c.loans.findIndex((x) => x.id === HOMES), T = c.tiers;
const params = loanParams(c, marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0395, treasury5y: 0.0405, treasury10y: 0.0434, treasury30y: 0.0486 } as never));
const still = { ...params, smm: new Float64Array(P) }, early = { ...params, smm: new Float64Array(P).fill(0.02) };
const settings = { program: 0, houseLimitShare: 1, participate: true };
const CAPITAL = $(88_500_000);
const odds60 = [c.credit.roll60.slice(), c.credit.cure60.slice()] as const;

/** A bank that closes the loans of `closes` month by month, each kept by itself where it is large enough, and nothing else. */
function builder(prepays = false) {
  const bank = createPlayerBank(c, 'Test Bank'), { loans, ledger } = bank, { grid, material } = loans;
  capitalize(c, bank, { commonStock: $(9_000_000), surplus: $(81_000_000), preOpeningCosts: $(1_500_000) });
  const rng = new Rng([5, 6, 7, 8] as never);
  let month = 0;
  interface Month { closes?: readonly number[]; pool?: number; rates?: (rates: ReturnType<typeof createLossRates>) => void; act?: Parameters<typeof actOnMaterialLoans>[5]; draw?: Rng }
  function play({ closes = [], pool = 0, rates: change, act, draw = new Rng([1, 2, 3, 4 + month] as never) }: Month = {}) {
    beginLoanMonth(c, loans, ledger, month, month % 3 === 0, params);
    if (act) actOnMaterialLoans(c, loans, ledger, month, settings, act, null);
    const closing = createClosings(c), row = p * T + TIER;
    for (const asked of closes) {
      const one = createClosings(c);
      one.volume[row] = asked;
      material.forming[p] = asked;
      material.pending[p] = 0;
      formLoans(c, material, one, CAPITAL, settings, undefined, { counties: [], weights: [] }, 0, month, rng);
      closing.volume[row] = need(closing.volume[row]) + need(one.volume[row]);
    }
    closing.volume[row] = need(closing.volume[row]) + pool;
    originateLoans(c, loans, ledger, month, closing.volume, new Float64Array(P * T).fill(0.07), new Float64Array(P * T), closing);
    runOffLoans(c, loans, ledger, month, prepays ? early : still);
    drawOnCommitments(c, loans, ledger, month, 0);
    const met = createLossRates(grid);
    assessLoans(c, loans, null, met);
    met.hazard.fill(0);
    change?.(met);
    chargeOffLoans(c, loans, ledger, month, met, draw, { settings: defaultWorkoutSettings(c), pace: { completes: new Float64Array(P), completesIn: () => 0 } });
    provideForLoans(c, loans, ledger, month, met);
    accrueLoanInterest(c, loans, ledger, month);
    closePeriod(c.chart, ledger);
    expect(checkBank(c, bank)).toEqual([]);
    month++;
    expect(commitmentsProblem(c.credit, grid, material, month, LATE.liquidation)).toBeNull();
  }
  const held = () => { let n = 0; for (let i = p * T * grid.buckets; i < (p + 1) * T * grid.buckets; i++) n += need(grid.balance[i]); return n; };
  const undrawn = () => need(undrawnByProduct(grid, 0, new Float64Array(P))[p]);
  return { bank, loans, grid, material, play, held, undrawn };
}
/** Odds under which no loan misses a payment by itself. */
const calmly = <X>(run: () => X): X => {
  const { late } = c.credit, was = need(late[p]);
  (late as Float64Array)[p] = 0;
  try { return run(); } finally { (late as Float64Array)[p] = was; }
};
const sum = (loans: readonly MaterialLoan[], of: (loan: MaterialLoan) => number) => loans.reduce((n, loan) => n + of(loan), 0);

describe('home construction loans kept one by one', () => {
  it('made in three months of one quarter draw each a twelfth of its own commitment, and are the cohort to the cent', () => calmly(() => {
    const x = builder(), sizes = [$(600_000) + 1, $(900_000) + 7, $(1_200_000) + 11];
    for (const size of sizes) x.play({ closes: [size] });
    expect(x.material.loans.map((l) => [l.lent, l.committed])).toEqual(sizes.map((n) => [n, n]));
    for (let month = 2; month <= 11; month++) {
      if (month > 2) x.play();
      x.material.loans.forEach((loan, i) => {
        const parts = month - i + 1, size = need(sizes[i]);
        // The first loan is fully drawn in the twelfth month. The other two come due with it, as a quarter's loans do, a part or two short of the whole.
        if (parts === 12) expect([loan.balance, loan.committed]).toEqual([size, undefined]);
        else expect(Math.abs(loan.balance - (size * parts) / 12)).toBeLessThanOrEqual(parts);
      });
      expect(x.held()).toBe(sum(x.material.loans, (l) => l.balance));
      expect(Math.abs(x.undrawn() - sum(x.material.loans, (l) => (l.committed ?? l.balance) - l.balance))).toBeLessThan(1);
    }
    x.play();
    expect([x.material.loans.length, x.held()]).toEqual([0, 0]);
  }));

  it('beside loans too small for a record: the pool draws on what is left of the commitment, and both reach the whole', () => calmly(() => {
    const x = builder(), pool = $(2_000_000) + 5, size = $(1_000_000) + 3;
    x.play({ closes: [size], pool });
    for (let month = 1; month <= 11; month++) {
      x.play();
      const own = need(x.material.loans[0]).balance;
      expect(Math.abs(x.held() - own - (pool * (month + 1)) / 12)).toBeLessThanOrEqual(month + 1);
    }
    expect(need(x.material.loans[0]).balance).toBe(size);
    expect(Math.abs(x.held() - size - pool)).toBeLessThanOrEqual(12);
    expect(x.undrawn()).toBe(0);
  }));

  it('that repay early owe less of a commitment less by the same share', () => calmly(() => {
    const x = builder(true);
    x.play({ closes: [$(900_000)], pool: $(700_000) });
    x.play({ closes: [$(600_000)] });
    for (let month = 2; month <= 11; month++) {
      x.play();
      for (const loan of x.material.loans) if (loan.committed !== undefined) expect(loan.balance / loan.committed).toBeCloseTo((month - loan.made + 1) / 12, 5);
    }
    const [first, second] = x.material.loans;
    expect(need(first).balance).toBeLessThan($(900_000));
    expect([need(first).committed, need(second).committed === undefined]).toEqual([undefined, false]);
  }));

  it('draw nothing while behind, and go on with their own next part once they pay', () => {
    const x = builder(), { late, lateCure } = c.credit, was = [need(late[p]), need(lateCure[p])];
    const set = (a: number, b: number) => { (late as Float64Array)[p] = a; (lateCure as Float64Array)[p] = b; };
    try {
      set(0, 0);
      x.play({ closes: [$(1_200_000)] });
      x.play();
      set(1, 0);
      x.play();
      const loan = need(x.material.loans[0]);
      expect([loan.stage, loan.balance]).toEqual([LATE.missed, $(300_000)]);
      set(0, 0);
      x.play(); x.play();
      expect(loan.balance).toBe($(300_000));
      expect(loan.arrears?.interest).toBeCloseTo(($(300_000) * need(x.grid.coupon[cellOf(x.grid, x.material, loan)]) * 2.5) / 12, 2);
      set(0, 1);
      x.play();
      expect([loan.stage, loan.balance]).toEqual([PAYING, $(300_000)]);
      x.play();
      expect([loan.balance, loan.committed]).toEqual([$(400_000), $(1_200_000)]);
    } finally { set(was[0] ?? 0, was[1] ?? 0); }
  });

  it('that default half built lose on what is lent, and nothing more is lent on them', () => calmly(() => {
    const x = builder(), { roll60, roll90, cure60, cure90 } = c.credit, lists = [roll60, roll90, cure60, cure90] as Float64Array[], was = lists.map((l) => need(l[p]));
    try {
      x.play({ closes: [$(1_200_000), $(600_000)] });
      for (let month = 1; month < 6; month++) x.play();
      const [loan, other] = [need(x.material.loans[0]), need(x.material.loans[1])];
      expect(loan.balance).toBe($(600_000));
      loan.health = 99; other.health = -999;
      lists.forEach((l, i) => (l[p] = i < 2 ? 1 : 0));
      x.play({ rates: (rates) => { rates.hazard[cellOf(x.grid, x.material, loan)] = 1e-6; } });
      loan.health = -999;
      expect([loan.stage, loan.balance]).toEqual([LATE.troubled, $(700_000)]);
      x.play(); x.play();
      let loss = 0;
      x.play({ rates: (rates) => { loss = need(rates.loss[cellOf(x.grid, x.material, loan)]); } });
      // Written down on what was lent, not on the whole house; no more is owed it, and the other loan goes on by itself.
      expect(x.loans.chargedOff[p]).toBe(Math.round($(700_000) * loss));
      expect([loan.stage, loan.committed]).toEqual([LATE.liquidation, undefined]);
      expect(Math.abs(x.undrawn() - (need(other.committed) - other.balance))).toBeLessThan(1);
      const left = loan.balance;
      x.play();
      expect([loan.balance, other.balance]).toEqual([left, $(550_000)]);
    } finally { lists.forEach((l, i) => (l[p] = was[i] ?? 0)); }
  }));

  it('of a cohort that comes due leave the one that is behind its own commitment', () => {
    const { late, lateCure } = c.credit, was = [need(late[p]), need(lateCure[p])], x = builder();
    try {
      (late as Float64Array)[p] = 0; (lateCure as Float64Array)[p] = 0;
      x.play({ closes: [$(1_200_000)], pool: $(120_000) });
      x.play({ closes: [$(600_000)] });
      for (let month = 2; month < 9; month++) x.play();
      // The second loan alone falls behind, and draws no more; the rest of its cohort draws on and comes due.
      const behind = need(x.material.loans[1]), owed = behind.balance, slot = cellOf(x.grid, x.material, behind) * LATE_SLOTS + LATE.troubled;
      behind.stage = LATE.troubled;
      need(x.grid.late)[slot] = owed;
      (c.credit.roll60 as Float64Array)[p] = 0; (c.credit.cure60 as Float64Array)[p] = 0;
      behind.arrears = { months: 0, interest: 0 };
      // Of the pool, a part misses a payment and is still behind when the rest comes due.
      const waits = $(30_000), left = () => need(behind.committed) - owed;
      need(x.grid.late)[slot - LATE.troubled + LATE.missed] = waits;
      for (let month = 9; month < 12; month++) x.play();
      const pool = x.held() - x.material.loans.reduce((n, loan) => n + loan.balance, 0), others = x.material.loans.reduce((n, loan) => n + (loan.committed ?? loan.balance) - loan.balance, 0);
      const share = (x.undrawn() - others) / pool;
      expect(share).toBeGreaterThan(0.01);
      x.play();
      expect(x.material.loans).toEqual([behind]);
      expect([x.held(), behind.balance]).toEqual([owed + waits, owed]);
      expect(Math.abs(x.undrawn() - left() - waits * share)).toBeLessThanOrEqual(2);
    } finally { (late as Float64Array)[p] = was[0] ?? 0; (lateCure as Float64Array)[p] = was[1] ?? 0; (c.credit.roll60 as Float64Array).set(odds60[0]); (c.credit.cure60 as Float64Array).set(odds60[1]); }
  });

  it('past the most records a bank keeps, are kept by the size of their commitment', () => calmly(() => {
    const { threshold } = c.config.material, most = threshold.most, x = builder();
    try {
      Object.assign(threshold, { most: 2 });
      x.play({ closes: [$(600_000)] });
      for (let month = 1; month < 5; month++) x.play();
      // By then the first has drawn five of its twelve parts, and owes more than either of the two that close.
      x.play({ closes: [$(700_000), $(650_000)] });
      expect(x.material.loans.map((loan) => loan.lent)).toEqual([$(700_000), $(650_000)]);
    } finally { Object.assign(threshold, { most }); }
  }));

  it('sold, or sold in part, take what is still to be drawn with them', () => calmly(() => {
    const x = builder();
    // Made a month apart, so that neither has drawn its cohort's share.
    x.play({ closes: [$(1_200_000)], pool: $(120_000) });
    x.play({ closes: [$(600_000)] });
    x.play();
    const before = x.undrawn();
    x.play({ act: [{ loan: 1, action: 'participate', share: 0.25 }] });
    const [loan, other] = [need(x.material.loans[0]), need(x.material.loans[1])];
    expect([loan.committed, loan.balance, loan.share]).toEqual([$(900_000), $(300_000), 0.75]);
    // A quarter of the first loan's nine parts went, and every loan drew one.
    expect(Math.abs(before - x.undrawn() - $(225_000) - $(75_000) - $(50_000) - $(10_000))).toBeLessThanOrEqual(3);
    x.play({ act: [{ loan: other.id, action: 'sell' }] });
    expect(Math.abs(x.undrawn() - (need(loan.committed) - loan.balance) - ($(120_000) * 7) / 12)).toBeLessThanOrEqual(5);
    for (let month = 5; month < 12; month++) x.play();
    expect([loan.balance, loan.committed]).toEqual([$(900_000), undefined]);
  }));

  it('are held to the limit, and kept apart, by the whole commitment', () => calmly(() => {
    const { house } = lendingLimits(bankConfig.material, CAPITAL, settings), least = materialThreshold(bankConfig.material, CAPITAL);
    for (const [asked, lent, records] of [[house, house, 1], [house + 1, house, 1], [least, least, 1], [least - 1, least - 1, 0]] as const) {
      const x = builder();
      x.play({ closes: [asked] });
      expect(x.material.loans).toHaveLength(records);
      if (records) expect(x.material.loans[0]).toMatchObject({ lent, committed: lent, participated: asked - lent, balance: Math.round(lent / 12) });
      expect(x.held()).toBe(Math.round(lent / 12));
      // What the bank may lend the same borrower beside it, or buy of its loans, counts all it has agreed to.
      if (records) expect(openingLoanExposure(1, x.material, []).map((row) => row.principal)).toEqual([lent]);
    }
  }));
});

describe('a bank that lends for home construction', () => {
  const { standin } = bankConfig, { loans } = standin;
  const config: BankConfig = { ...bankConfig, standin: { ...standin, loans: { ...loans, annualDemandShareOfDeposits: { ...loans.annualDemandShareOfDeposits, [HOMES]: 0.2 } } } };
  it('plays on with every check, each record the cohort’s part of what is lent, saved and loaded every month', () => {
    const engine = createEngine(config, { checkInvariants: true });
    let s: GameState = engine.newGame({ ...setup, seed: 'HOMES-1' });
    expect(engine.submitDecisions(s, { modes: { loanPricing: 'manual' }, loanOffered: { [HOMES]: true } }).ok).toBe(true);
    let most = 0;
    for (let month = 0; month < 24; month++) {
      engine.advanceMonth(s);
      const { grid, material } = s.bank.loans, own = material.loans.filter((l) => l.product === p);
      most = Math.max(most, own.length);
      for (const loan of own) {
        const cell = cellOf(grid, material, loan), slot = cell * LATE_SLOTS + loan.stage;
        expect(loan.balance).toBeLessThanOrEqual(loan.stage === PAYING ? need(grid.balance[cell]) : need(grid.late?.[slot]));
      }
      const again = engine.load(engine.save(s));
      expect(engine.hash(again)).toBe(engine.hash(s));
      s = again;
    }
    expect(most).toBeGreaterThan(3);
    const loan = need(s.bank.loans.material.loans.find((l) => l.committed !== undefined));
    // Its share of the legal limit is all the bank has agreed to lend, not what is out.
    const view = engine.materialLoans(s), shown = need(view.loans.find((l) => l.id === loan.id));
    expect(shown.balance).toBe(loan.balance / 100);
    expect(shown.ofLimit).toBeCloseTo(need(loan.committed) / 100 / view.legalLimit, 6);
    const refused = (change: (loan: MaterialLoan, copy: GameState) => void) => {
      const copy = engine.load(engine.save(s));
      change(need(copy.bank.loans.material.loans.find((l) => l.id === loan.id)), copy);
      expect(() => engine.load(engine.save(copy))).toThrow();
    };
    refused((l) => { l.committed = need(l.committed) * 2; });
    refused((l) => { delete l.committed; });
    refused((l) => { l.committed = Math.round(need(l.committed) * 0.9); });
    refused((l) => { l.committed = l.balance - 1; });
    // Even where the cohort is altered to agree: it would have drawn no whole number of its parts.
    refused((l, copy) => {
      const { grid, material } = copy.bank.loans, used = need(grid.used), cell = cellOf(grid, material, l), held = need(grid.balance[cell]), was = need(l.committed);
      l.committed = Math.round(was * 0.95);
      used[cell] = held / (held / need(used[cell]) - was + l.committed);
    });
    refused((l, copy) => { const { grid, material } = copy.bank.loans, used = need(grid.used); used[cellOf(grid, material, l)] = need(used[cellOf(grid, material, l)]) * 1.5; });
    // A forecast has no records, and lends the same commitments out.
    expect(() => engine.forecast(s, { months: 12 })).not.toThrow();
  });
});
