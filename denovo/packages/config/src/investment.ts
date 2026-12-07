import { z } from 'zod';
import raw from '../data/treasury/investment.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';
import { SECURITY_SECTORS } from './products';

const share = z.number().min(0).max(1);
const id = z.string().regex(/^[a-z][a-z0-9_]*$/);
const limit = z.strictObject({ house: z.number().min(0), lowest: z.number().min(0), highest: z.number().positive() }).refine((entry) => entry.lowest <= entry.house && entry.house <= entry.highest, 'the house’s figure lies between the lowest and the highest');

/**
 * How spare cash is invested by rule (09_securities_alm_irr.md §2): everything at one maturity,
 * along a ladder of maturities, or at whatever maturity brings the portfolio to a duration.
 */
export const INVEST_METHODS = ['bullet', 'ladder', 'duration'] as const;
export type InvestMethod = (typeof INVEST_METHODS)[number];

/**
 * The securities portfolio beyond its classes (09_securities_alm_irr.md §2, §3): the rules of
 * holding to maturity, how duration is measured, and the investment policy a board sets.
 */
export const investmentConfigSchema = versioned(1, {
  heldToMaturity: z.strictObject({
    /** After a sale or transfer out of held to maturity, the months in which the bank may hold nothing to maturity. */
    taintMonths: z.number().int().min(1).max(120),
    /** A security this close to its maturity may be sold out of held to maturity without that. */
    nearMaturityMonths: z.number().int().min(0).max(12),
  }),
  /** Duration and convexity are measured by moving every market rate this far each way. */
  durationShock: z.number().positive().max(0.05),
  /** The investment policy: the house's figure for each limit, and how far the bank may set it; and the classes the house allows. */
  limits: z.strictObject({
    durationYears: limit,
    /** The most of the portfolio, at market value, in each sector. */
    sectors: z.strictObject(Object.fromEntries(SECURITY_SECTORS.map((sector) => [sector, limit])) as Record<(typeof SECURITY_SECTORS)[number], typeof limit>),
    allowed: z.array(id).min(1),
  }),
  /** The player is told when unrealized losses on securities, after tax, pass this share of common equity tier 1 capital. */
  unrealizedLossAlertShareOfCapital: share,
  source: z.string().min(1),
});
export type InvestmentConfig = z.infer<typeof investmentConfigSchema>;
export const investmentConfig: InvestmentConfig = parseConfig('treasury/investment.json', investmentConfigSchema, raw);
