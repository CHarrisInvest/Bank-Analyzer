/**
 * Examinations and CAMELS ratings (10_capital_and_regulation.md §5, §6.1-§6.2): the bands worked
 * by hand, a worse figure never scoring better, a sound bank beside banks each weak in one way
 * (the roadmap's "exam outcomes respond to inputs plausibly"), examiners' memory and the cycle,
 * the player's exams in a game, and the other banks' exams.
 */
import { bankConfig, CAMELS_COMPONENTS, capitalConfig, cohortsConfig, creditConfig, EXAM_METRICS, examsConfig, industryConfig, loanProducts, macroModelConfig, tiersConfig, type CamelsComponent, type ExamMetric } from '@denovo/config';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  bandScore,
  buildIndustryModel,
  createEngine,
  createIndustryCapital,
  createIndustryState,
  createIndustrySupervision,
  examCosts,
  examCycle,
  industryCreditParts,
  judgeExam,
  marketRatesFromMacro,
  money,
  RATING_SLOTS,
  scoreExam,
  type ExamFigures,
  type NewGameSetup,
} from '../src/index';
import { FIXTURE_BANKS, industryFixture, type FixtureBank } from './industry-fixture';

const metric = (id: ExamMetric) => examsConfig.metrics[id];
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });

/** A sound community bank, as an examiner would measure it. */
const SOUND: ExamFigures = {
  leverage: 0.11,
  totalRatio: 0.16,
  tangibleEquityAllIn: 0.1,
  classified: 0.03,
  chargeOffs: 0.6,
  concentration: 0.5,
  breaches: 0,
  growth: 0.06,
  efficiency: 0.6,
  returnOnAssets: 0.011,
  liquidAssets: 0.25,
  wholesale: 0.04,
  uninsured: 0.25,
  rateRiskUse: 0.4,
  marksToCapital: 0.05,
  findings: 0,
  compliance: 1.2,
  planDeviation: null,
  staffing: null,
  controls: null,
  deNovo: false,
  emergency: false,
  assumptionsOff: false,
  category: 'wellCapitalized',
};

describe('a metric against its bands', () => {
  it('scores 1.5 to 4.5 on the lines between ratings, straight between, held to 1 and 5', () => {
    // Leverage: higher is better; its lines are 12%, 8.5%, 6.5% and 5%.
    expect(metric('leverage').bands).toEqual([0.12, 0.085, 0.065, 0.05]);
    expect(bandScore(metric('leverage'), 0.12)).toBeCloseTo(1.5, 12);
    expect(bandScore(metric('leverage'), 0.085)).toBeCloseTo(2.5, 12);
    expect(bandScore(metric('leverage'), 0.1025)).toBeCloseTo(2, 12);
    expect(bandScore(metric('leverage'), 0.0575)).toBeCloseTo(4, 12);
    expect(bandScore(metric('leverage'), 0.3)).toBe(1);
    expect(bandScore(metric('leverage'), 0.04)).toBe(5);
    // Classified assets: lower is better; its lines are 1%, 10%, 25% and 45%.
    expect(bandScore(metric('classified'), 0.055)).toBeCloseTo(2, 12);
    expect(bandScore(metric('classified'), 0.35)).toBeCloseTo(4, 12);
    // Beyond the first line the score runs on at the slope of the band after it: nothing classified is 1.5 − 0.01 / 0.09.
    expect(bandScore(metric('classified'), 0)).toBeCloseTo(1.5 - 0.01 / 0.09, 12);
  });

  it('never scores a worse figure better', () => {
    fc.assert(
      fc.property(fc.constantFrom(...EXAM_METRICS), fc.double({ min: -2, max: 5, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true }), (id, value, step) => {
        const m = metric(id);
        const worse = m.better === 'higher' ? value - step : value + step;
        expect(bandScore(m, worse)).toBeGreaterThanOrEqual(bandScore(m, value) - 1e-12);
      }),
    );
  });
});

