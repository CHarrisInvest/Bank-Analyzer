/** A loan kept one by one that catches up pays all it missed, once, and whoever holds a part of it is paid its share of the same (07 §8.1, §11;
 * 12 §3). Each kind of holding goes through a cure from 30, 60 and 90 days, with what it missed reckoned here month by month. */
import { bankConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import {
  accrueLoanInterest, actOnMaterialLoans, assessLoans, beginLoanMonth, buildCatalog, capitalize, cellOf, chargeOffLoans, checkBank, closePeriod, createEngine, createLossRates, createPlayerBank, defaultWorkoutSettings, LATE,
  loanParams, marketRatesFromMacro, money, originateLoans, provideForLoans, Rng, type MaterialLoan,
} from '../src/index';
import { savedArrearsProblem } from '../src/bank/arrears';
import { PAYING } from '../src/bank/material';
import { instId } from '../src/core/ids';
import { createBookConditions } from '../src/credit/conditions';
import { createMatchedCredit } from '../src/industry/matched-credit';
import { issueMatchedLoans, serviceMatchedLoan, type MatchedLoan } from '../src/industry/matched-loans';
import { buildIndustryModel, industryCreditParts } from '../src/industry/model';
import { createIndustryState } from '../src/industry/state';
import { industryFixture } from './industry-fixture';
import { setup } from '../bin/servicing';
import { engine as sbaEngine, launch as launchSba, play as playSba } from '../bin/sba';
import { landlord, fileOf, parted, titleOf } from './loan-live-fixture';
import { last, need } from './syndication-fixture';

const $ = money.fromDollars, TIER = 2;
const params = (c: ReturnType<typeof buildCatalog>) => loanParams(c, marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0395, treasury5y: 0.0405, treasury10y: 0.0434, treasury30y: 0.0486 } as never));

/** A bank with one loan, of $1 million and a few cents, kept by itself: all of its cohort, so that what is paid on catching up is its own. */
function kept(over: Partial<MaterialLoan>, id = 'cre_nonowner_office') {
  const c = buildCatalog(bankConfig), p = c.loans.findIndex((x) => x.id === id), bank = createPlayerBank(c, 'Test Bank'), { loans, ledger } = bank, { grid, material } = loans;
  capitalize(c, bank, { commonStock: $(9_000_000), surplus: $(81_000_000), preOpeningCosts: $(1_500_000) });
  const set = (name: 'late' | 'lateCure' | 'cure60' | 'roll60' | 'cure90' | 'roll90', value: number) => ((c.credit[name] as Float64Array)[p] = value);
  for (const name of ['late', 'lateCure', 'cure60', 'roll60', 'cure90'] as const) set(name, 0);
  set('roll90', 1e-12);
  const loan: MaterialLoan = { id: 1, borrower: 'Alder Supply', industry: 0, county: -1, product: p, tier: TIER, made: 0, cohort: 1, lent: 100_000_037, participated: 0, balance: 100_000_037, stage: PAYING, health: -99, cover: 1, rating: 2, reviewed: 0, watch: false, secured: false, modified: false, exit: false, loanToValue: 0.6, debtService: 1.3, share: 1, lead: '', ...over };
  let month = 0, own = 0;
  /** A month: before the draw the odds of the test, and beside it half a month's interest at each end while the loan is behind. */
  function play(odds: () => void = () => undefined) {
    const book = loans.material, there = () => book.loans.includes(loan) && loan.stage !== PAYING && loan.stage !== LATE.liquidation;
    beginLoanMonth(c, loans, ledger, month, month % 3 === 0, params(c));
    if (month === 0) {
      const volume = new Float64Array(c.loans.length * c.tiers);
      volume[p * c.tiers + TIER] = loan.balance;
      originateLoans(c, loans, ledger, 0, volume, new Float64Array(volume.length).fill(0.0612), new Float64Array(volume.length));
      material.loans.push(loan);
      loan.cohort = material.quarter;
    }
    const half = () => (there() ? (loan.balance * need(grid.coupon[cellOf(grid, material, loan)])) / 24 : 0);
    own += half();
    book.agentEvents = [];
    book.titleEvents = [];
    odds();
    const rates = createLossRates(grid);
    assessLoans(c, loans, null, rates);
    rates.hazard.fill(0);
    if (loan.health > 0) rates.hazard[cellOf(grid, material, loan)] = 1e-9;
    chargeOffLoans(c, loans, ledger, month, rates, new Rng([1, 2, 3, 4 + month] as never), { settings: defaultWorkoutSettings(c), pace: { completes: new Float64Array(c.loans.length), completesIn: () => 0 } });
    const events = [...book.agentEvents, ...book.titleEvents];
    delete book.agentEvents;
    delete book.titleEvents;
    const paid = need(loans.curedInterest[p]), missed = own;
    own += half();
    provideForLoans(c, loans, ledger, month, rates);
    accrueLoanInterest(c, loans, ledger, month);
    closePeriod(c.chart, ledger);
    expect(checkBank(c, bank)).toEqual([]);
    month++;
    expect(savedArrearsProblem(grid, material, month)).toBeNull();
    if (loan.stage !== PAYING && loan.stage !== LATE.liquidation) expect(loan.arrears?.interest).toBeCloseTo(own, 4);
    else { expect(loan.arrears).toBeUndefined(); own = 0; }
    return { paid, missed, events };
  }
  return { c, p, bank, loan, set, play, loans };
}

