/**
 * Compliance programs (10 §12): what the bank spends on each, as a share of what its size and
 * complexity call for (1 is what examiners expect). And what it does under the Community
 * Reinvestment Act beyond lending where it is asked (10 §13): outreach to low- and
 * moderate-income neighborhoods and borrowers, and community development, each a level of what is
 * expected of a bank its size.
 *
 * Compliance is a decision area (26 §1-§2): by hand the programs run where the player sets them; in
 * Policy the player's levels are kept and the rule raises a program that needs it, to no more than the
 * policy's most; a department head keeps every program at the standard and raises it by the house
 * rule, and keeps outreach and community development at the standard (`agents/compliance-policy.ts`).
 */
import { COMPLIANCE_PROGRAMS, type ComplianceProgram } from '@denovo/config';
import { COMPLIANCE_CALL, complianceCalls, type ComplianceRule, type ComplianceSignals } from '../../agents/compliance-policy';
import type { Catalog } from '../../bank/catalog';
import type { ChangeReason } from '../state';
import type { ControlSet } from './types';

export type ComplianceLevels = Record<ComplianceProgram, number>;

/** Outreach and community development under the Community Reinvestment Act, each a level of what is expected of a bank its size. */
export interface ReinvestmentLevels {
  outreach: number;
  development: number;
}

const REINVESTMENT = ['outreach', 'development'] as const;

export interface ComplianceSettings {
  compliancePrograms: ComplianceLevels;
  communityReinvestment: ReinvestmentLevels;
  /** Policy mode (26 §2): whether a program under the standard is raised back to it, whether third-party risk is run at what partners call for, and the most the rule takes a program to. */
  compliancePolicy: ComplianceRule;
}

export interface ComplianceDecisions {
  readonly compliancePrograms: Readonly<ComplianceLevels>;
  readonly communityReinvestment: Readonly<ReinvestmentLevels>;
  /** By program (`COMPLIANCE_PROGRAMS`): why the rule raised it this month (`COMPLIANCE_CALL`); all 0 by hand. */
  readonly complianceCalls: readonly number[];
}

export interface CompliancePatch {
  /** Only the programs named change. */
  readonly compliancePrograms?: Partial<Readonly<ComplianceLevels>>;
  /** Only the levels named change. */
  readonly communityReinvestment?: Partial<Readonly<ReinvestmentLevels>>;
  /** The policy for the compliance programs: only what is named changes. */
  readonly compliancePolicy?: Partial<Readonly<ComplianceRule>>;
}

/**
 * The programs' levels for a month, and why the rule raised each (`COMPLIANCE_CALL`): the player's own by hand; in Policy the
 * player's levels raised by the player's rule; when Delegated the standard raised by the house's. `signals` is where the programs
 * stand; without them the rule raises nothing.
 */
export function decideCompliancePrograms(catalog: Catalog, settings: Pick<ComplianceSettings, 'compliancePrograms' | 'compliancePolicy'> & { readonly modes: { readonly compliance: string } }, signals: ComplianceSignals | null): { readonly levels: ComplianceLevels; readonly calls: number[] } {
  const mode = settings.modes.compliance;
  const { level } = catalog.config.compliance;
  if (mode === 'manual') return { levels: { ...settings.compliancePrograms }, calls: COMPLIANCE_PROGRAMS.map(() => COMPLIANCE_CALL.none) };
  const policy = catalog.config.policies.compliance;
  // A department head starts every program from the standard; a policy from the player's own levels.
  const base = mode === 'policy' ? settings.compliancePrograms : (Object.fromEntries(COMPLIANCE_PROGRAMS.map((id) => [id, level.standard])) as ComplianceLevels);
  return complianceCalls(mode === 'policy' ? settings.compliancePolicy : policy.house, base, signals, policy, level);
}

