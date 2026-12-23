/** What the other banks' titles do to the banks that hold them: loans that
 * are behind count as theirs, property taken on them is sold, and a buyer's
 * limit to one borrower outlives the bank it bought from. Invented banks. */
import { bankConfig, type BankConfig } from '@denovo/config';
import { describe, expect, it, vi } from 'vitest';
import { saleMarket } from '../src/bank/sales';
import { instId } from '../src/core/ids';
import { openingLoanExposure } from '../src/game/loan-mandates';
import { industryFailures, type GameState } from '../src/index';
import { createIndustryCapital } from '../src/industry/capital';
import { clearLoanBids } from '../src/industry/loan-bids';
import { currentBorrower } from '../src/industry/loan-listings';
import type * as loanMarket from '../src/industry/loan-market';
import { industryLots, propertySale } from '../src/industry/loan-market';
import { positionBalances } from '../src/industry/matched-loans';
import { createIndustryResolution } from '../src/industry/resolution';
import { createIndustryRuns } from '../src/industry/runs';
import { bankFigures } from '../src/industry/selectors';
import { RESULT_AT, RESULT_LINES } from '../src/industry/state';
import { createIndustrySupervision } from '../src/industry/supervision';
import { LATE, LATE_SLOTS } from '../src/kernels/loan-grid';
import { agent, buyer, ELM, GROVE, open } from './loan-live-fixture';
import { need, OFFICE, propertyConfig } from './syndication-fixture';

/** What an engine made while this is set has the banks give up on a sale. */
const terms = vi.hoisted(() => ({ discount: null as number | null }));
vi.mock('../src/industry/loan-market', async original => {
  const real = await original<typeof loanMarket>();
  return { ...real, propertySale: ((config) => {
    const sale = real.propertySale(config);
    return terms.discount === null ? sale : { ...sale, discount: terms.discount };
  }) as typeof real.propertySale };
});

const { resolution: r } = bankConfig;
const assumed = (config: BankConfig): BankConfig => ({ ...config, resolution: { ...r, bidders: { ...r.bidders, proFormaLeverage: 0.06 } } });
const paidOff = (config: BankConfig): BankConfig => ({ ...config, resolution: { ...r, bidders: { ...r.bidders, most: 0 } } });
const sum = (ns: Iterable<number>) => [...ns].reduce((a, b) => a + b, 0);
type Game = ReturnType<typeof open>;
const sheetOf = (x: Game, g: GameState, bank: number, column: string) =>
  Number(need(g.industry).sheet[bank * x.model.sheet.count + x.model.sheet.columns.indexOf(column)]);

/** Cents behind by title at each bank, or at one, as the positions have it. */
const behind = (x: Game, g: GameState = x.s, bank = -1) => Object.entries(g.industry?.matched?.positions ?? {})
  .filter(([bp]) => bank < 0 || Math.floor(Number(bp) / x.model.books.length) === bank)
  .reduce((n, [, p]) => ({ early: n.early + (p.early ?? 0), serious: n.serious + (p.serious ?? 0) }), { early: 0, serious: 0 });

/** Part of an office loan the bank made alone, held by the banks that bid for it, whose borrower is about to fail. */
function office(config: BankConfig = propertyConfig) {
  const x = open({ config, office: 300e6, county: false }), { s, engine } = x, p = x.c.loans.findIndex(l => l.id === OFFICE);
  x.go(3);
  for (; s.meta.monthIndex < 24; x.go()) {
    const { material } = s.bank.loans;
    material.forming[p] = material.pending[p] = Math.floor(Number(s.bank.capital?.totalCapital) * 0.06);
    const alone = material.loans.filter(f => f.stage === -1 && !f.modified && f.made < s.meta.monthIndex && f.share === 1 && f.product === p);
    const trial = engine.load(engine.save(s));
    x.submit({ loanActions: alone.map(f => ({ loan: f.id, action: 'participate' as const, share: 0.4 })) }, trial);
    x.go(1, trial);
    const found = x.rights(trial).find(t => t.loan.follows && t.loan.balance > 1_000_000)?.loan.follows?.loan;
    if (found === undefined) continue;
    x.submit({ loanActions: [{ loan: found, action: 'participate', share: 0.4 }] });
    x.go();
    x.submit({ loanActions: [] });
    const right = x.rights().find(t => t.loan.follows?.loan === found);
    if (!right) continue;
    const id = right.loan.id, file = (g: GameState = s) => g.bank.loans.material.loans.find(f => f.id === found);
    /** A month in which the borrower's fortunes are as bad as can be. */
    const sink = (g: GameState = s) => { const f = file(g); if (f) f.health = 30; x.go(1, g); };
    return { ...x, id, file, sink, title: (g: GameState = s) => x.rights(g).find(t => t.loan.id === id)?.loan };
  }
  throw Error('No bank took a part');
}

