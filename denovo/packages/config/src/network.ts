import { z } from 'zod';
import raw from '../data/network/offices.json' with { type: 'json' };
import { PCA_CATEGORIES } from './finance';
import { parseConfig, versioned } from './parse';

/**
 * The kinds of office a bank can have (05_markets_and_geography.md §9, 13_costs_staffing_operations.md
 * §7.1): a full-service branch; an in-store branch and a drive-through or limited-service office,
 * which take deposits with less room and fewer people; a loan production office, which takes none;
 * and an ATM site.
 */
export const OFFICE_KINDS = ['branch', 'lpo', 'inStore', 'limited', 'atm'] as const;
export type OfficeKind = (typeof OFFICE_KINDS)[number];
/** The kinds that take deposits at a counter and need the regulator's approval as branches do (10 §7). */
export const BRANCH_KINDS: readonly OfficeKind[] = ['branch', 'inStore', 'limited'];
/** How an office's space is had: leased and fitted out, an existing building bought and fitted out, or built on land bought. */
export const TENURES = ['lease', 'buy', 'build'] as const;
export type Tenure = (typeof TENURES)[number];
/** What may be done with an office open: give notice and close it, sell it with its deposits to another bank, move it to another site in its county, remodel it, or (a loan production office) convert it to a full-service branch. */
export const OFFICE_ACTIONS = ['close', 'sell', 'relocate', 'remodel', 'convert'] as const;
export type OfficeAction = (typeof OFFICE_ACTIONS)[number];

const dollars = z.number().nonnegative().max(100_000_000);
const share = z.number().min(0).max(1);
const months = z.number().int().min(1).max(600);

/**
 * One way of having an office: the months from the decision to its opening (finding and fitting out
 * the space, or building), and what is spent once at opening prices in a county at the nation's
 * costs: the fit-out, and for a building bought or built its price, of which `landShare` is land.
 */
const tenure = z.strictObject({
  leadMonths: z.number().int().min(1).max(36),
  fitOut: dollars,
  property: dollars.optional(),
  landShare: share.optional(),
});

const kind = z.strictObject({
  name: z.string().min(1),
  /** The ways it may be had, each with its months and costs. */
  tenures: z.strictObject({ lease: tenure, buy: tenure.optional(), build: tenure.optional() }),
  /** How many of a full-service branch's people it keeps, for the branches function's work (`costs/staffing.json`, `perBranch`). */
  staffShare: share,
});

/**
 * Opening, keeping and closing offices (13_costs_staffing_operations.md §7, appendix B §9.2 and
 * §9.5; 05_markets_and_geography.md §9; 10_capital_and_regulation.md §7 and §11). Dollar figures are
 * at opening prices and rise with the bank's other costs; a fit-out is scaled by the county's
 * cost of building, a property's price by its price of space (`costs/operations.json`, `space`).
 */
