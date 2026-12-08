import { z } from 'zod';
import opexRaw from '../data/costs/opex.json' with { type: 'json' };
import capitalRaw from '../data/regulation/capital.json' with { type: 'json' };
import taxRaw from '../data/tax/rates.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const share = z.number().min(0).max(1);
const accountCode = z.string().regex(/^\d{1,6}$/);

/**
 * Operating costs (13_costs_staffing_operations.md §1): each line is a fixed annual amount plus a
 * rate on balances, fitted roughly to what seeded banks of like size spend. Staffing, facilities
 * and vendors replace this in Phase 7.
 */
export const opexConfigSchema = versioned(1, {
  /** Yearly growth of the fixed amounts, compounding from the first month. */
  annualGrowth: z.number().min(-0.1).max(0.25),
  lines: z
    .array(
      z.strictObject({
        id: z.string().regex(/^[a-z][A-Za-z0-9]*$/),
        name: z.string().min(1),
        /** Expense account the line posts to. */
        account: accountCode,
        /** Dollars a year at opening. */
        annualFixed: z.number().min(0),
        /** Annual cost per dollar of loans, deposits and total assets. */
        perDollar: z.strictObject({ loans: share.optional(), deposits: share.optional(), assets: share.optional() }),
      }),
    )
    .min(1),
  /**
   * What lending in a family of loans the bank did not open with costs to run: the fixed fee of a
   * basic loan origination platform for the family (appendix B §9.3), added to an expense line.
   * Staffing and technology tiers replace it in Phase 7.
   */
  loanPlatform: z.strictObject({ line: z.string().regex(/^[a-z][A-Za-z0-9]*$/), annualPerFamily: z.number().min(0) }),
  /** Where the figures come from. */
  source: z.string().min(1),
}).refine((opex) => opex.lines.some((line) => line.id === opex.loanPlatform.line), { path: ['loanPlatform', 'line'], message: 'must name one of the expense lines' });
export type OpexConfig = z.infer<typeof opexConfigSchema>;
export const opexConfig: OpexConfig = parseConfig('costs/opex.json', opexConfigSchema, opexRaw);

/**
 * Income tax (17_tax.md). Rates are the owner's simplified table: one federal rate that already
 * reflects tax-exempt income and credits, plus an add-on for each state, weighted by where the
 * organization's deposits are.
 */
export const taxConfigSchema = versioned(2, {
  source: z.string().min(1),
  federalRate: share,
  /** Add-on rate by state or territory abbreviation, decimal. */
  stateRates: z.record(z.string().regex(/^[A-Z]{2}$/), share),
  /** Share of a year's taxable income that loss carryforwards may offset. */
  nolUsageLimit: share,
  valuationAllowance: z.strictObject({
    /** Deferred tax assets are recognized once pre-tax income summed over this many months is positive... */
    lookbackMonths: z.number().int().min(1),
    /** ...and so is pre-tax income over this many of the latest months. */
    recentMonths: z.number().int().min(1),
  }),  /**
   * Interest exempt from federal tax (17 §2): the share of what it costs to carry such a security
   * that may not be deducted, for a bank-qualified municipal bond and for any other.
   */
  exemptInterest: z.strictObject({ disallowedCarry: z.strictObject({ exemptQualified: share, exempt: share }), source: z.string().min(1) }),
});
export type TaxConfig = z.infer<typeof taxConfigSchema>;
export const taxConfig: TaxConfig = parseConfig('tax/rates.json', taxConfigSchema, taxRaw);

export const PCA_CATEGORIES = ['wellCapitalized', 'adequatelyCapitalized', 'undercapitalized', 'significantlyUndercapitalized', 'criticallyUndercapitalized'] as const;
export type PcaCategory = (typeof PCA_CATEGORIES)[number];

const minimum = share.nullable();

