/**
 * Deposit insurance and size thresholds (10_capital_and_regulation.md §8-§9): each way of pricing
 * worked by hand on the shipped scorecards and schedules, a worse figure never paying less, the
 * thresholds' bases and costs, the player's bank priced and charged in a game, and the other banks
 * and the Deposit Insurance Fund on the fixture's banks.
 */
import { assessmentsConfig, bankConfig, capitalConfig, cohortsConfig, craConfig, creditConfig, examsConfig, industryConfig, loanProducts, macroModelConfig, opexConfig, STAFFED_FUNCTIONS, thresholdsConfig, tiersConfig, type StaffedFunction } from '@denovo/config';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  functionPay,
  operationsStaff,
  buildIndustryModel,
  consensusPath,
  bunchingCap,
  coveredBits,
  createEngine,
  createIndustryAssessments,
  createIndustryCapital,
  createIndustryMonth,
  createIndustryState,
  FUND_AT,
  industryCreditParts,
  loanMixCategory,
  marketRatesFromMacro,
  money,
  NO_CYCLE,
  playerPricing,
  priceAssessment,
  recordThresholds,
  RESULT_AT,
  RESULT_LINES,
  RESULT_MONTHS,
  scheduleOf,
  stepCost,
  thresholdCosts,
  thresholdLines,
  YEAR_ENDS,
  type AssessmentFigures,
  type NewGameSetup,
  type Ratings,
} from '../src/index';
import { industryFixture } from './industry-fixture';
import { fixtureAssets } from './macro-fixture';

const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const rated = (component: number, composite = component): Ratings => ({ capital: component, assetQuality: component, management: component, earnings: component, liquidity: component, sensitivity: component, composite });
const START = assessmentsConfig.fund.reserveRatioAtStart;

/** A bank as the FDIC reads it: middling, well capitalized and rated 2. */
const BANK: AssessmentFigures = {
  pricing: 'establishedSmall',
  category: 'wellCapitalized',
  ratings: rated(2),
  leverage: 0.1,
  pretaxReturn: 0.012,
  nonperforming: 0.01,
  otherRealEstate: 0.002,
  brokeredToAssets: 0,
  brokeredToBase: 0,
  domesticToBase: 0.8,
  growth: 0.05,
  fourYearGrowth: 0.2,
  loanMix: 0.9,
  unsecuredDebt: 0,
  concentration: 0.5,
  creditQuality: 0.05,
  coreDeposits: 0.7,
  liquidity: 0.2,
};

describe('a newly insured bank', () => {
  it('pays by its risk category, from its capital group and its composite', () => {
    const at = (category: AssessmentFigures['category'], composite: number) => priceAssessment(assessmentsConfig, { ...BANK, pricing: 'newSmall', category, ratings: rated(composite) }, START);
    expect(at('wellCapitalized', 2)).toMatchObject({ riskCategory: 1, total: 9 });
    expect(at('wellCapitalized', 3)).toMatchObject({ riskCategory: 2, total: 14 });
    expect(at('adequatelyCapitalized', 1)).toMatchObject({ riskCategory: 2, total: 14 });
    expect(at('wellCapitalized', 4)).toMatchObject({ riskCategory: 3, total: 21 });
    expect(at('undercapitalized', 2)).toMatchObject({ riskCategory: 3, total: 21 });
    expect(at('significantlyUndercapitalized', 5)).toMatchObject({ riskCategory: 4, total: 32 });
    // Not yet rated: supervisory group A.
    expect(priceAssessment(assessmentsConfig, { ...BANK, pricing: 'newSmall', ratings: null }, START)).toMatchObject({ riskCategory: 1, rate: 0.0009 });
  });

  it('takes the brokered deposit adjustment in categories II to IV, held to its most', () => {
    // Brokered deposits 30% of the base against domestic deposits of 80%: 25 × (0.30 − 0.10 × 0.80) = 5.5 basis points.
    const brokered = { ...BANK, pricing: 'newSmall' as const, brokeredToBase: 0.3, domesticToBase: 0.8 };
    expect(priceAssessment(assessmentsConfig, { ...brokered, ratings: rated(3) }, START).brokeredAdjustment).toBeCloseTo(5.5, 10);
    expect(priceAssessment(assessmentsConfig, { ...brokered, ratings: rated(3) }, START).total).toBeCloseTo(19.5, 10);
    // Category I takes none; and no more than ten basis points: 25 × (0.90 − 0.08) = 20.5, held to 10.
    expect(priceAssessment(assessmentsConfig, { ...brokered, ratings: rated(2) }, START).brokeredAdjustment).toBe(0);
    expect(priceAssessment(assessmentsConfig, { ...brokered, brokeredToBase: 0.9, category: 'undercapitalized', ratings: rated(4) }, START).total).toBeCloseTo(42, 10);
  });
});

