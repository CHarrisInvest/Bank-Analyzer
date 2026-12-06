import { z } from 'zod';
import raw from '../data/markets/standin.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';
import { BENCHMARKS } from './products';

const share = z.number().min(0).max(1);
const marketRate = z.strictObject({
  /** `treasuryAtTerm` is the Treasury curve at the product's own term. */
  benchmark: z.enum([...BENCHMARKS, 'treasuryAtTerm']),
  /** The market's median rate is this multiple of the benchmark. */
  multiple: z.number().min(0).max(2),
});
const nonMaturityBehavior = z.strictObject({
  /** Share of balances that leave in a month when the bank pays the market rate. */
  attritionMonthly: share,
  /** How fast attrition rises when the bank pays below market (08_deposits_funding_liquidity.md §3.4, κ). */
  rateSensitivity: z.number().min(0),
});

/**
 * Phase 1 stand-ins for the market, competition and credit models that Phases 3 and 4 build
 * (23_roadmap.md). With no competitors simulated yet, the bank wins a share of its county's flow
 * that ramps up from opening and responds to its own pricing; credit losses run at each
 * product's through-the-cycle rate. Every figure here is replaced, not tuned, by those phases.
 */
export const standinConfigSchema = versioned(1, {
  deposits: z.strictObject({
    /** Share of the county's deposits that looks for a new bank in a month. */
    contestableShareMonthly: share,
    /** Share of that flow an established single-branch bank wins at the market rate. */
    matureShare: share,
    /** Months from opening until the bank wins its mature share. */
    rampMonths: z.number().int().min(1),
    /** Response of share to the rate gap, per unit of rate dispersion. */
    priceSensitivity: z.number().min(0),
    /** Typical spread of deposit rates among banks in a market, decimal. */
    rateDispersion: z.number().positive(),
    /** Rate gaps beyond this many dispersions have no further effect. */
    maxRateGapDispersions: z.number().positive(),
    /** Share of the county's deposits held in each deposit product, by product id; adds to 1. */
    mix: z.record(z.string(), share).refine((mix) => Math.abs(Object.values(mix).reduce((a, b) => a + b, 0) - 1) < 1e-9, 'deposit mix must add to 1'),
    marketRates: z.strictObject({ ib_transaction: marketRate, savings: marketRate, mmda: marketRate, time: marketRate }),
    behavior: z.strictObject({
      nib: nonMaturityBehavior,
      ib_transaction: nonMaturityBehavior,
      savings: nonMaturityBehavior,
      mmda: nonMaturityBehavior,
      time: z.strictObject({
        /** Share of a maturing certificate that renews when the bank pays the market rate. */
        rollover: share,
        rateSensitivity: z.number().min(0),
      }),
    }),
  }),
  loans: z.strictObject({
    /** Share of the county's loan applications an established single-branch bank receives at the market rate. */
    matureShare: share,
    rampMonths: z.number().int().min(1),
    priceSensitivity: z.number().min(0),
    rateDispersion: z.number().positive(),
    /** A year of loan applications in the county as a share of the county's deposits, by loan product id. */
    annualDemandShareOfDeposits: z.record(z.string(), z.number().min(0).max(2)),
    /** Share of approved applications that close. */
    pullThrough: share,
  }),
  credit: z.strictObject({
    /** Management overlay on the modelled allowance (07_lending_and_credit.md §9): 0.1 adds 10%. */
    qFactor: z.number().min(-0.2).max(0.5),
  }),
  /** How the business cycle reaches the bank until the credit and market models exist. */
  cycle: z.strictObject({
    /** Added to the multiple on charge-off rates per unit of unemployment over its natural rate: 40 triples losses at 5 points. */
    lossPerUnemploymentGap: z.number().min(0),
    lowestLossMultiple: z.number().positive(),
    highestLossMultiple: z.number().positive(),
    /** Share of the rise in losses that the allowance looks through to. */
    allowanceShare: share,
    /** Loan applications change by e^(this × output gap). */
    demandPerOutputGap: z.number().min(0),
    lowestDemandMultiple: z.number().positive(),
    highestDemandMultiple: z.number().positive(),
  }),
});
export type StandinConfig = z.infer<typeof standinConfigSchema>;

export const standinConfig: StandinConfig = parseConfig('markets/standin.json', standinConfigSchema, raw);
