import { z } from 'zod';
import raw from '../data/credit/sales.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';
import { LOAN_FAMILIES } from './products';

const share = z.number().min(0).max(1);
const sentence = z.string().min(1);
const perFamily = <T extends z.ZodType>(item: T) => z.strictObject(Object.fromEntries(LOAN_FAMILIES.map((family) => [family, item])) as Record<(typeof LOAN_FAMILIES)[number], T>);
/** A price as a share of what is owed. */
const priceRange = z.strictObject({ lowest: z.number().positive().max(1), highest: z.number().min(1).max(1.5) });

/**
 * Selling loans (07_lending_and_credit.md §11): mortgages made to be sold, sales out of the
 * portfolio, and the parts of loans sold to other banks.
 */
export const salesConfigSchema = versioned(1, {
  mortgage: z.strictObject({
    /**
     * By loan product id: the mortgages that can be made for sale. `margin`: the product's gain
     * on a sale as a multiple of the 30-year loan's. `years`: the points of price a point of
     * rate moves a loan. `tiers`: how many of the credit tiers, strongest first, buyers take.
     */
    products: z.record(z.string().min(1), z.strictObject({ margin: z.number().positive().max(5), years: z.number().min(0).max(15), tiers: z.number().int().min(1).max(5) })),
    /**
     * What a buyer pays over what is owed for a 30-year loan at the market's rate: `ordinary`
     * when rates have not moved, multiplied by e to `perRateFall` times how far the mortgage
     * rate has fallen over a year (less its rise), within the bounds.
     */
    margin: z
      .strictObject({ ordinary: share, lowest: share, highest: share, perRateFall: z.number().min(0).max(500) })
      .refine((m) => m.lowest <= m.ordinary && m.ordinary <= m.highest, 'the ordinary margin must lie between the lowest and the highest'),
    /** The least and the most a buyer pays for a loan, as a share of what is owed. */
    price: priceRange,
    /** What selling a loan costs the bank in commissions, as a share of the loan. */
    commission: share,
    source: sentence,
  }),
  portfolio: z.strictObject({
    /** By kind of loan: what a buyer takes off a pool for the trouble of buying it, in ordinary markets. */
    liquidityDiscount: perFamily(share),
    /** Losses the credit model expects of a pool beyond what loans of its kind ordinarily lose are taken off the price this many times over. */
    lossCaution: z.number().min(1).max(5),
    price: priceRange,
    /** Loans in default: the share a buyer takes off what they should still bring, in ordinary markets. */
    nonperforming: z.strictObject({ discount: share }),
    source: sentence,
  }),
  /** How every discount answers to credit markets: see `source`. */
  market: z.strictObject({ spreadSensitivity: z.number().min(0).max(500), highestStress: z.number().min(1).max(10), highestDiscount: z.number().min(0).max(1), source: sentence }),
  participations: z.strictObject({
    /** What the bank keeps, a year, of what other banks hold of a loan it services. */
    servicingFee: z.number().min(0).max(0.02),
    /** The shares of what the bank holds of a loan that it can sell to other banks. */
    shares: z.array(z.number().positive().max(0.95)).min(1),
    source: sentence,
  }),
});
export type SalesConfig = z.infer<typeof salesConfigSchema>;
export const salesConfig: SalesConfig = parseConfig('credit/sales.json', salesConfigSchema, raw);
