import { z } from 'zod';
import raw from '../data/customers/segments.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';
import { DEPOSIT_TYPES } from './products';

/**
 * The kinds of depositor a bank's deposits are kept by (08_deposits_funding_liquidity.md §2, §4;
 * appendix B §4). The segments of the county markets come first, in the order the market data
 * has them; those after them are of no county (money raised through brokers and rate boards).
 */
export const segmentsConfigSchema = versioned(1, {
  deposits: z
    .array(
      z.strictObject({
        id: z.string().regex(/^[a-z][A-Za-z0-9]*$/),
        name: z.string().min(1),
        /** True for a segment of the county markets (`markets/deposit-tam.json`). */
        market: z.boolean(),
        /** The average balance of one of the segment's accounts, dollars. */
        averageBalance: z.number().positive(),
        /**
         * How widely the segment's accounts are spread around their average: the standard
         * deviation of the logarithm of a balance. With the average it gives the share of the
         * segment's money that is over the insurance limit; 0 for accounts all of one size.
         */
        balanceSigma: z.number().min(0).max(4),
        /**
         * The share of a rise, and of a fall, in the policy rate that the segment's interest-bearing
         * balances come to be paid when a bank prices as most do: what a bank's beta is projected
         * from (08 §3.3).
         */
        betaRising: z.number().min(0).max(1.5),
        betaFalling: z.number().min(0).max(1.5),
        /**
         * The kinds of account the segment's money is kept in at the player's bank, shares adding
         * to 1, where that differs from how the county markets have its holdings
         * (`markets/dynamics.json`): a local government's money at a bank is all in its public
         * funds accounts.
         */
        lines: z
          .partialRecord(z.enum(DEPOSIT_TYPES), z.number().min(0).max(1))
          .refine((lines) => Math.abs(Object.values(lines).reduce((a, b) => a + b, 0) - 1) < 1e-9, 'the shares must add to 1')
          .optional(),
      }),
    )
    .min(1)
    .refine((segments) => new Set(segments.map((segment) => segment.id)).size === segments.length, 'segment ids must be unique')
    .refine((segments) => segments.every((segment, i) => segment.market || segments.slice(i).every((later) => !later.market)), 'the segments of the county markets come first'),
  source: z.string().min(1),
});
export type SegmentsConfig = z.infer<typeof segmentsConfigSchema>;
export const segmentsConfig: SegmentsConfig = parseConfig('customers/segments.json', segmentsConfigSchema, raw);
