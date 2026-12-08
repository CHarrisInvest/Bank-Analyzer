import { z } from 'zod';
import raw from '../data/funding/liquidity.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const share = z.number().min(0).max(1);
const id = z.string().regex(/^[a-z][a-z0-9_]*$/);

/**
 * The steps of the contingency funding waterfall (08_deposits_funding_liquidity.md §7.3), each a
 * source of cash the bank turns to, in the order it sets, when cash is under its operating minimum.
 */
export const FUNDING_STEPS = ['fedFunds', 'homeLoanBankOvernight', 'repurchase', 'sellSecurities', 'homeLoanBankTerm', 'brokered', 'discountWindow'] as const;
export type FundingStep = (typeof FUNDING_STEPS)[number];

/** What spare cash does (§7.3): stays at the Federal Reserve, is lent to other banks overnight, buys Treasury bills, or is invested by the securities rule. */
export const SPARE_CASH_USES = ['reserves', 'fedFundsSold', 'bills', 'securities'] as const;
export type SpareCashUse = (typeof SPARE_CASH_USES)[number];

/**
 * The limits a board sets on liquidity (§7.2). `liquidity` and `survivalDays` are the least the
 * bank means to keep; the others the most it means to reach.
 */
export const LIQUIDITY_LIMITS = ['liquidity', 'loansToDeposits', 'wholesale', 'brokered', 'survivalDays', 'concentration'] as const;
export type LiquidityLimit = (typeof LIQUIDITY_LIMITS)[number];
export const LIQUIDITY_FLOORS: readonly LiquidityLimit[] = ['liquidity', 'survivalDays'];

const limit = z.strictObject({ house: z.number().min(0), lowest: z.number().min(0), highest: z.number().positive() }).refine((entry) => entry.lowest <= entry.house && entry.house <= entry.highest, 'the house’s figure lies between the lowest and the highest');
const byClass = z.strictObject({ standard: share, byClass: z.record(id, share) });

/** Liquidity management (08_deposits_funding_liquidity.md §7): the contingency funding waterfall, what spare cash does, the limits and the measures behind them. */
export const liquidityConfigSchema = versioned(3, {
  /** Of what the bank could lend out of cash and what its waterfall can raise, this many months of its operating costs are kept back: the month's bills come due after its loans are made. */
  lendingReserveExpenseMonths: z.number().min(0).max(12),
  waterfall: z.strictObject({
    /**
     * The steps in the order a bank opens with. `use`: whether the bank turns to it. `fundsLending`:
     * whether what it can raise counts toward what the bank may lend in a month. `heldInStress`:
     * whether it is still there in the stress scenario of the survival horizon.
     */
    steps: z.array(z.strictObject({ id: z.enum(FUNDING_STEPS), use: z.boolean(), fundsLending: z.boolean(), heldInStress: z.boolean() })).length(FUNDING_STEPS.length),
    /** The term of an advance, and of brokered certificates, taken by the waterfall, months. */
    advanceMonths: z.number().int().min(1).max(120),
    brokeredMonths: z.number().int().min(1).max(120),
    /** An advance, and brokered certificates, taken by the waterfall come in whole lots of this many dollars. */
    lot: z.number().positive(),
  }),
  spareCash: z.strictObject({
    house: z.enum(SPARE_CASH_USES),
    /** The Treasury bills spare cash buys. */
    bills: z.strictObject({ classId: id, months: z.number().int().min(1).max(12) }),
  }),
  /** The house's figure for each limit, and how far the bank may set it. */
  limits: z.strictObject({ liquidity: limit, loansToDeposits: limit, wholesale: limit, brokered: limit, survivalDays: limit, concentration: limit }),
  /** Concentration is the share of deposits held by this many kinds of depositor, those with the largest accounts. */
  concentrationSegments: z.number().int().min(1).max(8),
  /**
   * The stress scenario the survival horizon is reckoned on: it opens with the worst run the game
   * draws (`funding/runs.json`), on what is uninsured and secured by nothing.
   */
  stress: z.strictObject({
    horizonMonths: z.number().int().min(1).max(36),
    /** The share of insured and of uninsured deposits that leaves each month, once the run has fallen below it. */
    runoffPerMonth: z.strictObject({ insured: share, uninsured: share }),
    commitmentsDrawnPerMonth: share,
    /** A jump in rates, either way, in the scenario's first month: the dealer who holds cash for the bank's swaps calls for what they would lose by it. */
    rateMove: z.number().min(0).max(0.05),
  }),
  /** The factors of the liquidity coverage and stable funding estimates. */
  coverage: z.strictObject({
    /** The haircut on an unpledged security counted as a liquid asset. */
    liquidAssets: byClass,
    /** The share of each balance taken to leave within thirty days. */
    outflow30Days: z.strictObject({ insured: share, uninsured: share, certificatesDue: share, unsecured: share, secured: share, commitments: share, /** Inflows count for no more than this share of outflows. */ inflowCap: share }),
    /** The share of each kind of funding counted as stable for a year. */
    stableFunding: z.strictObject({ equity: share, insured: share, uninsured: share, overOneYear: share, certificatesWithinYear: share }),
    /** The stable funding each asset calls for. */
    requiredFunding: z.strictObject({ loans: share, residentialLoans: share, securities: byClass, otherAssets: share, commitments: share }),
  }),
  source: z.string().min(1),
}).superRefine((config, ctx) => {
  if (new Set(config.waterfall.steps.map((step) => step.id)).size !== FUNDING_STEPS.length) ctx.addIssue({ code: 'custom', path: ['waterfall', 'steps'], message: 'each step is named once' });
});
export type LiquidityConfig = z.infer<typeof liquidityConfigSchema>;
export const liquidityConfig: LiquidityConfig = parseConfig('funding/liquidity.json', liquidityConfigSchema, raw);
