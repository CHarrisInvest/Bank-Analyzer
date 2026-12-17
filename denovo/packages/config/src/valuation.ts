import { z } from 'zod';
import raw from '../data/corporate/valuation.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const share = z.number().min(0).max(1);
const positive = z.number().positive().max(1);
const count = z.int().positive();
export const valuationSchema = versioned(1, {
  source: z.string(),
  treasuryMonths: count,
  beta: z.number().positive(),
  erp: positive,
  sizePremium: share,
  sizeDollars: count,
  premium: z.strictObject({
    credit: share,
    concentration: share,
    funding: share,
    volatility: share,
    condition: share,
    marks: share,
  }),
  franchise: share,
  feeShare: positive,
  depositAdvantage: positive,
  nibShare: positive,
  volatilityRoa: positive,
  growth: share,
  spread: positive,
  thin: positive,
  provisionWeight: share,
  peerWeight: share,
  peerCount: count,
  minimumPeers: count.min(8),
  staleMonths: count,
  returnPass: share,
  mixWeight: z.number().nonnegative(),
  dividendYears: count,
  consistency: z.number().min(0.01).max(0.03),
  discount: z.number().min(0.2).max(0.35),
}).refine((r) => r.peerCount >= r.minimumPeers && r.franchise < r.beta * r.erp);
export const valuation = parseConfig('corporate/valuation.json', valuationSchema, raw);
export type ValuationRules = z.infer<typeof valuationSchema>;
