import { bankConfig, cohortsConfig, depositBehaviorConfig, industryConfig, loanProducts, macroModelConfig, creditConfig, tiersConfig, type IndustryConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { filings } from '../src/corporate/comparables';
import {
  depositAnchors,
  bankAssets,
  bankDeposits,
  bankFigures,
  benchmarkRate,
  bookIndex,
  bookReference,
  buildIndustryModel, industryCreditParts,
  competitorsTable,
  createBookConditions,
  createEngine,
  createIndustryMonth,
  createIndustryState,
  industryDeposits,
  industryFailures,
  type IndustryModel,
  industryResults,
  industryStartChecks,
  type GameState,
  type IndustryState,
  industryStateProblem,
  industryTotals,
  LATE_SLOTS,
  marketRatesFromMacro,
  money,
  type NewGameSetup,
  NO_CYCLE,
  packSave,
  PEER_FIGURES,
  peerGroup,
  peerGroupOf,
  readSaveHeader,
  RESULT_AT,
  RESULT_LINES,
  RESULT_MONTHS,
  SAVE_VERSION,
  SaveError,
  TIER_SETS,
} from '../src/index';
import { LOAN_BOOKS } from '@denovo/data-schema';
import { FIXTURE_BANKS, industryFixture } from './industry-fixture';
import { fixtureAssets } from './macro-fixture';

const M = 1e6;
const { mixShift } = depositBehaviorConfig;
const WIDTHS = cohortsConfig.aiSeasoningBucketMonths;
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
/** With a set of cohorts for each credit tier, which the tests below lay out; a game keeps one set a book (see the last tests of the month). */
const build = (assets = industryFixture(), config: IndustryConfig = industryConfig, mergeTiers = false): IndustryModel => buildIndustryModel(config, tiersConfig, WIDTHS, assets, industryCreditParts({ credit: creditConfig, loanProducts, macro: macroModelConfig }), mergeTiers);
const model = build();
/** How far the business loans of a bank follow prime: less at a community bank. */
const ciShare = (bank: number): number => {
  const book = model.books.find((entry) => entry.id === 'ci') as IndustryModel['books'][number];
  return model.banks[bank]?.flags.communityBank ? book.communityFloatingShare : book.floatingShare;
};
const state = createIndustryState(model, rates);
const T = model.tiers;
const K = model.buckets;
const B = model.books.length;
const L = model.sheet.count;
const bookAt = (id: string) => model.books.findIndex((book) => book.id === id);
const line = (s: IndustryState, bank: number, column: string) => s.sheet[bank * L + model.sheet.columns.indexOf(column)] as number;
/** A book's cells for one bank, as tier × bucket. */
const cells = (s: IndustryState, bank: number, book: string, of: 'balance' | 'coupon' | 'spread' | 'remTerm' = 'balance') => {
  const start = (bank * B + bookAt(book)) * T * K;
  return Array.from({ length: T }, (_, t) => Array.from(s.loans[of].subarray(start + t * K, start + (t + 1) * K)));
};
const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);
const tierShares = (bank: number, set: (typeof TIER_SETS)[number]) => Array.from(model.tierShare.subarray((bank * TIER_SETS.length + TIER_SETS.indexOf(set)) * T, (bank * TIER_SETS.length + TIER_SETS.indexOf(set) + 1) * T));

describe('the industry model', () => {
  it('reads every bank, balance sheet line and loan book of the seeds', () => {
    expect(model.count).toBe(4);
    expect(model.banks.map((bank) => bank.name)).toEqual(['Alder Bank', 'Birch National Bank', 'Cedar Bank', 'Dogwood Branch']);
    expect(L).toBe(59);
    expect(B).toBe(25);
    expect(model.buckets).toBe(WIDTHS.length + 1);
    expect(model.bucketAge).toEqual([3, 9, 18, 30, 48, 60 + industryConfig.openBucketExtraMonths]);
    expect(Array.from(model.established)).toEqual([1, 1, 0, 0]);
    expect(Array.from(model.filed)).toEqual([1, 1, 1, 0]);
    const mortgage = model.books[bookAt('mortgage')];
    expect(mortgage).toMatchObject({ termMonths: 360, floating: false, floatingBenchmark: null, fixedBenchmark: 'mortgage30y', resetBucket: -1, tierSet: 0 });
    expect(model.books[bookAt('ci')]).toMatchObject({ floating: true, floatingBenchmark: 'prime', fixedBenchmark: 'ust5y', tierSet: 1 });
    // Commercial real estate loans have their rate set again five years on: as they leave the bucket that ends there.
    expect(model.books[bookAt('creOffice')]).toMatchObject({ resetMonths: 60, resetShare: 1, resetBucket: 4, fixedBenchmark: 'ust5y' });
  });

  it('refuses a book whose loans reset at an age where no seasoning bucket ends', () => {
    const office = industryConfig.books.creOffice as IndustryConfig['books'][string];
    const odd: IndustryConfig = { ...industryConfig, books: { ...industryConfig.books, creOffice: { ...office, fixed: { benchmark: 'ust5y', resetMonths: 48 } } } };
    expect(() => build(industryFixture(), odd)).toThrow(/creOffice resets at 48 months/);
  });

  it('puts a bank in the credit tiers its standards approve', () => {
    for (const bank of [0, 1, 2, 3]) for (const set of TIER_SETS) expect(sum(tierShares(bank, set))).toBeCloseTo(1, 12);
    // Standard lending: applicants times the approval rate of level 3, tier by tier.
    const { applicantMix } = tiersConfig.consumer;
    const approval = tiersConfig.standards[2]?.approval ?? [];
    const weights = applicantMix.map((mix, t) => mix * (approval[t] ?? 0));
    tierShares(0, 'consumer').forEach((share, t) => expect(share).toBeCloseTo((weights[t] ?? 0) / sum(weights), 12));
    // Half way between tight and very tight: fewer loans in the weakest tiers than at standard.
    const tight = tierShares(1, 'commercial');
    const standard = tierShares(0, 'commercial');
    expect(tight[4]).toBeLessThan(standard[4] as number);
    expect(tight[0]).toBeGreaterThan(standard[0] as number);
    // Level 4.5 approves the weakest tier at the rate half way between levels 4 and 5.
    const approved = ((tiersConfig.standards[3]?.approval[4] ?? 0) + (tiersConfig.standards[4]?.approval[4] ?? 0)) / 2;
    const mix = tiersConfig.commercial.applicantMix;
    const all = mix.map((share, t) => share * (((tiersConfig.standards[3]?.approval[t] ?? 0) + (tiersConfig.standards[4]?.approval[t] ?? 0)) / 2));
    expect(tight[4]).toBeCloseTo(((mix[4] ?? 0) * approved) / sum(all), 12);
  });

  it('prices the tiers around what the bank earns on the book', () => {
    for (const set of TIER_SETS) {
      const s = TIER_SETS.indexOf(set);
      const adds = Array.from(model.tierRateAdd.subarray(s * T, (s + 1) * T));
      expect(sum(adds.map((add, t) => add * (tierShares(0, set)[t] as number)))).toBeCloseTo(0, 12);
      expect((adds[4] as number) - (adds[0] as number)).toBeCloseTo((tiersConfig[set].rateAdd[4] as number) - (tiersConfig[set].rateAdd[0] as number), 12);
    }
  });

  it('reads what a bank earns on securities and pays on deposits from a full year of income, and gives a new bank its peers', () => {
    expect(model.securitiesYield[0]).toBeCloseTo(3 / 100, 12);
    expect(model.securitiesYield[1]).toBeCloseTo(70 / 2000, 12);
    // Cedar opened this year and Dogwood has no securities: both take the median of the two banks that can show a yield.
    expect(model.securitiesYield[2]).toBeCloseTo((0.03 + 0.035) / 2, 12);
    expect(model.securitiesYield[3]).toBeCloseTo(0.0325, 12);
    const D = model.sheet.deposits.length;
    const paid = (bank: number, column: string) => model.depositRate[bank * D + model.sheet.deposits.findIndex((entry) => model.sheet.columns[entry.line] === column)];
    expect(paid(0, 'depNoninterest')).toBe(0);
    expect(paid(0, 'depInterestChecking')).toBeCloseTo(1 / 100, 12);
    // Savings and money market accounts share one line of interest, and so one rate.
    expect(paid(0, 'depSavings')).toBeCloseTo(4 / 200, 12);
    expect(paid(0, 'depMoneyMarket')).toBeCloseTo(4 / 200, 12);
    expect(paid(0, 'depTimeLarge')).toBeCloseTo(7 / 200, 12);
    expect(paid(1, 'depForeign')).toBeCloseTo(9 / 300, 12);
    // Cedar's two months of interest are not a year's: it pays its peers' cost of deposits.
    expect(paid(2, 'depMoneyMarket')).toBeCloseTo(0.021, 6);
    expect(paid(2, 'depNoninterest')).toBe(0);
  });

  it('refuses seeds and config that do not describe each other', () => {
    expect(() => build(industryFixture({ without: ['loanAuto'] }))).toThrow(/no column loanAuto/);
    expect(() => build(industryFixture({ without: ['yieldCard'] }))).toThrow(/no column yieldCard/);
    const { auto: _auto, ...fewer } = industryConfig.books;
    void _auto;
    expect(() => build(industryFixture(), { ...industryConfig, books: fewer })).toThrow(/no entry for the loan book auto/);
    expect(() => build(industryFixture(), { ...industryConfig, books: { ...industryConfig.books, yachts: industryConfig.books.auto as IndustryConfig['books'][string] } })).toThrow(/yachts/);
    expect(() => build(industryFixture(), { ...industryConfig, lines: { ...industryConfig.lines, cash: 'vault' } })).toThrow(/vault as cash/);
    expect(() => build(industryFixture(), { ...industryConfig, lines: { ...industryConfig.lines, deposits: industryConfig.lines.deposits.slice(1) } })).toThrow(/depNoninterest/);
    expect(() => buildIndustryModel(industryConfig, tiersConfig, [6, 6, 12], industryFixture(), industryCreditParts({ credit: creditConfig, loanProducts, macro: macroModelConfig }))).toThrow(/buckets/);
    const assets = industryFixture();
    expect(() => build({ ...assets, banks: { ...assets.banks, banks: assets.banks.banks.slice(1) } })).toThrow(/lists 3 banks and the seeds 4/);
  });
});

