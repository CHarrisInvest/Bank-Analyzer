/**
 * The policies of loan pricing and standards beyond the funding rule
 * (26_automation_and_delegation.md §2): credit standards that tighten when lenders everywhere
 * tighten and when the bank's own loans fall behind, by its risk appetite; a floor on what a
 * new loan must return; and the most taken of each credit tier, the weakest given up first
 * when a department head has more approved loans than its offices can close.
 *
 * Standards follow the rule the other banks follow (14_ai_banks_and_competition.md §4.1;
 * `industry/credit.ts`): so many levels for lenders' tightening and so many for the bank's own
 * record, up to a limit, part of the way each month. Where the other banks measure their
 * charge-offs against where they started, the player's bank measures its late loans against
 * the usual share for the kind of loan.
 */
import type { PoliciesConfig } from '@denovo/config';
import { moveToward } from './funding-rule';

type Appetite = PoliciesConfig['lending']['appetites'][number];

/** What moves a bank's standards for one kind of loan: lenders' net tightening, and how far its late loans stand over their usual share. */
export interface StandardsSignal {
  readonly tightening: number;
  readonly delinquency: number;
  readonly reference: number;
}

const POINT = 0.01;

/** Levels the lenders' tightening calls for, and levels the bank's own late loans call for. */
export function standardsCalls(appetite: Appetite, signal: StandardsSignal): { readonly lenders: number; readonly own: number } {
  return { lenders: appetite.perTightening * signal.tightening, own: (appetite.perDelinquencyPoint * (signal.delinquency - signal.reference)) / POINT };
}

/** How many levels tighter than where they were set a bank of this appetite means its standards to be: never easier, and no more than the appetite's most. */
export function standardsWanted(appetite: Appetite, signal: StandardsSignal): number {
  const { lenders, own } = standardsCalls(appetite, signal);
  return Math.min(appetite.mostTighter, Math.max(0, lenders + own));
}

/** A month's move of the levels standards are tightened by. */
export function stepStandards(appetite: Appetite, at: number, signal: StandardsSignal, adjustmentPerMonth: number): number {
  return moveToward(at, standardsWanted(appetite, signal), adjustmentPerMonth);
}

/**
 * The whole levels standards are tightened by, given the levels held last month and what is now
 * carried: a level is added once the carried figure passes its halfway point by `hysteresis`,
 * and taken back once it falls short of it by as much. With no hysteresis this is rounding.
 */
export function stepHeld(held: number, carried: number, hysteresis: number): number {
  const up = Math.floor(carried + 0.5 - hysteresis);
  // Adding zero keeps a negative zero out of the game's state.
  const down = Math.ceil(carried - 0.5 + hysteresis) + 0;
  return held < up ? up : held > down ? down : held;
}

/** The standards level in force: where it was set, tightened by the whole levels held, within the levels there are. */
export function standardsLevel(base: number, held: number, levels: number): number {
  return Math.min(levels, Math.max(1, base + held));
}

/**
 * A month's move of how far a department head has given up the weaker credit tiers (0: none;
 * 1: all it may): toward all of it while approved loans wait longer than `waitingMonths` of
 * what the offices close, and back while they do not.
 */
export function stepSqueeze(capacity: PoliciesConfig['lending']['capacity'], at: number, waitingMonths: number): number {
  return moveToward(at, waitingMonths > capacity.waitingMonths ? 1 : 0, capacity.adjustmentPerMonth);
}

/**
 * The most of a credit tier's approvable applications a department head books at a given
 * squeeze: the weakest tier is given up first, then the next, and never the strongest
 * `tiersKept`. In steps of `step`.
 */
export function squeezedLimit(capacity: PoliciesConfig['lending']['capacity'], squeeze: number, tier: number, tiers: number): number {
  const closable = Math.max(0, tiers - capacity.tiersKept);
  const fromWeakest = tiers - 1 - tier;
  const open = Math.min(1, Math.max(0, 1 - (squeeze * closable - fromWeakest)));
  return Math.round(open / capacity.step) * capacity.step;
}

/**
 * A month's move of how many pricing levels dearer a product is priced to meet the floor on
 * its return: one more while a loan made at the level in force returns less than the floor,
 * one fewer once a loan made a level cheaper would still meet it. `returns` is null where no
 * return is reckoned (a product not offered); nothing is asked of it.
 */
export function stepFloorMoves(at: number, floor: number, returns: number | null, oneCheaper: number | null, most: number): number {
  if (!(floor > 0) || returns === null) return 0;
  if (returns < floor) return Math.min(most, at + 1);
  if (at > 0 && oneCheaper !== null && oneCheaper >= floor) return at - 1;
  return Math.min(most, at);
}
