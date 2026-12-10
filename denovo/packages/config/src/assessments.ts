import { z } from 'zod';
import assessmentsRaw from '../data/regulation/assessments.json' with { type: 'json' };
import thresholdsRaw from '../data/regulation/thresholds.json' with { type: 'json' };
import { CAMELS_COMPONENTS } from './exams';
import { parseConfig, versioned } from './parse';
import { STAFFED_FUNCTIONS } from './staffing';

/** How a bank's deposit insurance is priced (10 §8): newly insured and small, established and small, or large. */
export const ASSESSMENT_PRICINGS = ['newSmall', 'establishedSmall', 'large'] as const;
export type AssessmentPricing = (typeof ASSESSMENT_PRICINGS)[number];

/** The established small bank's scorecard: seven financial measures and the weighted CAMELS components (10 §8). */
export const SMALL_MEASURES = ['leverage', 'pretaxReturn', 'nonperforming', 'otherRealEstate', 'brokered', 'growth', 'loanMix', 'camels'] as const;
export type SmallMeasure = (typeof SMALL_MEASURES)[number];

/** The large bank's scorecard, as the game reads it: the weighted CAMELS components, four measures of its ability to withstand asset-related stress and two of funding-related stress. */
export const LARGE_MEASURES = ['camels', 'leverage', 'concentration', 'coreEarnings', 'creditQuality', 'coreDeposits', 'liquidity'] as const;
export type LargeMeasure = (typeof LARGE_MEASURES)[number];

/** The loan mix index's categories of loan, each with its weighted charge-off rate. */
export const LOAN_MIX_CATEGORIES = ['constructionDevelopment', 'commercialIndustrial', 'leases', 'otherConsumer', 'creditCard', 'multifamily', 'nonfarmNonresidential', 'residential', 'depositories', 'agriculturalRealEstate', 'agriculture'] as const;
export type LoanMixCategory = (typeof LOAN_MIX_CATEGORIES)[number];

/** Risk categories of a newly insured bank, from the least risk. */
export const RISK_CATEGORIES = ['I', 'II', 'III', 'IV'] as const;
/** Supervisory groups: composites 1 and 2, 3, and 4 and 5. */
export const SUPERVISORY_GROUPS = ['A', 'B', 'C'] as const;

/** What a threshold is measured on (10 §9): assets at the last December 31; at each of the last four quarter ends; their average. */
export const THRESHOLD_BASES = ['yearEnd', 'fourQuarters', 'averageFourQuarters'] as const;
export type ThresholdBasis = (typeof THRESHOLD_BASES)[number];

const share = z.number().min(0).max(1);
const bps = z.number().min(0).max(100);
const span = z.tuple([z.number(), z.number()]);
const rising = z.tuple([z.number().min(0), z.number().min(0)]).refine(([low, high]) => low <= high, 'the first figure is no more than the second');
const bounds = z.tuple([bps, bps]).refine(([low, high]) => low <= high, 'the least rate is no more than the most');
const category = z.enum(RISK_CATEGORIES);

const schedule = z.strictObject({
  /** The fund's reserve ratio from which the schedule is in force. */
  fromReserveRatio: z.number().min(0).max(0.1),
  /** What the established small bank's scorecard is moved by under the schedule, basis points. */
  uniformShift: z.number().min(-20).max(20),
  /** An established small bank's initial rate is held between these, by its composite from 1 to 5, basis points a year. */
  established: z.tuple([bounds, bounds, bounds, bounds, bounds]),
  /** A large bank's initial rate at the scorecard's low and high score, basis points a year. */
  large: bounds,
});