export const complianceControls: ControlSet<ComplianceSettings, ComplianceDecisions> = {
  defaults: (catalog) => {
    const standard = catalog.config.cra.programs.level.standard;
    return {
      compliancePrograms: Object.fromEntries(COMPLIANCE_PROGRAMS.map((id) => [id, catalog.config.compliance.level.standard])) as ComplianceLevels,
      communityReinvestment: { outreach: standard, development: standard },
      // The policy starts from what a department head would do.
      compliancePolicy: { ...catalog.config.policies.compliance.house },
    };
  },
  patch({ catalog, patch, next, issues, inRange }) {
    const { lowest, highest, standard } = catalog.config.compliance.level;
    for (const [id, value] of Object.entries(patch.compliancePrograms ?? {})) {
      const control = `compliancePrograms.${id}`;
      if (!(COMPLIANCE_PROGRAMS as readonly string[]).includes(id) || typeof value !== 'number') issues.push({ control, code: 'unknown' });
      else if (inRange(control, value, lowest, highest)) next.compliancePrograms[id as ComplianceProgram] = value;
    }
    const levels = catalog.config.cra.programs.level;
    for (const [id, value] of Object.entries(patch.communityReinvestment ?? {})) {
      const control = `communityReinvestment.${id}`;
      if (!(REINVESTMENT as readonly string[]).includes(id) || typeof value !== 'number') issues.push({ control, code: 'unknown' });
      else if (inRange(control, value, levels.lowest, levels.highest)) next.communityReinvestment[id as keyof ReinvestmentLevels] = value;
    }
    const policy = patch.compliancePolicy;
    if (policy) {
      for (const key of ['restorePrograms', 'coverPartners'] as const) {
        const value = policy[key];
        if (value === undefined) continue;
        if (typeof value !== 'boolean') issues.push({ control: `compliancePolicy.${key}`, code: 'unknown' });
        else next.compliancePolicy[key] = value;
      }
      // The rule raises programs: its most is no lower than the standard.
      if (policy.most !== undefined && inRange('compliancePolicy.most', policy.most, standard, highest)) next.compliancePolicy.most = policy.most;
    }
  },
  decide: ({ catalog, settings, compliance }) => {
    const mode = settings.modes.compliance;
    const ruled = decideCompliancePrograms(catalog, settings, compliance);
    // Outreach and community development: the player's own by hand and in Policy, the standard when Delegated.
    const standard = catalog.config.cra.programs.level.standard;
    return {
      compliancePrograms: ruled.levels,
      communityReinvestment: mode === 'delegated' ? { outreach: standard, development: standard } : { ...settings.communityReinvestment },
      complianceCalls: ruled.calls,
    };
  },
  // A level the rule raised, or let go, is the policy's or the department head's doing, with what it turned on; any other change is the player's own, or the rule's in the month it took charge.
  changes({ catalog, previous, next, digest, changes, handed }) {
    const { month, modes } = next;
    const mode = modes.compliance;
    const signals = digest?.signals?.compliance ?? null;
    const standard = catalog.config.compliance.level.standard;
    COMPLIANCE_PROGRAMS.forEach((id, i) => {
      const from = previous.compliancePrograms[id];
      const to = next.compliancePrograms[id];
      const control = `complianceProgram.${id}`;
      const call = next.complianceCalls[i] ?? COMPLIANCE_CALL.none;
      const was = previous.complianceCalls[i] ?? COMPLIANCE_CALL.none;
      if (from !== to && mode !== 'manual' && digest && (call !== COMPLIANCE_CALL.none || was !== COMPLIANCE_CALL.none) && previous.modes.compliance === mode) {
        const strength = signals?.strength[i] ?? standard;
        const reason: ChangeReason =
          call === COMPLIANCE_CALL.partners ? { code: 'partnersOutgrowOversight', value: signals?.partnerCover ?? 0, limit: strength } : call === COMPLIANCE_CALL.restore ? { code: 'programWeak', value: strength, limit: standard } : { code: 'programRestored', value: strength, limit: standard };
        changes.push({ month, area: 'compliance', mode, kind: 'setting', control, from, to, unit: 'share', reason });
      } else handed('compliance', control, from, to, 'share');
    });
    for (const id of REINVESTMENT) handed('compliance', `communityReinvestment.${id}`, previous.communityReinvestment[id], next.communityReinvestment[id], 'share');
  },
  // Taking compliance back by hand starts from the levels last decided, where the patch does not say otherwise (26 §1: no reset).
  takeBack({ patch, settings, last, taken }) {
    if (!taken('compliance')) return;
    for (const id of COMPLIANCE_PROGRAMS) if (patch.compliancePrograms?.[id] === undefined) settings.compliancePrograms[id] = last.compliancePrograms[id];
    for (const id of REINVESTMENT) if (patch.communityReinvestment?.[id] === undefined) settings.communityReinvestment[id] = last.communityReinvestment[id];
  },
};
