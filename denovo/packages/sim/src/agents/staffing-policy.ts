/**
 * The rule the bank's people are run by in Policy and Delegated modes (26_automation_and_delegation.md
 * §2; 13_costs_staffing_operations.md §2.2). Each function moves toward what its work calls for at its
 * posture, with the usual lags (`game/staffing.ts`): in Policy at the player's postures and freeze, under
 * a department head every function at standard and no freeze. Lenders follow what borrowers ask: holding
 * a number of them is a control by hand. Past the de novo period of the business plan, while the bank has
 * lost money over the last twelve months, the rule runs every function but lending lean, so that the
 * people it does not need leave and are not replaced; lenders, who bring the revenue, are kept.
 */
import { STAFF_FUNCTIONS, STAFF_POSTURES, type PoliciesConfig } from '@denovo/config';

export type StaffingRule = PoliciesConfig['staffing']['house'];

/** What the rule reads of the bank as the last month left it. */
export interface StaffingSignals {
  /** Net income over the last twelve months, cents; null before the bank has had twelve. */
  readonly yearIncome: number | null;
  /** True once the months of the bank's business plan (the de novo period) are over. */
  readonly pastPlan: boolean;
}

const LEAN = STAFF_POSTURES.indexOf('lean');
const STANDARD = STAFF_POSTURES.indexOf('standard');
const LENDING = STAFF_FUNCTIONS.indexOf('lending');

/** True where the rule runs the bank lean: past the de novo period, the last twelve months lost money. */
export function losingMoney(rule: StaffingRule, signals: StaffingSignals | null): boolean {
  return rule.leanWhileLosing && signals !== null && signals.pastPlan && signals.yearIncome !== null && signals.yearIncome < 0;
}

/** By function (`STAFF_FUNCTIONS`): the postures in force, `base` with every function but lending lean while `lean`. */
export function staffingPostures(base: readonly number[], lean: boolean): number[] {
  return STAFF_FUNCTIONS.map((_, at) => (lean && at !== LENDING ? LEAN : (base[at] ?? STANDARD)));
}

/** A department head's postures: every function at standard. */
export const housePostures = (): number[] => STAFF_FUNCTIONS.map(() => STANDARD);
