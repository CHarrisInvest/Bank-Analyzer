/**
 * The rule the compliance programs are run by in Policy and Delegated modes (26_automation_and_delegation.md
 * §2; 10_capital_and_regulation.md §12): each program starts from a level (the player's own in Policy,
 * the standard when Delegated) and the rule raises a program that needs it. A program standing under the
 * standard, which is what an examiner's finding on it turns on, is run at the restore level until it
 * stands there again; third-party risk is run at what a year's lending through partners calls for, and a
 * margin over it. Nothing the rule adds takes a program over the rule's most, nor over the most any
 * program may be run at. Answers to regulators (applications, the bank's capital targets, its elections)
 * are no part of it: they are the player's own in every mode (26 §4).
 */
import { COMPLIANCE_PROGRAMS, type ComplianceConfig, type ComplianceProgram, type PoliciesConfig } from '@denovo/config';

export type ComplianceRule = PoliciesConfig['compliance']['house'];

/** Why the rule raised a program: nothing, a program under the standard, or lending through partners outgrowing what third-party risk oversees. */
export const COMPLIANCE_CALLS = ['none', 'restore', 'partners'] as const;
export const COMPLIANCE_CALL = { none: 0, restore: 1, partners: 2 } as const;

/** What the rule reads of the bank as the last month left it. */
export interface ComplianceSignals {
  /** By program (`COMPLIANCE_PROGRAMS`): where it stands against what the bank's size and complexity call for; 1 is as they call for. */
  readonly strength: readonly number[];
  /** The level of third-party risk at which what it oversees covers a year's lending through partners; 0 where nothing was lent through them. */
  readonly partnerCover: number;
}

/** By program: the level each is run at, and why the rule raised it (`COMPLIANCE_CALL`). */
export function complianceCalls(rule: ComplianceRule, base: Readonly<Record<ComplianceProgram, number>>, signals: ComplianceSignals | null, policy: PoliciesConfig['compliance'], levels: ComplianceConfig['level']): { readonly levels: Record<ComplianceProgram, number>; readonly calls: number[] } {
  const out = {} as Record<ComplianceProgram, number>;
  const calls: number[] = [];
  COMPLIANCE_PROGRAMS.forEach((id, i) => {
    const own = base[id];
    let level = own;
    let call: number = COMPLIANCE_CALL.none;
    if (signals) {
      // The most the rule may take a program to: its own most, never under where the program was set.
      const most = Math.min(levels.highest, Math.max(own, rule.most));
      if (rule.restorePrograms && (signals.strength[i] as number) < levels.standard - 1e-9 && policy.restoreLevel > level) {
        level = Math.min(most, policy.restoreLevel);
        call = COMPLIANCE_CALL.restore;
      }
      const cover = id === 'thirdParty' && rule.coverPartners && signals.partnerCover > 0 ? signals.partnerCover * (1 + policy.partnerMargin) : 0;
      if (cover > level) {
        level = Math.min(most, cover);
        if (level > own) call = COMPLIANCE_CALL.partners;
      }
    }
    out[id] = level;
    calls.push(level > own ? call : COMPLIANCE_CALL.none);
  });
  return { levels: out, calls };
}
