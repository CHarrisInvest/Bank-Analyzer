import { z } from 'zod';
import raw from '../data/customers/deposit-behavior.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';
import { BENCHMARKS, DEPOSIT_TYPES } from './products';

const share = z.number().min(0).max(1);
const kind = z.enum(DEPOSIT_TYPES);
const id = z.string().regex(/^[a-z][A-Za-z0-9_]*$/);

/**
 * How a bank's depositors behave and what its pricing can do beyond one rate for each product
 * (08_deposits_funding_liquidity.md §3; appendix B §4). How balances move among the banks of a
 * county is `markets/dynamics.json`.
 */
export const depositBehaviorSchema = versioned(1, {
  certificates: z.strictObject({
    /** Share of a maturing certificate that renews when the bank pays the market's rate for its term. */
    rollover: share,
    /** The share renewing is multiplied by e to this, times the gap to the market in dispersions. */
    rateSensitivity: z.number().min(0).max(10),
    /** The same share for certificates bought for their rate. */
    rateMoneyRollover: share,
    /** How strongly a term's rate against the market's draws the money of certificate buyers to it among the bank's terms. */
    priceSensitivity: z.number().min(0).max(10),
    /** How far apart banks' rates on a term usually are, decimal, and how many of these a gap counts for at most. */
    rateDispersion: z.number().positive().max(0.05),
    maxGapDispersions: z.number().positive().max(10),
  }),
  rateMoney: z.strictObject({
    /** The share of balances that came for the rate which, in a year, come to stay for the relationship. */
    settlesPerYear: share,
    /** The share of a move in the policy rate such balances come to be paid. */
    betaRising: z.number().min(0).max(1.5),
    betaFalling: z.number().min(0).max(1.5),
    /** The player is told when this share of its deposits came for the rate. */
    alertShare: share,
  }),
  /**
   * Money moving between kinds of account at the same bank as rates move (§3.4, "mix shift"),
   * measured from the policy rate at which the banks' holdings were measured: the rate a game
   * starts at.
   */
  mixShift: z.strictObject({
    /** Months over which balances catch up with where the policy rate puts them. */
    adjustmentMonths: z.number().int().min(1).max(60),
    /** How fast money moves back when rates fall, against how fast it moved out. */
    reverseSpeed: share,
    /** The most of a kind of account's balances a shift may move, either way: it never empties one. */
    mostShifted: z.number().positive().max(0.99),
    shifts: z.array(
      z.strictObject({
        id,
        from: z.array(kind).min(1),
        /** Where it goes, by kind of account: shares adding to 1, among the kinds the bank offers the depositor. */
        to: z.partialRecord(kind, share).refine((weights) => Math.abs(Object.values(weights).reduce((a, b) => a + b, 0) - 1) < 1e-9, 'the shares must add to 1'),
        /** The share of the balances that moves for each percentage point of the policy rate over the reference. */
        perPoint: share,
      }),
    ),
  }),
  /** Money market funds (appendix B §4): once a fund yields this much more than an account, its balances leave the banks. */
  moneyFunds: z.strictObject({
    benchmark: z.enum(BENCHMARKS),
    /** What a fund keeps of the benchmark, decimal. */
    fee: z.number().min(0).max(0.02),
    threshold: z.number().min(0).max(0.1),
    /** The share of an account's balances that leaves in a month for each percentage point a fund yields beyond the threshold, and the most in a month. */
    outflowPerPointPerMonth: share,
    mostPerMonth: share,
    /** The player is told when what leaves for the funds in a month comes to this share of the bank's deposits. */
    alertShare: share,
    kinds: z.array(kind).min(1),
  }),
  /** Certificates broken before they are due: the share in a month for each dollar per dollar the holder would gain by breaking, after the penalty. */
  earlyWithdrawal: z.strictObject({ perPointOfGainPerMonth: z.number().min(0).max(100), mostPerMonth: share }),
  /** A balance tier's rate may stand this far from the product's, either way. */
  tiers: z.strictObject({ mostSpread: z.number().positive().max(0.1) }),
  /** A rate for new money only: the most it may add, and the longest it may last. */
  promotion: z.strictObject({ mostAdd: z.number().positive().max(0.1), mostMonths: z.number().int().min(1).max(60) }),
  /** The certificate special: the product it is, and its shortest term (its longest is the product's own). */
  special: z.strictObject({ product: id, shortestMonths: z.number().int().min(1) }),
  /** A rate added for customers with a relationship: the most it may be, how much it slows their leaving, and the kinds of account it is paid on. */
  relationship: z.strictObject({ mostBonus: z.number().positive().max(0.05), attritionPerDispersion: z.number().min(0).max(5), kinds: z.array(kind).min(1) }),
  /** Exception pricing: by segment, the share of a gap below the market that the bank's bankers close for customers who would leave. */
  exception: z.strictObject({ matched: z.record(id, share) }),
  /** A beta is reported once the policy rate has moved `leastMove` from its last turning point; the policy rate has turned once it has come back `turnMove` from its furthest. */
  beta: z.strictObject({ leastMove: z.number().positive().max(0.05), turnMove: z.number().positive().max(0.05) }),
  source: z.string().min(1),
});
export type DepositBehaviorConfig = z.infer<typeof depositBehaviorSchema>;
export const depositBehaviorConfig: DepositBehaviorConfig = parseConfig('customers/deposit-behavior.json', depositBehaviorSchema, raw);
