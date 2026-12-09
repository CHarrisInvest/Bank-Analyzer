import { z } from 'zod';
import raw from '../data/funding/wholesale-deposits.json' with { type: 'json' };
import { PCA_CATEGORIES } from './finance';
import { parseConfig, versioned } from './parse';
import { BENCHMARKS, DEPOSIT_TYPES } from './products';

const productId = z.string().regex(/^[a-z][a-z0-9_]*$/);
const share = z.number().min(0).max(1);

/**
 * Deposits a bank raises in Treasury (08_deposits_funding_liquidity.md §4, §6): certificates sold
 * through brokers and rate boards, the deposits of local governments won by bid and secured by
 * collateral, and large customers' balances placed through a reciprocal network; and the gates on
 * them by capital category (10_capital_and_regulation.md §4.1).
 */
export const wholesaleDepositsSchema = versioned(1, {
  /** Certificates sold to investors of no county, by product. */
  certificates: z
    .array(
      z.strictObject({
        product: productId,
        /** What a certificate pays over the Treasury yield for its term, and the placement fee, a year, carried in the rate paid. */
        spread: z.number().min(-0.02).max(0.05),
        placementFeePerYear: z.number().min(0).max(0.02),
        /** The shortest term one is sold for (the longest is the product's own), and the term a bank starts from. */
        shortestMonths: z.number().int().min(1).max(120),
        standardMonths: z.number().int().min(1).max(120),
        /** The most the market takes of a bank's certificates in a month: a share of its assets, and never less than this many dollars. */
        mostPerMonth: z.strictObject({ shareOfAssets: share, atLeast: z.number().min(0) }),
        /** False where a holder cannot have the money back before the certificate is due. */
        holdersMayWithdraw: z.boolean(),
      }),
    )
    .min(1),
  /** The least capital category at which a bank may sell or renew brokered deposits. */
  brokered: z.strictObject({ leastCategory: z.enum(PCA_CATEGORIES) }),
  publicFunds: z.strictObject({
    product: productId,
    /** What local governments are paid where no county market says: a benchmark times a multiple. */
    market: z.strictObject({ benchmark: z.enum(BENCHMARKS), multiple: z.number().min(0).max(2) }),
    /** The bid a bank starts from, over (under, below zero) the federal funds rate; and how far a bid may be set. */
    houseSpread: z.number().min(-0.1).max(0.1),
    spreadRange: z.strictObject({ lowest: z.number().min(-0.1).max(0), highest: z.number().min(0).max(0.1) }),
  }),
  reciprocal: z.strictObject({
    product: productId,
    /** The kinds of account whose balances over the insurance limit are placed through the network. */
    kinds: z.array(z.enum(DEPOSIT_TYPES)).min(1),
    /** The share of such balances their owners have placed, once the bank offers it. */
    takeUp: share,
    /** What the network charges a year on what is placed, decimal. */
    networkFee: z.number().min(0).max(0.01),
    /** Months over which what is placed catches up with what customers want placed. */
    adjustmentMonths: z.number().int().min(1).max(24),
    /** At a well-capitalized bank rated no worse than `mostComposite` (or not yet rated), reciprocal deposits are not brokered up to the lesser of an amount, dollars, and a share of its liabilities. */
    notBrokeredUpTo: z.strictObject({ amount: z.number().positive(), shareOfLiabilities: share, mostComposite: z.number().int().min(1).max(5) }),
  }),
  /** What a bank that is not well capitalized may pay on a deposit: this much over the higher of the national rate and a multiple of the Treasury yield for the term (the federal funds rate, on an account without one). */
  rateCap: z.strictObject({ over: z.number().min(0).max(0.05), treasuryMultiple: z.number().min(1).max(2) }),
  source: z.string().min(1),
}).superRefine((config, ctx) => {
  config.certificates.forEach((entry, i) => {
    if (entry.standardMonths < entry.shortestMonths) ctx.addIssue({ code: 'custom', path: ['certificates', i, 'standardMonths'], message: 'the term a bank starts from is no shorter than the shortest' });
  });
  if (new Set(config.certificates.map((entry) => entry.product)).size !== config.certificates.length) ctx.addIssue({ code: 'custom', path: ['certificates'], message: 'a product is named once' });
});
export type WholesaleDepositsConfig = z.infer<typeof wholesaleDepositsSchema>;
export const wholesaleDepositsConfig: WholesaleDepositsConfig = parseConfig('funding/wholesale-deposits.json', wholesaleDepositsSchema, raw);
