import { z } from 'zod';
import raw from '../data/network/offices.json' with { type: 'json' };
import { PCA_CATEGORIES } from './finance';
import { parseConfig, versioned } from './parse';

/** The kinds of office a bank can open in Phase 3; building, buying, in-store branches and ATM sites come with facilities (13_costs_staffing_operations.md §7.1). */
export const OFFICE_KINDS = ['branch', 'lpo'] as const;
export type OfficeKind = (typeof OFFICE_KINDS)[number];

const dollars = z.number().nonnegative();
const kind = z.strictObject({
  name: z.string().min(1),
  /** Months from the decision to the day the office opens: finding and fitting out the space, and for a branch the regulator's application. */
  leadMonths: z.number().int().min(1).max(36),
  /** Fit-out and opening costs, dollars, spent when the lease is signed: for a branch, once the regulator has approved it. */
  oneTime: dollars,
  /** What the office costs to run in a year once open, dollars, by expense line of `costs/opex.json`. Grows with the same yearly rate as the other fixed costs. */
  annual: z.record(z.string().min(1), dollars),
});

/**
 * Opening offices (13_costs_staffing_operations.md §7.1, appendix B §9.2 and §9.5;
 * 10_capital_and_regulation.md §11). Figures are the middle of the appendix's ranges and are
 * not yet scaled by a county's costs.
 */
export const officesConfigSchema = versioned(1, {
  kinds: z.strictObject({ branch: kind, lpo: kind }),
  /** The expense line of `costs/opex.json` that takes an office's one-time cost. */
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
});
export type OfficesConfig = z.infer<typeof officesConfigSchema>;

export const officesConfig: OfficesConfig = parseConfig('network/offices.json', officesConfigSchema, raw);