/** Deposit insurance assessments and the Deposit Insurance Fund (10 §8; OWNER_DECISIONS 5.4.4). */
export const assessmentsConfigSchema = versioned(1, {
  source: z.string().min(1),
  /** A bank is priced as newly insured for this many months from opening. */
  newlyInsuredMonths: z.number().int().min(1).max(240),
  /** A bank is priced as large once its assets have stood at `fromAssets` or more at this many quarter ends in a row, and as small again once they have stood under it as many: no more than a year's, which is what the other banks' results keep. */
  large: z.strictObject({ fromAssets: z.number().positive(), quarters: z.number().int().min(1).max(4) }),
  riskCategories: z.strictObject({
    /** The supervisory group of a composite from 1 to 5. */
    groupByComposite: z.tuple([z.enum(SUPERVISORY_GROUPS), z.enum(SUPERVISORY_GROUPS), z.enum(SUPERVISORY_GROUPS), z.enum(SUPERVISORY_GROUPS), z.enum(SUPERVISORY_GROUPS)]),
    /** By capital group (well capitalized, adequately, under or worse), the risk category of each supervisory group. */
    byCapitalGroup: z.tuple([z.tuple([category, category, category]), z.tuple([category, category, category]), z.tuple([category, category, category])]),
  }),
  /** A newly insured bank's initial rate by risk category I to IV, basis points a year; categories II to IV take the brokered deposit adjustment. */
  newlyInsured: z.tuple([bps, bps, bps, bps]),
  small: z.strictObject({
    /** The scorecard: a uniform amount plus each measure, in percent (the CAMELS as a weighted rating), times its multiplier, basis points. */
    uniform: z.number(),
    multipliers: z.strictObject({ leverage: z.number(), pretaxReturn: z.number(), nonperforming: z.number(), otherRealEstate: z.number(), brokered: z.number(), growth: z.number(), loanMix: z.number(), camels: z.number() }),
    /** Each financial measure is held between these, in percent. */
    cutoffs: z.strictObject({ leverage: span, pretaxReturn: span, nonperforming: span, otherRealEstate: span, brokered: span, growth: span, loanMix: span }),
    camelsWeights: z.strictObject(Object.fromEntries(CAMELS_COMPONENTS.map((id) => [id, share])) as Record<(typeof CAMELS_COMPONENTS)[number], typeof share>),
    /** The brokered deposit ratio: brokered deposits over this share of assets, counted only at a bank whose assets grew by more than `fourYearGrowthOver` in four years. */
    brokered: z.strictObject({ overShareOfAssets: share, fourYearGrowthOver: z.number().min(0).max(10) }),
  }),
  loanMix: z.strictObject({
    /** Each category's weighted charge-off rate, percent a year. */
    rates: z.strictObject(Object.fromEntries(LOAN_MIX_CATEGORIES.map((id) => [id, z.number().min(0).max(20)])) as Record<LoanMixCategory, z.ZodNumber>),
    /** A loan's category from its line of the call report (`RC-C 1.a.(1)`): the longest of these it begins with. A line in none is left out of the index. */
    lines: z.array(z.strictObject({ callReport: z.string().min(1), category: z.enum(LOAN_MIX_CATEGORIES) })).min(1),
  }),
  largeScorecard: z.strictObject({
    weights: z.strictObject({ camels: share, assetStress: share, fundingStress: share }),
    assetStress: z.strictObject({ leverage: share, concentration: share, coreEarnings: share, creditQuality: share }),
    fundingStress: z.strictObject({ coreDeposits: share, liquidity: share }),
    /** Each measure's value at a score of 0 (least risk) and of 100 (most), straight between and held at either end. Ratios are decimal; the CAMELS a weighted rating. */
    cutoffs: z.strictObject({ camels: span, leverage: span, concentration: span, coreEarnings: span, creditQuality: span, coreDeposits: span, liquidity: span }),
    /** The score at which the initial rate is its schedule's least, and its most. */
    scoreBounds: span,
  }),
  /** Brokered deposits over `overShareOfDomestic` of domestic deposits, over the assessment base, times `rate`; no more than `most`. Basis points. */
  brokeredAdjustment: z.strictObject({ overShareOfDomestic: share, rate: bps, most: bps }),
  /** Long-term unsecured debt over the assessment base, times `add` and the initial rate, taken off it; no more than `most` or `mostShareOfInitial` of the initial rate. Basis points. */
  unsecuredDebt: z.strictObject({ add: bps, most: bps, mostShareOfInitial: share }),
  /** Rate schedules by the fund's reserve ratio, the lowest first. */
  schedules: z.array(schedule).min(1),
  fund: z.strictObject({
    /** The Deposit Insurance Fund over insured deposits as the game opens. */
    reserveRatioAtStart: z.number().min(0).max(0.05),
    /** Under this ratio the FDIC restores the fund, every rate raised by `restorationAdd` basis points until it is over it again. */
    statutoryMinimum: z.number().min(0).max(0.05),
    restorationAdd: bps,
    /** What the fund's balance earns: the Treasury yield of so many months. */
    yieldMonths: z.number().int().min(1).max(360),
    /** The FDIC's costs a year, as a share of insured deposits. */
    operatingCosts: z.number().min(0).max(0.01),
    /** Quarters of the fund's record kept. */
    historyQuarters: z.number().int().min(1).max(200),
  }),
  otherBanks: z.strictObject({
    /** What every bank's assessments come to a year as the game opens, dollars: the band it is checked against. */
    atStart: rising,
  }),
})
  .refine((c) => c.schedules[0]?.fromReserveRatio === 0 && c.schedules.every((s, i) => i === 0 || s.fromReserveRatio > (c.schedules[i - 1] as typeof s).fromReserveRatio), { path: ['schedules'], message: 'the schedules begin at a ratio of nothing and rise' })
  .refine((c) => Math.abs(CAMELS_COMPONENTS.reduce((sum, id) => sum + c.small.camelsWeights[id], 0) - 1) < 1e-9, { path: ['small', 'camelsWeights'], message: 'the weights add up to 1' })
  .refine((c) => Math.abs(c.largeScorecard.weights.camels + c.largeScorecard.weights.assetStress + c.largeScorecard.weights.fundingStress - 1) < 1e-9, { path: ['largeScorecard', 'weights'], message: 'the weights add up to 1' })
  .refine((c) => Math.abs(Object.values(c.largeScorecard.assetStress).reduce((sum, w) => sum + w, 0) - 1) < 1e-9 && Math.abs(Object.values(c.largeScorecard.fundingStress).reduce((sum, w) => sum + w, 0) - 1) < 1e-9, { path: ['largeScorecard'], message: 'the measures of each kind of stress weigh 1 together' })
  .refine((c) => c.largeScorecard.scoreBounds[0] < c.largeScorecard.scoreBounds[1] && Object.values(c.largeScorecard.cutoffs).every(([low, high]) => low !== high), { path: ['largeScorecard'], message: 'a score turns into a rate between two different scores, and each measure between two different values' })
  .refine((c) => Object.values(c.small.cutoffs).every(([low, high]) => low < high), { path: ['small', 'cutoffs'], message: 'each measure is held between a lower and a higher figure' })
  .refine((c) => c.newlyInsured.every((rate, i) => i === 0 || rate >= (c.newlyInsured[i - 1] as number)), { path: ['newlyInsured'], message: 'a riskier category pays no less' })
  .refine((c) => c.fund.statutoryMinimum <= (c.schedules[1]?.fromReserveRatio ?? 1), { path: ['fund', 'statutoryMinimum'], message: 'the statutory minimum is under the ratio the lower schedules start at' });