describe('the industry at the start', () => {
  it('gives every bank the balance sheet of its filing, and every bank ties', () => {
    expect(industryFailures(model, state)).toEqual([]);
    expect(line(state, 0, 'loanMortgage')).toBe(300 * M);
    expect(line(state, 1, 'aoci')).toBe(-80 * M);
    expect(bankAssets(model, state, 0)).toBe((40 + 60 + 40 + 2 + 300 + 200 + 100 + 50 - 8 + 10 + 6) * M);
    expect(industryTotals(model, state)).toMatchObject({ banks: 4, loans: (650 + 6500 + 10) * M, debtSecurities: (100 + 2000 + 5) * M, allowance: 98.1 * M });
    expect(industryTotals(model, state).deposits).toBe((650 + 7800 + 26 + 50) * M);
  });

  it('lays each book out by credit tier and by the age its history shows', () => {
    const mortgage = cells(state, 0, 'mortgage');
    expect(sum(mortgage.flat())).toBeCloseTo(300 * M, 3);
    const shares = tierShares(0, 'consumer');
    mortgage.forEach((tier, t) => expect(sum(tier) / (300 * M)).toBeCloseTo(shares[t] as number, 9));
    const byBucket = Array.from({ length: K }, (_, k) => sum(mortgage.map((tier) => tier[k] as number)) / (300 * M));
    [0.1, 0.1, 0.2, 0.2, 0.2, 0.2].forEach((share, k) => expect(byBucket[k]).toBeCloseTo(share, 6));
    // Auto loans are all new; a book the bank does not hold has no cohorts at all.
    expect(sum(cells(state, 0, 'auto').map((tier) => tier[0] as number))).toBeCloseTo(100 * M, 3);
    expect(sum(cells(state, 0, 'card').flat())).toBe(0);
    // A book with no dated history sits in the oldest bucket.
    const office = cells(state, 0, 'creOffice');
    expect(sum(office.map((tier) => tier[K - 1] as number))).toBeCloseTo(50 * M, 3);
  });

  it('sets coupons to the bank’s yield by tier, with a spread over the index for floating books', () => {
    const mortgage = cells(state, 0, 'mortgage', 'coupon');
    const add = (set: number, t: number) => model.tierRateAdd[set * T + t] as number;
    mortgage.forEach((tier, t) => tier.forEach((coupon) => expect(coupon).toBeCloseTo(0.06 + add(0, t), 6)));
    // A book with no floating part is carried against no index: a loan's spread is its whole rate.
    cells(state, 0, 'mortgage', 'spread').forEach((tier, t) => tier.forEach((spread) => expect(spread).toBeCloseTo(0.06 + add(0, t), 6)));
    // The bank's own margin on a book: its yield over the floating part's index and the fixed part's benchmark.
    expect(state.bookSpread[0 * B + bookAt('mortgage')]).toBeCloseTo(0.06 - rates.mortgage30y, 6);
    expect(state.bookSpread[0 * B + bookAt('ci')]).toBeCloseTo(0.075 - rates.prime * ciShare(0) - benchmarkRate(rates, 'ust5y') * (1 - ciShare(0)), 6);
    const ci = cells(state, 0, 'ci', 'coupon');
    const ciSpread = cells(state, 0, 'ci', 'spread');
    ci.forEach((tier, t) => {
      expect(tier[0]).toBeCloseTo(0.075 + add(1, t), 6);
      // A floating book is carried against the share of its benchmark that its yield follows at the bank.
      expect(ciSpread[t]?.[0]).toBeCloseTo(0.075 + add(1, t) - rates.prime * ciShare(0), 6);
    });
    expect(ciShare(0)).toBeGreaterThan(0);
    expect(ciShare(0)).toBeLessThan(1);
    // Months left: the book's term less the age of the bucket, and never less than the floor.
    expect(cells(state, 0, 'mortgage', 'remTerm')[0]).toEqual(model.bucketAge.map((age) => 360 - age));
    expect(cells(state, 0, 'auto', 'remTerm')[0]?.[5]).toBe(industryConfig.minRemainingTermMonths);
  });

  it('starts loans and deposits where their rates stood in the bank’s latest quarters', () => {
    const drifted = FIXTURE_BANKS.map((bank, b) => (b === 0 ? { ...bank, values: { ...bank.values, yieldDriftResidential: 0.004, depositDriftSavings: -0.003 } } : bank));
    const now = build(industryFixture({ banks: drifted }));
    const s = createIndustryState(now, rates);
    // Alder's mortgages earned 6% over the year and 6.4% lately: that is what they pay at the start.
    expect(cells(s, 0, 'mortgage', 'coupon')[2]?.[0]).toBeCloseTo(0.064 + (now.tierRateAdd[2] as number), 6);
    expect(cells(s, 0, 'ci', 'coupon')[2]?.[0]).toBeCloseTo(cells(state, 0, 'ci', 'coupon')[2]?.[0] as number, 6);
    // Its savings and money market accounts, whose interest is one income line, cost 30 basis points less lately; other lines are as they were.
    const D = model.sheet.deposits.length;
    const at = (column: string) => model.sheet.deposits.findIndex((entry) => model.sheet.columns[entry.line] === column);
    for (const column of ['depSavings', 'depMoneyMarket']) expect(now.depositRate[at(column)]).toBeCloseTo((model.depositRate[at(column)] as number) - 0.003, 9);
    expect(now.depositRate[at('depTimeSmall')]).toBe(model.depositRate[at('depTimeSmall')]);
    expect(now.depositRate[1 * D + at('depSavings')]).toBe(model.depositRate[1 * D + at('depSavings')]);
    expect(s.depositOffered[at('depSavings')]).toBeCloseTo(now.depositRate[at('depSavings')] as number, 6);
  });

  it('dates each cohort’s rate by when its loans were made, about the bank’s own yield', () => {
    // Five years in which every rate stood two points lower until a year ago.
    const lower = { ...rates, prime: rates.prime - 0.02, mortgage30y: rates.mortgage30y - 0.02, curveYields: rates.curveYields.map((y) => y - 0.02) };
    const past = { months: 60, at: (monthsAgo: number) => (monthsAgo < 12 ? rates : lower) };
    const dated = createIndustryState(model, rates, past);
    // Alder's mortgages: a fifth each in the buckets beyond the first year, a tenth in each of the first two.
    const coupons = cells(dated, 0, 'mortgage', 'coupon')[2] as number[];
    const balances = cells(dated, 0, 'mortgage')[2] as number[];
    // Loans of the last year were made at today's rates, older ones two points lower.
    expect((coupons[0] as number) - (coupons[5] as number)).toBeCloseTo(0.02, 6);
    expect(coupons[1]).toBeCloseTo(coupons[0] as number, 6);
    expect(coupons[3]).toBeCloseTo(coupons[5] as number, 6);
    // Together they still pay what the bank reported for the book.
    expect(sum(coupons.map((coupon, k) => coupon * (balances[k] as number))) / sum(balances)).toBeCloseTo(0.06 + (model.tierRateAdd[2] as number), 6);
    // So the bank asks more of a new loan than its book pays: its margin stands over today's benchmark.
    expect(dated.bookSpread[bookAt('mortgage')] as number).toBeGreaterThan(state.bookSpread[bookAt('mortgage')] as number);
    expect((dated.bookSpread[bookAt('mortgage')] as number) + rates.mortgage30y + (model.tierRateAdd[2] as number)).toBeCloseTo(coupons[0] as number, 5);
    // Commercial real estate loans older than five years had their rate set again at some time in those five: a fifth of them in the last.
    const office = cells(dated, 0, 'creOffice', 'coupon')[2] as number[];
    const share = model.books[bookAt('creOffice')]?.communityFloatingShare ?? 0;
    expect((office[0] as number) - (office[5] as number)).toBeCloseTo(0.02 * (1 - share) * 0.8, 6);
    // A book with no fixed part named keeps one rate whenever its loans were made.
    const cards = cells(dated, 1, 'card', 'coupon')[2] as number[];
    expect(new Set(cards.map((coupon) => coupon.toFixed(6))).size).toBe(1);
  });

  it('shares the allowance among the books by what each is likely to lose', () => {
    const reserve = (bank: number, book: string) => state.allowance[bank * B + bookAt(book)] as number;
    const floor = industryConfig.allowance.minLossRateWeight;
    const weights = { mortgage: 300 * 0.001, ci: 200 * 0.006, auto: 100 * 0.008, creOffice: 50 * floor };
    const total = sum(Object.values(weights));
    for (const [book, weight] of Object.entries(weights)) expect(reserve(0, book)).toBeCloseTo((8 * M * weight) / total, 0);
    expect(sum(Array.from(state.allowance.subarray(0, B)))).toBeCloseTo(8 * M, 6);
    expect(reserve(0, 'card')).toBe(0);
    expect(sum(Array.from(state.allowance.subarray(3 * B, 4 * B)))).toBe(0);
  });

  it('spreads debt securities over when they mature, and gives an undated portfolio the industry’s spread', () => {
    const R = model.securitiesBuckets.length;
    const buckets = (bank: number) => Array.from(state.securities.subarray(bank * R, (bank + 1) * R));
    expect(buckets(0).map((amount) => Math.round(amount / M))).toEqual([10, 20, 30, 40, 0, 0]);
    expect(buckets(2).map((amount) => Math.round(amount / M))).toEqual([0, 0, 5, 0, 0, 0]);
    // Birch dates none of its $2,000M: it takes the spread of the dated holdings, weighted by size (Alder's 100 and Cedar's 5).
    const birch = buckets(1);
    expect(sum(birch)).toBeCloseTo(2000 * M, 3);
    expect(birch[2] as number / (2000 * M)).toBeCloseTo((30 + 5) / 105, 6);
    expect(state.securitiesYield[R]).toBeCloseTo(0.035, 6);
    expect(sum(buckets(3))).toBe(0);
  });

  it('catches a bank that does not tie, a book whose cohorts do not add up, and a balance below zero', () => {
    const broken = (change: (copy: IndustryState) => void): string[] => {
      const copy = structuredClone(state);
      change(copy);
      return industryFailures(model, copy);
    };
    const at = (bank: number, column: string) => bank * L + model.sheet.columns.indexOf(column);
    expect(broken((copy) => (copy.sheet[at(0, 'premises')] = 11 * M))).toEqual(['Alder Bank: assets differ from liabilities plus equity by $1000000']);
    expect(broken((copy) => (copy.loans.balance[(0 * B + bookAt('mortgage')) * T * K] = 0))[0]).toMatch(/^Alder Bank: mortgage cohorts add up to \$.* and the book is \$300000000$/);
    expect(broken((copy) => (copy.allowance[bookAt('ci')] = 0))[0]).toMatch(/^Alder Bank: the allowance by book adds up to/);
    expect(broken((copy) => (copy.securities[0] = 0))[0]).toMatch(/^Alder Bank: securities by maturity add up to/);
    const overdrawn = broken((copy) => {
      copy.sheet[at(1, 'depSavings')] = -5;
      copy.sheet[at(1, 'retainedEarnings')] = (copy.sheet[at(1, 'retainedEarnings')] as number) + 500 * M + 5;
    });
    expect(overdrawn).toEqual(['Birch National Bank: depSavings is $-5']);
    // Fifty cents is inside the dollar the books may be off by.
    expect(broken((copy) => (copy.sheet[at(0, 'premises')] = 10 * M + 0.5))).toEqual([]);
    // Only the first few failures are listed.
    expect(broken((copy) => copy.sheet.fill(1))).toHaveLength(5);
  });

  it('measures the seeded industry against the published figures', () => {
    const checks = Object.fromEntries(industryStartChecks(model, state).map((check) => [check.id, check]));
    expect(checks.institutions).toMatchObject({ value: 4, target: industryConfig.startChecks.institutions.target, pass: false });
    // Net interest income over average assets times the share of assets that earn interest today.
    const alder = { interest: (44 + 3 + 1.5 - 1 - 4 - 7 - 1.6) * M, earning: (780 * M * (40 + 100 + 2 + 650)) / 800 };
    const cedar = { interest: (0.4 + 2 - 3) * M, earning: (40 * M * (30 + 5 + 10)) / 45.9 };
    expect(checks.communityBankNetInterestMargin?.value).toBeCloseTo((alder.interest + cedar.interest) / (alder.earning + cedar.earning), 9);
    // One-time income leaves with its tax: Alder's 1 of gains was taxed at 3 over 14.9.
    const core = (11.9 - 1 * (1 - 3 / 14.9) + 100 - 6.6) * M;
    expect(checks.returnOnAssets?.value).toBeCloseTo(core / ((780 + 9000 + 40 + 60) * M), 9);
    const wide = build(industryFixture(), { ...industryConfig, startChecks: { ...industryConfig.startChecks, institutions: { target: 4, tolerance: 0 } } });
    expect(industryStartChecks(wide, state)[0]).toMatchObject({ id: 'institutions', pass: true });
  });
});

