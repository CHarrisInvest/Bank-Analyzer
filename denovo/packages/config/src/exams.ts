import { z } from 'zod';
import examsRaw from '../data/regulation/exams.json' with { type: 'json' };
import { PCA_CATEGORIES } from './finance';
import { parseConfig, versioned } from './parse';

/** The components of a CAMELS rating, in the order a rating is kept (10 §6.1). */
export const CAMELS_COMPONENTS = ['capital', 'assetQuality', 'management', 'earnings', 'liquidity', 'sensitivity'] as const;
export type CamelsComponent = (typeof CAMELS_COMPONENTS)[number];

/** What examiners measure, each read into one component (10 §6.1). */
export const EXAM_METRICS = ['leverage', 'totalRatio', 'tangibleEquityAllIn', 'classified', 'chargeOffs', 'concentration', 'breaches', 'growth', 'efficiency', 'returnOnAssets', 'liquidAssets', 'wholesale', 'uninsured', 'rateRiskUse', 'marksToCapital', 'findings', 'compliance', 'planDeviation', 'staffing', 'controls'] as const;
export type ExamMetric = (typeof EXAM_METRICS)[number];

const share = z.number().min(0).max(1);
const months = z.number().int().min(1).max(60);

/**
 * A metric's four lines between the ratings: where it passes from a 1 to a 2, a 2 to a 3, a 3 to
 * a 4 and a 4 to a 5. For a metric where `higher` is better they fall; where `lower` is, they rise.
 */
const metricSchema = z
  .strictObject({ component: z.enum(CAMELS_COMPONENTS), weight: z.number().positive(), better: z.enum(['higher', 'lower']), bands: z.tuple([z.number(), z.number(), z.number(), z.number()]) })
  .refine((m) => m.bands.every((line, i) => i === 0 || (m.better === 'higher' ? line < (m.bands[i - 1] as number) : line > (m.bands[i - 1] as number))), 'the lines must run from the best rating to the worst');

/** Examinations and CAMELS ratings (10 §5, §6.1-§6.2). */
export const examsConfigSchema = versioned(1, {
  source: z.string().min(1),
  cycle: z.strictObject({
    /** Months between full-scope exams; the longer cycle for a bank under `extendedBelowAssets` dollars, well capitalized and rated no worse than `extendedAtMostComposite`, past its de novo period. */
    standardMonths: months,
    extendedMonths: months,
    extendedBelowAssets: z.number().positive(),
    extendedAtMostComposite: z.number().int().min(1).max(5),
    /** The month of the game (0 = the first) a new bank is first examined in, and how long it is held to the standard cycle. */
    firstExamMonth: z.number().int().min(0),
    deNovoMonths: z.number().int().min(0),
    /** The first-day letter comes this many months before an exam; the report this many after it. */
    letterMonthsBefore: z.number().int().min(0).max(6),
    reportMonthsAfter: z.number().int().min(0).max(6),
  }),
  /** What an exam costs the bank in its month, dollars: a fixed amount and a rate on assets, posted to an expense line. */
  cost: z.strictObject({ fixed: z.number().min(0), perAssets: z.number().min(0).max(0.01), line: z.string().regex(/^[a-z][A-Za-z0-9]*$/) }),
  /**
   * Examiners' judgment: a new rating leans on the last, more when the bank has improved
   * (`memoryBetter`: examiners wait to see it last) than when it has weakened (`memoryWorse`); each
   * component moves by a draw of this many rating points (`noise`); and a component's score stands
   * this far from the mean of its metrics toward its worst (`worstWeight`).
   */
  judgment: z.strictObject({ memoryBetter: share, memoryWorse: share, noise: z.number().min(0).max(2), worstWeight: share }),
  /** The composite: the components weighted, and never more than `dominantGap` better than the worst of the `dominant` components. */
  composite: z.strictObject({ weights: z.record(z.enum(CAMELS_COMPONENTS), z.number().min(0)), dominant: z.array(z.enum(CAMELS_COMPONENTS)).min(1), dominantGap: z.number().min(0).max(4) }),
  /** Management is judged on its own metrics at this weight, and on how every other component stands at the rest. */
  management: z.strictObject({ ownWeight: share }),
  /** A bank in its de novo period that keeps its leverage condition has its earnings scored no worse than this: losses are in its plan. */
  deNovoEarningsCap: z.number().min(1).max(5),
  /** A bank on emergency borrowing, or at the discount window, scores no better than this on liquidity. */
  emergencyFloor: z.number().min(1).max(5),
  /** Capital scores no better than this in each category of prompt corrective action short of well capitalized. */
  capitalFloors: z.partialRecord(z.enum(PCA_CATEGORIES), z.number().min(1).max(5)),
  /** What an assumption about deposits that no longer holds adds to sensitivity. */
  assumptionsOffAdd: z.number().min(0).max(4),
  /** A bank rated this or worse on its composite is a problem bank (10 §6.3). */
  problemFromComposite: z.number().int().min(1).max(5),
  /** How many problem banks the banks as filed should give (22 §2). */
  problemBanksAtStart: z.strictObject({ target: z.number().int().min(0), tolerance: z.number().int().min(0), source: z.string().min(1) }),
  metrics: z.record(z.enum(EXAM_METRICS), metricSchema),
  /** The other banks' books that count toward the supervisors' guidance on commercial real estate, and on construction. */
  otherBanks: z.strictObject({ commercialRealEstateBooks: z.array(z.string()), constructionBooks: z.array(z.string()) }),
})
  .refine((c) => EXAM_METRICS.every((id) => id in c.metrics), { path: ['metrics'], message: 'every metric needs its bands' })
  .refine((c) => CAMELS_COMPONENTS.every((id) => id in c.composite.weights), { path: ['composite', 'weights'], message: 'every component needs a weight' })
  .refine((c) => c.cycle.extendedMonths >= c.cycle.standardMonths, { path: ['cycle'], message: 'the longer cycle is not shorter' });
export type ExamsConfig = z.infer<typeof examsConfigSchema>;
export const examsConfig: ExamsConfig = parseConfig('regulation/exams.json', examsConfigSchema, examsRaw);
