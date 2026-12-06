import { z } from 'zod';
import raw from '../data/markets/structure.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

/** A deposit segment of `markets/deposit-tam.json`. */
const segment = z.string().regex(/^[a-z][A-Za-z]*$/);
const weights = z.record(segment, z.number().min(0).max(1));

/**
 * How the county markets are laid out at the start (05_markets_and_geography.md §2, §4.1): who
 * holds which segment of a county's deposits, and which offices count as presence. The data
 * gives a county's deposits by holder and by segment, but not by both at once.
 */
export const marketStructureSchema = versioned(1, {
  deposits: z.strictObject({
    /**
     * How strongly each kind of holder leans to each segment before its deposits in a county are
     * fitted to the county's segment totals: a bank's branches, and the three channels through
     * which deposits held away from branches reach a county.
     */
    affinity: z.strictObject({ branch: weights, corporate: weights, digital: weights, custodial: weights }),
    /** The least any holder leans to any segment, so that every county's fit has a solution. */
    affinityFloor: z.number().positive().max(1),
    /** The segment each kind of credit union share belongs to. */
    creditUnionSegments: z.strictObject({ drafts: segment, savings: segment, certificates: segment }),
    fit: z.strictObject({ maxIterations: z.number().int().min(1), tolerance: z.number().positive() }),
  }),
  /** Service types of the Summary of Deposits (BRSERTYP) that count as a full-service branch and as a limited office; the rest give no presence. */
  offices: z.strictObject({ fullService: z.array(z.number().int()).min(1), limited: z.array(z.number().int()) }),
});
export type MarketStructureConfig = z.infer<typeof marketStructureSchema>;

export const marketStructureConfig: MarketStructureConfig = parseConfig('markets/structure.json', marketStructureSchema, raw);