describe('a month of the banks', () => {
  const D = model.sheet.deposits.length;
  const R = RESULT_LINES.length;
  const Q = model.securitiesBuckets.length;
  const { behavior } = industryConfig;
  const depositAt = (column: string) => model.sheet.deposits.findIndex((entry) => model.sheet.columns[entry.line] === column);
  const quiet = { rates, cycle: NO_CYCLE, daysInMonth: 30, quarterEnd: false };
  const fresh = () => ({ banks: createIndustryState(model, rates), month: createIndustryMonth(model) });
  const result = (s: IndustryState, bank: number, id: keyof typeof RESULT_AT, monthsBack = 1) => s.results[((((s.resultsAt - monthsBack) % RESULT_MONTHS) + RESULT_MONTHS) % RESULT_MONTHS) * model.count * R + bank * R + RESULT_AT[id]] as number;
  const up = { ...rates, fedFunds: rates.fedFunds + 0.01, prime: rates.prime + 0.01 };

  it('restores nondeposit rates after a policy round trip through their floors', () => {
    const thin = { ...model, rates: { ...model.rates,
      borrowings: new Float64Array(model.count).fill(0.005),
      otherAssets: new Float64Array(model.count).fill(0.01),
    } };
    const s = createIndustryState(thin, rates);
    const month = createIndustryMonth(thin);
    const start = [s.borrowingRate[0], s.otherAssetYield[0]];
    for (const fedFunds of [0, 0]) {
      month.decide(s, { ...rates, fedFunds });
      expect([s.borrowingRate[0], s.otherAssetYield[0]]).toEqual([0, 0]);
    }
    month.decide(s, rates);
    expect([s.borrowingRate[0], s.otherAssetYield[0]]).toEqual(start);
  });

  it('moves what a bank offers on deposits by its own betas, more on the way up than down, and unwinds what a cut leaves', () => {
    const { banks: s, month } = fresh();
    const before = Array.from(s.depositOffered.subarray(0, D));
    month.decide(s, rates);
    expect(Array.from(s.depositOffered.subarray(0, D))).toEqual(before);
    month.decide(s, up);
    const moved = (column: string) => (s.depositOffered[depositAt(column)] as number) - (before[depositAt(column)] as number);
    expect(moved('depNoninterest')).toBe(0);
    expect(moved('depInterestChecking')).toBeCloseTo(0.1 * 0.01, 6);
    expect(moved('depSavings')).toBeCloseTo(0.2 * 0.01, 6);
    expect(moved('depMoneyMarket')).toBeCloseTo(0.2 * 0.01, 6);
    // What is offered on time deposits moves further than the beta of the filings, which is of the rate paid.
    const offered = behavior.deposits.timeOfferedBeta;
    expect(offered).toBeGreaterThan(1);
    expect(moved('depTimeSmall')).toBeCloseTo(0.5 * offered * 0.01, 6);
    expect(s.policyRate).toBe(up.fedFunds);
    expect(s.borrowingRate[0]).toBeCloseTo((model.rates.borrowings[0] as number) + behavior.borrowings.passThrough * 0.01, 6);
    // Back down again: the falling betas are smaller, so a cut leaves the rates above where they began, less what the month unwinds.
    const unwind = behavior.deposits.lagUnwindPerMonth;
    expect(unwind).toBeGreaterThan(0);
    month.decide(s, rates);
    expect(moved('depTimeSmall')).toBeCloseTo((0.5 - 0.4) * offered * 0.01 * (1 - unwind), 6);
    expect(moved('depInterestChecking')).toBeCloseTo((0.1 - 0.05) * 0.01 * (1 - unwind), 6);
    // A share a month, toward where the level of the policy rate puts them: here, where they began.
    for (let i = 0; i < 11; i++) month.decide(s, rates);
    expect(moved('depTimeSmall')).toBeCloseTo((0.5 - 0.4) * offered * 0.01 * (1 - unwind) ** 12, 6);
    expect(moved('depNoninterest')).toBe(0);
  });

  it('ties what a bank offers to the level of the policy rate, whatever way it went there', () => {
    // Two paths to the same policy rate: one straight up a point, one up three, down two and up again; each given years to settle.
    const settle = (path: readonly number[]) => {
      const { banks: s, month } = fresh();
      for (const fedFunds of path) month.decide(s, { ...rates, fedFunds: rates.fedFunds + fedFunds });
      for (let i = 0; i < 240; i++) month.decide(s, { ...rates, fedFunds: rates.fedFunds + (path.at(-1) as number) });
      return { offered: Array.from(s.depositOffered), anchors: Array.from(depositAnchors(model, s, s.policyRate)) };
    };
    const straight = settle([0.01]);
    const winding = settle([0.01, 0.02, 0.03, 0.02, 0.01, 0, 0.01]);
    straight.offered.forEach((rate, i) => {
      expect(rate, `line ${i}`).toBeCloseTo(winding.offered[i] as number, 5);
      expect(rate, `line ${i}`).toBeCloseTo(straight.anchors[i] as number, 5);
    });
    // Where it settles is where it began, plus the beta for a rise times the move: no rate below nothing.
    const { banks: start } = fresh();
    expect(straight.offered[depositAt('depTimeSmall')]).toBeCloseTo((start.depositOffered[depositAt('depTimeSmall')] as number) + (model.betaRising[depositAt('depTimeSmall')] as number) * 0.01, 5);
    const low = settle([-0.2]);
    expect(Math.min(...low.offered)).toBe(0);
  });

  it('lets a bank’s own pace of growth fade toward the long-run pace', () => {
    const { banks: s, month } = fresh();
    expect(s.loanGrowth[0]).toBeCloseTo(0.06, 6);
    for (let i = 0; i < 12; i++) month.decide(s, rates);
    const kept = (1 - behavior.growth.fadePerYear / 12) ** 12;
    expect(s.loanGrowth[0]).toBeCloseTo(behavior.growth.longRun + (0.06 - behavior.growth.longRun) * kept, 6);
    expect(s.depositGrowth[1]).toBeCloseTo(behavior.growth.longRun + (0.05 - behavior.growth.longRun) * kept, 6);
  });

  it('keeps every bank tied through months of lending, losses, interest and funding, and is the same every time', () => {
    const a = fresh();
    const b = fresh();
    for (let i = 0; i < 24; i++) {
      for (const run of [a, b]) {
        run.month.decide(run.banks, i % 5 === 0 ? up : rates);
        run.month.resolve(run.banks, { rates: i % 5 === 0 ? up : rates, cycle: i > 12 ? { demandMultiple: 0.6 } : NO_CYCLE, daysInMonth: 28 + (i % 4), quarterEnd: i % 3 === 2 });
      }
      expect(industryFailures(model, a.banks)).toEqual([]);
    }
    expect(a.banks.sheet).toEqual(b.banks.sheet);
    expect(a.banks.loans.balance).toEqual(b.banks.loans.balance);
    expect(a.banks.results).toEqual(b.banks.results);
  });

  it('grows each book at the bank’s pace, replacing what was repaid and charged off', () => {
    const { banks: s, month } = fresh();
    const flows = month.resolve(s, quiet);
    // Alder lends at 6% a year, Birch at 2%: a twelfth of that in a month, whatever ran off.
    expect(line(s, 0, 'loanMortgage')).toBeCloseTo(300 * M * (1 + 0.06 / 12), 0);
    expect(line(s, 1, 'loanCi')).toBeCloseTo(3000 * M * (1 + 0.02 / 12), -1);
    expect(flows.loanFactor[0 * B + bookAt('mortgage')]).toBeCloseTo(1 + 0.06 / 12, 9);
    expect(flows.loanFactor[0 * B + bookAt('card')]).toBe(1);
    // New loans sit in the youngest bucket, and the cohorts still add up to the book.
    expect(sum(cells(s, 0, 'mortgage').flat())).toBeCloseTo(line(s, 0, 'loanMortgage'), 3);
    // A weak economy slows the pace: demand 40% below normal takes four points off a year's growth.
    const slow = fresh();
    slow.month.resolve(slow.banks, { ...quiet, cycle: { ...NO_CYCLE, demandMultiple: 0.6 } });
    expect(line(slow.banks, 0, 'loanMortgage')).toBeCloseTo(300 * M * (1 + (0.06 - behavior.growth.cycleSwing * 0.4) / 12), 0);
  });

  it('goes on charging off what each book reported losing, by the credit model, and keeps the allowance where the book calls for', () => {
    const { banks: s, month } = fresh();
    const allowanceBefore = line(s, 0, 'allowance');
    month.resolve(s, quiet);
    // A twelfth of 0.1% of mortgages, 0.6% of business loans and 0.8% of auto loans: the bank's own record carries the model to what it reported.
    const reported = ((300 * 0.001 + 200 * 0.006 + 100 * 0.008) * M) / 12;
    expect(result(s, 0, 'chargeOffs')).toBeGreaterThan(reported * 0.85);
    expect(result(s, 0, 'chargeOffs')).toBeLessThan(reported * 1.05);
    expect(s.creditMonths).toBe(1);
    const { record } = behavior.credit;
    for (const id of ['mortgage', 'ci', 'auto'] as const) {
      expect(s.record[bookAt(id)], id).toBeGreaterThan(record.lowest);
      expect(s.record[bookAt(id)], id).toBeLessThan(record.highest);
    }
    // The provision covers the charge-offs and a quarter of the way to the allowance the larger books call for.
    const growth = (300 * 0.06 + 200 * 0.06 + 100 * 0.06 + 50 * 0.06) / 650 / 12;
    expect(result(s, 0, 'provision') - result(s, 0, 'chargeOffs')).toBeCloseTo(behavior.credit.allowanceAdjustmentPerMonth * allowanceBefore * growth, -2);
    expect(line(s, 0, 'allowance')).toBeCloseTo(allowanceBefore + result(s, 0, 'provision') - result(s, 0, 'chargeOffs'), 0);
    // Its loans by stage: some behind for a missed payment, some on their way to a loss, some written down and waiting on their collateral.
    const stages = (banks: IndustryState, id: 'mortgage' | 'ci' | 'auto') => Array.from(banks.late.subarray(bookAt(id) * LATE_SLOTS, (bookAt(id) + 1) * LATE_SLOTS));
    for (const id of ['mortgage', 'ci', 'auto'] as const) {
      const behind = stages(s, id);
      expect(behind.every((amount) => amount >= 0), id).toBe(true);
      expect(sum(behind), id).toBeGreaterThan(0);
      expect(sum(behind), id).toBeLessThan(0.1 * line(s, 0, model.sheet.columns[model.books[bookAt(id)]?.line ?? 0] as string));
    }

    // In a downturn the model gives every book more defaults, and they are charged off some months after.
    const run = (cycle: number) => {
      const made = fresh();
      const conditions = createBookConditions(model.credit);
      let lost = 0;
      for (let i = 0; i < 12; i++) {
        // The first month is as the banks started; the downturn comes after it.
        conditions.cycle.fill(i === 0 ? 0 : cycle);
        made.month.resolve(made.banks, { ...quiet, credit: { conditions } });
        if (i >= 9) lost += result(made.banks, 0, 'chargeOffs');
      }
      return { lost, made };
    };
    const calm = run(0);
    const slump = run(1);
    expect(slump.lost).toBeGreaterThan(1.5 * calm.lost);
    expect(sum(stages(slump.made.banks, 'ci'))).toBeGreaterThan(sum(stages(calm.made.banks, 'ci')));
    // The allowance looks through to part of what the model now expects.
    expect(line(slump.made.banks, 0, 'allowance')).toBeGreaterThan(line(calm.made.banks, 0, 'allowance'));
    expect(industryFailures(model, slump.made.banks)).toEqual([]);

    // It reads that rise as no more than `allowanceOutlookMost` times what the model expected at the start: held to once, the slump's allowance
    // is what the calm's books call for, though its charge-offs are the slump's.
    const held = build(industryFixture(), { ...industryConfig, behavior: { ...industryConfig.behavior, credit: { ...industryConfig.behavior.credit, allowanceOutlookMost: 1 } } });
    const flat = (cycle: number) => {
      const made = { banks: createIndustryState(held, rates), month: createIndustryMonth(held) };
      const conditions = createBookConditions(held.credit);
      for (let i = 0; i < 12; i++) {
        conditions.cycle.fill(i === 0 ? 0 : cycle);
        made.month.resolve(made.banks, { ...quiet, credit: { conditions } });
      }
      return made.banks;
    };
    const flatSlump = flat(1);
    expect(line(flatSlump, 0, 'allowance')).toBeLessThan(line(slump.made.banks, 0, 'allowance'));
    // What the books call for at their own rates, with no look-through: each book's rate at the start times what it holds now.
    let calledFor = 0;
    for (let p = 0; p < B; p++) calledFor += (flatSlump.allowanceRate[p] as number) * Math.max(0, flatSlump.sheet[model.books[p]?.line ?? 0] as number);
    // A quarter of the gap closes each month: after a year the allowance is within a few percent of it.
    expect(line(flatSlump, 0, 'allowance') / calledFor).toBeGreaterThan(0.95);
    expect(line(flatSlump, 0, 'allowance') / calledFor).toBeLessThan(1.05);
  });

  it('resets floating loans to the month’s index and prices new fixed loans at the market', () => {
    const { banks: s, month } = fresh();
    const before = cells(s, 0, 'ci', 'coupon')[0]?.[1] as number;
    const fixedBefore = cells(s, 0, 'mortgage', 'coupon')[2]?.[3] as number;
    month.resolve(s, { ...quiet, rates: { ...up, mortgage30y: 0.1 } });
    // Prime up a point: the book's yield follows by its share, and no further.
    expect((cells(s, 0, 'ci', 'coupon')[0]?.[1] as number) - before).toBeCloseTo(0.01 * ciShare(0), 6);
    // Seasoned mortgages keep their coupon. The youngest bucket blends in new loans at the bank's own margin over the 10% benchmark.
    expect(model.books[bookAt('mortgage')]?.resetBucket).toBe(-1);
    expect(cells(s, 0, 'mortgage', 'coupon')[2]?.[3]).toBeCloseTo(fixedBefore, 6);
    const asked = 0.1 + (s.bookSpread[bookAt('mortgage')] as number) + (model.tierRateAdd[2] as number);
    expect(asked).toBeCloseTo(0.1 + 0.06 - rates.mortgage30y + (model.tierRateAdd[2] as number), 6);
    const youngest = cells(s, 0, 'mortgage', 'coupon')[2]?.[0] as number;
    expect(youngest).toBeGreaterThan(fixedBefore);
    expect(youngest).toBeLessThan(asked);
  });

  it('sets the rate of commercial real estate loans again five years on, and of the oldest in turn', () => {
    const { banks: s, month } = fresh();
    // Alder's office loans are all older than five years; give it some in their fourth and fifth year as well.
    const at = (0 * B + bookAt('creOffice')) * T * K + 2 * K;
    const moved = (s.loans.balance[at + 5] as number) / 2;
    s.loans.balance[at + 4] = moved;
    s.loans.balance[at + 5] = moved;
    s.loans.coupon[at + 4] = s.loans.coupon[at + 5] as number;
    s.loans.spread[at + 4] = s.loans.spread[at + 5] as number;
    s.loans.remTerm[at + 4] = s.loans.remTerm[at + 5] as number;
    const before = s.loans.coupon[at + 5] as number;
    const fourth = s.loans.coupon[at + 4] as number;
    // The five-year Treasury two points higher: a rate set this month is that much dearer on the part of the book that is fixed.
    const dearer = { ...rates, curveYields: rates.curveYields.map((y, i) => (rates.curveMonths[i] === 60 ? y + 0.02 : y)) };
    const book = model.books[bookAt('creOffice')] as IndustryModel['books'][number];
    const step = 0.02 * (1 - book.communityFloatingShare);
    month.resolve(s, { ...quiet, rates: dearer, loanOriginations: new Float64Array(model.count * B) });
    // Loans short of five years keep their rate.
    expect(s.loans.coupon[at + 4]).toBeCloseTo(fourth, 6);
    // Of the oldest, one sixtieth came up this month; and the twenty-fourth of the younger ones that turned five took the new rate as they joined them.
    const oldest = before + step / 60;
    const arrivals = 1 / 24 / (1 + 1 / 24);
    expect(s.loans.coupon[at + 5]).toBeCloseTo(oldest + (before + step - oldest) * arrivals, 5);
    // A book that never resets is left as it was.
    const auto = cells(s, 0, 'auto', 'coupon')[2] as number[];
    expect(new Set(auto.filter((coupon) => coupon > 0).map((coupon) => coupon.toFixed(6))).size).toBe(1);
  });

  it('grows deposits at the bank’s pace and moves the rates paid toward the rates offered', () => {
    const { banks: s, month } = fresh();
    month.decide(s, up);
    const savings = depositAt('depSavings');
    const time = depositAt('depTimeSmall');
    const paid = [s.depositRate[savings] as number, s.depositRate[time] as number];
    const pace = s.depositGrowth[0] as number;
    const flows = month.resolve(s, quiet);
    expect(line(s, 0, 'depSavings')).toBeCloseTo(80 * M * (1 + pace / 12), 3);
    expect(flows.depositFactor[0]).toBeCloseTo(1 + pace / 12, 12);
    // Half the way in a month for an account without a term; for time deposits, the share that comes due.
    expect((s.depositRate[savings] as number) - (paid[0] as number)).toBeCloseTo(behavior.deposits.passThroughPerMonth * 0.2 * 0.01, 6);
    expect((s.depositRate[time] as number) - (paid[1] as number)).toBeCloseTo(behavior.deposits.timeRollPerMonth * 0.5 * behavior.deposits.timeOfferedBeta * 0.01, 6);
  });

  it('moves a bank’s deposits between its lines as rates move, with its deposits as they were, and back at half the pace', () => {
    const shifting = buildIndustryModel(industryConfig, tiersConfig, WIDTHS, industryFixture(), industryCreditParts({ credit: creditConfig, loanProducts, macro: macroModelConfig }), false, mixShift);
    const s = createIndustryState(shifting, rates);
    const month = createIndustryMonth(shifting);
    const deposits = (bank: number) => shifting.sheet.deposits.reduce((total, entry) => total + (s.sheet[bank * L + entry.line] as number), 0);
    expect(s.depositReference).toBe(rates.fedFunds);
    expect(shifting.shifts.map((shift) => shift.from.map((d) => shifting.sheet.deposits[d]?.type))).toEqual(mixShift.shifts.map((shift) => shift.from));
    // At the rate the lines were measured at, nothing moves: every line grows at the bank's pace.
    const share = (column: string) => line(s, 0, column) / deposits(0);
    const before = { checking: share('depNoninterest'), time: share('depTimeSmall') + share('depTimeLarge'), all: deposits(0) };
    month.decide(s, rates);
    let grown = month.resolve(s, quiet).depositFactor[0] as number;
    expect(share('depNoninterest')).toBeCloseTo(before.checking, 12);
    expect(Array.from(s.depositShifted)).toEqual([0, 0]);
    // A point higher: a month's part of appendix B's share of checking goes to the lines that pay, and of savings to money market accounts and time deposits.
    month.decide(s, up);
    grown *= month.resolve(s, { ...quiet, rates: up }).depositFactor[0] as number;
    const step = (mixShift.shifts[0]?.perPoint ?? 0) / mixShift.adjustmentMonths;
    expect(s.depositShifted[0]).toBeCloseTo(step, 12);
    expect(share('depNoninterest')).toBeCloseTo(before.checking * (1 - step), 12);
    expect(share('depTimeSmall') + share('depTimeLarge')).toBeGreaterThan(before.time);
    // No money has left the bank or come to it by the move.
    expect(deposits(0)).toBeCloseTo(before.all * grown, 3);
    expect(industryFailures(shifting, s)).toEqual([]);
    // Back at the reference: the money starts back at half the pace.
    const gone = s.depositShifted[0] as number;
    month.decide(s, rates);
    grown *= month.resolve(s, quiet).depositFactor[0] as number;
    expect(s.depositShifted[0]).toBeCloseTo(gone - (gone * mixShift.reverseSpeed) / mixShift.adjustmentMonths, 12);
    expect(share('depNoninterest')).toBeGreaterThan(before.checking * (1 - step));
    expect(share('depNoninterest')).toBeLessThan(before.checking);
    expect(deposits(0)).toBeCloseTo(before.all * grown, 3);
    expect(industryFailures(shifting, s)).toEqual([]);
  });

  it('carries what each bank’s filing says of its deposits, and moves its uninsured deposits with the rest', () => {
    const told = industryFixture({ banks: FIXTURE_BANKS.map((bank, b) => (b === 0 ? { ...bank, values: { ...bank.values, depUninsured: 130 * M, depBrokered: 65 * M, depPublic: 32.5 * M, depAccounts: 13_000 } } : bank)) });
    const withFacts = build(told);
    // Alder Bank's domestic deposits are $650 million: a fifth uninsured, a tenth brokered, a twentieth public, $50,000 an account.
    expect(withFacts.depositFacts.uninsured[0]).toBeCloseTo(0.2, 12);
    expect(withFacts.depositFacts.brokered[0]).toBeCloseTo(0.1, 12);
    expect(withFacts.depositFacts.publicFunds[0]).toBeCloseTo(0.05, 12);
    expect(withFacts.depositFacts.averageAccount[0]).toBeCloseTo(50_000, 6);
    expect(withFacts.depositFacts.uninsured[1]).toBe(0);
    const s = createIndustryState(withFacts, rates);
    expect(s.uninsured[0]).toBeCloseTo(130 * M, 3);
    expect(bankDeposits(withFacts, s, 0)).toMatchObject({ domestic: 650 * M, noninterest: 150 * M, uninsuredShare: 0.2, brokered: 65 * M, publicFunds: 32.5 * M, averageAccount: 50_000 });
    // The second bank has deposits abroad, which are no part of the shares.
    expect(bankDeposits(withFacts, s, 1).total - bankDeposits(withFacts, s, 1).domestic).toBeCloseTo(300 * M, 3);
    const month = createIndustryMonth(withFacts);
    month.decide(s, rates);
    const flows = month.resolve(s, quiet);
    expect(s.uninsured[0]).toBeCloseTo(130 * M * (flows.depositFactor[0] as number), 3);
    expect(bankDeposits(withFacts, s, 0).uninsuredShare).toBeCloseTo(0.2, 9);
    expect(industryDeposits(withFacts, s).uninsured).toBeCloseTo(s.uninsured[0] as number, 3);
  });

  it('earns and pays a month of interest, and carries the rest of the income statement as a share of assets', () => {
    const { banks: s, month } = fresh();
    month.resolve(s, quiet);
    // Dogwood is a branch holding $60M of cash against $50M of deposits; it has no filing, so its rates are its peers' (Alder's).
    const year = 30 / 365;
    const cashRate = Math.min(1, (1.5 / 40) / rates.iorb) * rates.iorb;
    expect(result(s, 3, 'interestIncome')).toBeCloseTo(60 * M * cashRate * year, 0);
    expect(result(s, 3, 'interestExpense')).toBeCloseTo(30 * M * 0.021 * year, 0);
    const fees = ((3 * M) / (780 * M)) * 60 * M / 12;
    const costs = ((22 * M) / (780 * M)) * 60 * M / 12;
    expect(result(s, 3, 'noninterestIncome')).toBeCloseTo(fees, 0);
    expect(result(s, 3, 'noninterestExpense')).toBeCloseTo(costs, 0);
    const pretax = result(s, 3, 'interestIncome') - result(s, 3, 'interestExpense') + fees - costs;
    expect(result(s, 3, 'incomeTax')).toBeCloseTo(pretax * (3 / 14.9), 0);
    expect(result(s, 3, 'netIncome')).toBeCloseTo(pretax * (1 - 3 / 14.9), 0);
    // What it earned is in its retained earnings.
    expect(line(s, 3, 'retainedEarnings')).toBeCloseTo(result(s, 3, 'netIncome'), 0);
    expect(result(s, 3, 'assets')).toBeCloseTo(60 * M + result(s, 3, 'netIncome'), -1);
  });

  it('declares dividends at a quarter’s end from the quarter’s earnings', () => {
    const { banks: s, month } = fresh();
    month.resolve(s, quiet);
    expect(result(s, 0, 'dividends')).toBe(0);
    const retained = line(s, 0, 'retainedEarnings');
    month.resolve(s, { ...quiet, quarterEnd: true });
    // This month, last month, and the month before the game, which the filing gives as a twelfth of the year.
    const quarter = result(s, 0, 'netIncome') + result(s, 0, 'netIncome', 2) + (11.9 * M) / 12;
    expect(result(s, 0, 'dividends')).toBeCloseTo(0.4 * quarter, -1);
    expect(line(s, 0, 'retainedEarnings')).toBeCloseTo(retained + result(s, 0, 'netIncome') - result(s, 0, 'dividends'), -1);
    // A bank that lost money in the quarter pays nothing.
    expect(result(s, 2, 'dividends')).toBe(0);
  });

  it('moves securities toward maturity, invests spare cash and borrows when cash runs short', () => {
    const { banks: s, month } = fresh();
    const months = behavior.securities.bucketMonths;
    const before = Array.from(s.securities.subarray(0, Q));
    month.resolve(s, quiet);
    const after = Array.from(s.securities.subarray(0, Q));
    // The longest bucket Alder holds only loses what moved on; purchases follow its starting mix, which has nothing beyond it.
    const bought = sum(after) - (sum(before) - (before[0] as number) / (months[0] as number));
    expect(bought).toBeGreaterThan(0);
    expect(after[3]).toBeCloseTo((before[3] as number) * (1 - 1 / (months[3] as number)) + bought * 0.4, 0);
    expect(after[4]).toBe(0);
    // Its cash is back at the share of assets it started with, and its securities lines add up to the buckets.
    expect(line(s, 0, 'cash') / bankAssets(model, s, 0)).toBeCloseTo(model.cashShare[0] as number, 9);
    expect(line(s, 0, 'secTreasuryAgency') + line(s, 0, 'secMunicipal')).toBeCloseTo(sum(after), 3);
    expect(line(s, 0, 'secTreasuryAgency') / line(s, 0, 'secMunicipal')).toBeCloseTo(60 / 40, 9);
    // A bank whose deposits run off faster than its cash borrows to keep 2% of its assets in cash, and repays when they return.
    const short = fresh();
    short.banks.depositGrowth[1] = -3;
    short.month.resolve(short.banks, quiet);
    expect(line(short.banks, 1, 'otherBorrowings')).toBeGreaterThan(500 * M);
    expect(line(short.banks, 1, 'cash') / bankAssets(model, short.banks, 1)).toBeCloseTo(behavior.cash.floorShareOfAssets, 9);
    expect(industryFailures(model, short.banks)).toEqual([]);
    short.banks.depositGrowth[1] = 3;
    const owed = line(short.banks, 1, 'otherBorrowings');
    short.month.resolve(short.banks, quiet);
    expect(line(short.banks, 1, 'otherBorrowings')).toBeLessThan(owed);
  });

  it('gives every bank the same month whether a book keeps one set of cohorts or one for each tier', () => {
    const one = build(industryFixture(), industryConfig, true);
    expect([one.cohortTiers, model.cohortTiers, one.tiers]).toEqual([1, 5, 5]);
    const merged = { banks: createIndustryState(one, rates), month: createIndustryMonth(one) };
    const apart = fresh();
    // At the start a book's single set of cohorts holds the whole book at the bank's own yield.
    const mortgage = Array.from(merged.banks.loans.balance.subarray(bookAt('mortgage') * K, (bookAt('mortgage') + 1) * K));
    expect(sum(mortgage)).toBeCloseTo(300 * M, 3);
    expect(mortgage[0]).toBeCloseTo(30 * M, 0);
    expect(merged.banks.loans.coupon[bookAt('mortgage') * K]).toBeCloseTo(0.06, 6);
    expect(merged.banks.loans.cells).toBe(apart.banks.loans.cells / 5);
    const up = { ...rates, fedFunds: rates.fedFunds + 0.01, prime: rates.prime + 0.01 };
    for (let i = 0; i < 24; i++) {
      for (const run of [merged, apart]) {
        run.month.decide(run.banks, i % 5 === 0 ? up : rates);
        run.month.resolve(run.banks, { rates: i % 5 === 0 ? up : rates, cycle: i > 12 ? { demandMultiple: 0.8 } : NO_CYCLE, daysInMonth: 30, quarterEnd: i % 3 === 2 });
      }
    }
    expect(industryFailures(one, merged.banks)).toEqual([]);
    // Two years on, every line of every balance sheet agrees to half a percent, and a month's net income to one percent. They are not identical: a level
    // payment is not linear in the rate, so tiers at their own rates pay down a shade differently from the book at its average; and a book kept as one set
    // of cohorts has one mix of tiers at every age, where the tiers of a book kept apart change with the loans made each month.
    merged.banks.sheet.forEach((amount, at) => expect(Math.abs(amount - (apart.banks.sheet[at] as number))).toBeLessThan(5e-3 * Math.max(1e6, Math.abs(amount))));
    for (const bank of [0, 1, 2, 3]) expect(Math.abs(result(merged.banks, bank, 'netIncome') - result(apart.banks, bank, 'netIncome'))).toBeLessThan(1e-2 * Math.max(1e4, Math.abs(result(apart.banks, bank, 'netIncome'))));
  });

  it('uses the last twelve booked peer flows, including net recoveries, and excludes missing ratios', () => {
    const { banks: s } = fresh();
    s.results.fill(0);
    for (let slot = 0; slot < 12; slot++) {
      const at = slot * model.count * R;
      s.results[at + RESULT_AT.earningAssets] = slot === 0 ? 100 : 1000;
      s.results[at + RESULT_AT.interestIncome] = 5;
      s.results[at + RESULT_AT.interestExpense] = 1;
      s.results[at + RESULT_AT.noninterestExpense] = 2;
      s.results[at + RESULT_AT.noninterestIncome] = 1;
      s.results[at + RESULT_AT.chargeOffs] = slot === 0 ? 20 : -1;
    }
    const row = bankFigures(model, s, 0);
    expect(row.chargeOffRate).toBe(9 / row.loans);
    expect(row.netInterestMargin).toBeCloseTo(48 / 925, 12);
    expect(row.efficiencyRatio).toBe(0.4);
    expect(row.returnOnAssets).toBeNull();
    for (const book of model.books) s.sheet[book.line] = 0;
    expect(bankFigures(model, s, 0).chargeOffRate).toBeNull();
    s.results.fill(0);
    expect(peerGroup(model, s, bankAssets(model, s, 0)).figures).toMatchObject({ netInterestMargin: null, efficiencyRatio: null });
  });

  it('adds up what the banks earned over their latest months', () => {
    const { banks: s, month } = fresh();
    // Before any month is played: the year each bank reported.
    const reported = industryResults(model, s);
    expect(reported.netIncome).toBeCloseTo((11.9 + 100 - 6.6) * M, -1);
    expect(reported.dividends).toBeCloseTo(44 * M, -1);
    month.resolve(s, quiet);
    const latest = industryResults(model, s, 1);
    const net = sum([0, 1, 2, 3].map((bank) => result(s, bank, 'netIncome')));
    expect(latest.netIncome).toBeCloseTo(net, -1);
    expect(latest.returnOnAssets).toBeCloseTo((net * 12) / sum([0, 1, 2, 3].map((bank) => result(s, bank, 'assets'))), 9);
    expect(latest.chargeOffRate).toBeGreaterThan(0);
    expect(latest.netInterestMargin).toBeGreaterThan(0.02);
    expect(() => industryResults(model, s, 13)).toThrow(/1 to 12 months/);
  });

  it('gives each bank’s size and latest year, and sets a bank against the banks of its size', () => {
    const { banks: s, month } = fresh();
    // Before a month is played: Alder as it reported.
    const alder = bankFigures(model, s, 0);
    expect(alder).toMatchObject({ bank: 0, loans: 650 * M, netIncome: expect.closeTo(11.9 * M, -1) });
    expect(alder.assets).toBeCloseTo(bankAssets(model, s, 0), 6);
    expect(alder.equityToAssets).toBeCloseTo(alder.equity / alder.assets, 12);
    expect(alder.loansToDeposits).toBeCloseTo(alder.loans / alder.deposits, 12);
    expect(alder.netInterestMargin).toBeGreaterThan(0.02);
    expect(alder.efficiencyRatio).toBeGreaterThan(0.3);
    // Dogwood is a branch with no filing: no revenue to set its costs against.
    expect(bankFigures(model, s, 3).efficiencyRatio === null || Number.isFinite(bankFigures(model, s, 3).efficiencyRatio)).toBe(true);
    const all = competitorsTable(model, s);
    expect(all.map((row) => row.bank)).toEqual([0, 1, 2, 3]);
    expect(sum(all.map((row) => row.assets))).toBeCloseTo(industryTotals(model, s).assets, 2);
    expect(sum(all.map((row) => row.netIncome))).toBeCloseTo(industryResults(model, s).netIncome, -1);
    expect(() => bankFigures(model, s, 4)).toThrow(/no bank 4/);
    // After a month the year is eleven reported months and the one played.
    month.resolve(s, quiet);
    expect(bankFigures(model, s, 0).netIncome).toBeCloseTo((11.9 * M * 11) / 12 + result(s, 0, 'netIncome'), -2);

    // Size groups are the starting data's; a bank belongs to the last whose lower bound it reaches.
    expect(model.peerGroups.length).toBeGreaterThan(1);
    expect(peerGroupOf(model, 0)).toBe(0);
    expect(peerGroupOf(model, model.peerGroups[1]?.minAssets ?? 0)).toBe(1);
    expect(peerGroupOf(model, 1e15)).toBe(model.peerGroups.length - 1);
    const group = peerGroup(model, s, alder.assets);
    const members = all.filter((row) => peerGroupOf(model, row.assets) === group.group);
    expect(group).toMatchObject({ group: peerGroupOf(model, alder.assets), label: model.peerGroups[group.group]?.label, banks: members.length });
    expect(members.map((row) => row.bank)).toContain(0);
    for (const figure of PEER_FIGURES) {
      const range = group.figures[figure];
      if (!range) continue;
      expect(range.p25).toBeLessThanOrEqual(range.median);
      expect(range.median).toBeLessThanOrEqual(range.p75);
    }
    // A size no bank has: an empty group, with no figures.
    const empty = model.peerGroups.findIndex((_, g) => all.every((row) => peerGroupOf(model, row.assets) !== g));
    if (empty >= 0) expect(peerGroup(model, s, model.peerGroups[empty]?.minAssets ?? 0)).toMatchObject({ banks: 0, figures: { netInterestMargin: null } });
  });
});