const KINDS: [string, Partial<MaterialLoan>][] = [
  ['its own', {}],
  ['a credit it leads', { agent: 7, participated: 200_000_000, share: 1 / 3 }],
  ['a loan others hold parts of by title', { titled: true, share: 0.6 }],
  ['a guaranteed loan whose covered part is sold', { sbaSold: 300_000_000, share: 0.25 }],
  ['a part of another bank’s loan it bought', { lead: 'Some other bank', share: 0.2 }],
];

describe('a loan kept one by one', () => {
  describe.each(KINDS)('%s', (_, over) => {
    it.each([[30, 1], [30, 4], [60, 2], [60, 5], [90, 3], [90, 6]] as const)('that catches up from %i days after %i months pays every month it missed, once', (days, months) => {
      const x = kept(over);
      for (let m = 0; m < 12; m++) x.play();
      if (days === 30) x.set('late', 1); else x.loan.health = 99;
      x.play();
      expect(x.loan.stage).toBe(days === 30 ? LATE.missed : LATE.troubled);
      x.set('late', 0);
      x.loan.health = -99;
      if (days === 90) x.set('roll60', 1);
      for (let m = 1; m < months; m++) expect(x.play().paid).toBe(0);
      const balance = x.loan.balance, done = x.play(() => x.set(days === 30 ? 'lateCure' : days === 60 ? 'cure60' : 'cure90', 1));
      expect(x.loan.stage).toBe(PAYING);
      expect(done.paid).toBe(Math.round(done.missed));
      expect(done.paid / balance).toBeCloseTo((0.0612 * months) / 12, 8);
      // Its holders are told the same months and the same interest, once each.
      const told = over.agent !== undefined || over.titled ? 1 : 0;
      expect(done.events).toHaveLength(told);
      if (told) expect(done.events[0]).toMatchObject({ kind: 'cured', before: balance, amount: 0, months });
      if (told) expect(done.events[0]?.interest).toBeCloseTo(done.missed, 4);
      expect(x.play().paid).toBe(0);
    });
  });

  it.each(['rateReduction', 'extension', 'forgiveness', 'forbearance'])('stays behind through every save when a larger loan of its cohort is put on the %s program', (program) => {
    const engine = createEngine(bankConfig, { checkInvariants: true }), { credit, loans } = engine.catalog, p = loans.findIndex((x) => x.id === 'ci_term');
    const s = engine.newGame({ ...setup, seed: '1', commonStock: $(3_000_000) }), { grid, material } = s.bank.loans, set = (name: 'late' | 'lateCure', value: number) => ((credit[name] as Float64Array)[p] = value);
    const file = (id: number) => material.loans.find((x) => x.id === id);
    expect(engine.submitDecisions(s, { modes: { creditAdministration: 'manual' } }).ok).toBe(true);
    for (let m = 0; m < 39; m++) engine.advanceMonth(s);
    // Two of one cohort, a year old, of which they are most: both miss a payment, and neither catches up by itself.
    const large = need(file(9)), small = need(file(11)), cell = cellOf(grid, material, small);
    expect([cellOf(grid, material, large), large.stage, small.stage]).toEqual([cell, PAYING, PAYING]);
    set('lateCure', 0); set('late', 1);
    engine.advanceMonth(s);
    set('late', 0);
    expect([large.stage, small.stage]).toEqual([LATE.missed, LATE.missed]);
    for (let m = 0; m < 5; m++) engine.advanceMonth(s);
    const before = need(grid.coupon[cellOf(grid, material, small)]), owed = need(small.arrears).interest;
    expect(engine.submitDecisions(s, { loanActions: [{ loan: 9, action: 'restructure', program }] }).issues).toEqual([]);
    for (let m = 1; m <= 6; m++) {
      engine.advanceMonth(s);
      expect(small.arrears?.months).toBe(5 + m);
      expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
    }
    expect(large.modified).toBe(true);
    expect(need(small.arrears).interest).toBeGreaterThan(owed);
    // The cohort's rate falls by the larger loan's part of the cut, and the smaller one's months were missed at both rates.
    if (program === 'rateReduction') expect(need(grid.coupon[cellOf(grid, material, small)])).toBeLessThan(before - 0.006);
  });

  it('never pays it once restructured, sold or written down', () => {
    for (const action of ['restructure', 'sell', 'default'] as const) {
      const x = kept({});
      x.play();
      x.loan.health = 99;
      x.play();
      x.loan.health = -99;
      if (action === 'default') { x.set('roll60', 1); x.play(); x.play(); }
      const owed = need(x.loan.arrears).interest;
      expect(owed).toBeGreaterThan(0);
      if (action === 'default') {
        x.set('roll90', 1);
        const { paid, missed } = x.play();
        expect([paid, x.loan.stage]).toEqual([0, LATE.liquidation]);
        expect(x.loans.arrears.forgone[x.p]).toBe(Math.round(missed));
      } else {
        const month = x.bank.ledger.periods.length - 1;
        beginLoanMonth(x.c, x.loans, x.bank.ledger, month, false, params(x.c));
        const missed = need(x.loan.arrears).interest;
        actOnMaterialLoans(x.c, x.loans, x.bank.ledger, month, { program: 0, houseLimitShare: 1, participate: true }, [{ loan: 1, action }], new Rng([1, 2, 3, 4] as never));
        expect(x.loan.arrears).toBeUndefined();
        expect(x.loans.arrears.forgone[x.p]).toBe(Math.round(missed));
      }
      expect(need(x.loans.grid.arrears).every((n) => n === 0)).toBe(true);
    }
  });
});

