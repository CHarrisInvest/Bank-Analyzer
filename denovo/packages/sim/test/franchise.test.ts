import { capitalConfig, coaConfig, cohortsConfig, depositProducts, gameConfig, industryConfig, liquidityConfig, loanProducts, macroModelConfig, marketDynamicsConfig, marketStructureConfig, newGameConfig, opexConfig, outlookConfig, playerDefaults, regionalModelConfig, securitiesConfig, standinConfig, taxConfig, tiersConfig } from '@denovo/config';
import { DEPOSIT_SEGMENTS, LOAN_MARKETS } from '@denovo/data-schema';
import { describe, expect, it } from 'vitest';
import {
  addCounty,
  buildIndustryModel,
  buildMarketModel,
  countyDeposits,
  countyLoans,
  createDepositClearing,
  createEngine,
  createGuest,
  createIndustryMonth,
  createIndustryState,
  createLoanClearing,
  createMarketState,
  DEPOSIT_MARKET,
  DM,
  guestDepositGain,
  guestDepositPull,
  guestLending,
  guestLoanPull,
  LMK,
  LOAN_MARKET,
  marketRatesFromMacro,
  money,
  NO_CYCLE,
  officeWeight,
  packSave,
  projectGuest,
  readSaveHeader,
  SAVE_VERSION,
  surveyDepositRates,
  type BankConfig,
  type GameState,
  type NewGameSetup,
} from '../src/index';
import { industryFixture } from './industry-fixture';
import { fixtureAssets } from './macro-fixture';
import { marketsFixture } from './markets-fixture';

const M = 1e6;
const S = DEPOSIT_SEGMENTS.length;
const LM = LOAN_MARKETS.length;
const dynamics = marketDynamicsConfig;
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const industry = buildIndustryModel(industryConfig, tiersConfig, cohortsConfig.aiSeasoningBucketMonths, industryFixture());
const model = buildMarketModel(marketStructureConfig, dynamics, industry, marketsFixture());
const segment = (id: (typeof DEPOSIT_SEGMENTS)[number]) => DEPOSIT_SEGMENTS.indexOf(id);
const market = (id: (typeof LOAN_MARKETS)[number]) => LOAN_MARKETS.indexOf(id);
const sum = (values: ArrayLike<number>) => Array.from(values).reduce((a, b) => a + b, 0);
/** The banks and markets at the start, every bank growing at 4% with its county, and a newcomer with one branch in Larch. */
const fresh = () => {
  const banks = createIndustryState(industry, rates);
  banks.depositGrowth.fill(0.04);
  banks.loanGrowth.fill(0.04);
  const held = createMarketState(model, industry, banks);
  return { banks, held, guest: createGuest(1, S, LM), deposits: createDepositClearing(dynamics, model, industry), loans: createLoanClearing(dynamics, model, industry), month: createIndustryMonth(industry) };
};
const LARCH = 1;