describe('a game with other banks', () => {
  const config = bankConfig;
  const $ = money.fromDollars;
  const setup: NewGameSetup = { seed: 'INDUSTRY-1', bankName: 'Sycamore Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000) };
  const engine = createEngine(config, { checkInvariants: true, assets: { ...fixtureAssets(), industry: industryFixture() } });
  const alone = createEngine(config, { checkInvariants: true, assets: fixtureAssets() });
  const codeOf = (run: () => unknown) => {
    try {
      run();
    } catch (error) {
      return error instanceof SaveError ? error.code : String(error);
    }
    return 'no error';
  };

  it('starts with every bank of the starting data, and without them when there is none', () => {
    const game = engine.newGame(setup);
    expect(engine.industry?.count).toBe(4);
    expect(game.industry?.sheet).toHaveLength(4 * L);
    expect(alone.industry).toBeNull();
    expect(alone.newGame(setup).industry).toBeNull();
    // Floating books are set against the rates the game opens on.
    const start = (0 * B + bookAt('ci')) * (engine.industry?.cohortTiers ?? 1) * K;
    expect((game.industry?.loans.coupon[start] as number) - (game.industry?.loans.spread[start] as number)).toBeCloseTo(game.rates.prime * ciShare(0), 6);
  });

  it('checks every bank at each month end, and the player’s own months do not depend on them', () => {
    const game = engine.newGame(setup);
    const plain = alone.newGame(setup);
    engine.advance(game, { target: { months: 3 }, stopOn: [] });
    if (!engine.industry) throw Error('Missing filing model');
    const first = filings(engine.industry, game, 2, config.valuation);
    expect(first?.published).toBe(3);
    engine.advance(game, { target: { months: 3 }, stopOn: [] });
    alone.advance(plain, { target: { months: 6 }, stopOn: [] });
    expect(game.summaries).toEqual(plain.summaries);
    // 2026-12-09: the bank keeps the reserve ratio of the fund it was last priced at, which is the other banks' fund's (10 §8); its rate is the same.
    expect(game.insurance.rate).toBe(plain.insurance.rate);
    // 8.9.5. The four-bank fixture supplies a filing date but too few
    // comparables. Check that exact filing and every other field separately.
    expect(plain.valuation.reports).toEqual([]);
    expect(game.valuation.reports).toEqual([first]);
    expect(game.valuation.history.map(v => v.through)).toEqual([null, null, null, 2, 2, 2]);
    expect(plain.valuation.history.every(v => v.through === null)).toBe(true);
    const valuation = { ...game.valuation, reports: [], history: game.valuation.history.map(v => ({ ...v, through: null })) };
    // The owner, 2026-12-22 (9.27): the loans offered are now the other banks' own, so the two shelves, and the count that numbers them, differ.
    // Nothing was bought from either: every other record of the player's is compared.
    expect([game, plain].map((s) => s.programs.participations.bought)).toEqual([[], []]);
    const unoffered = (s: GameState) => ({ ...s, programs: { ...s.programs, participations: { ...s.programs.participations, offers: [], nextId: 1 } } });
    expect(alone.hash(unoffered(plain))).toBe(engine.hash({ ...unoffered(game), valuation, industry: null, insurance: { ...game.insurance, reserveRatio: plain.insurance.reserveRatio } }));
    // A bank knocked out of balance stops the month.
    (game.industry as IndustryState).sheet[0] = 1;
    expect(() => engine.advanceMonth(game)).toThrow(/industry\.every-bank-ties/);
  });

  it('forecasts without carrying the other banks along', () => {
    const game = engine.newGame(setup);
    engine.advance(game, { target: { months: 2 }, stopOn: [] });
    const before = engine.hash(game);
    expect(engine.forecast(game, { months: 12 }).months).toEqual(alone.forecast({ ...game, industry: null }, { months: 12 }).months);
    expect(engine.hash(game)).toBe(before);
  });

  it('saves and opens a game with its banks exactly, and plays on identically', () => {
    const game = engine.newGame(setup);
    engine.advance(game, { target: { months: 3 }, stopOn: [] });
    const bytes = engine.save(game);
    expect(readSaveHeader(bytes).saveVersion).toBe(SAVE_VERSION);
    const opened = engine.load(bytes);
    expect(engine.hash(opened)).toBe(engine.hash(game));
    expect(opened.industry?.loans.coupon).toBeInstanceOf(Float32Array);
    expect(opened.industry?.loans.scheme).toEqual({ kind: 'seasoning', widthsMonths: [...WIDTHS] });
    engine.advanceMonth(game);
    engine.advanceMonth(opened);
    expect(engine.hash(opened)).toBe(engine.hash(game));
  });

  it('refuses a save with banks where there is no data for them, a different set of banks, or banks that do not tie', () => {
    const game = engine.newGame(setup);
    engine.advanceMonth(game);
    const bytes = engine.save(game);
    expect(codeOf(() => alone.load(bytes))).toBe('incompatible');
    const fewer = createEngine(config, { checkInvariants: true, assets: { ...fixtureAssets(), industry: industryFixture({ banks: FIXTURE_BANKS.slice(0, 3) }) } });
    expect(codeOf(() => fewer.load(bytes))).toBe('incompatible');
    const header = readSaveHeader(bytes);
    const { stateHash: _hash, ...rest } = header;
    void _hash;
    const untied = structuredClone(game);
    (untied.industry as IndustryState).sheet[0] = 1;
    expect(codeOf(() => engine.load(packSave(rest, untied)))).toBe('corrupt');
    expect(industryStateProblem(engine.industry as IndustryModel, { ...(game.industry as IndustryState), allowance: new Float64Array(3) })).toMatch(/different set of banks/);
  });

  it('follows prime less at a community bank than at a larger one', () => {
    const ci = model.books[bookAt('ci')] as IndustryModel['books'][number];
    // Alder is a community bank, Birch National is not.
    expect([model.banks[0]?.flags.communityBank, model.banks[1]?.flags.communityBank]).toEqual([true, false]);
    expect(ci.communityFloatingShare).toBeLessThan(ci.floatingShare);
    expect(bookIndex(ci, rates, true)).toBeCloseTo(rates.prime * ci.communityFloatingShare, 12);
    expect(bookIndex(ci, rates, false)).toBeCloseTo(rates.prime * ci.floatingShare, 12);
    // A book with no floating part is carried against no index; its new loans are priced off its benchmark whole, at any bank.
    const mortgage = model.books[bookAt('mortgage')] as IndustryModel['books'][number];
    expect(bookIndex(mortgage, rates, true)).toBe(0);
    expect(bookReference(mortgage, rates, true)).toBe(rates.mortgage30y);
    expect(bookReference(ci, rates, false)).toBeCloseTo(benchmarkRate(rates, 'ust5y') * (1 - ci.floatingShare), 12);
    const s = createIndustryState(model, rates);
    const month = createIndustryMonth(model);
    // Alder's business loans are a year old or less, Birch National's between one and two years.
    const before = [cells(s, 0, 'ci', 'coupon')[0]?.[1] as number, cells(s, 1, 'ci', 'coupon')[0]?.[2] as number];
    month.resolve(s, { rates: { ...rates, prime: rates.prime + 0.01 }, cycle: NO_CYCLE, daysInMonth: 30, quarterEnd: false });
    expect((cells(s, 0, 'ci', 'coupon')[0]?.[1] as number) - (before[0] as number)).toBeCloseTo(0.01 * ci.communityFloatingShare, 6);
    expect((cells(s, 1, 'ci', 'coupon')[0]?.[2] as number) - (before[1] as number)).toBeCloseTo(0.01 * ci.floatingShare, 6);

  });
});

describe('the shipped loan book config', () => {
  it('names a term, a rate type and a tier set for each loan book of the seeds', () => {
    expect(Object.keys(industryConfig.books).sort()).toEqual([...LOAN_BOOKS].sort());
  });
});