describe('in the game', () => {
  it('a led credit three months behind on one payment pays its participants the same months, saved and loaded while it owes them', () => {
    const x = landlord(), { engine, c } = x, id = need(x.led()[0]?.loan.primary).loan;
    let { s } = x;
    const file = () => need(s.bank.loans.material.loans.find((l) => l.id === id)), p = file().product, { late, lateCure } = c.credit;
    const fee = c.config.sales.participations.servicingFee;
    late[p] = 1; lateCure[p] = 0; file().health = -30;
    x.go(1, s);
    late[p] = 0;
    expect(file().stage).toBe(LATE.missed);
    for (let m = 0; m < 3; m++) {
      const copy = engine.load(engine.save(s));
      expect(engine.hash(copy)).toBe(engine.hash(s));
      s = copy;
      if (m === 2) lateCure[p] = 1;
      x.go(1, s);
    }
    const h = last(s), event = need(h.tape.events.find((e) => e.loan === id)), rate = need(s.bank.loans.grid.coupon[cellOf(s.bank.loans.grid, s.bank.loans.material, file())]);
    expect(event).toMatchObject({ kind: 'cured', months: 3 });
    expect(event.interest).toBeCloseTo((file().balance * rate * 3) / 12, 2);
    expect(s.bank.loans.curedInterest[p]).toBe(Math.round(need(event.interest)));
    const held = need(x.led(s).find((r) => r.loan.primary?.loan === id)).loan.balance - file().balance, row = need(h.rows.find((r) => r.loan === id));
    // Three months missed and half of this one, on what they hold; the agent's fee on the same, which the borrower pays on top.
    expect(Math.abs(row.interest - (held * (rate + fee) * 3.5) / 12)).toBeLessThanOrEqual(1);
    expect(Math.abs(row.skim - (held * fee * 3.5) / 12)).toBeLessThanOrEqual(1);
    // What it paid is what it owed as the month opened, or the month's record is refused.
    engine.load(engine.save(s));
    const copy = engine.load(engine.save(s)), opened = need(need(last(copy).tape.primary).service.find((r) => r.begin.reading.loan === id)).begin;
    Object.assign(opened, { arrears: { ...need(opened.arrears), interest: need(opened.arrears).interest + 100 } });
    expect(() => engine.load(engine.save(copy))).toThrow();
  });

  it('a title to part of a loan is paid its share when the file cures from ninety days', () => {
    const x = parted(), { s, c, engine } = x, p = x.file.product, { roll60, cure60, roll90, cure90 } = c.credit, file = () => need(fileOf(x));
    for (let m = 0; m < 12 && file().stage !== LATE.troubled; m++) { file().health = 30; x.go(); }
    roll60[p] = 1; cure60[p] = 0; roll90[p] = 1e-12; cure90[p] = 0;
    x.go(4);
    expect(file().stage).toBe(LATE.days90);
    const was = need(titleOf(x)), rate = need(s.bank.loans.grid.coupon[cellOf(s.bank.loans.grid, s.bank.loans.material, file())]), fee = c.config.sales.participations.servicingFee;
    engine.load(engine.save(s));
    const twin = engine.load(engine.save(s));
    x.go(1, twin);
    const without = need(x.journals.at(-1));
    cure90[p] = 1;
    x.go();
    const now = need(titleOf(x)), { book } = need(x.rights().find((r) => r.loan.id === x.id));
    expect(file().stage).toBe(PAYING);
    // Behind five months, and half of this one paid.
    const months = (5.5 / 12) * was.balance;
    expect(Math.abs(x.posted('loans.servicingFees', x.cash) - months * fee)).toBeLessThan(2);
    const paid = (rows: typeof without) => rows.reduce((n, j) => n + (j.book === book && now.shares.some((y) => y.owner === j.bank) ? j.interest : 0), 0);
    const written = now.shares.reduce((n, y, i) => n + y.basis - Number(was.shares[i]?.basis), 0);
    expect(Math.abs(paid(need(x.journals.at(-1))) - paid(without) - written - months * (rate - fee))).toBeLessThan(2);
  });
});

