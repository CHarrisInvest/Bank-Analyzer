/**
 * What a bank does about loans in trouble beyond collecting them, as the month's delinquency
 * pass reads it (07_lending_and_credit.md §8.3, §8.4): which products' collateral is real
 * property it forecloses on, how fast its foreclosures run, and the modification program each
 * product is on. The pass writes what it did into `done`.
 */
import type { Rng } from '../core/rng';
import type { LoanGrid } from '../kernels/loan-grid';

/** By product, in the grid's units: what the month's foreclosures and modifications came to. */
export interface WorkoutFlows {
  /** What was left of loans written down this month and now waits for a foreclosure. */
  readonly entered: Float64Array;
  /** Loans whose foreclosure was completed, as they were carried; and what the property taken was booked at, the rest having been charged off. */
  readonly completed: Float64Array;
  readonly taken: Float64Array;
  /** Loans put on modified terms (after anything forgiven), what was forgiven of them, and modified loans that failed again. */
  readonly modified: Float64Array;
  readonly forgiven: Float64Array;
  readonly failedAgain: Float64Array;
}

export function createWorkoutFlows(products: number): WorkoutFlows {
  const each = () => new Float64Array(products);
  return { entered: each(), completed: each(), taken: each(), modified: each(), forgiven: each(), failedAgain: each() };
}

/** A modification program's terms, by product. */
export interface ModificationTerms {
  /** The share of loans 60 days late that are modified this month. */
  readonly takeUp: Float64Array;
  /** Of a modified loan: the share written off, and the share of that expected back. */
  readonly forgiven: Float64Array;
  readonly recovered: Float64Array;
  /** Taken off the rate, and months added to the term. */
  readonly rateCut: Float64Array;
  readonly extendMonths: Float64Array;
  /** The share of loans a payment behind that stay behind this month to be offered the program, where they would have caught up without it. */
  readonly induced: Float64Array;
}

export function createModificationTerms(products: number): ModificationTerms {
  const each = () => new Float64Array(products);
  return { takeUp: each(), forgiven: each(), recovered: each(), rateCut: each(), extendMonths: each(), induced: each() };
}

/** What a storm does to one bank's loans in the month's pass (`shocks/damage.ts`). */
export interface StruckBook {
  /** Per product: the share of its cohorts' paying loans that miss a payment, beside the month's others. */
  readonly late: Float64Array;
  /** Of those, the share in real trouble; the rest catch up. */
  readonly troubled: number;
  /** The same share for a loan kept one by one, by its own county; and how its own loss on a default now stands to its cohort's. */
  single(loan: { readonly id: number; readonly county: number; readonly product: number }): number;
  cover(loan: { readonly id: number }): number;
  /** Draws which of the loans kept one by one fall behind. */
  readonly draws: Rng | null;
}

export interface Workout {
  /** Per product: 1 where what is left of a written-down loan waits for a foreclosure, and its collateral is then taken. */
  readonly forecloses: Uint8Array;
  /** Per product: the share of loans in foreclosure whose foreclosure is completed this month. */
  readonly completes: Float64Array;
  /** Per product: what the collateral behind the loans in foreclosure will bring, as a share of what they are carried at; no more than 1. */
  readonly worth: Float64Array;
  readonly terms: ModificationTerms;
  /** Per product: the share of modified loans that fail again this month, and the share that have paid long enough to be loans like any other. */
  readonly failAgain: Float64Array;
  readonly seasoned: number;
  readonly done: WorkoutFlows;
  /** The month's storms, where any struck the bank's loans. */
  readonly struck?: StruckBook;
}

/**
 * The monthly shares at which modified loans fail again and are seasoned, such that `lifetime`
 * of them fail before they are seasoned, over about `months` months.
 */
export function failAgainRate(lifetime: number, months: number): number {
  const share = Math.min(0.95, Math.max(0, lifetime));
  return share / (months * (1 - share));
}

/**
 * A cohort takes the easier terms of the `share` of it that was modified: its rate, and the
 * spread a rate that floats or resets is set at, come down, and its term runs longer.
 */
export function easeTerms(grid: LoanGrid, cell: number, share: number, rateCut: number, extendMonths: number): void {
  if (!(share > 0)) return;
  const part = Math.min(1, share);
  if (rateCut > 0) {
    grid.coupon[cell] = Math.max(0, (grid.coupon[cell] as number) - rateCut * part);
    grid.spread[cell] = (grid.spread[cell] as number) - rateCut * part;
  }
  if (extendMonths > 0) grid.remTerm[cell] = (grid.remTerm[cell] as number) + extendMonths * part;
}
