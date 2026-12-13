/**
 * The rule the branch network is run by in Policy and Delegated modes (26_automation_and_delegation.md
 * §2; 13_costs_staffing_operations.md §7). Opening, closing, selling and moving an office, converting a
 * loan production office and buying or building premises always ask (26 §4; OWNER_DECISIONS.md 7.P8):
 * the rule does none of them. It remodels an office whose appeal to customers has fallen under its level
 * as it ages, and flags to the player each quarter a branch open a year whose contribution after transfer
 * pricing falls short of the least it should make. A lease renews itself as it ends.
 */
import type { OfficeKind, PoliciesConfig } from '@denovo/config';

export type NetworkRule = Omit<PoliciesConfig['branchNetwork']['house'], 'headOffice'>;

/** What the rule reads of the bank's offices as the last month left them. */
export interface NetworkSignals {
  readonly offices: readonly {
    readonly id: number;
    readonly kind: OfficeKind;
    /** True where something is under way at it: a notice, a remodel, a move or a conversion. */
    readonly busy: boolean;
    /** What it is worth to customers against new, as it ages (`premises.ts`, `conditionOf`). */
    readonly condition: number;
  }[];
}

/** The offices the rule remodels this month, by id: worn under the rule's level, nothing under way at them; an ATM site is never remodelled. `ordered` are those the player has named this month. */
export function officesToRemodel(rule: NetworkRule, signals: NetworkSignals | null, ordered: readonly number[]): number[] {
  if (!signals || !(rule.remodelAt > 0)) return [];
  return signals.offices.filter((office) => office.kind !== 'atm' && !office.busy && office.condition < rule.remodelAt - 1e-9 && !ordered.includes(office.id)).map((office) => office.id);
}