describe('the investors in guaranteed loans', () => {
  const { catalog: c } = sbaEngine, { credit } = c, p = c.loans.findIndex((l) => l.id === 'sba_7a'), OWN = 60_000_000;
  const names = ['late', 'lateCure', 'roll60', 'cure60', 'roll90', 'cure90'] as const;
  // Until the test has them fall behind, no guaranteed loan does.
  const hazard = (level: number) => (credit.intercept as Float64Array).fill(level, p * c.tiers, (p + 1) * c.tiers);
  const calmly = <X>(run: () => X): X => {
    const levels = credit.intercept.slice(), late = need(credit.late[p]);
    hazard(-30); (credit.late as Float64Array)[p] = 0;
    try { return run(); } finally { (credit.intercept as Float64Array).set(levels); (credit.late as Float64Array)[p] = late; }
  };
  const ready = calmly(() => {
    const s = launchSba();
    playSba(s, 6);
    s.bank.loans.material.forming[p] = s.bank.loans.material.pending[p] = OWN;
    playSba(s);
    expect(sbaEngine.submitDecisions(s, { modes: { creditAdministration: 'manual' }, loanOffered: { sba_7a: false }, workouts: { program: { sba_7a: 'none' } } }).ok).toBe(true);
    playSba(s, 4);
    return sbaEngine.save(s);
  });
  it.each([[30, 1], [30, 2], [30, 3], [30, 4], [30, 5], [60, 2], [60, 4], [60, 5], [90, 3], [90, 5]] as const)('are paid their share when the loans catch up from %i days after %i months, kept by themselves and in the pool, and the bank its fee', (days, months) => {
    const s = sbaEngine.load(ready), was = names.map((name) => need(credit[name][p])), levels = credit.intercept.slice();
    const set = (name: (typeof names)[number], value: number) => ((credit[name] as Float64Array)[p] = value);
    const month = () => need(need(s.entityBooks?.sba?.[0]).history.at(-1)), positions = () => need(s.bank.loans.sba);
    try {
      hazard(-30);
      for (const name of ['lateCure', 'cure60', 'cure90'] as const) set(name, 0);
      set('roll90', 1e-12); set('roll60', days === 90 ? 1 : 0);
      // Every loan falls behind at once: on a missed payment, or in trouble.
      set('late', days === 30 ? 1 : 0);
      if (days !== 30) { hazard(30); for (const loan of s.bank.loans.material.loans) loan.health = 30; }
      playSba(s);
      set('late', 0); hazard(-30);
      expect(positions().every((x) => x.late === x.held)).toBe(true);
      for (let m = 1; m < months; m++) { playSba(s); expect([month().servicing, month().collections]).toEqual([0, 0]); }
      const before = structuredClone(positions()), stages = need(s.bank.loans.grid.late).slice();
      expect(before.some((x) => x.loan) && before.some((x) => !x.loan)).toBe(true);
      expect(stages.some((n) => n > 0)).toBe(true);
      set(days === 30 ? 'lateCure' : days === 60 ? 'cure60' : 'cure90', 1);
      if (days === 90) set('roll90', 1e-12);
      playSba(s);
      const h = month(), { grid } = s.bank.loans, quarter = s.bank.loans.material.quarter;
      expect(positions().every((x) => x.late === 0)).toBe(true);
      // By hand: every month missed at the loans' own rate, and half of this one, on what the investors hold.
      const rate = (x: (typeof before)[number]) => need(grid.coupon[(p * c.tiers + x.tier) * grid.buckets + Math.min(grid.buckets - 1, quarter - x.quarter)]);
      const owed = before.reduce((n, x) => n + (x.sold * (rate(x) * months + (s.rates.prime + x.spread) / 2)) / 12, 0);
      const fee = before.reduce((n, x) => n + (x.sold * x.fee * (months + 0.5)) / 12, 0);
      expect(h.scheduled + h.prepaid).toBe(0);
      expect(Math.abs(h.collections - owed)).toBeLessThanOrEqual(before.length * 6);
      expect(Math.abs(h.servicing - fee)).toBeLessThanOrEqual(before.length * 6);
      // The bank's own part was paid the same months.
      const own = before.reduce((n, x) => n + (x.held * rate(x) * months) / 12, 0);
      expect(Math.abs(need(s.bank.loans.curedInterest[p]) - own)).toBeLessThanOrEqual(before.length * 6);
      expect(s.bank.loans.guaranteedPaid).toBeUndefined();
      expect(sbaEngine.hash(sbaEngine.load(sbaEngine.save(s)))).toBe(sbaEngine.hash(s));
    } finally { names.forEach((name, i) => set(name, need(was[i]))); (credit.intercept as Float64Array).set(levels); }
  });
});