describe('an established small bank', () => {
  it('pays what the scorecard gives, worked by hand, held to its composite’s bounds, less its unsecured debt', () => {
    const weak: AssessmentFigures = { ...BANK, ratings: rated(3), leverage: 0.07, pretaxReturn: -0.005, nonperforming: 0.03, otherRealEstate: 0.01, brokeredToAssets: 0.15, fourYearGrowth: 0.5, growth: 0.02, loanMix: 1.2, unsecuredDebt: 0.01 };
    const priced = priceAssessment(assessmentsConfig, weak, START);
    // Each measure in percent times its multiplier: brokered deposits are 5% over a tenth of assets at a bank that grew by half in four years.
    expect(priced.terms.leverage).toBeCloseTo(-1.264 * 7, 10);
    expect(priced.terms.pretaxReturn).toBeCloseTo(-0.72 * -0.5, 10);
    expect(priced.terms.nonperforming).toBeCloseTo(0.942 * 3, 10);
    expect(priced.terms.otherRealEstate).toBeCloseTo(0.519 * 1, 10);
    expect(priced.terms.brokered).toBeCloseTo(0.264 * 5, 10);
    expect(priced.terms.growth).toBeCloseTo(0.061 * 2, 10);
    expect(priced.terms.loanMix).toBeCloseTo(1.5 * 1.2, 10);
    expect(priced.terms.camels).toBeCloseTo(1.519 * 3, 10);
    // 9.352 − 8.848 + 0.36 + 2.826 + 0.519 + 1.32 + 0.122 + 1.8 + 4.557 = 12.008, inside composite 3's 8 to 32.
    expect(priced.computed).toBeCloseTo(12.008, 10);
    expect(priced.initial).toBeCloseTo(12.008, 10);
    // Unsecured debt of 1% of the base: (40 + 12.008) × 0.01 = 0.52008 off, under both its limits.
    expect(priced.unsecuredAdjustment).toBeCloseTo(0.52008, 10);
    expect(priced.total).toBeCloseTo(11.48792, 10);
    // The same bank growing slowly counts no brokered deposits.
    expect(priceAssessment(assessmentsConfig, { ...weak, fourYearGrowth: 0.3 }, START).terms.brokered).toBe(0);
  });

  it('holds each measure to its cutoffs, and a sound bank pays its bounds’ least', () => {
    const sound = priceAssessment(assessmentsConfig, BANK, START);
    // 9.352 − 12.64 − 0.864 + 0.942 + 0.1038 + 0.305 + 1.35 + 3.038 = 1.5868, under composite 2's least of 5.
    expect(sound.computed).toBeCloseTo(1.5868, 10);
    expect(sound.total).toBe(5);
    expect(priceAssessment(assessmentsConfig, { ...BANK, leverage: 0.3 }, START).terms.leverage).toBeCloseTo(-1.264 * 13, 10);
    expect(priceAssessment(assessmentsConfig, { ...BANK, nonperforming: 0.5 }, START).terms.nonperforming).toBeCloseTo(0.942 * 7, 10);
    // The unsecured adjustment is no more than half the initial rate: 0.5 × 5.
    expect(priceAssessment(assessmentsConfig, { ...BANK, unsecuredDebt: 0.5 }, START).total).toBeCloseTo(2.5, 10);
  });

  it('never pays less for a worse figure', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 0.2, noNaN: true }), fc.double({ min: 0, max: 0.05, noNaN: true }), fc.integer({ min: 1, max: 5 }), fc.double({ min: 0, max: 0.4, noNaN: true }), (leverage, worse, composite, unsecuredDebt) => {
        const base = { ...BANK, ratings: rated(composite), unsecuredDebt };
        const price = (figures: AssessmentFigures) => priceAssessment(assessmentsConfig, figures, START).total;
        expect(price({ ...base, leverage: leverage - worse })).toBeGreaterThanOrEqual(price({ ...base, leverage }) - 1e-9);
        expect(price({ ...base, nonperforming: 0.01 + worse })).toBeGreaterThanOrEqual(price(base) - 1e-9);
        expect(price({ ...base, pretaxReturn: 0.012 - worse })).toBeGreaterThanOrEqual(price(base) - 1e-9);
      }),
      { numRuns: 300 },
    );
  });
});

