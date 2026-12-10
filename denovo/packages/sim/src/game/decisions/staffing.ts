/**
 * Staffing (13 §2.2): each function's posture (lean, standard or generous), a hiring freeze, and
 * the lenders the player holds for a kind of loan whatever the rule calls for. The player's own in
 * every mode until staffing becomes a decision area of its own (Phase 7 stage 9; 7.P9).
 */
import { LOAN_FAMILIES, STAFF_FUNCTIONS, STAFF_POSTURES, type LoanFamily, type StaffFunction, type StaffPosture } from '@denovo/config';
import type { ControlSet } from './types';

export interface StaffingControl {
  /** By function, in the order of `STAFF_FUNCTIONS`: its posture's position in `STAFF_POSTURES`. */
  postures: number[];
  hiringFreeze: boolean;
  /** By kind of loan, in the order of `catalog.families`: the lenders to hold, whole; -1 to follow what the work calls for. */
  lenders: number[];
}

export interface StaffingSettings {
  staffing: StaffingControl;
}

export interface StaffingDecisions {
  readonly staffing: Readonly<StaffingControl>;
}

export interface StaffingPatch {
  /** Only what is named changes: postures by function id, lenders by kind of loan (null to follow the rule again). */
  readonly staffing?: {
    readonly postures?: Partial<Readonly<Record<StaffFunction, StaffPosture>>>;
    readonly hiringFreeze?: boolean;
    readonly lenders?: Partial<Readonly<Record<LoanFamily, number | null>>>;
  };
}

/** The most lenders of one kind the player may hold. */
const MOST_LENDERS = 500;
const STANDARD = STAFF_POSTURES.indexOf('standard');

export const staffingControls: ControlSet<StaffingSettings, StaffingDecisions> = {
  defaults: (catalog) => ({ staffing: { postures: STAFF_FUNCTIONS.map(() => STANDARD), hiringFreeze: false, lenders: catalog.families.map(() => -1) } }),
  patch({ catalog, patch, next, issues, whole }) {
    const change = patch.staffing;
    if (!change) return;
    for (const [id, posture] of Object.entries(change.postures ?? {})) {
      const at = (STAFF_FUNCTIONS as readonly string[]).indexOf(id);
      const level = (STAFF_POSTURES as readonly string[]).indexOf(posture as string);
      if (at < 0 || level < 0) issues.push({ control: `staffing.postures.${id}`, code: 'unknown' });
      else next.staffing.postures[at] = level;
    }
    if (change.hiringFreeze !== undefined) next.staffing.hiringFreeze = change.hiringFreeze === true;
    for (const [family, count] of Object.entries(change.lenders ?? {})) {
      const at = catalog.families.indexOf(family as LoanFamily);
      const control = `staffing.lenders.${family}`;
      if (at < 0 || !(LOAN_FAMILIES as readonly string[]).includes(family)) issues.push({ control, code: 'unknown' });
      else if (count === null) next.staffing.lenders[at] = -1;
      else if (typeof count !== 'number') issues.push({ control, code: 'unknown' });
      else if (whole(control, count, 0, MOST_LENDERS)) next.staffing.lenders[at] = count;
    }
  },
  decide: ({ settings }) => ({ staffing: { postures: [...settings.staffing.postures], hiringFreeze: settings.staffing.hiringFreeze, lenders: [...settings.staffing.lenders] } }),
  changes({ catalog, previous, next, setting }) {
    STAFF_FUNCTIONS.forEach((id, at) => setting('corporate', `staffing.posture.${id}`, STAFF_POSTURES[previous.staffing.postures[at] ?? STANDARD] ?? 'standard', STAFF_POSTURES[next.staffing.postures[at] ?? STANDARD] ?? 'standard', 'text'));
    setting('corporate', 'staffing.hiringFreeze', previous.staffing.hiringFreeze, next.staffing.hiringFreeze, 'flag');
    const held = (count: number | undefined) => ((count ?? -1) >= 0 ? String(count) : 'rule');
    catalog.families.forEach((family, f) => setting('corporate', `staffing.lenders.${family}`, held(previous.staffing.lenders[f]), held(next.staffing.lenders[f]), 'text'));
  },
};
