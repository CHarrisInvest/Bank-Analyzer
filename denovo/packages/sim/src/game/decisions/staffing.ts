/**
 * Staffing (13 §2.2): each function's posture (lean, standard or generous), a hiring freeze, and
 * the lenders the player holds for a kind of loan whatever the rule calls for.
 *
 * Staffing is a decision area (26 §1-§2; OWNER_DECISIONS.md 7.P9): by hand every control is the
 * player's; in Policy the player's postures and freeze are kept and lenders follow what borrowers ask;
 * a department head runs every function at standard with no freeze. Under either, past the de novo
 * period, every function but lending runs lean while the bank loses money, as each quarter's review finds
 * it (`agents/staffing-policy.ts`).
 */
import { LOAN_FAMILIES, STAFF_FUNCTIONS, STAFF_POSTURES, type LoanFamily, type StaffFunction, type StaffPosture } from '@denovo/config';
import { housePostures, staffingPostures, type StaffingRule } from '../../agents/staffing-policy';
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
  /** Policy mode (26 §2): whether every function but lending runs lean while the bank loses money past its de novo period. */
  staffingPolicy: StaffingRule;
}

export interface StaffingDecisions {
  readonly staffing: Readonly<StaffingControl>;
  /** True where the rule ran every function but lending lean this month, the bank having lost money over the last year. */
  readonly staffingLean: boolean;
}

export interface StaffingPatch {
  /** Only what is named changes: postures by function id, lenders by kind of loan (null to follow the rule again). */
  readonly staffing?: {
    readonly postures?: Partial<Readonly<Record<StaffFunction, StaffPosture>>>;
    readonly hiringFreeze?: boolean;
    readonly lenders?: Partial<Readonly<Record<LoanFamily, number | null>>>;
  };
  /** The staffing policy: only what is named changes. */
  readonly staffingPolicy?: Partial<Readonly<StaffingRule>>;
}

/** The most lenders of one kind the player may hold. */
const MOST_LENDERS = 500;
const STANDARD = STAFF_POSTURES.indexOf('standard');
const LENDING = STAFF_FUNCTIONS.indexOf('lending');
const posture = (at: number | undefined) => STAFF_POSTURES[at ?? STANDARD] ?? 'standard';

export const staffingControls: ControlSet<StaffingSettings, StaffingDecisions> = {
  defaults: (catalog) => ({ staffing: { postures: STAFF_FUNCTIONS.map(() => STANDARD), hiringFreeze: false, lenders: catalog.families.map(() => -1) }, staffingPolicy: { ...catalog.config.policies.staffing.house } }),
  patch({ catalog, patch, next, issues, whole }) {
    const rule = patch.staffingPolicy;
    if (rule?.leanWhileLosing !== undefined) {
      if (typeof rule.leanWhileLosing !== 'boolean') issues.push({ control: 'staffingPolicy.leanWhileLosing', code: 'unknown' });
      else next.staffingPolicy.leanWhileLosing = rule.leanWhileLosing;
    }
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
  // By hand the player's own; in Policy the player's postures and freeze, lenders following the work; a department head at standard; either running lean while the bank loses money.
  decide: ({ catalog, settings, automation }) => {
    const mode = settings.modes.staffing;
    if (mode === 'manual') return { staffing: { postures: [...settings.staffing.postures], hiringFreeze: settings.staffing.hiringFreeze, lenders: [...settings.staffing.lenders] }, staffingLean: false };
    // What the last quarterly review found (`agents/assemble.ts`, `stepAutomation`).
    const lean = automation.staffingLean === 1;
    return {
      staffing: { postures: staffingPostures(mode === 'policy' ? settings.staffing.postures : housePostures(), lean), hiringFreeze: mode === 'policy' && settings.staffing.hiringFreeze, lenders: catalog.families.map(() => -1) },
      staffingLean: lean,
    };
  },
  // A posture the rule took lean, or gave back, is the policy's or the department head's, with the year's income; any other change is the player's own, or the rule's in the month it took charge.
  changes({ catalog, previous, next, digest, changes, handed }) {
    const mode = next.modes.staffing;
    const ruled = mode !== 'manual' && previous.modes.staffing === mode && previous.staffingLean !== next.staffingLean;
    const income = digest?.signals?.staffing?.yearIncome ?? null;
    STAFF_FUNCTIONS.forEach((id, at) => {
      const control = `staffing.posture.${id}`;
      const from = posture(previous.staffing.postures[at]);
      const to = posture(next.staffing.postures[at]);
      if (ruled && at !== LENDING && from !== to) changes.push({ month: next.month, area: 'staffing', mode, kind: 'setting', control, from, to, unit: 'text', reason: { code: next.staffingLean ? 'losingMoney' : 'backInProfit', ...(income !== null ? { value: income } : {}), limit: 0 } });
      else handed('staffing', control, from, to, 'text');
    });
    handed('staffing', 'staffing.hiringFreeze', previous.staffing.hiringFreeze, next.staffing.hiringFreeze, 'flag');
    const held = (count: number | undefined) => ((count ?? -1) >= 0 ? String(count) : 'rule');
    catalog.families.forEach((family, f) => handed('staffing', `staffing.lenders.${family}`, held(previous.staffing.lenders[f]), held(next.staffing.lenders[f]), 'text'));
  },
  // Taking staffing back by hand starts from what was in force, where the patch does not say otherwise (26 §1: no reset).
  takeBack({ catalog, patch, settings, last, taken }) {
    if (!taken('staffing')) return;
    STAFF_FUNCTIONS.forEach((id, at) => {
      if (patch.staffing?.postures?.[id] === undefined) settings.staffing.postures[at] = last.staffing.postures[at] ?? STANDARD;
    });
    if (patch.staffing?.hiringFreeze === undefined) settings.staffing.hiringFreeze = last.staffing.hiringFreeze;
    catalog.families.forEach((family, f) => {
      if (patch.staffing?.lenders?.[family] === undefined) settings.staffing.lenders[f] = last.staffing.lenders[f] ?? -1;
    });
  },
};