describe('a large bank', () => {
  it('pays from its score, worked by hand, between its schedule’s bounds', () => {
    // Every measure halfway between its cutoffs scores 50; rated 2 throughout, its CAMELS score (2 − 1) / (3.5 − 1) = 40.
    const large: AssessmentFigures = { ...BANK, pricing: 'large', leverage: 0.095, concentration: 0.75, pretaxReturn: 0.01, creditQuality: 0.26, coreDeposits: 0.45, liquidity: 0.175, unsecuredDebt: 0.02, brokeredToBase: 0.4 };
    const priced = priceAssessment(assessmentsConfig, large, START);
    for (const id of ['leverage', 'concentration', 'coreEarnings', 'creditQuality', 'coreDeposits', 'liquidity'] as const) expect(priced.terms[id]).toBeCloseTo(50, 9);
    expect(priced.terms.camels).toBeCloseTo(40, 9);
    // 0.3 × 40 + 0.5 × 50 + 0.2 × 50 = 47; from 30 to 90 is 5 to 32: 5 + 27 × 17 / 60 = 12.65.
    expect(priced.computed).toBeCloseTo(47, 9);
    expect(priced.initial).toBeCloseTo(12.65, 9);
    // Well capitalized and rated 2: no brokered deposit adjustment. Unsecured debt: (40 + 12.65) × 0.02 = 1.053.
    expect(priced.brokeredAdjustment).toBe(0);
    expect(priced.total).toBeCloseTo(12.65 - 1.053, 9);
    // Rated 3, it takes the brokered adjustment (25 × (0.4 − 0.08) = 8) and scores more.
    const worse = priceAssessment(assessmentsConfig, { ...large, ratings: rated(3) }, START);
    expect(worse.brokeredAdjustment).toBeCloseTo(8, 9);
    expect(worse.initial).toBeGreaterThan(priced.initial);
  });
});

describe('the schedules and the loan mix index', () => {
  it('chooses the schedule by the fund’s reserve ratio, and adds the restoration’s two points under the statutory minimum', () => {
    expect(scheduleOf(assessmentsConfig, 0.0149)).toBe(0);
    expect(scheduleOf(assessmentsConfig, 0.021)).toBe(1);
    expect(scheduleOf(assessmentsConfig, 0.03)).toBe(2);
    const weak: AssessmentFigures = { ...BANK, ratings: rated(3), leverage: 0.07, pretaxReturn: -0.005, nonperforming: 0.03, otherRealEstate: 0.01, brokeredToAssets: 0.15, fourYearGrowth: 0.5, growth: 0.02, loanMix: 1.2 };
    // From a ratio of 2% the scorecard is moved three points down: 12.008 − 3, inside composite 3's 5 to 28.
    expect(priceAssessment(assessmentsConfig, weak, 0.021).total).toBeCloseTo(9.008, 10);
    // A newly insured bank keeps the first schedule.
    expect(priceAssessment(assessmentsConfig, { ...BANK, pricing: 'newSmall' }, 0.03).total).toBe(9);
    // Under 1.35% every rate carries two more points.
    expect(priceAssessment(assessmentsConfig, { ...BANK, pricing: 'newSmall' }, 0.013)).toMatchObject({ restoration: 2, total: 11 });
  });

  it('reads a loan’s category from its line of the call report, the longest match', () => {
    expect(loanMixCategory(assessmentsConfig, 'RC-C 1.a.(1)')).toBe('constructionDevelopment');
    expect(loanMixCategory(assessmentsConfig, 'RC-C 1.e.(2)')).toBe('nonfarmNonresidential');
    expect(loanMixCategory(assessmentsConfig, 'RC-C 10')).toBe('leases');
    expect(loanMixCategory(assessmentsConfig, 'RC-C 6.a')).toBe('creditCard');
    expect(loanMixCategory(assessmentsConfig, 'RC-C 8')).toBeNull();
    // Every loan product of the catalog but those the index leaves out (loans to governments and to nonbank lenders) has a category.
    const left = loanProducts.filter((p) => loanMixCategory(assessmentsConfig, p.callReport.rcLine) === null).map((p) => p.callReport.rcLine);
    expect(new Set(left)).toEqual(new Set(['RC-C 8', 'RC-C 9.a', 'RC-C 9.b']));
  });
});