describe('the other banks’ titles that are behind', () => {
  it('count at each holder in the stage the file is in, in its capital, its exam and its figures', () => {
    const x = office(), { s, model } = x, B = model.books.length, capital = createIndustryCapital(model, propertyConfig.capital);
    const q = propertyConfig, exams = createIndustrySupervision(model, capital, q.exams, q.credit.concentration, q.loanProducts);
    const failing = createIndustryResolution(model, null, { config: r, capital, loans: q.loanProducts });
    const seen = new Set<number>();
    for (let m = 0; m < 24 && x.title(); m++) {
      const loan = need(x.title()), stage = Number(x.file()?.stage), banks = need(s.industry), parts = positionBalances(loan);
      const holders = [...new Set(loan.shares.map(p => p.owner))].filter(b => typeof b === 'number');
      if (stage >= 0) seen.add(stage);
      const grave = stage === LATE.days90 || stage === LATE.liquidation;
      for (const bank of holders) {
        // By hand: this file's part and those of the other titles, beside what is late in the bank's own pools.
        const mine = stage < 0 ? 0 : sum(loan.shares.map((p, i) => p.owner === bank ? Number(parts[i]) : 0));
        const pooled = { early: 0, serious: 0 }, titled = { early: 0, serious: 0 };
        for (let p = 0; p < B; p++) for (let k = 0; k < LATE_SLOTS; k++) pooled[k >= LATE.days90 ? 'serious' : 'early'] += Number(banks.late[(bank * B + p) * LATE_SLOTS + k]);
        for (const { loan: t, late } of x.rights()) if (t.id !== x.id && late) {
          const each = positionBalances(t), share = sum(t.shares.map((p, i) => p.owner === bank ? Number(each[i]) : 0)) / t.balance;
          titled.early += late.early * share;
          titled.serious += late.serious * share;
        }
        const early = pooled.early + (titled.early + (grave ? 0 : mine)) / 100, serious = pooled.serious + (titled.serious + (grave ? mine : 0)) / 100;
        const measured = capital.measure(banks, bank), figures = bankFigures(model, banks, bank);
        // A cent or two for each other title's rounding between its holders.
        const near = 0.02 * x.rights().length;
        expect(Math.abs(measured.pastDue - serious)).toBeLessThan(near);
        expect(Math.abs(Number(figures.noncurrentShare) * figures.loans - serious)).toBeLessThan(near);
        expect(Math.abs(Number(figures.pastDueShare) * figures.loans - early)).toBeLessThan(near);
        if (!grave || !mine) continue;
        // The same bank with that one title paying: less past due, less at risk, fewer assets classified.
        const well = structuredClone(banks), at = bank * B + model.books.findIndex(b => b.id === 'creOffice'), row = need(well.matched?.positions[at]);
        row.serious = Number(row.serious) - mine;
        const paying = capital.measure(well, bank);
        expect(measured.pastDue - paying.pastDue).toBeCloseTo(mine / 100, 4);
        expect(measured.riskWeightedAssets).toBeGreaterThan(paying.riskWeightedAssets);
        expect(measured.totalRatio).toBeLessThan(paying.totalRatio);
        // And were it to fail, more of its loans would be expected to be lost.
        expect(sum(failing.figures(banks, bank).expectedLoss)).toBeGreaterThan(sum(failing.figures(well, bank).expectedLoss));
        expect(Number(exams.figures(banks, bank, s.meta.monthIndex)?.classified)).toBeGreaterThan(Number(exams.figures(well, bank, s.meta.monthIndex)?.classified));
      }
      x.sink();
    }
    expect(seen.has(LATE.days90) || seen.has(LATE.liquidation)).toBe(true);
    expect(seen.size).toBeGreaterThan(1);
  });

  it('come over the holders to each title’s own standing, and go with the bank that takes a holder over', () => {
    const x = open({ config: assumed(bankConfig) }), { s, engine } = x;
    let late = 0;
    const ties = (g: GameState) => {
      const titles = x.rights(g).flatMap(t => t.late ? [{ loan: t.loan, late: t.late }] : []), held = behind(x, g);
      for (const { loan, late } of titles) expect(late.early + late.serious).toBeLessThanOrEqual(loan.balance);
      // Every one of these titles is held by banks alone.
      expect(titles.every(t => t.loan.shares.every(p => typeof p.owner === 'number'))).toBe(true);
      expect(held).toEqual({ early: sum(titles.map(t => t.late.early)), serious: sum(titles.map(t => t.late.serious)) });
      late += titles.length;
    };
    for (let m = 0; m < 5; m++) { x.go(); ties(s); }
    const calm = engine.load(engine.save(s));
    x.go(1, calm);
    x.ruin(ELM);
    x.go();
    const sale = need(need(s.industry).failures[0]), buyer = sale.buyer;
    expect(sale).toMatchObject({ bank: ELM, kind: 'wholeBank' });
    expect(behind(x, s, ELM)).toEqual({ early: 0, serious: 0 });
    expect(behind(x, calm, ELM).serious).toBeGreaterThan(0);
    // What was behind at either bank had it lived is behind at the buyer.
    for (const k of ['early', 'serious'] as const) expect(behind(x, s, buyer)[k]).toBe(behind(x, calm, buyer)[k] + behind(x, calm, ELM)[k]);
    ties(s);
    const copy = engine.load(engine.save(s));
    for (let m = 0; m < 3; m++) { x.go(); ties(s); }
    x.go(3, copy);
    expect(engine.hash(copy)).toBe(engine.hash(s));
    expect(late).toBeGreaterThan(10);
  });

  it('count in a credit the bank leads, and a save in which they are not behind as the file is, is refused', () => {
    const x = agent(), { s, engine } = x, id = Number(need(x.led()[0]).loan.primary?.loan);
    const file = (g: GameState = s) => need(g.bank.loans.material.loans.find(f => f.id === id));
    for (let m = 0; m < 6 && file().stage < 0; m++) { file().health = 30; x.go(); }
    const title = need(x.led().find(t => t.loan.primary?.loan === id)), { late } = title, stage = file().stage;
    expect(stage).toBeGreaterThanOrEqual(0);
    const grave = stage === LATE.days90 || stage === LATE.liquidation;
    expect(late).toEqual(grave ? { early: 0, serious: title.loan.balance } : { early: title.loan.balance, serious: 0 });
    const g = engine.load(engine.save(s)), broken = need(need(g.industry).matched);
    const rights = broken.rights.map(t => t.loan.primary?.loan === id ? { book: t.book, loan: t.loan } : t);
    for (const row of Object.values(broken.positions)) { delete row.early; delete row.serious; }
    Object.assign(broken, { rights });
    expect(() => engine.load(engine.save(g))).toThrow();
  });
});