export const officesConfigSchema = versioned(2, {
  kinds: z.strictObject(Object.fromEntries(OFFICE_KINDS.map((id) => [id, kind])) as Record<OfficeKind, typeof kind>),
  /**
   * What a county's costs do to a fit-out: its price parity for housing to `exponent`, within the
   * bounds (building costs vary less from place to place than rents).
   */
  construction: z.strictObject({ exponent: z.number().min(0).max(1), lowest: z.number().positive(), highest: z.number().positive() }).refine((c) => c.lowest <= 1 && c.highest >= 1, 'the bounds hold 1'),
  /** Months each kind of fixed asset is depreciated over: a building, a fit-out the bank owns the space of (one in leased space over the lease, if shorter), and software (a conversion or an upgrade). Land is not depreciated. */
  lives: z.strictObject({ building: months, fitOut: months, software: months }),
  /** A lease's term, months: renewed at its end for as long again at the rent then. */
  leaseMonths: months,
  /** A building owned: its taxes, insurance and upkeep beyond an office's running costs, a share of its price a year. */
  ownedCarrying: z.number().min(0).max(0.1),
  /**
   * The first branch, built (21 §6): the bank opens in a modular building beside the site, leased
   * at `monthly` a month (opening prices, at the nation's price of space) until the branch is done.
   */
  modular: z.strictObject({ monthly: dollars }),
  /**
   * Closing an office (13 §7.3): the notice given, months; the rest of its lease bought out at
   * `leaseBuyout` of the rent still owed; a building owned sold at `saleValue` of its cost moved by
   * prices since it was bought; the people of a branch let go with severance; and of its deposits
   * `depositLoss` leave the bank, `nearby` of that where another of its offices that takes deposits
   * stands in the county, less by `digital` for each tier of digital banking above basic.
   */
  closing: z.strictObject({
    noticeMonths: z.number().int().min(0).max(12),
    leaseBuyout: share,
    saleValue: z.number().min(0).max(2),
    depositLoss: share,
    nearby: share,
    digital: share,
  }),
  /**
   * Selling a branch to another bank (13 §7.3): the buyer takes its deposits, its people and its
   * premises at their book value, and pays a premium on the deposits: on accounts without a term
   * `base` and `perPolicyRate` times the federal funds rate, within the bounds; on certificates
   * `certificateShare` of that.
   */
  sale: z.strictObject({ base: share, perPolicyRate: z.number().min(0).max(5), lowest: share, highest: share, certificateShare: share }),
  /** Moving an office to another site in its county: the share of its deposits that does not follow it. Its new space is had as a new office's is, its old as a closed one's. */
  relocation: z.strictObject({ depositLoss: share }),
  /** Remodelling an office: its months, and its cost as a share of its kind's fit-out at today's prices. */
  remodel: z.strictObject({ months: z.number().int().min(1).max(24), costShare: z.number().min(0).max(2) }),
  /** A loan production office converted to a full-service branch (05 §9): the months it takes beside the branch application, and the fit-out spent as a share of a leased branch's. */
  conversion: z.strictObject({ months: z.number().int().min(1).max(24), costShare: z.number().min(0).max(2) }),
  /**
   * An office ages: what it is worth to customers (convenience and satisfaction) holds until
   * `fromYears` after it opened or was last remodelled, then falls `perYear` to `lowest`.
   */
  condition: z.strictObject({ fromYears: z.number().min(0).max(50), perYear: share, lowest: share }),
  /** An ATM site counts toward convenience as this share of a full-service branch (satisfaction's office driver). */
  atmWeight: share,
  /**
   * The branch's economics (13 §7.2): its deposits credited at a transfer price, the Treasury
   * yield at a term for each kind of deposit (months; a certificate at its own term), less what
   * they are paid; its fees, by its share of the bank's accounts; its people, space and running
   * costs, and the platforms' and accounts' costs of its accounts. `midCycle` is the margin over
   * the transfer price each kind of deposit earns at the middle of a rate cycle, decimal, and
   * `referenceMix` a community bank's mix of deposits, for the break-even the planner quotes.
   * `horizonYears` and `discountRate` set the comparison of build, buy and lease.
   */
  transferPricing: z.strictObject({
    termMonths: z.record(z.string(), months),
    midCycle: z.record(z.string(), z.number().min(-0.05).max(0.1)),
    referenceMix: z.record(z.string(), share),
    feeYield: z.number().min(0).max(0.05),
  }),
  comparison: z.strictObject({ horizonYears: z.number().int().min(1).max(50), discountRate: z.number().min(0).max(0.3), priceGrowth: z.number().min(0).max(0.1) }),
  /** The expense line of `costs/opex.json` that takes an office's buyout and what is written off. */
  oneTimeLine: z.string().min(1),
  /**
   * A branch needs the regulator's approval (10_capital_and_regulation.md §7): the lowest capital
   * category, at the last month end, with which a bank may start one. Loan production offices
   * need none. Examination and community reinvestment ratings join this when they exist.
   */
  branchApplication: z.strictObject({ lowestCategory: z.enum(PCA_CATEGORIES) }),
  /** The first office in a state other than those the bank is already in. */
  newState: z.strictObject({
    oneTime: dollars,
    annual: dollars,
    /** A national bank's share of the yearly cost: federal law preempts part of what a state bank must do in each state. */
    nationalCharterShare: z.number().min(0).max(1),
    line: z.string().min(1),
  }),
  /** Most offices a bank may have under way at once. */
  maxUnderWay: z.number().int().min(1),
  source: z.string().min(1),
}).superRefine((config, ctx) => {
  for (const id of OFFICE_KINDS) {
    for (const way of TENURES) {
      const entry = config.kinds[id].tenures[way];
      if (entry && way !== 'lease' && (entry.property === undefined || entry.landShare === undefined)) ctx.addIssue({ code: 'custom', path: ['kinds', id, 'tenures', way], message: 'a building bought or built has a price and a share of it that is land' });
    }
  }
  const mix = Object.values(config.transferPricing.referenceMix).reduce((sum, value) => sum + value, 0);
  if (Math.abs(mix - 1) > 1e-9) ctx.addIssue({ code: 'custom', path: ['transferPricing', 'referenceMix'], message: 'the reference mix of deposits adds up to 1' });
});
export type OfficesConfig = z.infer<typeof officesConfigSchema>;

export const officesConfig: OfficesConfig = parseConfig('network/offices.json', officesConfigSchema, raw);