describe('a newcomer to a county', () => {
  it('starts with one branch in its home county and nothing else, and makes room for a county it enters', () => {
    const guest = createGuest(LARCH, S, LM);
    expect(guest).toMatchObject({ counties: [1], branches: [1], loanOffices: [0] });
    expect(guest.deposits).toHaveLength(S);
    expect(guest.depositMarket).toHaveLength(S * DEPOSIT_MARKET.length);
    expect(guest.loanMarket).toHaveLength(LM * LOAN_MARKET.length);
    guest.deposits[2] = 7;
    // Counties stay in order, and what the bank holds in each stays with it.
    expect(addCounty(guest, 0, S, LM)).toBe(0);
    expect(addCounty(guest, 2, S, LM)).toBe(2);
    expect(addCounty(guest, 1, S, LM)).toBe(1);
    expect(guest).toMatchObject({ counties: [0, 1, 2], branches: [0, 1, 0] });
    expect(guest.deposits[S + 2]).toBe(7);
    expect(guest.deposits).toHaveLength(3 * S);
    expect(guest.lending).toHaveLength(3 * LM);
  });

  it('counts offices with diminishing returns to density', () => {
    const { entrant } = dynamics;
    expect(officeWeight(entrant, 1, 0)).toBe(1);
    expect(officeWeight(entrant, 4, 0)).toBeCloseTo(4 ** entrant.densityExponent, 12);
    expect(officeWeight(entrant, 1, 2)).toBeCloseTo((1 + 2 * entrant.limitedOfficeWeight) ** entrant.densityExponent, 12);
    expect(officeWeight(entrant, 0, 0)).toBe(0);
  });

  it('is worth its share of the county’s offices before it has a customer, and what it holds once that is more', () => {
    const faced = new Array<number>(DEPOSIT_MARKET.length).fill(0);
    faced[DM.branchHeld] = 300 * M;
    faced[DM.presence] = 3;
    faced[DM.localRate] = 0.02;
    faced[DM.dispersion] = 0.001;
    const setting = dynamics.deposits.segments.consumerSavings;
    // One branch against three branches' worth: a quarter of what the county's branches hold.
    const none = guestDepositPull(dynamics, 'consumerSavings', faced, 0, 0, 0.02, 1);
    expect(none).toEqual({ lost: 0, pull: 75 * M });
    expect(guestDepositPull(dynamics, 'consumerSavings', faced, 0, 0, 0.02, 0).pull).toBe(0);
    const large = guestDepositPull(dynamics, 'consumerSavings', faced, 0, 200 * M, 0.02, 1);
    expect(large.pull).toBe(200 * M);
    expect(large.lost).toBeCloseTo((200 * M * (setting?.churnPerYear ?? 0)) / 12, 6);
    // Half a dispersion over the county's banks: the dispersion is never taken as less than the floor.
    const dear = guestDepositPull(dynamics, 'consumerSavings', faced, 0, 200 * M, 0.02 + dynamics.deposits.minDispersion / 2, 1);
    expect(dear.pull / large.pull).toBeCloseTo(Math.exp((setting?.priceSensitivity ?? 0) * 0.5), 9);
    expect(dear.lost).toBe(large.lost);
    const cheap = guestDepositPull(dynamics, 'consumerSavings', faced, 0, 200 * M, 0.02 - dynamics.deposits.minDispersion / 2, 1);
    expect(cheap.lost / large.lost).toBeCloseTo(Math.exp((setting?.attritionSensitivity ?? 0) * 0.5), 9);
    expect(() => guestDepositPull(dynamics, 'yachtOwners', faced, 0, 0, 0, 1)).toThrow(/yachtOwners/);
  });

  it('takes its share of the money in motion, its own leaving balances included', () => {
    const faced = new Array<number>(DEPOSIT_MARKET.length).fill(0);
    faced[DM.moving] = 10 * M;
    faced[DM.pulls] = 900 * M;
    faced[DM.total] = 1000 * M;
    faced[DM.growth] = 0.01;
    expect(guestDepositGain(faced, 0, 50 * M, { lost: 2 * M, pull: 100 * M })).toBeCloseTo(((10 + 2 + 1050 * 0.01) * M * 100) / 1000, 6);
    expect(guestDepositGain(faced, 0, 0, { lost: 0, pull: 0 })).toBe(0);
  });

  it('is asked for loans by its offices’ worth of the county’s lending, and for fewer when it prices up', () => {
    const faced = new Array<number>(LOAN_MARKET.length).fill(0);
    faced[LMK.demand] = 20 * M;
    faced[LMK.pulls] = 30 * M;
    faced[LMK.stock] = 1200 * M;
    faced[LMK.localStock] = 600 * M;
    faced[LMK.presence] = 3;
    faced[LMK.growth] = 0.06;
    faced[LMK.turnover] = 0.24;
    // A quarter of what local banks hold, turning over at the market's pace and growing with the county.
    const pull = guestLoanPull(dynamics, faced, 0, 0, 0, 1, 0);
    expect(pull).toBeCloseTo(150 * M * (0.24 / 12 + 0.06 / 12), 6);
    expect(guestLoanPull(dynamics, faced, 0, 0, 1, 1, 0) / pull).toBeCloseTo(Math.exp(-dynamics.loans.priceSensitivity), 9);
    // A loan production office counts for less than a branch, and adds to one.
    const office = guestLoanPull(dynamics, faced, 0, 0, 0, 0, 1);
    expect(office).toBeLessThan(pull);
    expect(office).toBeGreaterThan(0);
    expect(guestLoanPull(dynamics, faced, 0, 0, 0, 1, 1)).toBeGreaterThan(pull);
    expect(guestLending(faced, 0, 0, pull)).toBeCloseTo(((20 * M + (1200 * M * 0.06) / 12) * pull) / (30 * M + pull), 6);
    expect(guestLending(faced, 0, 0, 0)).toBe(0);
  });
});