describe('loans the bank sold whole, that their buyers service', () => {
  it.each(['a missed payment', 'trouble that ends at sixty days'])('earn their holder every month of interest but on what never catches up, whatever share is behind: %s', (how) => {
    const c = buildCatalog(bankConfig), product = c.loans.findIndex((x) => x.id === 'auto_direct'), coupon = 0.0612, months = 24;
    // A fifth of what pays misses a payment each month and half of what is behind catches up; next to none of it is in trouble.
    // Or a tenth or so falls into trouble, and catches up after two months.
    const missing = how === 'a missed payment';
    for (const [name, value] of [['late', missing ? 0.2 : 0], ['lateCure', 0.5], ['reaches', 1], ['roll60', 0], ['cure60', 1]] as const) (c.credit[name] as Float64Array)[product] = value;
    (c.credit.intercept as Float64Array).fill(missing ? -30 : 2);
    const model = buildIndustryModel(bankConfig.industry, bankConfig.tiers, bankConfig.cohorts.aiSeasoningBucketMonths, industryFixture(), industryCreditParts(bankConfig), true);
    const rates = { fedFunds: 0.04, iorb: 0.04, sofr: 0.04, prime: 0.07, mortgage30y: 0.06, curveMonths: [3, 360], curveYields: [0.04, 0.04] }, s = createIndustryState(model, rates);
    const [sold] = issueMatchedLoans(0, [{ stock: 9e8, remaining: 47, match: { unfilled: 0, fills: [{ buyer: instId(1), principal: 9e8, price: 1, consideration: 9e8 }], listing: { month: 0, borrower: 'pool:player', right: 'whole' as const, monthlyLoss: 0, outside: true,
      lot: { owner: 'player' as const, product, tier: 0, bucket: 1, cell: 1, coupon, remaining: 48, principal: 9e8, whole: true, partial: 0 } } } }]);
    const credit = createMatchedCredit(c, model, null), book = model.books.findIndex((b) => b.id === 'auto');
    let loan: MatchedLoan = need(need(sold).loans[0]), [interest, due, owed] = [0, 0, 0];
    for (let month = 1; month <= months; month++) {
      s.creditMonths = month;
      const [receipt] = credit.open({ ...s, matched: { rights: [{ book, loan }], positions: [] } } as never, { month, daysInMonth: 30, past: { months: 240, at: () => rates }, player: createBookConditions(c.credit) }).receipts;
      const next = serviceMatchedLoan(c.credit, loan, need(receipt)).loan;
      // Had every dollar paid: a month on the average of what was owed at either end.
      due += (((loan.balance + next.balance) / 2) * coupon) / 12;
      interest += need(receipt).interest;
      // What stands behind at the close has missed two months on average, less the half at each end; in trouble, half are a month further on than the rest.
      owed = ((need(receipt).late?.early ?? 0) * coupon * (missing ? 1.5 : 1)) / 12;
      loan = next;
    }
    expect(owed / due).toBeGreaterThan(0.005);
    // Before the repair about a seventh of it was never paid.
    expect(Math.abs((interest + owed) / due - 1)).toBeLessThan(0.005);
  });
});
