import { capitalConfig, coaConfig, cohortsConfig, depositProducts, gameConfig, industryConfig, marketStructureConfig, liquidityConfig, loanProducts, macroModelConfig, newGameConfig, opexConfig, outlookConfig, playerDefaults, regionalModelConfig, securitiesConfig, standinConfig, taxConfig, tiersConfig, type IndustryConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import {
  bankAssets,
  buildIndustryModel,
  createEngine,
  createIndustryState,
  industryFailures,
  industryStartChecks,
  industryStateProblem,
  industryTotals,
  marketRatesFromMacro,
  money,
  packSave,
  readSaveHeader,
  SAVE_VERSION,
  SaveError,
  TIER_SETS,
  type BankConfig,
  type IndustryModel,
  type IndustryState,
  type NewGameSetup,
} from '../src/index';
import { LOAN_BOOKS } from '@denovo/data-schema';
import { FIXTURE_BANKS, industryFixture } from './industry-fixture';
import { fixtureAssets } from './macro-fixture';

const M = 1e6;
const WIDTHS = cohortsConfig.aiSeasoningBucketMonths;
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const build = (assets = industryFixture(), config: IndustryConfig = industryConfig): IndustryModel => buildIndustryModel(config, tiersConfig, WIDTHS, assets);
const model = build();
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
    expect(mortgage).toMatchObject({ termMonths: 360, floating: false, benchmark: 'mortgage30y', tierSet: 0 });
    expect(model.books[bookAt('ci')]).toMatchObject({ floating: true, benchmark: 'prime', tierSet: 1 });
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
    expect(() => buildIndustryModel(industryConfig, tiersConfig, [6, 6, 12], industryFixture())).toThrow(/buckets/);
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
    expect(cells(state, 0, 'mortgage', 'spread').flat().every((spread) => spread === 0)).toBe(true);
    const ci = cells(state, 0, 'ci', 'coupon');
    const ciSpread = cells(state, 0, 'ci', 'spread');
    ci.forEach((tier, t) => {
      expect(tier[0]).toBeCloseTo(0.075 + add(1, t), 6);
      expect(ciSpread[t]?.[0]).toBeCloseTo(0.075 + add(1, t) - rates.prime, 6);
    });
    // Months left: the book's term less the age of the bucket, and never less than the floor.
    expect(cells(state, 0, 'mortgage', 'remTerm')[0]).toEqual(model.bucketAge.map((age) => 360 - age));
    expect(cells(state, 0, 'auto', 'remTerm')[0]?.[5]).toBe(industryConfig.minRemainingTermMonths);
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

describe('a game with other banks', () => {
  const config: BankConfig = { coa: coaConfig, cohorts: cohortsConfig, loanProducts, depositProducts, securities: securitiesConfig, tiers: tiersConfig, standin: standinConfig, opex: opexConfig, tax: taxConfig, capital: capitalConfig, liquidity: liquidityConfig, player: playerDefaults, game: gameConfig, newGame: newGameConfig, macro: macroModelConfig, outlook: outlookConfig, regional: regionalModelConfig, industry: industryConfig, markets: marketStructureConfig };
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
    const start = (0 * B + bookAt('ci')) * T * K;
    expect((game.industry?.loans.coupon[start] as number) - (game.industry?.loans.spread[start] as number)).toBeCloseTo(game.rates.prime, 6);
  });

  it('checks every bank at each month end, and the player’s own months do not depend on them', () => {
    const game = engine.newGame(setup);
    const plain = alone.newGame(setup);
    engine.advance(game, { target: { months: 6 }, stopOn: [] });
    alone.advance(plain, { target: { months: 6 }, stopOn: [] });
    expect(game.summaries).toEqual(plain.summaries);
    expect(alone.hash(plain)).toBe(engine.hash({ ...game, industry: null }));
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

  it('gives a version 4 save the banks as their filings showed them, in the month it is opened', () => {
    const game = alone.newGame(setup);
    alone.advance(game, { target: { months: 5 }, stopOn: [] });
    const { industry: _none, ...tree } = game;
    void _none;
    const { stateHash: _hash, ...rest } = readSaveHeader(alone.save(game));
    void _hash;
    const old = packSave({ ...rest, saveVersion: 4 }, tree);
    const opened = engine.load(old);
    expect(opened.meta.monthIndex).toBe(5);
    expect(opened.industry?.sheet).toHaveLength(4 * L);
    const start = (0 * B + bookAt('ci')) * T * K;
    // Floating coupons stand against the rates of the month the save is opened in, not the start's.
    expect((opened.industry?.loans.coupon[start] as number) - (opened.industry?.loans.spread[start] as number)).toBeCloseTo(opened.rates.prime, 6);
    engine.advanceMonth(opened);
    // Where there is no data for the banks the same save opens without them.
    expect(alone.load(old).industry).toBeNull();
  });
});

describe('the shipped loan book config', () => {
  it('names a term, a rate type and a tier set for each loan book of the seeds', () => {
    expect(Object.keys(industryConfig.books).sort()).toEqual([...LOAN_BOOKS].sort());
  });
});
