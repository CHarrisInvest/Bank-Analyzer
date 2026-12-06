import { z } from 'zod';
import rawCredit from '../data/credit/pd-lgd.json' with { type: 'json' };
import raw from '../data/credit/tiers.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const TIERS = 5;
const perTier = <T extends z.ZodType>(item: T) => z.array(item).length(TIERS);

const tierSet = z.strictObject({
  names: perTier(z.string().min(1)),
  /** Loss rate of each tier relative to the middle tier. */
  pdMultiplier: perTier(z.number().positive()),
  /** Added to the product's rate for each tier, decimal. */
  rateAdd: perTier(z.number().min(-0.05).max(0.2)),
  /** Share of applications in each tier in a normal economy; adds to 1. */
  applicantMix: perTier(z.number().min(0).max(1)).refine((mix) => Math.abs(mix.reduce((a, b) => a + b, 0) - 1) < 1e-9, 'applicant mix must add to 1'),
});

/** Credit tiers, credit standards and pricing levels (07_lending_and_credit.md §2-§3, appendix B §3). */
export const tiersConfigSchema = versioned(1, {
  labels: perTier(z.string().min(1)),
  consumer: tierSet,
  commercial: tierSet,
  /** Credit standards levels 1 (very loose) to 5 (very tight): approval rate by tier and the effect on losses. */
  standards: z
    .array(
      z.strictObject({
        level: z.number().int().min(1).max(5),
        name: z.string().min(1),
        approval: perTier(z.number().min(0).max(1)),
        pdMultiplier: z.number().positive(),
        lgdMultiplier: z.number().positive(),
      }),
    )
    .length(5)
    .refine((levels) => levels.every((l, i) => l.level === i + 1), 'standards levels must be 1 to 5 in order'),
  defaultStandardsLevel: z.number().int().min(1).max(5),
  /**
   * Pricing levels 1 (aggressive) to 5 (high): where the offered rate sits among market rates,
   * as a percentile and as the same thing in units of the market's rate dispersion.
   */
  pricingLevels: z
    .array(z.strictObject({ level: z.number().int().min(1).max(5), name: z.string().min(1), marketPercentile: z.number().min(0).max(1), dispersions: z.number().min(-3).max(3) }))
    .length(5)
    .refine((levels) => levels.every((l, i) => l.level === i + 1), 'pricing levels must be 1 to 5 in order'),
  defaultPricingLevel: z.number().int().min(1).max(5),
});
export type TiersConfig = z.infer<typeof tiersConfigSchema>;

export const tiersConfig: TiersConfig = parseConfig('credit/tiers.json', tiersConfigSchema, raw);

/** What a default probability answers to. Each is a coefficient on the logit of the yearly probability. */
export const CREDIT_DRIVERS = ['unemploymentChange', 'unemploymentGap', 'housePrices', 'commercialRealEstate', 'rateRise', 'vehiclePrices', 'farmPrices'] as const;
export type CreditDriver = (typeof CREDIT_DRIVERS)[number];

/** The price indexes collateral is valued by. */
export const COLLATERAL_INDEXES = ['housePrices', 'commercialRealEstate', 'vehiclePrices', 'farmPrices'] as const;
export type CollateralIndex = (typeof COLLATERAL_INDEXES)[number];

/** The kinds of credit line whose undrawn part is drawn on before a default. */
export const LINE_KINDS = ['business', 'homeEquity', 'card'] as const;
export type LineKind = (typeof LINE_KINDS)[number];

const modelId = z.string().regex(/^[a-z][A-Za-z0-9]*$/);
const factor = z.strictObject({
  /** Standing standard deviation, in the logit. */
  sd: z.number().min(0).max(2),
  /** Share of the factor that carries over to the next month. */
  carryOver: z.number().min(0).max(0.999),
});

const concentrationMeasure = z.strictObject({ callReportLines: z.array(z.string().min(1)).min(1), ofCapital: z.number().positive() });