describe('size thresholds', () => {
  const lines = thresholdLines(thresholdsConfig, craConfig.sizes, opexConfig.lines.map((line) => line.id));
  const bit = (id: string) => 1 << lines.findIndex((line) => line.id === id);

  it('lists every threshold with the act’s sizes, from the smallest, on lines that exist', () => {
    expect(lines.map((line) => line.id)).toEqual(['craIntermediate', 'audit', 'internalControl', 'craLarge', 'midsize', 'large', 'resolutionPlan', 'categoryFour', 'categoryThree', 'categoryTwo']);
    expect(() => thresholdLines({ ...thresholdsConfig, cra: { ...thresholdsConfig.cra, large: { ...thresholdsConfig.cra.large, line: 'nowhere' } } }, craConfig.sizes, opexConfig.lines.map((line) => line.id))).toThrow(/no operating cost line/);
  });

  it('costs from the first figure at the threshold to the second at its top, held there', () => {
    const audit = lines.find((line) => line.id === 'audit');
    if (!audit) throw new Error('no audit threshold');
    expect(stepCost(audit.yearly, audit, 500e6)).toBe(150_000);
    expect(stepCost(audit.yearly, audit, 750e6)).toBe(225_000);
    expect(stepCost(audit.yearly, audit, 2e9)).toBe(300_000);
  });

  it('reads each basis: the last December 31, each of four quarter ends, their average', () => {
    // A year end over $500 million crosses the audit line and the act's intermediate size.
    expect(coveredBits(lines, [450e6, 450e6, 450e6, 450e6], 4, 520e6)).toBe(bit('audit') | bit('craIntermediate'));
    // $10 billion needs four quarter ends; three are not enough, nor three of four.
    expect(coveredBits(lines, [11e9, 11e9, 11e9, 9e9], 4, 0) & bit('large')).toBe(0);
    expect(coveredBits(lines, [11e9, 11e9, 11e9], 3, 0) & bit('large')).toBe(0);
    expect(coveredBits(lines, [11e9, 10e9, 10.5e9, 10e9], 4, 0) & bit('large')).toBe(bit('large'));
    // $50 billion on the average: one quarter under is no matter.
    expect(coveredBits(lines, [60e9, 55e9, 45e9, 48e9], 4, 0) & bit('resolutionPlan')).toBe(bit('resolutionPlan'));
  });

  it('has the other banks slow within the band under a threshold that bunches, and nowhere else', () => {
    expect(bunchingCap(lines, 9.5e9)).toBe(0.02);
    expect(bunchingCap(lines, 8.9e9)).toBeNull();
    expect(bunchingCap(lines, 10e9)).toBeNull();
    expect(bunchingCap(lines, 950e6)).toBeNull();
  });
});

