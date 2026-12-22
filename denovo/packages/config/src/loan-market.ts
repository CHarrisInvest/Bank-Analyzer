import { z } from 'zod';
import raw from '../data/industry/loan-market.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const share = z.number().positive().max(1);
export const loanMarketSchema = versioned(1, {
  source: z.string().trim().min(1),
  margin: z.number().min(0).max(1),
  adjustment: share,
  cashShare: share,
  /** The least a slice must be to be listed, cents. */
  smallestCents: z.number().int().positive().safe(),
  /** The most slices listed in a month by every bank together. */
  mostListings: z.number().int().positive().max(1000),
});
export type LoanMarketConfig = z.infer<typeof loanMarketSchema>;
export const loanMarket = parseConfig('industry/loan-market.json', loanMarketSchema, raw);