describe('what examiners make of a bank', () => {
  const sound = scoreExam(examsConfig, SOUND);
  /** The component a weakness falls on, and the figures of a mild and a severe case of it. */
  const WEAKNESSES: readonly { readonly component: CamelsComponent; readonly mild: Partial<ExamFigures>; readonly severe: Partial<ExamFigures> }[] = [
    { component: 'capital', mild: { leverage: 0.07, totalRatio: 0.115, tangibleEquityAllIn: 0.065 }, severe: { leverage: 0.045, totalRatio: 0.085, tangibleEquityAllIn: 0.03 } },
    { component: 'assetQuality', mild: { classified: 0.15, chargeOffs: 1.8 }, severe: { classified: 0.6, chargeOffs: 4.5 } },
    { component: 'management', mild: { breaches: 3, growth: 0.45, findings: 2 }, severe: { breaches: 10, growth: 1.1, findings: 7, compliance: 0.6 } },
    { component: 'earnings', mild: { returnOnAssets: 0.002 }, severe: { returnOnAssets: -0.015 } },
    { component: 'liquidity', mild: { liquidAssets: 0.11, wholesale: 0.3 }, severe: { liquidAssets: 0.04, wholesale: 0.55, uninsured: 0.85 } },
    { component: 'sensitivity', mild: { rateRiskUse: 1.1, marksToCapital: 0.3 }, severe: { rateRiskUse: 2, marksToCapital: 0.7 } },
  ];

  it('rates a sound bank 1 or 2 on every component', () => {
    const rated = judgeExam(examsConfig, sound, null, null);
    for (const id of CAMELS_COMPONENTS) expect(rated[id], id).toBeLessThanOrEqual(2);
    expect(rated.composite).toBeLessThanOrEqual(2);
  });

  it('rates each weakness worse in its component and in the composite, by more the weaker the bank', () => {
    for (const weakness of WEAKNESSES) {
      const mild = scoreExam(examsConfig, { ...SOUND, ...weakness.mild });
      const severe = scoreExam(examsConfig, { ...SOUND, ...weakness.severe });
      const id = weakness.component;
      expect(mild.components[id], `${id}, mild`).toBeGreaterThan(sound.components[id] + 0.5);
      expect(severe.components[id], `${id}, severe`).toBeGreaterThan(mild.components[id] + 0.5);
      expect(mild.composite, `${id}, composite`).toBeGreaterThan(sound.composite);
      expect(severe.composite, `${id}, composite`).toBeGreaterThan(mild.composite);
    }
  });

  it('rates capital no better than the bank\u2019s capital category allows', () => {
    // Leverage that is critically thin, beside a risk-based ratio that looks strong because the bank holds cash.
    const thin = scoreExam(examsConfig, { ...SOUND, leverage: 0.015, totalRatio: 0.3, tangibleEquityAllIn: 0.015, category: 'criticallyUndercapitalized' });
    expect(thin.components.capital).toBe(5);
    expect(scoreExam(examsConfig, { ...SOUND, category: 'undercapitalized' }).components.capital).toBe(examsConfig.capitalFloors.undercapitalized);
    expect(thin.composite).toBeGreaterThanOrEqual(5 - examsConfig.composite.dominantGap);
  });

  it('lets weak capital, asset quality or management rule the composite', () => {
    const weak = scoreExam(examsConfig, { ...SOUND, classified: 0.8, chargeOffs: 6 });
    expect(weak.components.assetQuality).toBeGreaterThan(4.5);
    // Never more than half a point better than the worse of the two, though every other component is sound.
    expect(weak.composite).toBeCloseTo(weak.components.assetQuality - examsConfig.composite.dominantGap, 12);
    expect(judgeExam(examsConfig, weak, null, null).composite).toBeGreaterThanOrEqual(4);
  });

  it('judges a new bank’s losses against its plan while it keeps its capital, and a bank borrowing in an emergency as illiquid', () => {
    const losing = { ...SOUND, returnOnAssets: -0.03 };
    expect(scoreExam(examsConfig, losing).components.earnings).toBe(5);
    expect(scoreExam(examsConfig, { ...losing, deNovo: true }).components.earnings).toBe(examsConfig.deNovoEarningsCap);
    expect(scoreExam(examsConfig, { ...SOUND, emergency: true }).components.liquidity).toBe(examsConfig.emergencyFloor);
    expect(scoreExam(examsConfig, { ...SOUND, assumptionsOff: true }).components.sensitivity).toBeCloseTo(sound.components.sensitivity + examsConfig.assumptionsOffAdd, 12);
  });

  it('leans on the last ratings, and moves by examiners’ judgment', () => {
    const strong = scoreExam(examsConfig, { ...SOUND, leverage: 0.2, totalRatio: 0.3, tangibleEquityAllIn: 0.2 });
    expect(strong.components.capital).toBe(1);
    const last = { capital: 4, assetQuality: 2, management: 2, earnings: 2, liquidity: 2, sensitivity: 2, composite: 2 };
    // Improving, it leans 0.4 on the last rating: 0.4 of a 4 and 0.6 of a 1 is 2.2, a 2. Weakening, it leans 0.15: from a 1 to a score of 5 is 4.4, a 4.
    expect(judgeExam(examsConfig, strong, last, null).capital).toBe(2);
    const collapsed = scoreExam(examsConfig, { ...SOUND, leverage: 0.015, tangibleEquityAllIn: 0.015, category: 'criticallyUndercapitalized' });
    expect(judgeExam(examsConfig, collapsed, { ...last, capital: 1 }, null).capital).toBe(4);
    const none = Object.fromEntries(CAMELS_COMPONENTS.map((id) => [id, 0])) as Record<CamelsComponent, number>;
    expect(judgeExam(examsConfig, strong, null, none)).toEqual(judgeExam(examsConfig, strong, null, null));
    // Three standard draws up on capital move it three times the noise.
    expect(judgeExam(examsConfig, strong, null, { ...none, capital: 3 }).capital).toBe(Math.round(1 + 3 * examsConfig.judgment.noise));
  });

  it('examines a small, sound, well-capitalized bank every eighteen months once it is past its de novo period', () => {
    const rated = { capital: 1, assetQuality: 2, management: 2, earnings: 2, liquidity: 1, sensitivity: 2, composite: 2 };
    expect(examCycle(examsConfig, rated, { totalAssets: 500e6, wellCapitalized: true, monthsOpen: 48 })).toBe(18);
    expect(examCycle(examsConfig, rated, { totalAssets: 500e6, wellCapitalized: true, monthsOpen: 30 })).toBe(12);
    expect(examCycle(examsConfig, rated, { totalAssets: 5e9, wellCapitalized: true, monthsOpen: 48 })).toBe(12);
    expect(examCycle(examsConfig, { ...rated, composite: 3 }, { totalAssets: 500e6, wellCapitalized: true, monthsOpen: 48 })).toBe(12);
    expect(examCycle(examsConfig, rated, { totalAssets: 500e6, wellCapitalized: false, monthsOpen: 48 })).toBe(12);
  });
});