/** Capital rules and deposit insurance pricing (10_capital_and_regulation.md §2-§5, §8). */
export const capitalConfigSchema = versioned(1, {
  /** True when accumulated OCI is left out of regulatory capital (the election open to all but the largest banks). */
  aociOptOut: z.boolean(),
  /**
   * Risk weights for assets that are not products; loans and securities carry theirs in product
   * config. A loan 90 days past due or not accruing takes `pastDue` (a home loan
   * `pastDueResidential`) where that is more than its own; a guaranteed part keeps the
   * guarantor's weight.
   */
  riskWeights: z.strictObject({ cash: z.number().min(0), otherAssets: z.number().min(0), deferredTaxAssets: z.number().min(0), pastDue: z.number().min(0), pastDueResidential: z.number().min(0) }),
  /** Deferred tax assets from timing differences above this share of CET1 are deducted from it. */
  deferredTaxThresholdShareOfCet1: share,
  /** The allowance counts as Tier 2 capital up to this share of risk-weighted assets. */
  tier2AllowanceCapShareOfRwa: share,
  /** What an unused commitment to lend counts as on the balance sheet (its credit conversion factor), by loan product; a product not named takes the default. */
  commitments: z.strictObject({ source: z.string().min(1), defaultConversion: share, conversionByProduct: z.record(z.string(), share) }),
  /** What a hedge might come to be worth, as a share of its notional by the months it has left (the current exposure method's add-on); the last row has no end. */
  derivatives: z.strictObject({
    source: z.string().min(1),
    addOn: z
      .array(z.strictObject({ upToMonths: z.number().int().positive().nullable(), share }))
      .min(1)
      .refine((rows) => rows.every((row, i) => (i === rows.length - 1) === (row.upToMonths === null)), 'only the last row has no end')
      .refine((rows) => rows.every((row, i) => i === 0 || (row.upToMonths ?? Infinity) > (rows[i - 1]?.upToMonths ?? 0)), 'rows must run from the shortest term'),
  }),
  /**
   * The capital conservation buffer (10 §4.2): the least of the three risk-based ratios over
   * their minimums. With a buffer above `above` a bank may pay out up to `share` of its eligible
   * retained income (1: no limit), from the highest row down; under the last, `lowestShare`.
   */
  buffer: z.strictObject({
    source: z.string().min(1),
    conservation: share,
    payout: z
      .array(z.strictObject({ above: share, share }))
      .min(1)
      .refine((rows) => rows.every((row, i) => i === 0 || row.above < (rows[i - 1]?.above ?? 1)), 'rows must run from the highest buffer down'),
    lowestShare: share,
  }),
  /**
   * Prompt corrective action categories, best first: a bank is in the first whose minimums it
   * meets on every ratio. The last row has no minimums and catches the rest.
   */
  pca: z
    .array(z.strictObject({ category: z.enum(PCA_CATEGORIES), name: z.string().min(1), cet1: minimum, tier1: minimum, total: minimum, leverage: minimum }))
    .min(2),
  /** At or below this ratio of tangible equity to assets a bank is critically undercapitalized. */
  criticallyUndercapitalizedTangibleEquityRatio: share,
  cblr: z.strictObject({
    /** An electing bank with a leverage ratio above this is deemed well capitalized. */
    minLeverage: share,
    /** Above this, an electing bank that has slipped keeps the framework for a grace period. */
    graceMinLeverage: share,
    /** Most quarters in a row an electing bank may spend in grace, and in any window of `windowQuarters`. */
    graceQuarters: z.number().int().min(0),
    graceQuartersInWindow: z.number().int().min(0),
    windowQuarters: z.number().int().min(1).max(30),
    /** A qualifying bank has less than these total assets, dollars, and unused commitments of no more than this share of its assets. */
    maxTotalAssets: z.number().positive(),
    maxOffBalanceShareOfAssets: share,
    /** What a bank on the framework saves on its reporting, dollars a year, off an expense line. */
    reportingSaving: z.strictObject({ annual: z.number().min(0), line: z.string().regex(/^[a-z][A-Za-z0-9]*$/), source: z.string().min(1) }),
  }),
  deNovo: z.strictObject({ months: z.number().int().min(0), minLeverage: share }),
  /** The bank's own capital targets (10 §4.5): what a new bank opens with, and the range the player may set. */
  targets: z.strictObject({
    source: z.string().min(1),
    default: z.strictObject({ leverage: share, cet1: share, total: share }),
    lowest: share,
    highest: share,
  }),
  depositInsurance: z.strictObject({
    newlyInsuredMonths: z.number().int().min(0),
    /** Annual rate on the assessment base (average assets less average tangible equity). */
    newlyInsuredRate_bps: z.number().min(0).max(100),
    establishedRate_bps: z.number().min(0).max(100),
    /** The standard maximum deposit insurance amount for a depositor at a bank, dollars (08_deposits_funding_liquidity.md §4). */
    insuredLimit: z.number().positive(),
  }),
  /**
   * The other banks' capital: their risk-weighted assets are their balance sheet lines weighted
   * here (lines not named weigh nothing), with a loan of `residentialBooks` past due at
   * `riskWeights.pastDueResidential` and any other at `riskWeights.pastDue`, times each bank's
   * ratio of what it filed to that sum at the start (held to `calibration`). Accumulated OCI is
   * in the capital of a bank with at least `accumulatedOciFromAssets` of assets, dollars.
   */
  otherBanks: z.strictObject({
    source: z.string().min(1),
    weights: z.record(z.string(), z.number().min(0)),
    residentialBooks: z.array(z.string()),
    calibration: z.strictObject({ lowest: z.number().positive(), highest: z.number().positive() }),
    accumulatedOciFromAssets: z.number().positive(),
  }),
}).refine((c) => c.targets.lowest <= c.targets.highest && Object.values(c.targets.default).every((value) => value >= c.targets.lowest && value <= c.targets.highest), { path: ['targets'], message: 'each default must lie in the range' });
export type CapitalConfig = z.infer<typeof capitalConfigSchema>;
export const capitalConfig: CapitalConfig = parseConfig('regulation/capital.json', capitalConfigSchema, capitalRaw);
