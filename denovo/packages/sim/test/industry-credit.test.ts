import { bankConfig, capitalConfig, cohortsConfig, creditConfig, examsConfig, industryConfig, loanProducts, macroModelConfig, tiersConfig, type IndustryConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import {
  approvedMix,
  bankFigures,
  buildIndustryModel,
  createBookConditions,
  createConcentrationMeasure,
  createEngine,
  createIndustryCapital,
  createIndustryCredit,
  createIndustryMonth,
  createIndustryState,
  industryCreditParts,
  industryFailures,
  LATE,
  LATE_SLOTS,
  marketRatesFromMacro,
  money,
  NO_CYCLE,
  parseSeed,
  RESULT_AT,
  RESULT_LINES,
  RESULT_MONTHS,
  CREDIT_SERIES as SERIES,
  standardsAt,
  type IndustryCreditEnv,
  type IndustryModel,
  type IndustryState,
  type NewGameSetup,
} from '../src/index';
import { derivedRng } from '../src/core/rng';
import { FIXTURE_BANKS, industryFixture, type FixtureBank } from './industry-fixture';
import { fixtureAssets } from './macro-fixture';

const M = 1e6;
const WIDTHS = cohortsConfig.aiSeasoningBucketMonths;
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const parts = industryCreditParts({ credit: creditConfig, loanProducts, macro: macroModelConfig });
/** One set of cohorts a book, as a game keeps them. */
const build = (banks: readonly FixtureBank[] = FIXTURE_BANKS, config: IndustryConfig = industryConfig): IndustryModel => buildIndustryModel(config, tiersConfig, WIDTHS, industryFixture({ banks }), parts, true);
const model = build();
const B = model.books.length;
const L = model.sheet.count;
const R = RESULT_LINES.length;
const TIERS = model.tiers;
const settings = industryConfig.behavior.credit;
const bookAt = (id: string, of: IndustryModel = model) => of.books.findIndex((book) => book.id === id);
const owed = (s: IndustryState, bank: number, id: string, of: IndustryModel = model) => s.sheet[bank * L + (of.books[bookAt(id, of)]?.line ?? 0)] as number;
const stages = (s: IndustryState, bank: number, id: string, of: IndustryModel = model) => Array.from(s.late.subarray((bank * B + bookAt(id, of)) * LATE_SLOTS, (bank * B + bookAt(id, of) + 1) * LATE_SLOTS));
const sum = (values: ArrayLike<number>) => Array.from(values).reduce((a, b) => a + b, 0);
const lostBy = (s: IndustryState, bank: number, of: IndustryModel = model) => s.results[((((s.resultsAt - 1) % RESULT_MONTHS) + RESULT_MONTHS) % RESULT_MONTHS) * of.count * R + bank * R + RESULT_AT.chargeOffs] as number;
const quiet = { rates, cycle: NO_CYCLE, daysInMonth: 30, quarterEnd: false };
const fresh = (of: IndustryModel = model) => ({ banks: createIndustryState(of, rates), month: createIndustryMonth(of) });
/** A bank of the fixture with some of its figures changed. */
const withValues = (bank: number, values: Record<string, number>): FixtureBank[] => FIXTURE_BANKS.map((entry, b) => (b === bank ? { ...entry, values: { ...entry.values, ...values } } : entry));

describe('the banks’ credit model', () => {
  it('distinguishes missing reference exposure from very low loss and uncapped migration', () => {
    const p = bookAt('municipal');
    const { banks } = fresh();
    const credit = createIndustryCredit(model);
    const conditions = createBookConditions(model.credit);
    const owned = model.books[p];
    if (!owned) throw Error('Missing municipal book');
    const step = () => credit.step(banks, { conditions }, new Float64Array(B * model.count), new Float64Array(B * model.count));
    step();
    expect(banks.referenceLoss[p]).toBe(0);
    expect(credit.outlook[p]).toBe(1);
    const balance = 100 * M;
    banks.sheet[owned.line] = balance;
    banks.loans.balance[p * model.buckets] = balance;
    banks.tierMix.fill(0, p * TIERS, (p + 1) * TIERS);
    banks.tierMix[p * TIERS + 2] = 1;
    banks.creditMonths = 0;
    conditions.cycle[p] = -0.5;
    step();
    const ref = banks.referenceLoss[p] as number;
    expect(ref).toBeGreaterThan(0);
    expect(ref).toBeLessThan(0.0001);
    // Mild +1.5 pp unemployment change and gap, plus a common +0.9
    // institutional factor following a -0.5 opening factor.
    conditions.cycle[p] = 1.2 * Math.tanh((14 + 7) * 0.015 / 1.2) + 0.9;
    banks.late.fill(0);
    step();
    const raw = credit.outlook[p] as number;
    expect(raw).toBeGreaterThan(200);
    expect(raw * ref).toBeLessThan(0.01);
    expect(stages(banks, 0, 'municipal')[LATE.troubled]).toBeGreaterThan(0);
    banks.referenceLoss[p] = Number.MIN_VALUE;
    step();
    expect(credit.outlook[p]).toBeGreaterThan(settings.allowanceOutlookMost);
    expect(stages(banks, 0, 'municipal').every(Number.isFinite)).toBe(true);
  });

  it('measures the opening record on the same surviving principal as its modeled loss', () => {
    const run = (share: number) => {
      const { banks } = fresh();
      const paid = new Float64Array(B * model.count);
      const p = bookAt('auto');
      const width = banks.loans.tiers * banks.loans.buckets;
      paid[p] = owed(banks, 0, 'auto') * share;
      for (let i = p * width; i < (p + 1) * width; i++) banks.loans.balance[i] = (banks.loans.balance[i] as number) * (1 - share);
      createIndustryCredit(model).step(banks, {}, paid, new Float64Array(paid.length));
      return banks.record[p];
    };
    expect(run(0.5)).toBe(run(0));
  });

  it('never carries more funded allowance than principal after sharp runoff', () => {
    const { banks, month } = fresh();
    const p = bookAt('auto');
    const width = banks.loans.tiers * banks.loans.buckets;
    banks.loans.remTerm.fill(1, p * width, (p + 1) * width);
    const loans = new Float64Array(B * model.count);
    loans[p] = 1000;
    month.resolve(banks, { ...quiet, loanOriginations: loans });
    expect(banks.allowance[p]).toBeLessThanOrEqual(owed(banks, 0, 'auto'));
    expect(industryFailures(model, banks)).toEqual([]);
  });

  it('takes simple misses only from payers left after troubled entries, like the player', () => {
    const { banks } = fresh();
    const credit = createIndustryCredit(model);
    const run = () => credit.step(banks, {}, new Float64Array(B * model.count), new Float64Array(B * model.count));
    run();
    banks.late.fill(0);
    const p = bookAt('auto');
    const held = owed(banks, 0, 'auto');
    run();
    const late = stages(banks, 0, 'auto');
    expect(late[LATE.troubled]).toBeGreaterThan(0);
    expect(late[LATE.missed]).toBeCloseTo((held - (late[LATE.troubled] as number)) * (model.credit.late[p] as number), 6);
  });

  it('retires arrears and releases the full funded reserve on final runoff', () => {
    const { banks, month } = fresh();
    month.resolve(banks, quiet);
    const p = bookAt('auto');
    expect(banks.allowance[p]).toBeGreaterThan(0);
    expect(sum(stages(banks, 0, 'auto'))).toBeGreaterThan(0);
    const width = banks.loans.tiers * banks.loans.buckets;
    banks.loans.remTerm.fill(1, p * width, (p + 1) * width);
    month.resolve(banks, { ...quiet, loanOriginations: new Float64Array(B * model.count) });
    expect(owed(banks, 0, 'auto')).toBeCloseTo(0, 5);
    expect.soft(banks.allowance[p]).toBeCloseTo(0, 5);
    expect(sum(stages(banks, 0, 'auto'))).toBeCloseTo(0, 5);
    expect(industryFailures(model, banks)).toEqual([]);
  });

  it('reads the model for the product each book names, over the seasoning buckets', () => {
    expect(model.credit.products).toBe(B);
    expect(model.credit.buckets).toBe(model.buckets);
    for (const book of model.books) expect(loanProducts.some((product) => product.id === industryConfig.books[book.id]?.product), book.id).toBe(true);
    const unknown = { ...industryConfig, books: { ...industryConfig.books, mortgage: { ...(industryConfig.books.mortgage as IndustryConfig['books'][string]), product: 'nothing' } } };
    expect(() => build(FIXTURE_BANKS, unknown)).toThrow(/names the loan product nothing/);
    const { mortgage: _mortgage, ...fewer } = settings.lumpy.averageLoan;
    void _mortgage;
    expect(() => build(FIXTURE_BANKS, { ...industryConfig, behavior: { ...industryConfig.behavior, credit: { ...settings, lumpy: { ...settings.lumpy, averageLoan: fewer } } } })).toThrow(/no size of an ordinary loan for the book mortgage/);
  });

  it('sets each bank’s record, and its peers’, from what it reported the first month', () => {
    const { banks: s, month } = fresh();
    expect(s.creditMonths).toBe(0);
    expect(Array.from(s.record).every((record) => record === 1)).toBe(true);
    month.resolve(s, quiet);
    expect(s.creditMonths).toBe(1);
    // Alder lost 0.6% a year on business loans and Birch 0.4%, and the model expects no more of Alder's than of Birch's: Alder's record is the higher.
    const [alder, birch] = [s.record[bookAt('ci')] as number, s.record[B + bookAt('ci')] as number];
    expect(alder).toBeGreaterThan(1.3 * birch);
    expect(birch).toBeGreaterThan(settings.record.lowest);
    // A book it reported no loss on takes the lowest record there is; a book it does not hold keeps 1.
    expect(s.record[bookAt('creOffice')]).toBeCloseTo(settings.record.lowest, 6);
    expect(s.record[bookAt('card')]).toBe(1);
    // The banks of a size together: Birch is alone in its group, whose record is its own; Alder's group has a new bank that has lost nothing yet.
    expect(s.peerRecord[B + bookAt('ci')]).toBeCloseTo(birch, 2);
    expect(s.peerRecord[bookAt('ci')]).toBeLessThan(alder);
    expect(s.peerRecord[bookAt('ci')]).toBeGreaterThan(0.5 * alder);
    // The economy the records were measured in is kept, and what the model then expected of each book.
    expect(Array.from(s.startCycle).every((cycle) => cycle === 0)).toBe(true);
    expect(s.referenceLoss[bookAt('ci')]).toBeGreaterThan(0);
    expect(s.bookChargeOffs[bookAt('ci')]).toBeGreaterThan(0);
    expect(sum(s.bookChargeOffs)).toBeCloseTo(sum([0, 1, 2, 3].map((bank) => lostBy(s, bank))), -1);
  });

  it('starts each book’s loans by stage where its own rate of loss puts them, and adds what it reported past due beyond that', () => {
    const plain = fresh();
    plain.month.resolve(plain.banks, quiet);
    // The first month's charge-offs are a twelfth of what the bank reported for the year.
    expect(lostBy(plain.banks, 0)).toBeCloseTo(((300 * 0.001 + 200 * 0.006 + 100 * 0.008) * M) / 12, -4);
    // A bank that reported far more past due than its losses account for: the rest is behind without being on its way to a loss.
    const reported = build(withValues(0, { pastDue30Ci: 0.05, pastDue90Ci: 0.01, nonaccrualCi: 0.03, pastDue90Auto: 0.02 }));
    const more = fresh(reported);
    more.month.resolve(more.banks, quiet);
    expect(lostBy(more.banks, 0)).toBeCloseTo(lostBy(plain.banks, 0), -4);
    const [was, now] = [stages(plain.banks, 0, 'ci'), stages(more.banks, 0, 'ci', reported)];
    // (A month has passed: most of those behind for a missed payment have caught up, and a ninth of the collateral has been sold.)
    expect(now[LATE.missed]).toBeGreaterThan(2 * (was[LATE.missed] as number));
    expect(now[LATE.liquidation]).toBeGreaterThan(5 * (was[LATE.liquidation] as number));
    // Fewer of its loans are paying, so a few fewer fall into trouble.
    expect((now[LATE.troubled] as number) / (was[LATE.troubled] as number)).toBeGreaterThan(0.9);
    expect(now[LATE.troubled]).toBeLessThan(was[LATE.troubled] as number);
    expect(sum(now)).toBeLessThan(0.1 * owed(more.banks, 0, 'ci', reported));
    expect(sum(now)).toBeGreaterThan(0.04 * owed(more.banks, 0, 'ci', reported));
    // The same of its auto loans: what it reported 90 days late beyond its own rate of loss is cars waiting to be sold, and it charges off no more for them.
    expect(stages(more.banks, 0, 'auto', reported)[LATE.liquidation]).toBeGreaterThan(5 * (stages(plain.banks, 0, 'auto')[LATE.liquidation] as number));
    more.month.resolve(more.banks, quiet);
    plain.month.resolve(plain.banks, quiet);
    expect(lostBy(more.banks, 0) / lostBy(plain.banks, 0)).toBeGreaterThan(0.9);
    expect(lostBy(more.banks, 0) / lostBy(plain.banks, 0)).toBeLessThan(1.1);
    expect(industryFailures(reported, more.banks)).toEqual([]);
  });

  it('shows what is behind as reported before a month is played, and by stage after', () => {
    const reported = build(withValues(0, { pastDue30Mortgage: 0.02, nonaccrualMortgage: 0.01 }));
    const { banks: s, month } = fresh(reported);
    const before = bankFigures(reported, s, 0);
    expect(before.pastDueShare).toBeCloseTo((0.02 * 300) / 650, 9);
    expect(before.noncurrentShare).toBeCloseTo((0.01 * 300) / 650, 9);
    expect(before.standards).toBe(3);
    if (before.pastDueShare === null || before.noncurrentShare === null) throw new Error('expected loans outstanding');
    month.resolve(s, quiet);
    const after = bankFigures(reported, s, 0);
    expect(after.pastDueShare).toBeGreaterThan(0.5 * before.pastDueShare);
    // Its other books reported nothing past due: they have what their own losses put behind.
    expect(after.noncurrentShare).toBeGreaterThan(0.9 * before.noncurrentShare);
    expect(after.noncurrentShare).toBeLessThan(2 * before.noncurrentShare);
  });

  it('keeps a bank’s record for the economy it was earned in, and takes what a downturn adds from the model', () => {
    const run = (cycle: number, months = 15) => {
      const made = fresh();
      const conditions = createBookConditions(model.credit);
      const lost = [0, 0];
      for (let i = 0; i < months; i++) {
        conditions.cycle.fill(i === 0 ? 0 : cycle);
        made.month.resolve(made.banks, { ...quiet, credit: { conditions } });
        if (i >= months - 3) {
          lost[0] = (lost[0] as number) + lostBy(made.banks, 0);
          lost[1] = (lost[1] as number) + lostBy(made.banks, 1);
        }
      }
      return { lost, banks: made.banks };
    };
    const calm = run(0);
    const slump = run(1.2);
    const boom = run(-1);
    // A downturn: each loses several times what it did, and the office loans Alder never lost a dollar on lose with the rest.
    expect((slump.lost[0] as number) / (calm.lost[0] as number)).toBeGreaterThan(2);
    expect((slump.lost[1] as number) / (calm.lost[1] as number)).toBeGreaterThan(1.5);
    const office = (s: IndustryState) => sum(stages(s, 0, 'creOffice'));
    expect(office(slump.banks)).toBeGreaterThan(2 * office(calm.banks));
    // Good years take losses down in proportion, never below nothing.
    expect(boom.lost[0]).toBeLessThan(0.7 * (calm.lost[0] as number));
    expect(boom.lost[0]).toBeGreaterThan(0);
    // The allowance looks through to part of what the model now expects.
    const allowance = (s: IndustryState) => s.sheet[model.sheet.allowance] as number;
    expect(allowance(slump.banks)).toBeGreaterThan(allowance(calm.banks));
    expect(industryFailures(model, slump.banks)).toEqual([]);
  });

  it('lets a record above its peers’ fade sooner than one below', () => {
    // Two banks of a size with the same books: one lost three times what the other did.
    const twin: FixtureBank = { ...(FIXTURE_BANKS[0] as FixtureBank), name: 'Aspen Bank', values: { ...(FIXTURE_BANKS[0] as FixtureBank).values, chargeOffCi: 0.002 } };
    const pair = build([FIXTURE_BANKS[0] as FixtureBank, twin]);
    const { banks: s, month } = fresh(pair);
    month.resolve(s, quiet);
    const ci = bookAt('ci', pair);
    const norm = s.peerRecord[ci] as number;
    const [high, low] = [s.record[ci] as number, s.record[B + ci] as number];
    expect(high).toBeGreaterThan(norm);
    expect(low).toBeLessThan(norm);
    // Their group's record is what the two lost together against what the model expects of the two.
    expect(norm).toBeCloseTo((high + low) / 2, 1);
    for (let i = 0; i < 12; i++) month.resolve(s, quiet);
    const { above, below } = settings.record.fadePerYear;
    expect(((s.record[ci] as number) - norm) / (high - norm)).toBeCloseTo((1 - above / 12) ** 12, 2);
    expect((norm - (s.record[B + ci] as number)) / (norm - low)).toBeCloseTo((1 - below / 12) ** 12, 2);
  });

  it('loses loan by loan where a book has few loans, the same way for the same draws', () => {
    // A bank with $3 million of office loans, each of them $2.5 million: in most months none is in trouble, and when one is it is the whole loan.
    const small = build(withValues(0, { loanCreOffice: 3 * M, chargeOffCreOffice: 0.02 }));
    const office = bookAt('creOffice', small);
    const played = (seed: string) => {
      const { banks: s, month } = fresh(small);
      const troubled: number[] = [];
      const env: IndustryCreditEnv = {};
      for (let i = 0; i < 60; i++) {
        month.resolve(s, { ...quiet, credit: { ...env, rng: (bank) => derivedRng(parseSeed(seed), 'agents', bank, i) } });
        troubled.push(s.late[office * LATE_SLOTS + LATE.troubled] as number);
      }
      return { troubled, s };
    };
    const a = played('LUMPS-1');
    const again = played('LUMPS-1');
    const other = played('LUMPS-2');
    expect(a.troubled).toEqual(again.troubled);
    expect(a.troubled).not.toEqual(other.troubled);
    // Nothing most months; a whole loan when it comes.
    expect(a.troubled.filter((amount) => amount === 0).length).toBeGreaterThan(40);
    const hits = [...a.troubled, ...other.troubled].filter((amount) => amount > 0);
    expect(hits.length).toBeGreaterThan(0);
    for (const amount of hits) expect(amount).toBeGreaterThan(1 * M);
    // Without draws the same book takes the expected figure every month: a little, always.
    const even = fresh(small);
    even.month.resolve(even.banks, quiet);
    even.month.resolve(even.banks, quiet);
    const expected = even.banks.late[office * LATE_SLOTS + LATE.troubled] as number;
    expect(expected).toBeGreaterThan(0);
    expect(expected).toBeLessThan(0.1 * M);
    // A book of many loans takes the expected figure whatever is drawn.
    const big = fresh();
    const drawn = fresh();
    big.month.resolve(big.banks, quiet);
    drawn.month.resolve(drawn.banks, { ...quiet, credit: { rng: (bank) => derivedRng(parseSeed('LUMPS-3'), 'agents', bank, 0) } });
    expect(stages(drawn.banks, 1, 'card')).toEqual(stages(big.banks, 1, 'card'));
    expect(industryFailures(small, a.s)).toEqual([]);
  });

  it('tightens with lenders everywhere and with its own losses, and lends less to weaker borrowers for it', () => {
    const { banks: s, month } = fresh();
    const calm = fresh();
    const { standards } = settings;
    const tightening = { consumer: 0.5, business: 0.5, commercialRealEstate: 0.5 };
    for (let i = 0; i < 24; i++) {
      month.decide(s, rates, undefined, tightening);
      month.resolve(s, quiet);
      calm.month.decide(calm.banks, rates, undefined, null);
      calm.month.resolve(calm.banks, quiet);
    }
    // Half of lenders tightening: half a level, nearly all of the way there after two years.
    // (Both a little more, for charge-offs standing a shade over where they started as its young loans season.)
    const own = (calm.banks.standards[0] as number) - 3;
    expect(own).toBeGreaterThanOrEqual(0);
    expect(own).toBeLessThan(0.2);
    expect((s.standards[0] as number) - (calm.banks.standards[0] as number)).toBeGreaterThan(standards.perTightening * 0.5 * 0.85);
    expect((s.standards[0] as number) - (calm.banks.standards[0] as number)).toBeLessThan(standards.perTightening * 0.5 * 1.1);
    // It approves less of what comes to it, and what it lends goes to stronger tiers: the book's mix follows by what is lent each month.
    expect(calm.banks.appetite[0]).toBeGreaterThan(0.97);
    expect(calm.banks.appetite[0]).toBeLessThanOrEqual(1);
    expect(s.appetite[0]).toBeLessThan((calm.banks.appetite[0] as number) - 0.03);
    const mix = (banks: IndustryState, id: string) => Array.from(banks.tierMix.subarray(bookAt(id) * TIERS, (bookAt(id) + 1) * TIERS));
    expect(sum(mix(s, 'auto'))).toBeCloseTo(1, 5);
    expect(mix(s, 'auto')[4]).toBeLessThan(mix(calm.banks, 'auto')[4] as number);
    expect(mix(s, 'auto')[0]).toBeGreaterThan(mix(calm.banks, 'auto')[0] as number);
    // The loans made on tighter standards default less.
    expect(s.risk[bookAt('auto')]).toBeLessThan(0);
    expect(s.risk[bookAt('auto')]).toBeGreaterThan(Math.log(standardsAt(model, 4, (entry) => entry.pdMultiplier) / standardsAt(model, 3, (entry) => entry.pdMultiplier)));
    expect(calm.banks.risk[bookAt('auto')]).toBeCloseTo(0, 1);
    expect(s.risk[bookAt('auto')]).toBeLessThan((calm.banks.risk[bookAt('auto')] as number) - 0.02);
    expect(owed(s, 0, 'auto')).toBeLessThan(owed(calm.banks, 0, 'auto'));
    // The move is bounded, whatever lenders do.
    const far = fresh();
    for (let i = 0; i < 60; i++) far.month.decide(far.banks, rates, undefined, { consumer: 5, business: 5, commercialRealEstate: 5 });
    expect(far.banks.standards[0]).toBeCloseTo(3 + standards.mostMove, 2);
    expect(far.banks.standards[1]).toBeLessThanOrEqual(tiersConfig.standards.length);
    // What a level approves of each tier, between two whole levels.
    const out = new Float64Array(TIERS);
    const half = approvedMix(model, 0, 3.5, out);
    expect(sum(out)).toBeCloseTo(1, 12);
    expect(half).toBeLessThan(approvedMix(model, 0, 3, new Float64Array(TIERS)));
    expect(half).toBeGreaterThan(approvedMix(model, 0, 4, new Float64Array(TIERS)));
  });

  it('values collateral by what prices have done since loans of each age were made', () => {
    // House prices that fell by a fifth over the last two years, flat before; other prices at their ordinary pace throughout.
    const source = (fall: number) => ({
      value: (series: number, monthsAgo: number) => {
        if (series === SERIES.housePrices) return monthsAgo >= 24 ? 100 : 100 * (1 - fall * (1 - monthsAgo / 24));
        return 100 * (1.03 ** (1 / 12)) ** -monthsAgo;
      },
    });
    const run = (fall: number) => {
      const made = fresh();
      let lost = 0;
      for (let i = 0; i < 18; i++) {
        made.month.resolve(made.banks, { ...quiet, credit: { source: source(fall), historyMonths: 240 } });
        if (i >= 12) lost += made.banks.bookChargeOffs[bookAt('mortgage')] as number;
      }
      return lost;
    };
    expect(run(0.2)).toBeGreaterThan(1.3 * run(0));
  });
});

describe('the tail of a downturn', () => {
  // Four community banks of a size with Alder's books: Aspen lost sixteen times what the others did on its office loans.
  const alder = FIXTURE_BANKS[0] as FixtureBank;
  const like = (name: string, values: Record<string, number>): FixtureBank => ({ ...alder, name, values: { ...alder.values, ...values } });
  const four = [like('Aspen Bank', { chargeOffCreOffice: 0.008 }), like('Beech Bank', { chargeOffCreOffice: 0.0005 }), like('Cypress Bank', { chargeOffCreOffice: 0.0005 }), like('Elm Bank', { chargeOffCreOffice: 0.0005 })];
  const withCredit = (credit: Partial<IndustryConfig['behavior']['credit']>): IndustryConfig => ({ ...industryConfig, behavior: { ...industryConfig.behavior, credit: { ...settings, ...credit } } });
  /** Every bank's weight 1: what the economy adds is the model's, bank by bank. */
  const flat = withCredit({ record: { ...settings.record, standing: { lowest: 1, highest: 1 } }, concentration: { perMultiple: 0, highest: 1 } });
  const parts = { runs: bankConfig.runs, borrowing: bankConfig.borrowing, capital: capitalConfig, loans: loanProducts };
  const concentration = { guidance: creditConfig.concentration, books: examsConfig.otherBanks };
  /**
   * What the economy adds to each bank's loans falling into trouble on a book in a month: a calm month, then the same banks in a
   * calm month and in a slump, the difference.
   */
  const added = (of: IndustryModel, id: string, funded = false) => {
    const troubled = (cycle: number) => {
      const s = createIndustryState(of, rates);
      const month = createIndustryMonth(of, funded ? { ...parts, concentration } : undefined);
      const conditions = createBookConditions(of.credit);
      month.resolve(s, { ...quiet, credit: { conditions } });
      conditions.cycle.fill(cycle);
      month.resolve(s, { ...quiet, credit: { conditions } });
      return Array.from({ length: of.count }, (_, b) => s.late[(b * of.books.length + bookAt(id, of)) * LATE_SLOTS + LATE.troubled] as number);
    };
    const calm = troubled(0);
    return troubled(1.2).map((value, b) => value - (calm[b] as number));
  };

  it('spreads what a downturn adds by each bank’s standing against its peers, the industry’s book taking what the model adds', () => {
    const real = build(four);
    const plain = build(four, flat);
    const [spread, even] = [added(real, 'creOffice'), added(plain, 'creOffice')];
    // Together they take what the model adds, as they would with every weight 1.
    expect(sum(spread) / sum(even)).toBeCloseTo(1, 9);
    // Aspen takes more than the model's figure and the others less: the spread comes out of the middle.
    expect((spread[0] as number) / (even[0] as number)).toBeGreaterThan(1.5);
    for (const b of [1, 2, 3]) expect((spread[b] as number) / (even[b] as number)).toBeLessThan(1);
    // By their standing: Aspen's record over its group's, against the others' held at the least weight.
    const s = createIndustryState(real, rates);
    createIndustryMonth(real).resolve(s, quiet);
    const ci = bookAt('creOffice', real);
    const norm = s.peerRecord[ci] as number;
    const standing = (s.record[ci] as number) / norm;
    expect(standing).toBeGreaterThan(settings.record.standing.lowest);
    expect((s.record[real.books.length + ci] as number) / norm).toBeLessThan(settings.record.standing.lowest);
    const weight = Math.min(settings.record.standing.highest, standing) / settings.record.standing.lowest;
    expect((spread[0] as number) / (even[0] as number) / ((spread[1] as number) / (even[1] as number))).toBeCloseTo(weight, 6);
    // With the old cap at twice its peers' Aspen took less.
    const capped = build(four, withCredit({ record: { ...settings.record, standing: { ...settings.record.standing, highest: 2 } } }));
    expect(standing).toBeGreaterThan(2);
    const held = added(capped, 'creOffice');
    expect((held[0] as number) / sum(held)).toBeLessThan((spread[0] as number) / sum(spread));
    // A book the economy adds nothing to is left as it was.
    const same = added(real, 'card');
    expect(sum(same)).toBe(0);
  });

  it('adds more to a bank heavy in commercial real estate past the guidance, where its capital is measured', () => {
    // Beech holds nine times Alder's office loans against the same capital (more large certificates fund them): about 1.4 times the guidance.
    const heavy = [like('Aspen Bank', { chargeOffCreOffice: 0.002 }), like('Beech Bank', { chargeOffCreOffice: 0.002, loanCreOffice: 450 * M, depTimeLarge: 450 * M })];
    const real = build(heavy);
    const plain = build(heavy, flat);
    const [with_, without] = [added(real, 'creOffice', true), added(real, 'creOffice')];
    const even = added(plain, 'creOffice', true);
    // Measured as examiners measure it, on capital as the month of the slump opens: over three times total capital.
    const s = createIndustryState(real, rates);
    createIndustryMonth(real, { ...parts, concentration }).resolve(s, quiet);
    const regulatory = createIndustryCapital(real, capitalConfig);
    const times = createConcentrationMeasure(real, creditConfig.concentration, examsConfig.otherBanks)(s, 1, regulatory.measure(s, 1).totalCapital);
    expect(times).toBeGreaterThan(1.3);
    expect(times).toBeLessThan(1.5);
    expect(createConcentrationMeasure(real, creditConfig.concentration, examsConfig.otherBanks)(s, 0, regulatory.measure(s, 0).totalCapital)).toBeLessThan(1);
    // Beech's weight is 1 + perMultiple for each multiple past the guidance; Aspen's 1. Together they still take the model's figure.
    const { perMultiple, highest } = settings.concentration;
    const multiple = Math.min(highest, 1 + perMultiple * (times - 1));
    expect((with_[1] as number) / (even[1] as number) / ((with_[0] as number) / (even[0] as number))).toBeCloseTo(multiple, 6);
    expect(sum(with_) / sum(even)).toBeCloseTo(1, 9);
    // Built without the banks' capital, the month spreads by standing alone.
    expect((without[1] as number) / (even[1] as number) / ((without[0] as number) / (even[0] as number))).toBeCloseTo(1, 6);
    // Only books of construction and commercial real estate: business loans are spread by standing alone.
    const business = added(real, 'ci', true);
    const businessEven = added(plain, 'ci', true);
    expect((business[1] as number) / (businessEven[1] as number) / ((business[0] as number) / (businessEven[0] as number))).toBeCloseTo(1, 6);
  });

  it('lets a bad record fade more slowly while the economy is bad', () => {
    const twin: FixtureBank = { ...alder, name: 'Aspen Bank', values: { ...alder.values, chargeOffCi: 0.002 } };
    const pair = build([alder, twin]);
    const ci = bookAt('ci', pair);
    const faded = (stress: number) => {
      const s = createIndustryState(pair, rates);
      const month = createIndustryMonth(pair);
      const conditions = createBookConditions(pair.credit);
      month.resolve(s, { ...quiet, credit: { conditions } });
      const start = s.record[ci] as number;
      conditions.stress = stress;
      for (let i = 0; i < 12; i++) month.resolve(s, { ...quiet, credit: { conditions } });
      return ((s.record[ci] as number) - (s.peerRecord[ci] as number)) / (start - (s.peerRecord[ci] as number));
    };
    const { above, aboveInSevere } = settings.record.fadePerYear;
    expect(faded(0)).toBeCloseTo((1 - above / 12) ** 12, 2);
    expect(faded(1)).toBeCloseTo((1 - aboveInSevere / 12) ** 12, 2);
    expect(faded(0.5)).toBeCloseTo((1 - (above + aboveInSevere) / 2 / 12) ** 12, 2);
  });
});

describe('the banks’ credit in a game', () => {
  const config = bankConfig;
  const engine = createEngine(config, { checkInvariants: true, assets: { ...fixtureAssets(), industry: industryFixture() } });
  const $ = money.fromDollars;
  const setup: NewGameSetup = { seed: 'BANKS-1', bankName: 'Cedar Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), style: 'handsOn' };

  it('plays the banks through the economy, the same from the same seed', () => {
    const play = (seed: string) => {
      const game = engine.newGame({ ...setup, seed });
      engine.advance(game, { target: { months: 24 }, stopOn: [] });
      return game;
    };
    const a = play('BANKS-1');
    const banks = a.industry as IndustryState;
    expect(banks.creditMonths).toBe(24);
    expect(sum(banks.late)).toBeGreaterThan(0);
    expect(Array.from(banks.record).every((record) => record >= settings.record.lowest - 1e-6 && record <= settings.record.highest + 1e-6)).toBe(true);
    expect(engine.hash(play('BANKS-1'))).toBe(engine.hash(a));
    expect(engine.hash(play('BANKS-2'))).not.toBe(engine.hash(a));
    // A save carries all of it.
    const loaded = engine.load(engine.save(a));
    expect(engine.hash(loaded)).toBe(engine.hash(a));
    engine.advanceMonth(loaded);
    engine.advanceMonth(a);
    expect(engine.hash(loaded)).toBe(engine.hash(a));
  });

});
