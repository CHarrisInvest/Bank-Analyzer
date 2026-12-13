import { z } from 'zod';
import resolutionRaw from '../data/regulation/resolution.json' with { type: 'json' };
import { CRA_RATINGS } from './cra';
import { ENFORCEMENT_ACTIONS } from './enforcement';
import { PCA_CATEGORIES } from './finance';
import { parseConfig, versioned } from './parse';

/**
 * How the FDIC resolves a failed bank (10 §10; 16 §7): a buyer takes every deposit and every asset;
 * a buyer takes every deposit and the cash and securities; a buyer takes the insured deposits and
 * the cash and securities; or no buyer, and the FDIC pays the insured depositors.
 */
export const RESOLUTION_KINDS = ['wholeBank', 'allDeposits', 'insuredDeposits', 'payoff'] as const;
export type ResolutionKind = (typeof RESOLUTION_KINDS)[number];

/** Why a bank was closed: its capital, or its liquidity. */
export const FAILURE_REASONS = ['capital', 'liquidity'] as const;
export type FailureReason = (typeof FAILURE_REASONS)[number];

const share = z.number().min(0).max(1);
const recovery = z.strictObject({ premises: share, otherRealEstate: share, otherAssets: share });

/** Failure and resolution of the banks other than the player's, the fund's losses and the systemic risk exception (10 §10; 14 §5; 16 §7). */
export const resolutionConfigSchema = versioned(1, {
  source: z.string().min(1),
  /** A bank critically undercapitalized at this many month ends in a row is closed; one with no tangible equity left, at once. */
  closure: z.strictObject({ criticallyUndercapitalizedMonths: z.number().int().min(1).max(12) }),
  marketing: z.strictObject({
    /** A bank of this category or worse that is being run on or borrows at the window on secondary credit is in a terminal liquidity trend, and is marketed; one critically undercapitalized always is. */
    liquidityFrom: z.enum(PCA_CATEGORIES),
    /** A bank that fails before the FDIC could market it draws no more than so many bidders, each asking this much more of a discount on its loans. */
    unmarketed: z.strictObject({ bidders: z.number().int().min(0).max(10), extraMargin: share }),
  }),
  bidders: z.strictObject({
    /** The bidders invited: those that fit the failing bank best. */
    most: z.number().int().min(0).max(20),
    /** The worst composite a bidder may have, and the worse one allowed where the failing bank is under `smallDeal.assets`. */
    mostComposite: z.number().int().min(1).max(5),
    smallDeal: z.strictObject({ assets: z.number().min(0), mostComposite: z.number().int().min(1).max(5) }),
    /** The most a bidder may stand under; its rating under the Community Reinvestment Act at least this. */
    mostAction: z.enum(ENFORCEMENT_ACTIONS),
    leastCra: z.enum(CRA_RATINGS),
    /** A bidder's assets at least this many times the failing bank's, and its leverage once it has taken them at least this. */
    sizeMultiple: z.number().min(0).max(100),
    proFormaLeverage: share,
    /** A county beside one of the failing bank's counts at this share of one the bidder has offices in. */
    adjacentWeight: share,
  }),
  bids: z.strictObject({
    /** The premium a bid pays on the core deposits it takes: in calm and in crisis, half again `fitAdd` where every deposit is in the bidder's counties, give or take `spread` (the standard deviation of a draw), and no less than `least`. */
    premium: z.strictObject({ calm: z.number().min(-0.05).max(0.1), crisis: z.number().min(-0.05).max(0.1), fitAdd: z.number().min(0).max(5), spread: z.number().min(0).max(0.05), least: z.number().min(-0.1).max(0) }),
    /** The discount a bid asks on loans beyond what they are expected to lose: in calm and in crisis, give or take `spread`. */
    margin: z.strictObject({ calm: share, crisis: share, spread: z.number().min(0).max(0.2) }),
    /** A year of the banks' charge-offs at this many times what their loans lose through the cycle is a crisis: stress 1. */
    crisisLosses: z.number().min(1).max(20),
  }),
  losses: z.strictObject({
    /** Years of a paying loan's charge-offs through the cycle a buyer prices in. */
    lifeYears: z.number().min(0).max(30),
    /** The share of loans 30 to 89 days late that are taken to default. */
    earlyLateShare: share,
  }),
  values: z.strictObject({
    /** What a receiver gets: loans at what they are expected to be worth less this discount, securities at market less this, the rest at these shares of their book. */
    receiver: z.strictObject({ loanDiscount: share, securitiesDiscount: share, recovery }),
    /** What a buyer of the whole bank values the rest of its assets at, as shares of their book. */
    buyer: z.strictObject({ recovery }),
    /** The receiver's costs, as a share of the book of the assets it keeps; and a payoff's, of the insured deposits it pays out. */
    receivershipCosts: share,
    payoutCosts: share,
  }),
  /** Loss share is offered at this stress or more: the FDIC takes `coverage` of the losses on the loans a buyer of the whole bank takes. */
  lossShare: z.strictObject({ fromStress: share, coverage: share }),
  /** The systemic risk exception: a bank of `assetsAtLeast` failing while the alarm is at `alarmAtLeast` or more brings it with chance `chance`, for `months`. */
  systemic: z.strictObject({ assetsAtLeast: z.number().min(0), alarmAtLeast: share, chance: share, months: z.number().int().min(1).max(60) }),
  /** The special assessment that recovers what the exception cost: over `quarters`, on each bank's uninsured deposits beyond `exemptUninsured` dollars. */
  special: z.strictObject({ quarters: z.number().int().min(1).max(40), exemptUninsured: z.number().min(0) }),
  /** A bank below well capitalized renews no brokered deposits: they come due over this many months. */
  brokered: z.strictObject({ monthsToRunOff: z.number().int().min(1).max(120) }),
  /** Failures kept for the record. */
  historyKept: z.number().int().min(1).max(100_000),
  /**
   * The failure check (`pnpm sim:calibrate --layer failures`, 6.P7): seeds and years of the game's
   * economy; years without a recession, nor one in the two years before (a recession's window),
   * average no more than `quietYearAverage` failures; a recession that is not severe closes so many
   * in its worst year (from the year it began to two years after it ended); and the severe recession of the
   * stress layer this share of the banks.
   */
  checks: z.strictObject({
    seeds: z.number().int().min(1).max(100),
    years: z.number().int().min(1).max(50),
    quietYearAverage: z.number().min(0),
    recessionWorstYear: z.tuple([z.number().int().min(0), z.number().int().min(0)]).refine(([low, high]) => low <= high, 'the first is no more than the second'),
    severeWorstYearShare: z.tuple([share, share]).refine(([low, high]) => low <= high, 'the first is no more than the second'),
    /**
     * 22 §4's ranges for the industry over a long game, shown beside each year and never held: every
     * bank's margin over the year, and its return on assets (the low end a crisis's).
     */
    ranges: z.strictObject({
      netInterestMargin: z.tuple([z.number(), z.number()]).refine(([low, high]) => low <= high, 'the first is no more than the second'),
      returnOnAssets: z.tuple([z.number(), z.number()]).refine(([low, high]) => low <= high, 'the first is no more than the second'),
    }),
    /** Which of the three the chain holds: a check not held is shown and does not fail it. */
    held: z.strictObject({ quietYears: z.boolean(), recessions: z.boolean(), severe: z.boolean() }),
  }),
})
  .refine((c) => c.bids.premium.least <= Math.min(c.bids.premium.calm, c.bids.premium.crisis), { path: ['bids', 'premium', 'least'], message: 'the least premium is no more than the premium' })
  .refine((c) => c.bidders.smallDeal.mostComposite >= c.bidders.mostComposite, { path: ['bidders', 'smallDeal'], message: 'a small deal allows no better composite than any deal' })
  .refine((c) => PCA_CATEGORIES.indexOf(c.marketing.liquidityFrom) > 0, { path: ['marketing', 'liquidityFrom'], message: 'a well capitalized bank is not marketed for its liquidity' });
export type ResolutionConfig = z.infer<typeof resolutionConfigSchema>;
export const resolutionConfig: ResolutionConfig = parseConfig('regulation/resolution.json', resolutionConfigSchema, resolutionRaw);
