/**
 * Compliance programs (10 §12): what the bank spends on each, as a share of what its size and
 * complexity call for (1 is what examiners expect). And what it does under the Community
 * Reinvestment Act beyond lending where it is asked (10 §13): outreach to low- and
 * moderate-income neighborhoods and borrowers, and community development, each a level of what is
 * expected of a bank its size. The player's own in every mode until compliance becomes a decision
 * area of its own (Phase 6 stage 9), as the board's limits are.
 */
import { COMPLIANCE_PROGRAMS, type ComplianceProgram } from '@denovo/config';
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
}

export interface ComplianceDecisions {
  readonly compliancePrograms: Readonly<ComplianceLevels>;
  readonly communityReinvestment: Readonly<ReinvestmentLevels>;
}

export interface CompliancePatch {
  /** Only the programs named change. */
  readonly compliancePrograms?: Partial<Readonly<ComplianceLevels>>;
  /** Only the levels named change. */
  readonly communityReinvestment?: Partial<Readonly<ReinvestmentLevels>>;
}

export const complianceControls: ControlSet<ComplianceSettings, ComplianceDecisions> = {
  defaults: (catalog) => {
    const standard = catalog.config.cra.programs.level.standard;
    return { compliancePrograms: Object.fromEntries(COMPLIANCE_PROGRAMS.map((id) => [id, catalog.config.compliance.level.standard])) as ComplianceLevels, communityReinvestment: { outreach: standard, development: standard } };
  },
  patch({ catalog, patch, next, issues, inRange }) {
    const { lowest, highest } = catalog.config.compliance.level;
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
  },
  decide: ({ settings }) => ({ compliancePrograms: { ...settings.compliancePrograms }, communityReinvestment: { ...settings.communityReinvestment } }),
  changes({ previous, next, setting }) {
    for (const id of COMPLIANCE_PROGRAMS) setting('corporate', `complianceProgram.${id}`, previous.compliancePrograms[id], next.compliancePrograms[id], 'share');
    for (const id of REINVESTMENT) setting('corporate', `communityReinvestment.${id}`, previous.communityReinvestment[id], next.communityReinvestment[id], 'share');
  },
};