const pdModel = z.strictObject({
  /**
   * The most the drivers together add to the logit, or take from it, approached smoothly: the
   * coefficients are fitted on 1991 to 2026, and an economy further from rest than any of those
   * years is not taken to do as much more again. About 1.4 times what the drivers added at the
   * worst of 2008 to 2010.
   */
  limit: z.number().positive().max(10),
  label: z.string().min(1),
  /** The change in the unemployment rate over twelve months. */
  unemploymentChange: z.number().min(0),
  /** The unemployment rate less its natural rate. */
  unemploymentGap: z.number().min(0),
  /** Growth of house prices over twelve months. */
  housePrices: z.number().max(0),
  /** Growth of the price of the property type lent on, over twelve months. */
  commercialRealEstate: z.number().max(0),
  /** The rise in the prime rate over `drivers.rateRiseMonths`, where it rose. */
  rateRise: z.number().min(0),
  /** Growth of used vehicle prices over twelve months. */
  vehiclePrices: z.number().max(0),
  /** Growth of farm prices over `drivers.farmMonths`. */
  farmPrices: z.number().max(0),
  /** The curve of `seasoning` its loans follow as they age. */
  seasoning: modelId,
  /** What the nation's lenders of the kind share beyond the drivers. */
  factor,
  /** How much of an area's own factor the kind takes. */
  areaLoading: z.number().min(0).max(3),
  /** True where a bank heavy in commercial real estate answers more sharply to all of the above. */
  concentration: z.boolean(),
  /** Where the coefficients come from. */
  source: z.string().min(1),
});

const seasoningCurve = z
  .strictObject({
    /** Ages in months, ascending from 0, and the multiple of the odds of default at each; straight lines between, flat after the last. */
    months: z.array(z.number().int().min(0)).min(1),
    multiple: z.array(z.number().positive()).min(1),
  })
  .refine((curve) => curve.months.length === curve.multiple.length && curve.months[0] === 0 && curve.months.every((m, i) => i === 0 || m > (curve.months[i - 1] as number)), 'ages must start at 0 and ascend, with one multiple for each');

const lgdModel = z
  .strictObject({
    label: z.string().min(1),
    /** The index the collateral is valued by; null where the loss on a default does not follow one. */
    index: z.enum(COLLATERAL_INDEXES).nullable(),
    /** For commercial real estate: the property type of the national economy whose prices are followed; the average of all types when left out. */
    propertyType: modelId.optional(),
    /** Percent change in what is recovered for each percent change in the collateral's cover of the loan. */
    elasticity: z.number().min(0).max(4),
    /**
     * What a cohort whose collateral covers its loans less than is ordinary for loans of its age
     * adds to the logit of its default probability, per unit of the log of the shortfall: a
     * borrower who owes more than the collateral is worth has less to lose by defaulting. A
     * cohort with more cover than ordinary defaults less by the same measure.
     */
    shortfall: z.number().min(0).max(10),
    /** The least a default loses, as a share of what is owed. */
    floor: z.number().min(0).max(1),
    /** Yearly growth of the index in ordinary times: what a product's loss in ordinary times is reckoned with. */
    trend: z.number().min(-0.1).max(0.2),
  })
  .refine((model) => model.index === 'commercialRealEstate' || model.propertyType === undefined, 'only commercial real estate has property types')
  .refine((model) => model.index !== null || (model.elasticity === 0 && model.shortfall === 0), 'a model with no index has no elasticity and no shortfall');

const monthlyShare = z.number().min(0).max(1);
/** One stage of delinquency: of the loans in it, the share that catches up in a month and the share that falls a stage further; the rest stay. */
const stage = z.strictObject({ cure: monthlyShare, roll: monthlyShare }).refine((s) => s.cure + s.roll <= 1 && s.roll > 0, 'cure and roll together cannot pass 1, and some must roll');

/**
 * How loans of a kind fall behind and what becomes of them (07_lending_and_credit.md §8.1-§8.2).
 * Two sorts of borrower are 30 days late: those who have only missed a payment, who all catch up
 * in time, and those in trouble, who are 60 days late a month on. From there each stage cures,
 * rolls or stays, and a loan that rolls out of the last is charged off. The share in trouble is
 * not set here: it is whatever makes the loans charged off equal the probability of default.
 */
const delinquencyModel = z.strictObject({
  label: z.string().min(1),
  /** Share of performing loans that miss a payment in a month without being in trouble, and the share of those that catch up each month. */
  late: monthlyShare,
  lateCure: z.number().positive().max(1),
  days60: stage,
  /** The roll out of 90 days is the charge-off: 1 for a loan written down as soon as it is 90 days late, about a third for one charged off at 180 days. */
  days90: stage,
  /** True where a loan stops accruing interest at 90 days past due; false where it is carried as accruing until it is charged off. */
  nonaccrualAt90: z.boolean(),
  /**
   * `collateral`: the loan is written down to what its collateral will bring, and that is
   * collected as the collateral is sold. `collections`: the loan is charged off whole, and what
   * is recovered comes in over the months of `recoveries`.
   */
  recovery: z.enum(['collateral', 'collections']),
  /** Months it takes, on average, to sell the collateral of a loan that has been written down; 0 where it is sold at once. */
  liquidationMonths: z.number().min(0).max(60),
  source: z.string().min(1),
});

