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
const coefficient = z.number().min(-100).max(100);
const growthRate = z.number().min(-0.2).max(0.3);
/** How one loan market's demand answers to the economy. */
const marketDemand = z.strictObject({
  outputGap: coefficient.optional(),
  unemploymentGap: coefficient.optional(),
  housePrices: coefficient.optional(),
  commercialRealEstate: coefficient.optional(),
  vehiclePrices: coefficient.optional(),
  farmPrices: coefficient.optional(),
  rateRise: coefficient.optional(),
  seasonal: z
    .array(z.number().positive().max(3))
    .length(12)
    .refine((months) => Math.abs(months.reduce((a, b) => a + b, 0) / 12 - 1) < 1e-9, 'the twelve months must average 1')
    .optional(),
});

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
    /**
     * Balances that came to a bank for its rate, whatever kind of depositor holds them (appendix B
     * §4, the rate shopper): the share that looks for a home in a year when no rate stands out,
     * and how much faster they leave a bank paying below the market.
     */
    rateMoney: z.strictObject({ churnPerYear: share, attritionSensitivity: z.number().min(0).max(10) }),
    /** The least a county's spread of rates is taken to be, so that a market where everyone pays alike does not turn on a basis point. */
    minDispersion: z.number().positive().max(0.05),
    /** A rate counts as no further from the market than this many dispersions. */
    maxGapDispersions: z.number().positive().max(10),
    maxAttritionPerMonth: share,
    /** Share of the way the rate customers act on moves each month toward the rate a bank now offers. */
    partialAdjustment: share,
    /** A holder growing faster or slower than its county draws this much more or less than its share of the money in motion, at the outside. */
    appetite: z.strictObject({ lowest: z.number().positive().max(1), highest: z.number().min(1).max(20) }),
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
  /** How a county's new lending is split among its lenders each month (05_markets_and_geography.md §3.2, §5). */
  loans: z.strictObject({
    /** A lender's pull on new lending is multiplied by e to minus this, times how many dispersions its pricing has moved above the county's. */
    priceSensitivity: z.number().min(0).max(10),
    /** How far apart lenders' rates on a kind of loan usually are: the unit a pricing posture is counted in. */
    rateDispersion: z.number().positive().max(0.05),
    maxGapDispersions: z.number().positive().max(10),
    /** A lender growing faster or slower than its county draws this much more or less than its share of new lending, at the outside. */
    appetite: z.strictObject({ lowest: z.number().positive().max(1), highest: z.number().min(1).max(20) }),
    /** Yearly growth of every county's loans when the game has no regional economy. */
    fallbackGrowth: z.number().min(-0.1).max(0.2),
    /** How a bank's loan pricing answers to its need for funding: a bank whose loans have outgrown its deposits prices up, and lends less. */
    fundingNeed: z.strictObject({
      /** Most dispersions a bank moves its pricing, either way. */
      maxPosture: z.number().min(0).max(3),
      /** Dispersions added for each point its loans have grown over its deposits since the start, as a share of deposits. */
      perLoanToDepositGap: z.number().min(0).max(100),
      adjustmentPerMonth: share,
    }),
    /**
     * What moves each loan market's demand (05 §3.2): demand is multiplied by e to the sum of
     * each figure times its measure of the economy, held within `lowest` and `highest`. Prices
     * count by their growth over a year above `normalGrowth`. `seasonal` is the month's new
     * lending by month of the year, January first; the twelve average 1.
     */
    demand: z.strictObject({
      lowest: z.number().positive().max(1),
      highest: z.number().min(1).max(5),
      normalGrowth: z.strictObject({ housePrices: growthRate, commercialRealEstate: growthRate, vehiclePrices: growthRate, farmPrices: growthRate }),
      default: marketDemand,
      markets: z.record(z.string().min(1), marketDemand),
      source: z.string().min(1),
    }),
    /**
     * Lenders that are neither banks nor credit unions (05 §3.4): their pull on a loan market's
     * new lending is multiplied by e to the sum of each figure times its measure, within the
     * limits. `rateFall`: how far the mortgage rate has fallen over a year. `spread`: the
     * corporate bond spread over `normalSpread`. The rest: the net share of banks tightening.
     */
    nonbank: z.strictObject({
      lowest: z.number().positive().max(1),
      highest: z.number().min(1).max(5),
      normalSpread: z.number().min(0).max(0.1),
      markets: z.record(
        z.string().min(1),
        z.strictObject({ rateFall: coefficient.optional(), spread: coefficient.optional(), tighteningConsumer: coefficient.optional(), tighteningBusiness: coefficient.optional(), tighteningCommercialRealEstate: coefficient.optional() }),
      ),
      source: z.string().min(1),
    }),
  }),
  /**
   * What offices are worth to a bank that enters a county with no customers there
   * (05_markets_and_geography.md §4.2, §4.5): its standing is at least its share of the county's
   * offices, times what the county's branches hold.
   */
  entrant: z.strictObject({
    /** Offices count to this power: below one, so that density has diminishing returns. */
    densityExponent: z.number().positive().max(1),
    /** What a limited office (drive-through, mobile) counts for against a full-service branch. */
    limitedOfficeWeight: share,
    /** What a loan production office counts for against a branch, in lending. It gathers no deposits. */
    loanOfficeWeight: share,
    /** Share of an established holder's standing that an office earns a newcomer. */
    standingShare: z.number().positive().max(2),
    /**
     * The most one office can stand for in a county, dollars: of deposits for a branch, and of
     * loans in the markets the bank lends in for a branch or loan office. An office has only so
     * many people, so in a county where a few offices hold very large balances a newcomer's
     * office is worth this and not its full share. Scaled by the same diminishing returns as
     * the offices themselves. A judgment figure until staffing sets what an office can do.
     */
    maxStanding: z.strictObject({ depositsPerBranch: z.number().positive(), loansPerOffice: z.number().positive() }),
  }),
});
export type MarketDynamicsConfig = z.infer<typeof marketDynamicsSchema>;

export const marketDynamicsConfig: MarketDynamicsConfig = parseConfig('markets/dynamics.json', marketDynamicsSchema, raw);
