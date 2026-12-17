import { applicationsConfig, bankConfig, officesConfig as officeSettings } from '@denovo/config';
import { cohortsConfig, industryConfig, loanProducts, macroModelConfig, marketDynamicsConfig, marketStructureConfig, creditConfig, tiersConfig } from '@denovo/config';
import { DEPOSIT_SEGMENTS, LOAN_MARKETS } from '@denovo/data-schema';
import { describe, expect, it } from 'vitest';
import {
  officeYear,
  addCounty,
  countyBranchHeld,
  countyLocalLoans,
  buildIndustryModel, industryCreditParts,
  buildMarketModel,
  countyDeposits,
  countyLoans,
  createDepositClearing,
  createEngine,
  buildCatalog,
  buildFranchiseModel,
  createGuest,
  createLoanPlan,
  franchiseLoanPlan,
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
  networkView,
  NO_CYCLE,
  officeQuote,
  officeWeight,
  projectGuest,
  readSaveHeader,
  SAVE_VERSION,
  scoutCounty,
  surveyDepositRange,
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
const industry = buildIndustryModel(industryConfig, tiersConfig, cohortsConfig.aiSeasoningBucketMonths, industryFixture(), industryCreditParts({ credit: creditConfig, loanProducts, macro: macroModelConfig }));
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
    const none = guestDepositPull(dynamics, 'consumerSavings', faced, 0, 0, 0.02, 1, 300 * M);
    expect(none).toEqual({ lost: 0, lostRate: 0, pull: 75 * M, drawn: 0 });
    expect(guestDepositPull(dynamics, 'consumerSavings', faced, 0, 0, 0.02, 0, 300 * M).pull).toBe(0);
    // One office carries only so much: where the county's branches hold ten times as much across all segments, its standing in this one is held to the ceiling's share.
    const { depositsPerBranch, loansPerOffice } = dynamics.entrant.maxStanding;
    expect(loansPerOffice).toBeGreaterThan(0);
    expect(guestDepositPull(dynamics, 'consumerSavings', faced, 0, 0, 0.02, 1, 3000 * M).pull).toBeCloseTo(75 * M * (depositsPerBranch / (750 * M)), 6);
    // Four branches carry more, with the same diminishing returns as their standing.
    const four = 4 ** dynamics.entrant.densityExponent;
    expect(guestDepositPull(dynamics, 'consumerSavings', faced, 0, 0, 0.02, 4, 3000 * M).pull).toBeCloseTo(300 * M * (four / (3 + four)) * ((depositsPerBranch * four) / (3000 * M * (four / (3 + four)))), 4);
    const large = guestDepositPull(dynamics, 'consumerSavings', faced, 0, 200 * M, 0.02, 1, 300 * M);
    expect(large.pull).toBe(200 * M);
    expect(large.lost).toBeCloseTo((200 * M * (setting?.churnPerYear ?? 0)) / 12, 6);
    // Half a dispersion over the county's banks: the dispersion is never taken as less than the floor.
    const dear = guestDepositPull(dynamics, 'consumerSavings', faced, 0, 200 * M, 0.02 + dynamics.deposits.minDispersion / 2, 1, 300 * M);
    expect(dear.pull / large.pull).toBeCloseTo(Math.exp((setting?.priceSensitivity ?? 0) * 0.5), 9);
    expect(dear.lost).toBe(large.lost);
    const cheap = guestDepositPull(dynamics, 'consumerSavings', faced, 0, 200 * M, 0.02 - dynamics.deposits.minDispersion / 2, 1, 300 * M);
    expect(cheap.lost / large.lost).toBeCloseTo(Math.exp((setting?.attritionSensitivity ?? 0) * 0.5), 9);
    expect(() => guestDepositPull(dynamics, 'yachtOwners', faced, 0, 0, 0, 1, 0)).toThrow(/yachtOwners/);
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
    faced[LMK.localStock] = 300 * M;
    faced[LMK.presence] = 3;
    faced[LMK.growth] = 0.06;
    faced[LMK.turnover] = 0.24;
    // A quarter of what local banks hold, turning over at the market's pace and growing with the county.
    const pull = guestLoanPull(dynamics, faced, 0, 0, 0, 1, 300 * M);
    expect(pull).toBeCloseTo(75 * M * (0.24 / 12 + 0.06 / 12), 6);
    expect(guestLoanPull(dynamics, faced, 0, 0, 1, 1, 300 * M) / pull).toBeCloseTo(Math.exp(-dynamics.loans.priceSensitivity), 9);
    // A loan production office counts for less than a branch, and adds to one.
    const office = guestLoanPull(dynamics, faced, 0, 0, 0, dynamics.entrant.loanOfficeWeight, 300 * M);
    expect(office).toBeLessThan(pull);
    expect(office).toBeGreaterThan(0);
    expect(guestLoanPull(dynamics, faced, 0, 0, 0, 1 + dynamics.entrant.loanOfficeWeight, 300 * M)).toBeGreaterThan(pull);
    // Where local banks hold far more across the markets it lends in, a new office's standing is held to its ceiling.
    expect(guestLoanPull(dynamics, faced, 0, 0, 0, 1, 3000 * M) / pull).toBeCloseTo(dynamics.entrant.maxStanding.loansPerOffice / (750 * M), 9);
    // Pricing a dispersion under the market pulls e to the sensitivity times harder; what its lenders can close bounds what closes, not the pull (`game/staffing.ts`).
    expect(guestLoanPull(dynamics, faced, 0, 0, -1, 1, 300 * M) / pull).toBeCloseTo(Math.exp(dynamics.loans.priceSensitivity), 9);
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
      const own = guestDepositPull(dynamics, DEPOSIT_SEGMENTS[s] as string, guest.depositMarket, at, guest.deposits[s] as number, guest.perceivedRate[s] as number, 1, countyBranchHeld(guest, 0, S));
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

  it('scouts a county it is not in yet: every holder there at rest, close to what a month’s clearing then finds', () => {
    const { banks, held, guest, deposits, loans, month } = fresh();
    const scouted = structuredClone(guest);
    const FIR = 0;
    expect(scoutCounty(dynamics, model, industry, held, banks, scouted, FIR, { deposits: 0.04, loans: 0.04 })).toBe(0);
    expect(scouted).toMatchObject({ counties: [FIR, LARCH], branches: [0, 1], loanOffices: [0, 0] });
    // The same county entered with no office, and cleared: the bank gains nothing there, and what it faced is kept.
    addCounty(guest, FIR, S, LM);
    deposits.clear(held, banks, null, { guest, rates: new Float64Array(S).fill(0.02) });
    const left = month.runOff(banks, { rates, cycle: NO_CYCLE });
    loans.clear(held, banks, left.repaid, left.chargedOff, null, 0, { guest, postures: new Array<number | null>(LM).fill(0) });
    expect(sum(guest.depositGained.slice(0, S))).toBe(0);
    expect(sum(guest.lending.slice(0, LM))).toBe(0);
    for (let s = 0; s < S; s++) {
      const at = s * DEPOSIT_MARKET.length;
      for (const field of [DM.total, DM.branchHeld, DM.presence, DM.growth, DM.dispersion]) expect(scouted.depositMarket[at + field]).toBeCloseTo(guest.depositMarket[at + field] as number, 6);
      // At rest nobody's rate has moved, so balances churn at the usual pace; the banks' paces differ a little from the county's.
      if ((guest.depositMarket[at + DM.total] as number) > 0) {
        expect((scouted.depositMarket[at + DM.moving] as number) / (guest.depositMarket[at + DM.moving] as number)).toBeCloseTo(1, 6);
        expect((scouted.depositMarket[at + DM.pulls] as number) / (guest.depositMarket[at + DM.pulls] as number)).toBeGreaterThan(0.8);
        expect((scouted.depositMarket[at + DM.pulls] as number) / (guest.depositMarket[at + DM.pulls] as number)).toBeLessThan(1.25);
        expect(scouted.depositMarket[at + DM.localRate]).toBeCloseTo(guest.depositMarket[at + DM.localRate] as number, 3);
      }
    }
    for (const m of [market('ci'), market('auto'), market('mortgage')]) {
      const at = m * LOAN_MARKET.length;
      for (const field of [LMK.stock, LMK.localStock, LMK.presence, LMK.growth, LMK.turnover]) expect(scouted.loanMarket[at + field]).toBeCloseTo(guest.loanMarket[at + field] as number, 6);
      if ((guest.loanMarket[at + LMK.stock] as number) > 0) {
        expect((scouted.loanMarket[at + LMK.demand] as number) / (guest.loanMarket[at + LMK.demand] as number)).toBeGreaterThan(0.5);
        expect((scouted.loanMarket[at + LMK.demand] as number) / (guest.loanMarket[at + LMK.demand] as number)).toBeLessThan(2);
      }
    }
  });

  it('surveys what a county’s banks offer, weighted by what each holds there', () => {
    const { banks, held } = fresh();
    const survey = surveyDepositRates(model, industry, held, banks, [LARCH]);
    // Larch has Alder ($250M, paying 2% on savings) and Cedar ($26M, paying its peers' 2.1%).
    expect(survey.savings).toBeCloseTo((250 * 0.02 + 26 * 0.021) / 276, 6);
    // Alder's small and large time deposits pay alike; Cedar's only time line pays 2.1%.
    expect(survey.time).toBeCloseTo((250 * 0.035 + 26 * 0.021) / 276, 6);
    expect(surveyDepositRates(model, industry, held, banks, [])).toMatchObject({ savings: 0, time: 0 });
    // Across counties, a bank's own branches say how much each county counts, whatever the counties' sizes.
    const fir = surveyDepositRates(model, industry, held, banks, [0]);
    const both = surveyDepositRates(model, industry, held, banks, [0, LARCH], [1, 3]);
    expect(both.savings).toBeCloseTo(((fir.savings as number) + 3 * (survey.savings as number)) / 4, 12);
    expect(surveyDepositRates(model, industry, held, banks, [0, LARCH], [0, 2])).toEqual(survey);
    // Without them, each county counts by what its banks hold.
    expect(surveyDepositRates(model, industry, held, banks, [0, LARCH]).savings).not.toBeCloseTo(both.savings as number, 6);
  });

  it('gives the survey’s middle and its ends with one vote a bank, whatever each holds', () => {
    const { banks, held } = fresh();
    const range = surveyDepositRange(model, industry, held, banks, [LARCH]);
    // Larch has two banks: Alder pays 2% on savings and Cedar 2.1%, and each counts once.
    expect(Object.keys(range).sort()).toEqual(expect.arrayContaining(['ib_transaction', 'mmda', 'savings', 'time']));
    expect(range.nib).toBeUndefined();
    expect(range.savings?.p10).toBeCloseTo(0.02, 6);
    expect(range.savings?.median).toBeCloseTo(0.02, 6);
    expect(range.savings?.p90).toBeCloseTo(0.021, 6);
    expect(range.time?.p10).toBeCloseTo(0.021, 6);
    expect(range.time?.p90).toBeCloseTo(0.035, 6);
    for (const kind of Object.values(range)) {
      expect(kind.p10).toBeLessThanOrEqual(kind.median);
      expect(kind.median).toBeLessThanOrEqual(kind.p90);
    }
    // The survey's own figure leans to the bank that holds the most; the range does not.
    expect(surveyDepositRates(model, industry, held, banks, [LARCH]).time).toBeGreaterThan(0.03);
    expect(range.time?.median).toBeCloseTo(0.021, 6);
    expect(surveyDepositRange(model, industry, held, banks, [])).toEqual({});
    // Across counties each counts by the weight given, and a county left at nothing is left out.
    expect(surveyDepositRange(model, industry, held, banks, [0, LARCH], [0, 2])).toEqual(range);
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
    expect(even.guest.lending[market('ci')]).toBeCloseTo(guestLending(faced, offset, 0, guestLoanPull(dynamics, faced, offset, 0, 0, 1, countyLocalLoans(even.guest, 0, at(0)))), 4);
  });
});