export type AssessmentsConfig = z.infer<typeof assessmentsConfigSchema>;
export const assessmentsConfig: AssessmentsConfig = parseConfig('regulation/assessments.json', assessmentsConfigSchema, assessmentsRaw);

/**
 * A threshold's costs: once, as it is first crossed, and each year while the bank stands over it,
 * each rising from its first figure at the threshold to its second at `scaleTo`; on an operating
 * cost line. `staff.share` of the yearly cost is people of the function named (13 §5; 7.P2), the
 * rest bought. Dollars at opening prices.
 */
const stepCosts = {
  oneTime: rising,
  yearly: rising,
  scaleTo: z.number().positive(),
  line: z.string().min(1),
  staff: z.strictObject({ function: z.enum(STAFFED_FUNCTIONS), share: z.number().min(0).max(1) }).optional(),
};

const thresholdSchema = z
  .strictObject({
    id: z.string().regex(/^[a-z][A-Za-z]*$/),
    /** Dollars of assets. */
    assets: z.number().positive(),
    basis: z.enum(THRESHOLD_BASES),
    ...stepCosts,
    /** The other banks within `below` of the threshold under it hold their growth to `growthAtMost` a year; null where they do not. */
    bunching: z.strictObject({ below: z.number().gt(0).lt(1), growthAtMost: z.number().min(-1).max(1) }).nullable(),
  })
  .refine((t) => t.scaleTo > t.assets, { path: ['scaleTo'], message: 'costs rise to their second figure above the threshold' });

/** Size thresholds and their step costs (10 §9; 13 §5). */
export const thresholdsConfigSchema = versioned(1, {
  source: z.string().min(1),
  thresholds: z.array(thresholdSchema).min(1).max(14),
  /** What reaching each larger size of the Community Reinvestment Act costs (its lines are regulation/cra.json's). */
  cra: z.strictObject({ intermediate: z.strictObject(stepCosts), large: z.strictObject(stepCosts) }),
})
  .refine((c) => c.thresholds.every((t, i) => i === 0 || t.assets > (c.thresholds[i - 1] as typeof t).assets), { path: ['thresholds'], message: 'the thresholds are listed from the smallest' })
  .refine((c) => new Set(c.thresholds.map((t) => t.id)).size === c.thresholds.length && c.thresholds.every((t) => t.id !== 'craIntermediate' && t.id !== 'craLarge'), { path: ['thresholds'], message: 'each threshold has an id of its own' });
export type ThresholdsConfig = z.infer<typeof thresholdsConfigSchema>;
export const thresholdsConfig: ThresholdsConfig = parseConfig('regulation/thresholds.json', thresholdsConfigSchema, thresholdsRaw);