/**
 * The credit model (07_lending_and_credit.md §7): what a loan's probability of default answers
 * to, how it changes with a loan's age, and what a default loses. Each loan product names the
 * models it follows.
 */
export const creditConfigSchema = versioned(1, {
  drivers: z.strictObject({
    rateRiseMonths: z.number().int().min(1).max(60),
    farmMonths: z.number().int().min(1).max(60),
    /** The most a county's unemployment gap may stand from the nation's. */
    localLimit: z.number().positive().max(0.5),
    /** In a projection, which carries no counties: the share of the bank's local conditions, beyond the nation's, that carries over each month. */
    localCarryOver: z.number().min(0).max(1),
  }),
  pd: z.record(modelId, pdModel),
  seasoning: z.record(modelId, seasoningCurve),
  lgd: z.record(modelId, lgdModel),
  /** The most the log of a cohort's shortfall or surplus of cover counts for in its default probability. */
  shortfallLimit: z.number().positive().max(5),
  /** The loan rate a product's ordinary book is reckoned at. */
  referenceCoupon: z.number().min(0).max(0.3),
  exposure: z.strictObject({
    /** The unemployment gap at which lines are drawn on as in a severe recession. */
    stressAtGap: z.number().positive().max(0.2),
    /** Share of the undrawn part of a line drawn before default, in ordinary times and under stress (07 §7.3). */
    conversion: z.record(z.enum(LINE_KINDS), z.strictObject({ base: z.number().min(0).max(1), stress: z.number().min(0).max(1) })),
    /**
     * How far lines are drawn (07 §5; appendix B §2): in a severe recession a line's borrowers
     * draw `stressAdd` more of it than the product's ordinary utilization. Each month closes
     * `adjustmentPerMonth` of the gap to where they want it, and no line is drawn past `highest`.
     */
    utilization: z.strictObject({ adjustmentPerMonth: z.number().positive().max(1), highest: z.number().positive().max(1), stressAdd: z.record(z.enum(LINE_KINDS), z.number().min(0).max(1)) }),
  }),
  /** Borrowers who take a rate above the market's are those with fewer choices: added share of defaults per unit of rate above the median, and the most it adds (appendix B §3.3). */
  adverseSelection: z.strictObject({ perRate: z.number().min(0), cap: z.number().min(0).max(2) }),
  /**
   * Concentration (07 §7.4): the supervisors' two measures of commercial real estate lending,
   * each the loans of some call report lines as a multiple of total capital, with the multiple
   * their guidance draws the line at; how much more sharply a bank past either answers to the
   * cycle for each multiple of the guidance beyond it, and the most.
   */
  concentration: z.strictObject({
    construction: concentrationMeasure,
    commercialRealEstate: concentrationMeasure,
    perMultiple: z.number().min(0),
    highest: z.number().min(1),
  }),
  /** What the lenders of one area share beyond the nation's factor. A judgment: no supplied data shows it. */
  areaFactor: factor,
  delinquency: z.record(modelId, delinquencyModel),
  /** For a loan charged off whole: the months after the charge-off over which what is recovered comes in, evenly (07 §7.2). */
  recoveries: z.strictObject({ fromMonth: z.number().int().min(1), toMonth: z.number().int().min(1).max(60) }).refine((r) => r.fromMonth <= r.toMonth, 'fromMonth must not be after toMonth'),
  /** The allowance (07 §9): quarters of the economic forecast it is reckoned on, and quarters over which it then returns, in a straight line, to losses over the cycle. */
  allowance: z.strictObject({ forecastQuarters: z.number().int().min(1).max(20), reversionQuarters: z.number().int().min(0).max(20) }),
})
  .refine((config) => Object.values(config.pd).every((model) => model.seasoning in config.seasoning), 'every default model must name a seasoning curve that exists')
  .refine((config) => LINE_KINDS.every((kind) => config.exposure.conversion[kind] !== undefined), 'every kind of line needs its conversion')
  .refine((config) => LINE_KINDS.every((kind) => config.exposure.utilization.stressAdd[kind] !== undefined), 'every kind of line needs how much more of it is drawn under stress');
export type CreditConfig = z.infer<typeof creditConfigSchema>;

export const creditConfig: CreditConfig = parseConfig('credit/pd-lgd.json', creditConfigSchema, rawCredit);