describe('the player’s exams in a game', () => {
  const engine = createEngine(bankConfig, { checkInvariants: true });
  const $ = money.fromDollars;
  const setup: NewGameSetup = { seed: 'EXAMS-1', bankName: 'Test Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), rates };
  const { cycle } = examsConfig;

  it('sends the letter, holds the exam, pays for it and reports two months on', () => {
    const state = engine.newGame(setup);
    expect(state.supervision.nextExam).toBe(cycle.firstExamMonth);
    const kinds: Record<number, string[]> = {};
    for (let month = 0; month <= cycle.firstExamMonth + cycle.reportMonthsAfter; month++) {
      const before = state.meta.monthIndex;
      const turn = engine.advanceMonth(state);
      kinds[before] = turn.alerts.map((alert) => alert.kind);
      if (before === cycle.firstExamMonth) {
        expect(state.supervision.lastExam).toBe(before);
        // The exam's fees and time, on top of the month's own costs.
        expect(examCosts(engine.catalog, state, before)).toBeDefined();
      }
    }
    expect(kinds[cycle.firstExamMonth - cycle.letterMonthsBefore]).toContain('examScheduled');
    expect(kinds[cycle.firstExamMonth + cycle.reportMonthsAfter]).toContain('examReport');
    const view = engine.supervision(state);
    expect(view.ratings?.composite).toBeGreaterThanOrEqual(1);
    expect(view.ratedAt).toBe(cycle.firstExamMonth);
    // A bank in its de novo period is examined every year.
    expect(view.nextExam).toBe(cycle.firstExamMonth + cycle.standardMonths);
    expect(view.history).toHaveLength(1);
    expect(view.today?.scores.composite).toBeGreaterThanOrEqual(1);
    // A state nonmember bank is examined by the FDIC and its state in turn.
    expect(view.examiner).toBe('state');
    // The save keeps it all.
    expect(engine.supervision(engine.load(engine.save(state)))).toEqual(view);
  });

  it('pays for the exam in its month and nothing in the others', () => {
    const state = engine.newGame(setup);
    expect(examCosts(engine.catalog, state, 0)).toBeUndefined();
    state.supervision.lastExam = 5;
    const cost = examCosts(engine.catalog, state, 5);
    expect(cost?.oneTime[examsConfig.cost.line]).toBeCloseTo(examsConfig.cost.fixed, 6);
  });
});

describe('the other banks’ exams', () => {
  const build = (banks: readonly FixtureBank[]) => buildIndustryModel(industryConfig, tiersConfig, cohortsConfig.aiSeasoningBucketMonths, industryFixture({ banks }), industryCreditParts({ credit: creditConfig, loanProducts, macro: macroModelConfig }), true);
  const model = build(FIXTURE_BANKS);
  const supervision = createIndustrySupervision(model, createIndustryCapital(model, capitalConfig), examsConfig, creditConfig.concentration, loanProducts);
  const retained = model.sheet.retainedEarnings;

  it('rates every bank that files from its filings as the game opens, and spreads their exams over a cycle', () => {
    const state = createIndustryState(model, rates);
    expect(supervision.step(state, 0, null)).toBe(0);
    for (let b = 0; b < model.count; b++) {
      const rated = supervision.ratings(state, b);
      if (model.filed[b] !== 1) {
        expect(rated).toBeNull();
        continue;
      }
      expect(rated?.composite).toBeGreaterThanOrEqual(1);
      expect(state.nextExam[b]).toBeGreaterThan(0);
      expect(state.nextExam[b]).toBeLessThanOrEqual(examsConfig.cycle.extendedMonths);
    }
  });

  it('rates a bank that has lost much of its capital worse at its next exam', () => {
    const state = createIndustryState(model, rates);
    supervision.step(state, 0, null);
    const before = supervision.ratings(state, 0);
    // Alder loses $85M of its $100M of capital; its exam is brought to this month.
    state.sheet[retained] = (state.sheet[retained] as number) - 85e6;
    state.nextExam[0] = 1;
    expect(supervision.step(state, 1, null)).toBe(1);
    const after = supervision.ratings(state, 0);
    expect(after?.capital).toBeGreaterThan(before?.capital ?? 5);
    expect(after?.composite).toBeGreaterThanOrEqual(before?.composite ?? 5);
    expect(state.nextExam[0]).toBe(1 + examsConfig.cycle.standardMonths);
    expect(state.camels.length).toBe(model.count * RATING_SLOTS);
    // What the FDIC publishes: how many problem banks, and their assets.
    expect(supervision.problemBanks(state).banks).toBe(Array.from({ length: model.count }, (_, b) => supervision.ratings(state, b)?.composite ?? 0).filter((composite) => composite >= examsConfig.problemFromComposite).length);
  });
});