describe('clearing with a newcomer in the county', () => {
  it('clears it with everyone else: the county still grows by its growth, and the newcomer’s gain is the others’ loss', () => {
    const alone = fresh();
    const withGuest = fresh();
    const before = Array.from(alone.held.segments);
    alone.deposits.clear(alone.held, alone.banks, null);
    withGuest.deposits.clear(withGuest.held, withGuest.banks, null, { guest: withGuest.guest, rates: new Float64Array(S).fill(0.02) });
    const gained = sum(withGuest.guest.depositGained);
    expect(gained).toBeGreaterThan(0);
    expect(sum(withGuest.guest.depositLost)).toBe(0);
    for (let s = 0; s < S; s++) {
      // The county's total, the newcomer's gain included, is what it would have been without it.
      expect(withGuest.held.segments[LARCH * S + s]).toBeCloseTo(alone.held.segments[LARCH * S + s] as number, 2);
      expect(withGuest.held.segments[LARCH * S + s]).toBeCloseTo((before[LARCH * S + s] as number) * (1 + dynamics.deposits.fallbackGrowth / 12), 2);
    }
    // The other holders of Larch hold that much less than they would have; other counties are untouched.
    const held = (run: typeof alone, county: number) => sum(Array.from({ length: 6 }, (_, i) => sum(run.held.deposits.subarray((county * 6 + i) * S, (county * 6 + i + 1) * S))));
    expect(held(alone, LARCH) - held(withGuest, LARCH)).toBeCloseTo(gained, 2);
    expect(held(withGuest, 0)).toBe(held(alone, 0));
  });

  it('keeps what the newcomer faced, from which the same month can be worked out again without the other banks', () => {
    const { banks, held, guest, deposits } = fresh();
    guest.deposits[segment('consumerSavings')] = 5 * M;
    deposits.clear(held, banks, [0.02, 0.06, 0.03], { guest, rates: new Float64Array(S).fill(0.03) });
    for (let s = 0; s < S; s++) {
      const at = s * DEPOSIT_MARKET.length;
      const own = guestDepositPull(dynamics, DEPOSIT_SEGMENTS[s] as string, guest.depositMarket, at, guest.deposits[s] as number, guest.perceivedRate[s] as number, 1);
      expect(guest.depositGained[s]).toBeCloseTo(guestDepositGain(guest.depositMarket, at, guest.deposits[s] as number, own), 6);
      expect(guest.depositLost[s]).toBeCloseTo(own.lost, 6);
      expect(guest.depositMarket[at + DM.growth]).toBeCloseTo(0.06 / 12, 12);
      expect(guest.depositMarket[at + DM.presence]).toBeCloseTo(officeWeight(dynamics.entrant, 1, 1) + 1 + 1, 12);
    }
    // Customers have taken in 60% of the rate it offers.
    expect(guest.perceivedRate[0]).toBeCloseTo(0.03 * dynamics.deposits.partialAdjustment, 12);
    // A projection plays the same county held still: the same gain a month on, a little more as the county grows.
    const gainedLive = sum(guest.depositGained);
    const again = structuredClone(guest);
    again.perceivedRate.fill(0);
    projectGuest(dynamics, DEPOSIT_SEGMENTS, LM, again, new Float64Array(S).fill(0.03), new Array<number | null>(LM).fill(null));
    expect(sum(again.depositGained)).toBeCloseTo(gainedLive, 2);
    expect(again.depositMarket[DM.total]).toBeCloseTo((guest.depositMarket[DM.total] as number) * (1 + 0.06 / 12), 2);
    expect(sum(again.lending)).toBe(0);
  });

  it('gives the newcomer more of the money in motion the more it pays, at the others’ expense', () => {
    const gainAt = (rate: number) => {
      const made = fresh();
      // Customers have already taken in what it offers.
      made.guest.perceivedRate.fill(rate);
      made.deposits.clear(made.held, made.banks, null, { guest: made.guest, rates: new Float64Array(S).fill(rate) });
      return { time: made.guest.depositGained[segment('consumerTime')] as number, checking: made.guest.depositGained[segment('consumerTransaction')] as number, survey: made.guest.survey };
    };
    const low = gainAt(0.01);
    const high = gainAt(0.05);
    expect(high.time).toBeGreaterThan(2 * low.time);
    expect(high.checking).toBeGreaterThan(low.checking);
    expect(high.time / low.time).toBeGreaterThan(high.checking / low.checking);
    // The survey of what Larch's banks offer comes back with the clearing.
    expect(Object.keys(high.survey).sort()).toEqual(['foreign', 'ib_transaction', 'mmda', 'nib', 'savings', 'time']);
    expect(high.survey.nib).toBe(0);
    expect(high.survey.time).toBeGreaterThan(high.survey.savings as number);
  });

  it('surveys what a county’s banks offer, weighted by what each holds there', () => {
    const { banks, held } = fresh();
    const survey = surveyDepositRates(model, industry, held, banks, [LARCH]);
    // Larch has Alder ($250M, paying 2% on savings) and Cedar ($26M, paying its peers' 2.1%).
    expect(survey.savings).toBeCloseTo((250 * 0.02 + 26 * 0.021) / 276, 6);
    // Alder's small and large time deposits pay alike; Cedar's only time line pays 2.1%.
    expect(survey.time).toBeCloseTo((250 * 0.035 + 26 * 0.021) / 276, 6);
    expect(surveyDepositRates(model, industry, held, banks, [])).toMatchObject({ savings: 0, time: 0 });
  });

  it('has borrowers ask the newcomer for loans in the markets it lends in, fewer when it prices up', () => {
    const lendingAt = (postures: (number | null)[]) => {
      const made = fresh();
      const left = made.month.runOff(made.banks, { rates, cycle: NO_CYCLE });
      const lent = made.loans.clear(made.held, made.banks, left.repaid, left.chargedOff, null, 0, { guest: made.guest, postures });
      return { guest: made.guest, lent, held: made.held };
    };
    const none = new Array<number | null>(LM).fill(null);
    const at = (posture: number) => none.map((_, m) => (m === market('ci') || m === market('auto') ? posture : null));
    const even = lendingAt(at(0));
    expect(even.guest.lending[market('ci')]).toBeGreaterThan(0);
    expect(even.guest.lending[market('auto')]).toBeGreaterThan(0);
    expect(even.guest.lending[market('mortgage')]).toBe(0);
    const dear = lendingAt(at(0.842));
    const cheap = lendingAt(at(-0.674));
    expect((dear.guest.lending[market('ci')] as number) / (even.guest.lending[market('ci')] as number)).toBeLessThan(0.5);
    expect(cheap.guest.lending[market('ci')]).toBeGreaterThan(1.5 * (even.guest.lending[market('ci')] as number));
    // What it is asked for, the county's other lenders are not: Alder and Cedar lend less in Larch than without it.
    const without = lendingAt(none);
    const B = industry.books.length;
    const ci = industry.books.findIndex((book) => book.id === 'ci');
    expect(even.lent[2 * B + ci]).toBeLessThan(without.lent[2 * B + ci] as number);
    // What it faced is kept, and gives the same answer.
    const faced = even.guest.loanMarket;
    const offset = market('ci') * LOAN_MARKET.length;
    expect(faced[offset + LMK.turnover]).toBe(model.loanMarkets[market('ci')]?.turnover);
    expect(even.guest.lending[market('ci')]).toBeCloseTo(guestLending(faced, offset, 0, guestLoanPull(dynamics, faced, offset, 0, 0, 1, 0)), 4);
  });
});