describe('the player’s bank in a game', () => {
  const engine = createEngine(bankConfig, { checkInvariants: true });
  const $ = money.fromDollars;
  const setup: NewGameSetup = { seed: 'INSURED-1', bankName: 'Test Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), rates };

  it('opens newly insured at nine basis points, and is priced again at each quarter end from its report', () => {
    const state = engine.newGame(setup);
    state.plan = null; // A test of deposit insurance: the de novo plan's gates are enforcement.test.ts's.
    expect(state.insurance.rate).toBeCloseTo(0.0009, 12);
    engine.advance(state, { target: { months: 2 }, stopOn: [] });
    // Rated 3 before the quarter's end: risk category II for the quarter to come, and the player is told.
    state.supervision.ratings.set([3, 3, 3, 3, 3, 3, 3]);
    const turn = engine.advanceMonth(state);
    expect(state.insurance).toMatchObject({ pricing: 0, riskCategory: 2 });
    expect(state.insurance.rate).toBeCloseTo(0.0014, 12);
    expect(turn.alerts.find((alert) => alert.kind === 'insuranceRate')).toMatchObject({ policy: 'newSmall;2', ratio: 0.0014, assumed: 0.0009 });
    // The next month accrues at it.
    engine.advanceMonth(state);
    expect(state.insurance.monthAssessed).toBeGreaterThan(0);
    const view = engine.insurance(state);
    expect(view.rate).toBeCloseTo(0.0014, 12);
    expect(view.fund).toBeNull();
    expect(engine.insurance(engine.load(engine.save(state)))).toEqual(view);
  });

  it('is priced on the scorecard once insured five years, and as large after four quarter ends over $10 billion', () => {
    const state = engine.newGame(setup);
    expect(playerPricing(engine.catalog, state, assessmentsConfig.newlyInsuredMonths - 2)).toBe('newSmall');
    expect(playerPricing(engine.catalog, state, assessmentsConfig.newlyInsuredMonths - 1)).toBe('establishedSmall');
    state.thresholds.quarterAssets.set([11e9, 11e9, 11e9]);
    state.thresholds.quarters = 3;
    expect(playerPricing(engine.catalog, state, 0)).toBe('newSmall');
    state.thresholds.quarterAssets.set([11e9, 11e9, 11e9, 11e9]);
    state.thresholds.quarters = 4;
    expect(playerPricing(engine.catalog, state, 0)).toBe('large');
  });

  it('pays for a threshold once as it is crossed and every year it stands over it', () => {
    const state = engine.newGame(setup);
    state.plan = null; // A test of the thresholds' costs: the de novo plan's gates are enforcement.test.ts's.
    engine.advance(state, { target: { months: 3 }, stopOn: [] });
    // Taken to be a bank of $600 million at its last month and year end.
    const at = state.summaries.length - 1;
    state.summaries[at] = { ...(state.summaries[at] as (typeof state.summaries)[number]), totalAssets: $(600_000_000) };
    state.bank.fees.yearEndAssets = $(600_000_000);
    const crossed = recordThresholds(engine.catalog, state);
    expect(crossed.map((line) => line.id)).toEqual(['craIntermediate', 'audit']);
    const costs = thresholdCosts(engine.catalog, state);
    const audit = engine.catalog.thresholds.find((line) => line.id === 'audit');
    const cra = engine.catalog.thresholds.find((line) => line.id === 'craIntermediate');
    if (!audit || !cra) throw new Error('no thresholds');
    // A year of each is part people (Phase 7 stage 2: 7.P2), the rest bought; what it costs once is bought.
    const bought = (line: typeof audit) => (1 - (line.staff?.share ?? 0)) * stepCost(line.yearly, line, 600e6);
    expect(costs?.annual.professional).toBeCloseTo(bought(audit) + bought(cra), 6);
    expect(costs?.oneTime.professional).toBeCloseTo(stepCost(audit.oneTime, audit, 600e6) + stepCost(cra.oneTime, cra, 600e6), 6);
    // Their people are what the finance and the risk and compliance functions are asked for beside their own work.
    const decided = state.decisions ?? state.settings;
    const people = operationsStaff(engine.catalog, state, decided, 3, { assets: 1e8, loans: 0, employees: 0 });
    const plain = operationsStaff(engine.catalog, { ...state, thresholds: { ...state.thresholds, covered: 0 } }, decided, 3, { assets: 1e8, loans: 0, employees: 0 });
    const fn = (id: StaffedFunction) => STAFFED_FUNCTIONS.indexOf(id);
    const share = (line: typeof audit) => (line.staff?.share ?? 0) * stepCost(line.yearly, line, 600e6);
    expect((people[fn('finance')] as number) - (plain[fn('finance')] as number)).toBeCloseTo(share(audit) / functionPay(engine.catalog.config.staffing, 'finance', 1e8), 9);
    expect((people[fn('riskCompliance')] as number) - (plain[fn('riskCompliance')] as number)).toBeCloseTo(share(cra) / functionPay(engine.catalog.config.staffing, 'riskCompliance', 1e8), 9);
    // Beside the same bank without the record, the month's professional fees are that much more, and the one-time cost paid once (the outsourced payroll's fee moves a little with the people hired for them).
    const without = engine.load(engine.save(state));
    without.thresholds.covered = 0;
    without.thresholds.due = 0;
    without.thresholds.built = 0;
    engine.advanceMonth(state);
    engine.advanceMonth(without);
    const growth = (1 + opexConfig.annualGrowth) ** (3 / 12);
    const expected = ((costs?.annual.professional ?? 0) / 12 + (costs?.oneTime.professional ?? 0)) * growth * 100;
    const professional = engine.catalog.chart.leafByCode.get('8330') as number;
    const spent = (s: typeof state) => s.bank.ledger.periods.at(-1)?.activity[professional] as number;
    expect(Math.abs(spent(state) - spent(without) - expected)).toBeLessThan(10_000);
    expect(state.thresholds.due).toBe(0);
  });
});

describe('the other banks and the fund', () => {
  const model = buildIndustryModel(industryConfig, tiersConfig, cohortsConfig.aiSeasoningBucketMonths, industryFixture(), industryCreditParts({ credit: creditConfig, loanProducts, macro: macroModelConfig }), true);
  const capital = createIndustryCapital(model, capitalConfig);
  const lines = thresholdLines(thresholdsConfig, craConfig.sizes, opexConfig.lines.map((line) => line.id));
  const assessments = createIndustryAssessments(model, capital, assessmentsConfig, lines, examsConfig, creditConfig.concentration, loanProducts);
  const R = RESULT_LINES.length;
  const opened = () => {
    const state = createIndustryState(model, rates);
    // Rated as their filings would have them: every bank 2.
    for (let b = 0; b < model.count; b++) state.camels.set([2, 2, 2, 2, 2, 2, 2], b * 7);
    assessments.open(state, 0, 1e6);
    return state;
  };

  it('prices every bank as the game opens, holds that in its filed costs, and opens the fund at the config’s reserve ratio', () => {
    const state = opened();
    const least = (assessmentsConfig.schedules[0]?.established[0]?.[0] ?? 0) / 10_000;
    for (let b = 0; b < model.count; b++) {
      // Unsecured debt may take up to half the least initial rate off (Birch National Bank has subordinated debt).
      expect(state.assessmentRate[b]).toBeGreaterThanOrEqual(least * (1 - assessmentsConfig.unsecuredDebt.mostShareOfInitial) - 1e-12);
      expect(state.assessmentStart[b]).toBe(state.assessmentRate[b]);
    }
    // Every fixture bank was insured long ago, and Birch National Bank is under $10 billion: all are established small banks. The branch that files nothing pays the least, and keeps it.
    expect(Array.from(state.assessmentPricing)).toEqual([1, 1, 1, 1]);
    expect(state.assessmentRate[3]).toBe(least);
    // Birch at $11 billion at four quarter ends running is a large bank.
    for (let slot = 0; slot < RESULT_MONTHS; slot++) state.results[(slot * model.count + 1) * R + RESULT_AT.assets] = 11e9;
    expect(assessments.pricingOf(state, 1, 12)).toBe('large');
    const insured = assessments.insured(state) + 1e6;
    expect(state.fund[FUND_AT.insured]).toBeCloseTo(insured, 3);
    expect(state.fund[FUND_AT.balance]).toBeCloseTo(insured * START, 3);
    // Opening again changes nothing.
    const balance = state.fund[FUND_AT.balance];
    assessments.open(state, 0, 5e6);
    expect(state.fund[FUND_AT.balance]).toBe(balance);
  });

  it('moves a bank’s costs by its rate’s change from the start, and its month’s assessment goes to the fund', () => {
    const month = createIndustryMonth(model);
    const run = (raise: number) => {
      const state = opened();
      state.assessmentRate[0] = (state.assessmentRate[0] as number) + raise;
      month.decide(state, rates);
      month.resolve(state, { rates, cycle: NO_CYCLE, daysInMonth: 31, quarterEnd: false });
      return state;
    };
    const held = run(0);
    const raised = run(0.001);
    const cost = (state: ReturnType<typeof run>) => state.results[(0 * model.count + 0) * R + RESULT_AT.noninterestExpense] as number;
    const base = (held.assessed[0] as number) / (held.assessmentRate[0] as number) * 12;
    // The results are kept in single precision.
    expect(Math.abs(cost(raised) - cost(held) - (0.001 * base) / 12) / ((0.001 * base) / 12)).toBeLessThan(1e-5);
    expect(raised.assessed[0]).toBeCloseTo(((raised.assessmentRate[0] as number) * base) / 12, 4);
    // The fund takes the month in: every bank's assessment and the player's.
    const before = raised.fund[FUND_AT.balance] as number;
    const total = Array.from(raised.assessed).reduce((sum, value) => sum + value, 0);
    assessments.close(raised, 0, { rates, quarterEnd: false, yearEnd: false, prices: 1, playerAssessed: 500, playerInsured: 0 });
    const income = (before * 0.0411) / 12;
    const costs = (assessmentsConfig.fund.operatingCosts * (raised.fund[FUND_AT.insured] as number)) / 12;
    expect(raised.fund[FUND_AT.balance]).toBeCloseTo(before + total + 500 + income - costs, 2);
    expect(raised.fundHistory).toHaveLength(0);
  });

  it('measures the reserve ratio at a quarter end, and charges a bank a threshold it crosses in the game', () => {
    const state = opened();
    // Alder Bank, about $790 million as filed, is taken to have grown past a billion at every month end and its last year end.
    for (let slot = 0; slot < RESULT_MONTHS; slot++) state.results[(slot * model.count + 0) * R + RESULT_AT.assets] = 1.1e9;
    state.yearAssets[0 * YEAR_ENDS] = 1.1e9;
    assessments.close(state, 2, { rates, quarterEnd: true, yearEnd: false, prices: 1, playerAssessed: 0, playerInsured: 2e6 });
    expect(state.fundHistory).toHaveLength(1);
    expect(state.fund[FUND_AT.reserveRatio]).toBeCloseTo((state.fund[FUND_AT.balance] as number) / (state.fund[FUND_AT.insured] as number), 12);
    const internal = lines.findIndex((line) => line.id === 'internalControl');
    const line = lines[internal];
    if (!line) throw new Error('no internal control threshold');
    expect((state.stepCovered[0] as number) & (1 << internal)).toBe(1 << internal);
    expect(state.stepDue[0]).toBeCloseTo(stepCost(line.oneTime, line, 1.1e9), 6);
    // The audit line it stood over as the game opened is in its filed costs: only the new one costs it a year.
    expect(state.stepYearly[0]).toBeCloseTo(stepCost(line.yearly, line, 1.1e9), 6);
  });

  it('has a bank just under $10 billion slow its growth, where the month is built with the thresholds', () => {
    const plain = createIndustryMonth(model);
    const bunching = createIndustryMonth(model, { runs: bankConfig.runs, borrowing: bankConfig.borrowing, capital: capitalConfig, loans: loanProducts, thresholds: lines });
    const a = createIndustryState(model, rates);
    const b = createIndustryState(model, rates);
    // Birch National Bank holds about $9.3 billion and grows its deposits at 5% a year.
    const assets = a.results[(((a.resultsAt - 1 + RESULT_MONTHS) % RESULT_MONTHS) * model.count + 1) * R + RESULT_AT.assets] as number;
    expect(assets).toBeGreaterThan(9e9);
    expect(assets).toBeLessThan(10e9);
    plain.decide(a, rates);
    bunching.decide(b, rates);
    expect(a.depositGrowth[1]).toBeGreaterThan(0.02);
    expect(b.depositGrowth[1]).toBeCloseTo(0.02, 6);
    // Alder Bank, nowhere near a threshold that bunches, grows as it would.
    expect(b.depositGrowth[0]).toBe(a.depositGrowth[0]);
  });
});

describe('a replay of the banks’ past', () => {
  it('leaves the other banks’ costs as they filed them: priced once as the game opens, then held, with no step costs and no slowing', () => {
    const engine = createEngine(bankConfig, { checkInvariants: true, assets: { ...fixtureAssets(), industry: industryFixture() } });
    const state = engine.newGame({ seed: 'REPLAY-1', bankName: 'Test Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: money.fromDollars(3_000_000), surplus: money.fromDollars(27_000_000), preOpeningCosts: money.fromDollars(1_500_000) });
    state.plan = null; // A test of the other banks: the de novo plan's gates are enforcement.test.ts's.
    if (!state.macro) throw new Error('no economy');
    engine.playAlong(state, consensusPath(state.macro.outlook), 7);
    const banks = state.industry;
    if (!banks) throw new Error('no banks');
    expect(Array.from(banks.assessmentRate)).toEqual(Array.from(banks.assessmentStart));
    expect(Array.from(banks.stepYearly).every((cost) => cost === 0)).toBe(true);
    expect(banks.fundHistory).toHaveLength(0);
    // A game does price them again, and keeps the fund.
    const game = engine.newGame({ seed: 'REPLAY-1', bankName: 'Test Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: money.fromDollars(3_000_000), surplus: money.fromDollars(27_000_000), preOpeningCosts: money.fromDollars(1_500_000) });
    game.plan = null;
    engine.advance(game, { target: { months: 7 }, stopOn: [] });
    expect(game.industry?.fundHistory).toHaveLength(2);
  });
});

