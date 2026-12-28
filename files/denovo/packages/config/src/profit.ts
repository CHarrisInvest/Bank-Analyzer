import { z } from 'zod';
import raw from '../data/businesses/profit.json' with { type: 'json' };
import { versioned, parseConfig } from './parse';
import { servicePools } from './service';
const fraction = z.number().positive().max(1);
const interval = z.tuple([z.int().positive(), z.int().positive()]).refine(([lo, hi]) => lo < hi);
export const profitSchema = versioned(1, {
  source: z.string().min(1),
  buildBasis: z.string().min(1),
  buildBands: z.strictObject({ treasury: interval, insurance: interval }),
  optionLoan: fraction,
  optionDeposit: fraction,
  stability: fraction,
  operationalShare: fraction,
  terminationMonths: z.int().positive(),
  /** Months of pay, beside the month's own, for the people of a leasing, securitization, swaps or syndications desk as it closes. */
  leavingMonths: z.int().positive(),
  stressVolume: fraction,
  stressCost: z.number().gte(1),
  paybackMonths: z.int().positive(),
  salesMultiple: z.number().positive(),
  earningsMultiple: z.number().positive(),
  distress: fraction,
  growthCap: fraction,
  cycleDiscount: fraction,
  bands: z.record(z.enum(servicePools), interval),
});
export const profitConfig = parseConfig('businesses/profit', profitSchema, raw);
export const allocationOrder = z.strictObject({ month: z.int().nonnegative(), method: z.enum(['revenue', 'rwa']) });
export type AllocationOrder = z.infer<typeof allocationOrder>;