describe('a game with the bank in its home county’s markets', () => {
  const config: BankConfig = { coa: coaConfig, cohorts: cohortsConfig, loanProducts, depositProducts, securities: securitiesConfig, tiers: tiersConfig, standin: standinConfig, opex: opexConfig, tax: taxConfig, capital: capitalConfig, liquidity: liquidityConfig, player: playerDefaults, game: gameConfig, newGame: newGameConfig, macro: macroModelConfig, outlook: outlookConfig, regional: regionalModelConfig, industry: industryConfig, markets: marketStructureConfig, marketDynamics: dynamics };
  const $ = money.fromDollars;
  const setup: NewGameSetup = { seed: 'FRANCHISE-1', bankName: 'Sycamore Bank', homeState: 'CA', countyName: 'Larch', homeCounty: LARCH, countyDeposits: 316_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000) };
  const assets = { ...fixtureAssets(), industry: industryFixture(), markets: marketsFixture() };
  const engine = createEngine(config, { checkInvariants: true, assets });
  const played = (months: number, change?: (game: GameState) => void) => {
    const game = engine.newGame(setup);
    change?.(game);
    if (months > 0) engine.advance(game, { target: { months }, stopOn: [] });
    return game;
  };
  const deposits = (game: GameState) => game.summaries.at(-1)?.deposits ?? 0;
  const loans = (game: GameState) => game.summaries.at(-1)?.loans ?? 0;

  it('opens with a branch in its home county and the rates its banks pay', () => {
    const game = engine.newGame(setup);
    expect(game.setup.homeCounty).toBe(LARCH);
    expect(game.franchise).toMatchObject({ counties: [LARCH], branches: [1], loanOffices: [0] });
    const savings = engine.catalog.deposits.findIndex((product) => product.id === 'savings');
    expect(game.settings.depositRates[savings]).toBeCloseTo(game.franchise?.survey.savings as number, 12);
    expect(game.settings.depositRates[engine.catalog.deposits.findIndex((product) => product.type === 'nib')]).toBe(0);
    // Without a home county, or without the markets, the bank is not in them.
    const { homeCounty: _home, ...elsewhere } = setup;
    void _home;
    expect(engine.newGame(elsewhere).franchise).toBeNull();
    expect(createEngine(config, { checkInvariants: true, assets: fixtureAssets() }).newGame(setup).franchise).toBeNull();
    expect(() => engine.newGame({ ...setup, homeCounty: 9 })).toThrow(/one of the 3 counties/);
  });

  it('wins its deposits and its loans from the county’s markets, month after month, with everything tying', () => {
    const game = played(24);
    expect(deposits(game)).toBeGreaterThan($(1_000_000));
    expect(loans(game)).toBeGreaterThan($(500_000));
    // Its place in the markets is its books: every dollar of deposits and of loans is in a county.
    const guest = game.franchise;
    expect(sum(guest?.deposits ?? []) * 100).toBeCloseTo(deposits(game), -2);
    expect(sum(guest?.loans ?? []) * 100).toBeCloseTo(loans(game), -2);
    // The county's holders, the bank among them, add up to the county.
    const larch = countyDeposits(engine.markets as NonNullable<typeof engine.markets>, game.markets as NonNullable<typeof game.markets>, LARCH, null, guest);
    expect(larch.holders.find((entry) => entry.kind === 'player')).toMatchObject({ fullService: 1, deposits: expect.closeTo(sum(guest?.deposits ?? []), 0) });
    expect(sum(larch.holders.map((entry) => entry.share))).toBeCloseTo(1, 12);
    expect(sum(larch.bySegment)).toBeCloseTo(larch.held, 0);
    const business = countyLoans(engine.markets as NonNullable<typeof engine.markets>, game.markets as NonNullable<typeof game.markets>, LARCH, market('ci'), guest);
    expect(business.player).toBeGreaterThan(0);
    expect(sum(business.localBanks.map((row) => row.share)) + business.remoteBanks + business.creditUnions + business.other + business.player).toBeCloseTo(1, 12);
  });

  it('gathers more deposits when it pays more, and lends more when it prices to win', () => {
    const paying = (offset: number) => played(18, (game) => engine.submitDecisions(game, { modes: { depositPricing: 'policy' }, depositOffsetVsMarket: offset }));
    expect(deposits(paying(0.005))).toBeGreaterThan(1.3 * deposits(paying(0)));
    expect(deposits(paying(-0.005))).toBeLessThan(deposits(paying(0)));
    const pricing = (level: number) => played(18, (game) => engine.submitDecisions(game, { loanPricingLevel: { ci_term: level, auto_direct: level, res_1st_fixed30: level } }));
    expect(loans(pricing(1))).toBeGreaterThan(1.3 * loans(pricing(3)));
    expect(loans(pricing(5))).toBeLessThan(loans(pricing(3)));
    // Tighter standards turn away more of what the markets send.
    const tight = played(18, (game) => engine.submitDecisions(game, { loanStandardsLevel: { ci_term: 5, auto_direct: 5, res_1st_fixed30: 5 } }));
    expect(loans(tight)).toBeLessThan(loans(pricing(3)));
  });

  it('forecasts against its counties held as they last cleared, without carrying the other banks', () => {
    const game = played(6);
    const hash = engine.hash(game);
    const forecast = engine.forecast(game, { months: 12 });
    expect(engine.hash(game)).toBe(hash);
    expect(forecast.months).toHaveLength(12);
    // The forecast keeps gathering deposits and lending, close to what the next month then brings.
    expect(forecast.months[11]?.deposits ?? 0).toBeGreaterThan(forecast.months[0]?.deposits ?? 0);
    engine.advanceMonth(game);
    const real = game.summaries.at(-1);
    expect((forecast.months[0]?.deposits ?? 0) / (real?.deposits ?? 1)).toBeGreaterThan(0.9);
    expect((forecast.months[0]?.deposits ?? 0) / (real?.deposits ?? 1)).toBeLessThan(1.1);
    expect((forecast.months[0]?.loans ?? 0) / (real?.loans ?? 1)).toBeGreaterThan(0.9);
    expect((forecast.months[0]?.loans ?? 0) / (real?.loans ?? 1)).toBeLessThan(1.1);
  });

  it('saves and opens exactly, and gives a version 9 game its place in the county it was founded in', () => {
    const game = played(5);
    const bytes = engine.save(game);
    expect(readSaveHeader(bytes).saveVersion).toBe(SAVE_VERSION);
    const opened = engine.load(bytes);
    expect(engine.hash(opened)).toBe(engine.hash(game));
    engine.advanceMonth(game);
    engine.advanceMonth(opened);
    expect(engine.hash(opened)).toBe(engine.hash(game));

    // A game founded in Larch before the bank was in the markets: it had a share of the county's business by rule.
    const { homeCounty: _home, ...before } = setup;
    void _home;
    const old = engine.newGame(before);
    engine.advance(old, { target: { months: 5 }, stopOn: [] });
    const { franchise: _none, setup: founded, ...tree } = old;
    void _none;
    const { homeCounty: _gone, ...record } = founded;
    void _gone;
    const { stateHash: _hash, ...header } = readSaveHeader(engine.save(old));
    void _hash;
    const migrated = engine.load(packSave({ ...header, saveVersion: 9 }, { ...tree, setup: record }));
    expect(migrated.setup.homeCounty).toBe(LARCH);
    expect(migrated.franchise).toMatchObject({ counties: [LARCH], branches: [1] });
    // What it already held is placed in Larch.
    expect(sum(migrated.franchise?.deposits ?? []) * 100).toBeCloseTo(deposits(old), -2);
    engine.advance(migrated, { target: { months: 3 }, stopOn: [] });
    // A county the data cannot find leaves the bank as it was.
    const lost = engine.load(packSave({ ...header, saveVersion: 9 }, { ...tree, setup: { ...record, countyName: 'Atlantis' } }));
    expect(lost.franchise).toBeNull();
    expect(lost.setup.homeCounty).toBeNull();
    engine.advanceMonth(lost);
  });
});
