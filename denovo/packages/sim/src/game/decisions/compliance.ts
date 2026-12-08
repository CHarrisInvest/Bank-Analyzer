/**
 * Compliance programs (10 §12): what the bank spends on each, as a share of what its size and
 * complexity call for (1 is what examiners expect). The player's own in every mode until the
 * programs become a decision area of their own (Phase 6 stage 9), as the board's limits are.
 */
import { COMPLIANCE_PROGRAMS, type ComplianceProgram } from '@denovo/config';
import type { ControlSet } from './types';

export type ComplianceLevels = Record<ComplianceProgram, number>;

export interface ComplianceSettings {
  compliancePrograms: ComplianceLevels;
}

export interface ComplianceDecisions {
  readonly compliancePrograms: Readonly<ComplianceLevels>;
}

export interface CompliancePatch {
  /** Only the programs named change. */
  readonly compliancePrograms?: Partial<Readonly<ComplianceLevels>>;
}

export const complianceControls: ControlSet<ComplianceSettings, ComplianceDecisions> = {
  defaults: (catalog) => ({ compliancePrograms: Object.fromEntries(COMPLIANCE_PROGRAMS.map((id) => [id, catalog.config.compliance.level.standard])) as ComplianceLevels }),
  patch({ catalog, patch, next, issues, inRange }) {
    const { lowest, highest } = catalog.config.compliance.level;
    for (const [id, value] of Object.entries(patch.compliancePrograms ?? {})) {
      const control = `compliancePrograms.${id}`;
      if (!(COMPLIANCE_PROGRAMS as readonly string[]).includes(id) || typeof value !== 'number') issues.push({ control, code: 'unknown' });
      else if (inRange(control, value, lowest, highest)) next.compliancePrograms[id as ComplianceProgram] = value;
    }
  },
  decide: ({ settings }) => ({ compliancePrograms: { ...settings.compliancePrograms } }),
  changes({ previous, next, setting }) {
    for (const id of COMPLIANCE_PROGRAMS) setting('corporate', `complianceProgram.${id}`, previous.compliancePrograms[id], next.compliancePrograms[id], 'share');
  },
};
