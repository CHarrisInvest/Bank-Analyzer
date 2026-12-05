import { z } from 'zod';
import raw from '../data/markets/dynamics.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const share = z.number().min(0).max(1);
const id = z.string().regex(/^[a-z][A-Za-z_]*$/);

/**
 * How deposits move among the holders of a county each month (05_markets_and_geography.md §3.1,
 * §5; 08_deposits_funding_liquidity.md §3.4; appendix B §4). Every figure is a starting estimate
 * for the calibration of market shares (22_calibration_and_validation.md §1).
 */
export const marketDynamicsSchema = versioned(1, {
  deposits: z.strictObject({
    /** By deposit segment of `markets/deposit-tam.json`. */
    segments: z.record(
      id,
      z.strictObject({
        /** Share of the segment's balances that look for a home in a year when no rate stands out. */
        churnPerYear: share,
        /** How much faster a holder paying below the market loses balances: attrition is multiplied by e to this, times the gap in dispersions. */
        attritionSensitivity: z.number().min(0).max(10),
        /** How much more of the money in motion a holder paying above the market draws: its pull is multiplied by e to this, times the gap in dispersions. */
        priceSensitivity: z.number().min(0).max(10),
        /** The deposit line types the segment's customers hold, as shares adding to 1: the segment's rate at a bank is their weighted rate. */
        lines: z.record(id, share).refine((weights) => Math.abs(Object.values(weights).reduce((a, b) => a + b, 0) - 1) < 1e-9, 'line weights must add to 1'),
      }),
    ),
    /** The least a county's spread of rates is taken to be, so that a market where everyone pays alike does not turn on a basis point. */
    minDispersion: z.number().positive().max(0.05),
    /** A rate counts as no further from the market than this many dispersions. */
    maxGapDispersions: z.number().positive().max(10),
    maxAttritionPerMonth: share,
    /** Share of the way a holder's share of the money in motion moves each month toward what its pull earns it. */
    partialAdjustment: share,
    /** Most a holder's share of the money in motion may change in a month. */
    maxFlowShareChange: share,
    /** Share of the way a holder's standing in a county moves each month toward its share of balances: a share bought with rate becomes franchise slowly. */
    franchiseFollowPerMonth: share,
    /** What credit unions pay over the banks of their county (14_ai_banks_and_competition.md §8). */
    creditUnionPremium: z.number().min(0).max(0.02),
    /** Yearly growth of every county's deposits when the game has no regional economy. */
    fallbackGrowth: z.number().min(-0.1).max(0.2),
    /** How a bank's deposit rates answer to its need for funding (14_ai_banks_and_competition.md §4.1). */
    fundingNeed: z.strictObject({
      /** Most a bank adds to, or takes off, what it offers. */
      maxPremium: z.number().min(0).max(0.03),
      /** Added to what it offers for each point its loans have grown over its deposits since the start, as a share of deposits. */
      perLoanToDepositGap: z.number().min(0).max(1),
      adjustmentPerMonth: share,
    }),
  }),
});
export type MarketDynamicsConfig = z.infer<typeof marketDynamicsSchema>;

export const marketDynamicsConfig: MarketDynamicsConfig = parseConfig('markets/dynamics.json', marketDynamicsSchema, raw);