describe('products of one loan market', () => {
  it('share what is asked of the bank there by how many borrowers want each, whichever of them it offers', () => {
    const catalog = buildCatalog({ ...bankConfig, marketDynamics: dynamics });
    // The mortgage market as the supplied data lists it: four products.
    const mortgages = ['res_1st_fixed30', 'res_1st_fixed15', 'res_1st_arm', 'res_jumbo'];
    const franchise = buildFranchiseModel(catalog, { ...model, loanMarkets: model.loanMarkets.map((entry) => (entry.id === 'mortgage' ? { ...entry, products: mortgages } : entry)) });
    const guest = createGuest(LARCH, S, LM);
    guest.lending[market('mortgage')] = 1_000_000;
    const at = (id: string) => catalog.loans.findIndex((p) => p.id === id);
    const share = (id: string) => catalog.loans[at(id)]?.marketShare ?? 0;
    const lent = (offered: readonly string[]) => {
      const plan = createLoanPlan(catalog);
      franchiseLoanPlan(catalog, franchise, guest, rates, { pricingLevel: catalog.loans.map(() => 3), standardsLevel: catalog.loans.map(() => 3), offered: catalog.loans.map((p) => offered.includes(p.id)) }, plan);
      return (id: string) => sum(plan.volume.subarray(at(id) * catalog.tiers, (at(id) + 1) * catalog.tiers));
    };
    // With FHA and VA mortgages, which name the market themselves, the shares add to one: a bank that offers all five lends each its share of the million.
    const every = [...mortgages, 'res_fha_va'];
    expect(franchise.marketOf[at('res_fha_va')]).toBe(franchise.marketOf[at('res_1st_fixed30')]);
    expect(sum(every.map(share))).toBeCloseTo(1, 12);
    const all = lent(every);
    for (const id of every) expect(all(id) / 100).toBeCloseTo(1_000_000 * share(id), -2);
    // A bank with only the 30-year mortgage makes the whole million in it; one with two of them splits it by their shares.
    expect(lent(['res_1st_fixed30'])('res_1st_fixed30') / 100).toBeCloseTo(1_000_000, -2);
    const two = lent(['res_1st_fixed30', 'res_jumbo']);
    expect(two('res_jumbo') / two('res_1st_fixed30')).toBeCloseTo(share('res_jumbo') / share('res_1st_fixed30'), 4);
    expect(two('res_1st_arm')).toBe(0);
  });
});