describe('property the other banks take on titles', () => {
  /** Plays until the file is gone, its property taken. `filed`: each bank's line before any. */
  function taken(config?: BankConfig) {
    const x = office(config), { s, model } = x, n = model.count;
    const line = (g: GameState = s) => Array.from({ length: n }, (_, b) => sheetOf(x, g, b, 'otherRealEstate'));
    const filed = line(), held = (g: GameState = s) => {
      const ladder = g.industry?.titledProperty, months = (ladder?.length ?? 0) / n;
      return Array.from({ length: n }, (_, b) => ladder ? sum(ladder.subarray(b * months, (b + 1) * months)) : 0);
    };
    expect(s.industry).not.toHaveProperty('titledProperty');
    for (let m = 0; m < 40 && line().every((v, b) => v === filed[b]); m++) x.sink();
    const bank = line().findIndex((v, b) => v > Number(filed[b]));
    expect(bank).toBeGreaterThanOrEqual(0);
    return { ...x, line, filed, held, bank };
  }

  it('is sold in one of the ways the config has for the bank’s own', () => {
    const { loanMarket, workouts } = bankConfig, by = (propertyDisposition: string) => propertySale({ workouts, loanMarket: { ...loanMarket, propertyDisposition } });
    expect(by(loanMarket.propertyDisposition)).toEqual({ months: 12, discount: 0 });
    for (const way of workouts.dispositions) if (way.lease) expect(() => by(way.id)).toThrow(RangeError);
    expect(workouts.dispositions.some(way => way.lease)).toBe(true);
    expect(() => by('auction by candle')).toThrow(RangeError);
  });

  it('is sold over the months of the config, and what each bank filed with stays', () => {
    const x = taken(), { s, filed, bank } = x, { months, discount } = propertySale(propertyConfig);
    expect(discount).toBe(0);
    let due = x.held();
    expect(due.map(v => v / 100)).toEqual(x.line().map((v, b) => expect.closeTo(v - Number(filed[b]), 5)));
    const first = Number(due[bank]);
    let done = 0;
    for (let m = 0; m < 2 * months && need(s.industry).titledProperty; m++) {
      x.go();
      const now = x.line();
      now.forEach((v, b) => {
        expect(v - Number(filed[b])).toBeCloseTo(Number(x.held()[b]) / 100, 5);
        expect(v).toBeGreaterThanOrEqual(Number(filed[b]) - 1e-6);
      });
      // A twelfth of what was taken goes in the month, to the cent.
      if (!m && Number(x.held()[bank]) < first) expect(Math.abs(Number(due[bank]) - Number(x.held()[bank]) - first / months)).toBeLessThanOrEqual(1);
      due = x.held();
      done = m + 1;
      expect(industryFailures(x.model, need(s.industry))).toEqual([]);
    }
    expect(done).toBeGreaterThanOrEqual(months);
    expect(s.industry).not.toHaveProperty('titledProperty');
    x.line().forEach((v, b) => expect(v).toBeCloseTo(Number(filed[b]), 5));
  });

  it('costs its discount out of income once, and leaves the title’s own collections alone', () => {
    const x = taken(), { s, bank, model } = x;
    // The same game under the same rules, but for what a sale gives up.
    terms.discount = 0.1;
    const y = open({ config: propertyConfig, office: 300e6, county: false }), g = y.engine.load(x.engine.save(s));
    terms.discount = null;
    const sold = Number(need(s.industry).titledProperty?.[bank * propertySale(propertyConfig).months]) / 100;
    expect(sold).toBeGreaterThan(0);
    const cash = (o: GameState) => sheetOf(x, o, bank, 'cash') - sheetOf(x, o, bank, 'otherBorrowings');
    const { resultsAt } = need(s.industry), at = (resultsAt * model.count + bank) * RESULT_LINES.length + RESULT_AT.noninterestIncome;
    const fees = (o: GameState) => Number(need(o.industry).results[at]);
    x.go();
    y.engine.advanceMonth(g);
    // The results kept for display are single precision.
    expect(Math.abs(fees(s) - fees(g) - sold * 0.1)).toBeLessThan(fees(s) * 1e-6);
    expect(sold * 0.1).toBeGreaterThan(fees(s) * 1e-5);
    expect(x.line(g)).toEqual(x.line(s));
    expect(x.rights(g).map(t => t.loan.claims)).toEqual(x.rights(s).map(t => t.loan.claims));
    // Out of cash too, but for the tax it saves and what is not paid out.
    expect(cash(s)).toBeGreaterThan(cash(g));
    expect(cash(s) - cash(g)).toBeLessThan(sold * 0.1 + 0.01);
    expect(industryFailures(model, need(g.industry))).toEqual([]);
  });

  it.each([['assumed', assumed], ['paid off', paidOff]] as const)('goes with the loans of a bank that is %s', (how, way) => {
    const x = taken(way(propertyConfig)), { s, engine, bank } = x, calm = engine.load(engine.save(s));
    x.go(1, calm);
    const others = x.held(calm);
    x.ruin(bank);
    x.go();
    const sale = need(need(s.industry).failures.find(f => f.bank === bank)), now = x.held();
    expect(sale.kind).toBe(how === 'assumed' ? 'wholeBank' : 'payoff');
    expect(now[bank]).toBe(0);
    if (how === 'assumed') expect(now[sale.buyer]).toBe(Number(others[sale.buyer]) + Math.round(Number(others[bank]) * r.values.buyer.recovery.otherRealEstate));
    else now.forEach((v, b) => expect(v).toBe(b === bank ? 0 : others[b]));
    const copy = engine.load(engine.save(s));
    x.go(14);
    x.go(14, copy);
    expect(engine.hash(copy)).toBe(engine.hash(s));
    expect(s.industry).not.toHaveProperty('titledProperty');
  });
});

