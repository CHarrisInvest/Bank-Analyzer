import { z } from 'zod';
import raw from '../data/credit/prepayment.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const share = z.number().min(0).max(1);
const MONTHS = 12;

/**
 * How one kind of fixed-rate loan prepays as rates move (07_lending_and_credit.md §5). A
 * product's own file gives its pace at rest; this says how that pace answers to the loan's
 * age, to the gap between its rate and the market's, and to the housing market.
 */
const response = z.strictObject({
  /** New loans prepay little: the pace starts at this share of the product's and reaches all of it after so many months. */
  ramp: z.strictObject({ months: z.number().int().min(1).max(120), start: share }).optional(),
  /**
   * Refinancing: an S-curve on the loan's rate less the rate the market would give the same
   * borrower today. `mostCpr` is the yearly pace added when the gap is wide; half of it is
   * reached at `midpoint`, and `width` sets how sharply.
   */
  refinance: z.strictObject({ mostCpr: z.number().min(0).max(0.9), midpoint: z.number().min(-0.02).max(0.05), width: z.number().positive().max(0.02) }),
  /** When the market's rate is far over the loan's, borrowers stay put: the ordinary pace falls to this share of itself. */
  lockIn: share,
  /** A pool that has already prepaid past its schedule answers less: refinancing is multiplied by (what is left over what the schedule alone would leave) to this power. */
  burnout: z.number().min(0).max(5),
  /** A prepayment penalty that steps down: refinancing answers by `start` of itself in a loan's first month and fully after so many months. */
  penalty: z.strictObject({ months: z.number().int().min(1).max(240), start: share }).optional(),
  /** Home sales: the ordinary pace moves by this much for each point house prices grow over the year above their normal growth, within the limits. */
  turnover: z
    .strictObject({ perHousePriceGrowth: z.number().min(0).max(20), normalGrowth: z.number().min(-0.1).max(0.2), lowest: z.number().positive().max(1), highest: z.number().min(1).max(5) })
    .optional(),
  /** The ordinary pace by month of the year, January first; the twelve average 1. */
  seasonal: z
    .array(z.number().positive().max(3))
    .length(MONTHS)
    .refine((months) => Math.abs(months.reduce((a, b) => a + b, 0) / MONTHS - 1) < 1e-9, 'the twelve months must average 1')
    .optional(),
  source: z.string().min(1),
});

export const prepaymentConfigSchema = versioned(1, {
  /** No cohort prepays faster than this in a year. */
  highestCpr: z.number().positive().max(0.99),
  responses: z.record(z.string().regex(/^[a-z][A-Za-z0-9]*$/), response),
  /**
   * The prepayment penalty a bank may write into its own loans (07 §3.3): a share of what is
   * repaid early, `firstYear` in a loan's first year and less by an equal step each year until
   * it is gone after `years`. While it stands, refinancing answers to rates by `refinancingKept`
   * of itself at first and fully once it is gone.
   */
  penalty: z.strictObject({ years: z.number().int().min(1).max(10), firstYear: z.number().positive().max(0.1), refinancingKept: share, source: z.string().min(1) }),
});
export type PrepaymentConfig = z.infer<typeof prepaymentConfigSchema>;
export type PrepaymentResponse = PrepaymentConfig['responses'][string];

export const prepaymentConfig: PrepaymentConfig = parseConfig('credit/prepayment.json', prepaymentConfigSchema, raw);