describe('a game with the bank in its home county’s markets', () => {
  const config: BankConfig = { ...bankConfig, marketDynamics: dynamics };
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

  it('brings each kind of depositor only to the products that are for it, and counts in the market what its books hold', () => {
    const { catalog } = engine;
    const all = catalog.depositSegments.length;
    const product = (id: string) => catalog.deposits.findIndex((entry) => entry.id === id);
    const held = (game: GameState, segment: number) => catalog.deposits.reduce((sum, _, i) => sum + (game.bank.deposits.segmentBalance[i * all + segment] as number), 0);
    const both = played(12);
    const without = played(12, (game) => expect(engine.submitDecisions(game, { depositOffered: { dda_business: false } }).ok).toBe(true));
    // With no business checking, businesses bring only what they keep in money market accounts.
    expect(without.bank.deposits.balance[product('dda_business')]).toBe(0);
    expect(both.bank.deposits.balance[product('dda_business')]).toBeGreaterThan(0);
    expect(held(without, segment('smallBusiness'))).toBeLessThan(held(both, segment('smallBusiness')));
    expect(held(without, segment('smallBusiness'))).toBeGreaterThan(0);
    expect(deposits(without)).toBeLessThan(deposits(both));
    // Households' checking is in household products alone.
    expect(both.bank.deposits.segmentBalance[product('dda_business') * all + segment('consumerTransaction')]).toBe(0);
    expect(both.bank.deposits.segmentBalance[product('dda_consumer') * all + segment('consumerTransaction')]).toBeGreaterThan(0);
    // The markets hold the bank's deposits in each segment at what its books say its customers of that kind hold.
    for (const game of [both, without]) {
      for (let s = 0; s < S; s++) {
        const counted = (game.franchise?.counties ?? []).reduce((sum, _, k) => sum + ((game.franchise?.deposits[k * S + s] as number) ?? 0), 0);
        expect(counted).toBeCloseTo(held(game, s) / 100, 4);
      }
      expect(held(game, all - 1)).toBe(0);
    }
  });

  it('keeps the survey’s range with the game, and shows it with the bank’s deposits', () => {
    const game = engine.newGame(setup);
    const opening = structuredClone(game.franchise?.surveyRange);
    expect(opening?.savings?.median).toBeGreaterThan(0);
    expect(engine.deposits(game).survey).toEqual(opening);
    engine.advance(game, { target: { months: 2 }, stopOn: [] });
    expect(Object.keys(game.franchise?.surveyRange ?? {}).sort()).toEqual(Object.keys(opening ?? {}).sort());
    const opened = engine.load(engine.save(game));
    expect(opened.franchise?.surveyRange).toEqual(game.franchise?.surveyRange);
    // The other banks' deposits over the insurance limit come with the game too.
    expect(opened.industry?.uninsured).toEqual(game.industry?.uninsured);
    expect(opened.industry?.depositReference).toBe(game.industry?.depositReference);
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

  it('saves and opens exactly', () => {
    const game = played(5);
    const bytes = engine.save(game);
    expect(readSaveHeader(bytes).saveVersion).toBe(SAVE_VERSION);
    const opened = engine.load(bytes);
    expect(engine.hash(opened)).toBe(engine.hash(game));
    engine.advanceMonth(game);
    engine.advanceMonth(opened);
    expect(engine.hash(opened)).toBe(engine.hash(game));
  });

  const FIR = 0;
  const MAPLE = 2;
  const expense = (game: GameState) => (game.summaries.at(-1)?.noninterestExpense ?? 0) / 100;
  const { kinds, newState } = officeSettings;
  /** A kind of office leased and fitted out: its months and its fit-out at the nation's costs, opening prices. */
  const lease = (kind: keyof typeof kinds) => kinds[kind].tenures.lease;
  /** Premises and equipment at cost, dollars. */
  const premises = (game: GameState) => (game.bank.ledger.balances[engine.catalog.chart.leafByCode.get('1510') as number] as number) / 100;
  /** A year of an office's space, upkeep and what else it spends, dollars at opening prices (`costs/operations.json`): the fixture's counties carry no price of housing, so every one stands at the nation's. */
  const yearly = (kind: 'branch' | 'lpo') => sum(Object.values(officeYear(bankConfig.operations, engine.markets?.assets ?? null, FIR, kind)));
  /** Fir is a large county with far more borrowers than savers: a bank that enters it prices its loans up to lend no more than it can fund. */
  const careful = (game: GameState) => engine.submitDecisions(game, { loanPricingLevel: { ci_term: 4, auto_direct: 4, res_1st_fixed30: 4 } });

  it('keeps the standard tax rate through Wyoming entry and sale in both the game and projection', () => {
    const markets = marketsFixture();
    const states = markets.states;
    if (!states) throw new Error('missing states');
    const wyoming = { ...states, states: states.states.map(s => s.idx === 1 ? { ...s, abbr: 'WY' } : s) };
    const sim = createEngine(config, { checkInvariants: true, assets: { ...assets, markets: { ...markets, states: wyoming } } });
    const game = sim.newGame(setup);
    expect(game.bank.tax).toMatchObject({ rate: 0.27, nol: $(1_500_000), stateNol: $(1_500_000), valuationAllowance: $(405_000) });
    expect(sim.submitDecisions(game, { offices: [{ county: MAPLE, kind: 'branch' }] }).ok).toBe(true);
    sim.advance(game, { target: { months: 6 }, stopOn: [] });
    const home = bankConfig.tax.federalRate + 0.06;
    expect(game.bank.tax.rate).toBeCloseTo(home, 12);
    const before = sim.hash(game);
    const projected = sim.forecast(game, { months: 6 });
    expect(sim.hash(game)).toBe(before);
    const replay = sim.load(sim.save(game));
    const rates = new Set<number>();
    for (let m = 0; m < 6; m++) {
      const { summary } = sim.advanceMonth(game);
      sim.advanceMonth(replay);
      const guest = game.franchise;
      if (!guest) throw new Error('missing holdings');
      const k = guest.counties.indexOf(MAPLE);
      const deposits = sum(Array.from(guest.deposits.slice(k * S, (k + 1) * S))) * 100;
      const loans = sum(Array.from(guest.loans.slice(k * LM, (k + 1) * LM))) * 100;
      expect(deposits).toBeGreaterThan(0);
      expect(loans).toBeLessThanOrEqual(summary.loans + 1);
      expect(game.bank.tax.rate).toBe(home);
      rates.add(game.bank.tax.rate);
    }
    expect(rates.size).toBe(1);
    expect(sim.hash(game)).toBe(sim.hash(replay));
    expect(sim.forecast(sim.load(sim.save(game)), { months: 6 })).toEqual(sim.forecast(game, { months: 6 }));
    expect(projected.months).toHaveLength(6);
    for (const m of projected.months) expect(m.taxRate).toBe(home);

    // Exit the only WY office. Selling deposits does not sell the outstanding loans.
    expect(sim.submitDecisions(game, { officeActions: [{ office: 1, action: 'sell' }] }).ok).toBe(true);
    const sold = sim.advanceMonth(game);
    expect(sold.changes.some(c => c.control === 'office.sold.branch')).toBe(true);
    const guest = game.franchise;
    if (!guest) throw new Error('missing balances after sale');
    const k = guest.counties.indexOf(MAPLE);
    expect(k).toBeGreaterThanOrEqual(0);
    expect(guest.branches[k]).toBe(0);
    const deposits = sum(guest.deposits.slice(k * S, (k + 1) * S)) * 100;
    const loans = sum(guest.loans.slice(k * LM, (k + 1) * LM)) * 100;
    expect(loans).toBeGreaterThan(0);
    expect(deposits).toBe(0);
    expect(sold.summary.taxRate).toBe(home);
    expect(sold.summary.taxRate).toBe(replay.bank.tax.rate);
  });

  it('starts an office when the month is advanced, opens it when its months are up, and pays for both', () => {
    const game = played(0, careful);
    const plain = played(0, careful);
    expect(engine.submitDecisions(game, { offices: [{ county: FIR, kind: 'branch' }, { county: MAPLE, kind: 'lpo' }] })).toEqual({ ok: true, issues: [] });
    expect(game.settings.offices).toHaveLength(2);
    const first = engine.advanceMonth(game);
    engine.advanceMonth(plain);
    expect(first.changes.filter((change) => change.control.startsWith('office.'))).toEqual([
      { month: 0, area: 'branchNetwork', mode: 'manual', kind: 'action', control: 'office.started.branch', to: 'Fir, CA', unit: 'text' },
      { month: 0, area: 'branchNetwork', mode: 'manual', kind: 'action', control: 'office.started.lpo', to: 'Maple, NV', unit: 'text' },
    ]);
    // Decided, not open: the bank counts the counties as its own, with no office in them yet.
    expect(game.settings.offices).toEqual([]);
    expect(game.franchise).toMatchObject({ counties: [FIR, LARCH, MAPLE], branches: [0, 1, 0], loanOffices: [0, 0, 0] });
    // The branch is an application to the regulator, decided in its third month; the loan office needs none.
    expect(game.franchise?.opening).toEqual([
      { id: 1, county: FIR, kind: 'branch', tenure: 'lease', started: 0, opens: lease('branch').leadMonths, approved: -1, replaces: -1 },
      { id: 2, county: MAPLE, kind: 'lpo', tenure: 'lease', started: 0, opens: lease('lpo').leadMonths, approved: 0, replaces: -1 },
    ]);
    expect(first.changes.filter((change) => change.control.startsWith('application.'))).toEqual([{ month: 0, area: 'branchNetwork', mode: 'manual', kind: 'action', control: 'application.applied.branch', to: applicationsConfig.kinds.branch.months, unit: 'months' }]);
    // The month they are decided costs entering Nevada and preparing the branch's application; Fir is in the bank's own state. The loan office's fit-out is bought, capitalized (Phase 7 stage 7); the branch's waits for its approval.
    expect(expense(game) - expense(plain)).toBeCloseTo(newState.oneTime + applicationsConfig.kinds.branch.cost, -3);
    expect(premises(game) - premises(plain)).toBeCloseTo(lease('lpo').fitOut, 2);
    // Until one opens or is approved there is nothing more to pay, and no business from either county.
    engine.advanceMonth(game);
    engine.advanceMonth(plain);
    expect(expense(game) - expense(plain)).toBeCloseTo(0, -3);
    // Marketing's budget is a share of assets: the game that paid for its offices spends a little less, and wins a little less (Phase 7 stage 5).
    expect(sum(game.franchise?.deposits ?? [])).toBeCloseTo(sum(plain.franchise?.deposits ?? []), -4);

    // The loan office opens in its third month: lending in Maple and no deposits, and it and its state cost money every month. The branch is approved, and its fit-out paid.
    const third = engine.advanceMonth(game);
    engine.advanceMonth(plain);
    expect(third.changes.filter((change) => change.control.startsWith('office.'))).toEqual([{ month: 2, area: 'branchNetwork', mode: 'manual', kind: 'action', control: 'office.opened.lpo', to: 'Maple, NV', unit: 'text' }]);
    expect(third.changes.find((change) => change.control === 'application.granted.branch')).toMatchObject({ to: true });
    expect(third.alerts.find((alert) => alert.kind === 'approvalGranted')).toMatchObject({ ratio: 1, policy: 'branch' });
    expect(game.franchise).toMatchObject({ branches: [0, 1, 0], loanOffices: [0, 0, 1] });
    expect(game.franchise?.opening).toEqual([{ id: 1, county: FIR, kind: 'branch', tenure: 'lease', started: 0, opens: lease('branch').leadMonths, approved: 2, replaces: -1 }]);
    const grown = 1.03 ** (2 / 12);
    // The branch's fit-out is bought as it is approved, capitalized.
    expect(premises(game) - premises(plain)).toBeCloseTo((lease('lpo').fitOut + lease('branch').fitOut * grown), -1);
    // The office itself, to within a few hundred dollars, beside its people: its first loans have been approved and have yet to close. Its fit-out is depreciated from the month it opens.
    const pay = (g: GameState) => (g.staff.month.pay + g.staff.month.commission + g.staff.month.severance) / 100;
    const depreciated = lease('lpo').fitOut / officeSettings.lives.fitOut;
    expect(expense(game) - expense(plain) - (pay(game) - pay(plain))).toBeGreaterThan(((yearly('lpo') + newState.annual) / 12) * grown * 0.99 + depreciated);
    expect(expense(game) - expense(plain) - (pay(game) - pay(plain))).toBeLessThan(((yearly('lpo') + newState.annual) / 12) * grown * 1.15 + depreciated);
    // Its people: the loan office's administrator, and lenders hired toward those it keeps.
    expect(sum(Array.from(game.staff.headcount))).toBeGreaterThan(sum(Array.from(plain.staff.headcount)));
    expect(sum(Array.from(game.staff.lenders))).toBeGreaterThan(sum(Array.from(plain.staff.lenders)));
    expect(pay(game)).toBeGreaterThan(pay(plain));
    const inMaple = (list: readonly number[] | undefined, width: number) => sum((list ?? []).slice(2 * width, 3 * width));
    expect(sum(Array.from(game.bank.loans.pipeline.volume))).toBeGreaterThan(sum(Array.from(plain.bank.loans.pipeline.volume)));
    expect(inMaple(game.franchise?.deposits, S)).toBe(0);
    // The rates it prices against stay those of the county it gathers deposits in: its marketing there, now spread over the loan office's county too, moves who holds what a little.
    expect(Object.keys(game.franchise?.survey ?? {})).toEqual(Object.keys(plain.franchise?.survey ?? {}));
    for (const [kind, rate] of Object.entries(plain.franchise?.survey ?? {})) expect(game.franchise?.survey[kind]).toBeCloseTo(rate, 6);

    // The branch opens in its seventh month and gathers deposits in Fir from then on. By then the loan office's loans have closed.
    engine.advance(game, { target: { months: 3 }, stopOn: [] });
    expect(inMaple(game.franchise?.loans, LM)).toBeGreaterThan(0);
    expect(game.franchise).toMatchObject({ branches: [0, 1, 0] });
    expect(sum((game.franchise?.deposits ?? []).slice(0, S))).toBe(0);
    const seventh = engine.advanceMonth(game);
    expect(seventh.changes.some((change) => change.control === 'office.opened.branch' && change.to === 'Fir, CA')).toBe(true);
    expect(game.franchise).toMatchObject({ branches: [1, 1, 0], opening: [] });
    expect(sum((game.franchise?.deposits ?? []).slice(0, S))).toBeGreaterThan(0);
    engine.advance(plain, { target: { months: 21 }, stopOn: [] });
    engine.advance(game, { target: { months: 17 }, stopOn: [] });
    expect(deposits(game)).toBeGreaterThan(1.3 * deposits(plain));
    expect(loans(game)).toBeGreaterThan(1.3 * loans(plain));
    // Every dollar is still in a county, and the counties still add up with the bank in three of them (the invariants ran every month).
    expect(sum(game.franchise?.deposits ?? []) * 100).toBeCloseTo(deposits(game), -2);
    const view = networkView(engine.catalog, engine.markets, game);
    expect(view).toMatchObject({ branches: 2, loanOffices: 1, states: 2, opening: [], queued: [] });
    expect(view?.counties.map((county) => [county.label, county.branches, county.loanOffices])).toEqual([['Fir, CA', 1, 0], ['Larch, CA', 1, 0], ['Maple, NV', 0, 1]]);
    expect(sum(view?.counties.map((county) => county.deposits) ?? []) * 100).toBeCloseTo(deposits(game), -2);
    // Every office's space and upkeep, the first branch's among them, and the second state.
    expect(sum(Object.values(view?.annualCost ?? {}))).toBeCloseTo((2 * yearly('branch') + yearly('lpo') + newState.annual) * 1.03 ** 2, 0);
  });

  it('refuses an office the bank cannot open, and says why', () => {
    const game = engine.newGame(setup);
    const refused = (offices: { county: number; kind: string }[]) => engine.submitDecisions(game, { offices: offices as never }).issues;
    expect(refused([{ county: 3, kind: 'branch' }])).toEqual([{ control: 'offices.0.county', code: 'outOfRange', min: 0, max: 2 }]);
    expect(refused([{ county: 0.5, kind: 'lpo' }])).toMatchObject([{ control: 'offices.0.county', code: 'notWholeNumber' }]);
    expect(refused([{ county: FIR, kind: 'kiosk' }])).toEqual([{ control: 'offices.0.kind', code: 'unknown' }]);
    const many = Array.from({ length: officeSettings.maxUnderWay + 1 }, () => ({ county: FIR, kind: 'lpo' }));
    expect(refused(many)).toEqual([{ control: 'offices', code: 'outOfRange', min: 0, max: officeSettings.maxUnderWay }]);
    expect(game.settings.offices).toEqual([]);
    // Offices under way count against the most a bank may have in hand.
    expect(refused(many.slice(1))).toEqual([]);
    engine.advanceMonth(game);
    expect(refused([{ county: FIR, kind: 'lpo' }])).toEqual([{ control: 'offices', code: 'outOfRange', min: 0, max: 0 }]);
    expect(officeQuote(engine.catalog, engine.markets as NonNullable<typeof engine.markets>, game, FIR, 'lpo')).toMatchObject({ allowed: false, reason: 'tooManyUnderWay' });

    // A bank short of capital gets no branch approved; a loan production office needs no approval.
    const short = played(2);
    (short.summaries.at(-1) as { category: string }).category = 'undercapitalized';
    expect(engine.submitDecisions(short, { offices: [{ county: FIR, kind: 'branch' }, { county: FIR, kind: 'lpo' }] }).issues).toEqual([{ control: 'offices.0', code: 'undercapitalized' }]);
    expect(engine.submitDecisions(short, { offices: [{ county: FIR, kind: 'lpo' }] }).ok).toBe(true);
    expect(officeQuote(engine.catalog, engine.markets as NonNullable<typeof engine.markets>, short, FIR, 'branch')).toMatchObject({ allowed: false, reason: 'undercapitalized' });
    (short.summaries.at(-1) as { category: string }).category = 'adequatelyCapitalized';
    expect(engine.submitDecisions(short, { offices: [{ county: FIR, kind: 'branch' }] }).ok).toBe(true);

    // A bank that is not in the county markets has nowhere to open one.
    const { homeCounty: _home, ...elsewhere } = setup;
    void _home;
    const outside = engine.newGame(elsewhere);
    expect(engine.submitDecisions(outside, { offices: [{ county: FIR, kind: 'lpo' }] }).issues).toEqual([{ control: 'offices', code: 'notAllowed' }]);
    expect(engine.submitDecisions(outside, { offices: [] }).ok).toBe(true);
    expect(networkView(engine.catalog, engine.markets, outside)).toBeNull();
  });

  it('quotes what an office takes and costs, with the cost of a state the bank is not in', () => {
    const game = played(12);
    const quote = (county: number, kind: 'branch' | 'lpo') => officeQuote(engine.catalog, engine.markets as NonNullable<typeof engine.markets>, game, county, kind);
    const grown = 1.03;
    expect(quote(FIR, 'branch')).toMatchObject({ county: FIR, kind: 'branch', allowed: true, reason: null, leadMonths: lease('branch').leadMonths, opens: 12 + lease('branch').leadMonths, oneTime: expect.closeTo(lease('branch').fitOut * grown, 6), annual: Object.fromEntries(Object.entries(officeYear(bankConfig.operations, engine.markets?.assets ?? null, FIR, 'branch')).map(([line, amount]) => [line, expect.closeTo(amount * grown, 6)])), newState: null, application: { months: applicationsConfig.kinds.branch.months, cost: expect.closeTo(applicationsConfig.kinds.branch.cost * grown, 6), odds: expect.closeTo(1 / (1 + Math.exp(-applicationsConfig.kinds.branch.logit)), 6) } });
    // A loan production office needs no application.
    expect(quote(FIR, 'lpo').application).toBeNull();
    expect(quote(MAPLE, 'lpo')).toMatchObject({ leadMonths: lease('lpo').leadMonths, newState: { oneTime: expect.closeTo(newState.oneTime * grown, 6), annual: expect.closeTo(newState.annual * grown, 6) } });
    // A national bank carries less of a state's yearly cost; once an office there is queued, a second pays nothing more to enter.
    const national = engine.newGame({ ...setup, charter: 'national' });
    expect(officeQuote(engine.catalog, engine.markets as NonNullable<typeof engine.markets>, national, MAPLE, 'branch').newState?.annual).toBeCloseTo(newState.annual * newState.nationalCharterShare, 6);
    engine.submitDecisions(game, { offices: [{ county: MAPLE, kind: 'lpo' }] });
    expect(quote(MAPLE, 'branch').newState).toBeNull();
    expect(networkView(engine.catalog, engine.markets, game)?.queued).toEqual([{ county: MAPLE, kind: 'lpo', label: 'Maple, NV', tenure: 'lease' }]);
    // Two offices in a new state decided together pay to enter it once.
    const plain = played(12);
    engine.submitDecisions(game, { offices: [{ county: MAPLE, kind: 'lpo' }, { county: MAPLE, kind: 'lpo' }] });
    engine.advanceMonth(game);
    engine.advanceMonth(plain);
    expect(expense(game) - expense(plain)).toBeCloseTo(newState.oneTime * grown, -3);
    expect(premises(game) - premises(plain)).toBeCloseTo(2 * lease('lpo').fitOut * grown, 1);
  });

  it('isolates every book, typed array and random stream while previewing a queued branch', () => {
    const game = played(6, careful);
    expect(engine.submitDecisions(game, { offices: [{ county: FIR, kind: 'branch' }] }).ok).toBe(true);
    const before = structuredClone(game);
    const bytes = engine.save(game);
    const control = engine.load(bytes);
    const draft = engine.forecastState(game);
    expect(draft.bank.ledger.periods[0]?.closing.buffer).not.toBe(game.bank.ledger.periods[0]?.closing.buffer);
    expect(engine.submitDecisions(draft, { depositRates: { mmda: 0.045 } }).ok).toBe(true);
    const run = () => engine.forecast(game, { months: 12, scenario: 'adverse' });
    const initial = run();
    engine.forecast(draft, { months: 12 });
    engine.fan(game, 2);
    expect(run()).toEqual(initial);
    expect(structuredClone(game)).toStrictEqual(before);
    expect(Buffer.compare(engine.save(game), bytes)).toBe(0);
    for (const state of [game, control]) engine.advance(state, { target: { months: 3 }, stopOn: [] });
    expect(engine.hash(game)).toBe(engine.hash(control));
  });

  it('forecasts a branch it has only queued: its cost at once, and the deposits of a county it has never been in', () => {
    const game = played(6, careful);
    const before = engine.forecast(game, { months: 36 });
    engine.submitDecisions(game, { offices: [{ county: FIR, kind: 'branch' }] });
    const hash = engine.hash(game);
    const after = engine.forecast(game, { months: 36 });
    expect(engine.hash(game)).toBe(hash);
    expect(game.franchise?.counties).toEqual([LARCH]);
    // Its application costs what preparing it does at once; its fit-out is bought once it is approved, two months on, as the odds make likely, and capitalized: no expense until it opens and is depreciated.
    expect(((after.months[0]?.noninterestExpense ?? 0) - (before.months[0]?.noninterestExpense ?? 0)) / 100).toBeCloseTo(applicationsConfig.kinds.branch.cost * 1.03 ** 0.5, -3);
    const approved = applicationsConfig.kinds.branch.months;
    expect(Math.abs(((after.months[approved]?.noninterestExpense ?? 0) - (before.months[approved]?.noninterestExpense ?? 0)) / 100)).toBeLessThan(0.05 * lease('branch').fitOut);
    // The same forecast from a copy handed to an engine with no banks or markets in it, as the app's forecasting worker has.
    const light = engine.forecastState(game);
    expect([light.industry, light.markets, light.regional]).toEqual([null, null, null]);
    expect(light.franchise?.counties).toEqual([FIR, LARCH]);
    const elsewhere = createEngine(config, { checkInvariants: true, assets: { ...fixtureAssets(), markets: marketsFixture(), industry: industryFixture() } });
    const projected = elsewhere.forecast(elsewhere.load(engine.save(light)), { months: 36 });
    expect(projected.months).toEqual(after.months);
    expect(projected.valuation).toEqual(after.valuation);
    // Nothing more until it opens, but for what the cost of building it does to the bank's pricing (the cash its fit-out took leaves it a little shorter of funding, so its rates answer a little more); then the county's deposits come, as the markets stood when it was scouted.
    expect((after.months[lease('branch').leadMonths - 1]?.deposits ?? 0) / (before.months[lease('branch').leadMonths - 1]?.deposits ?? 1)).toBeCloseTo(1, 2);
    expect(after.months[35]?.deposits ?? 0).toBeGreaterThan(1.2 * (before.months[35]?.deposits ?? 0));
    // The forecast is close to what then happens.
    engine.advance(game, { target: { months: 18 }, stopOn: [] });
    expect((after.months[17]?.deposits ?? 0) / deposits(game)).toBeGreaterThan(0.8);
    expect((after.months[17]?.deposits ?? 0) / deposits(game)).toBeLessThan(1.25);
  });

  it('saves offices under way', () => {
    const game = played(3, (made) => engine.submitDecisions(made, { offices: [{ county: FIR, kind: 'branch' }] }));
    engine.submitDecisions(game, { offices: [{ county: MAPLE, kind: 'lpo' }] });
    const opened = engine.load(engine.save(game));
    expect(opened.franchise?.opening).toEqual([{ id: 1, county: FIR, kind: 'branch', tenure: 'lease', started: 0, opens: lease('branch').leadMonths, approved: 2, replaces: -1 }]);
    expect(opened.settings.offices).toEqual([{ county: MAPLE, kind: 'lpo' }]);
    engine.advance(game, { target: { months: 6 }, stopOn: [] });
    engine.advance(opened, { target: { months: 6 }, stopOn: [] });
    expect(engine.hash(opened)).toBe(engine.hash(game));
    expect(opened.franchise).toMatchObject({ branches: [1, 1, 0], loanOffices: [0, 0, 1] });
    // A save that names an office in a county the bank has not entered is not opened.
    const broken = structuredClone(game);
    broken.franchise?.opening.push({ id: 9, county: 9, kind: 'branch', tenure: 'lease', started: 0, opens: 9, approved: 0, replaces: -1 });
    expect(() => engine.load(engine.save(broken))).toThrow(/which offices the bank is opening/);
  });
});