describe('one limit to one borrower', () => {
  it('counts what a buyer had of a bank that was taken over with what its heir sells', () => {
    const x = open({ config: assumed(bankConfig) }), { s, c, model } = x, ci = model.books.findIndex(b => b.id === 'ci');
    x.go(5);
    x.ruin(ELM);
    x.go(2);
    const banks = need(s.industry), heir = instId(need(banks.failures.find(f => f.bank === ELM && f.kind === 'wholeBank')).buyer), month = s.meta.monthIndex;
    expect(currentBorrower(banks, `pool:${ELM}:ci`)).toBe(`pool:${heir}:ci`);
    for (const name of [`pool:${heir}:ci`, 'Mill', 'pool:x:ci']) expect(currentBorrower(banks, name)).toBe(name);
    // By hand: Grove's part of every title sold out of either bank's book.
    const held = sum(x.rights().filter(t => [`pool:${ELM}:ci`, `pool:${heir}:ci`].includes(t.loan.listing.borrower))
      .flatMap(t => { const b = positionBalances(t.loan); return t.loan.shares.map((p, i) => p.owner === GROVE ? Number(b[i]) : 0); }));
    expect(held).toBeGreaterThan(1e6);
    const exposure = openingLoanExposure(month, s.bank.loans.material, x.rights(), { catalog: c, model, banks });
    expect(exposure.find(e => e.buyer === GROVE && e.borrower === `pool:${heir}:ci`)?.principal).toBe(held);
    expect(exposure.some(e => e.borrower === `pool:${ELM}:ci`)).toBe(false);
    // The heir offers a slice of the book, and Grove may have $10,000 more of it.
    const book = { book: ci, product: c.loans.findIndex(l => l.id === model.config.books['ci']?.product), cre: false }, most = 1e12;
    const plan = (bank: number, buy: number, sell: number, perBorrower: number) => ({ bank: instId(bank), from: month - month % 3, expires: month - month % 3 + 3,
      cash: 1e10, principal: most, perBorrower, creRoom: 0, saleRoom: most, orders: [{ ...book, buy, sell }] });
    const lot = need(industryLots(c, model, banks, plan(heir, 0, most, most), ci, month, new Map())[0]);
    const listing = { month, lot, right: 'part' as const, outside: false, borrower: `pool:${heir}:ci`, monthlyLoss: 0 };
    const runs = createIndustryRuns(model, { runs: bankConfig.runs, capital: bankConfig.capital, borrowing: bankConfig.borrowing, loans: bankConfig.loanProducts });
    const fill = (perBorrower: number) => sum(clearLoanBids(c, model, banks, runs, { month, rates: s.rates, market: saleMarket(c, 0, 0), claims: new Map(),
      listings: [listing], room: { plans: [plan(heir, 0, most, most), plan(GROVE, most, 0, perBorrower)].sort((a, b) => a.bank - b.bank), exposure } }).matches
      .flatMap(k => k.fills.filter(f => f.buyer === GROVE).map(f => f.principal)));
    expect(fill(most)).toBeGreaterThan(1e6);
    expect(fill(held + 1e6)).toBe(1e6);
    expect(fill(held)).toBe(0);
    // The months after check every purchase against the same count.
    x.go(6);
  });

  it.each([['is taken over', true], ['goes on', false]])('holds a buyer to it for a part the bank sells on, where the bank that made the loans %s', (_, fails) => {
    const x = buyer({ config: assumed(bankConfig), seed: 'OFF-1' }), { s, c, model } = x, title = need(x.bought()[0]).loan, name = title.listing.borrower;
    x.submit({ participationOrders: [] });
    if (fails) x.ruin(Number(title.listing.lot.owner));
    x.go();
    while (s.meta.monthIndex % 3 !== 1) x.go();
    const banks = need(s.industry), now = currentBorrower(banks, name);
    expect(now !== name).toBe(fails);
    const held = openingLoanExposure(s.meta.monthIndex, s.bank.loans.material, x.rights(), { catalog: c, model, banks });
    const room = x.engine.load(x.engine.save(s)), at = title.shares.findIndex(p => p.owner === 'player');
    // Every bank that has any of the borrower's loans has all it may. The rest want none.
    for (const p of need(s.loanMandates).plans as unknown as { bank: number; perBorrower: number }[])
      p.perBorrower = held.find(e => e.buyer === p.bank && e.borrower === now)?.principal ?? 0;
    for (const g of [s, room]) {
      x.submit({ loanActions: [{ loan: 0, action: 'sell', title: title.id }] }, g);
      x.go(1, g);
    }
    const owner = (g: typeof s) => x.rights(g).find(t => t.loan.id === title.id)?.loan.shares[at]?.owner;
    expect(owner(s)).toBe('outside');
    // With room it is a bank that buys, and the months after hold it to the same count.
    if (!fails) expect(typeof owner(room)).toBe('number');
    x.go(4, room);
  });
});
