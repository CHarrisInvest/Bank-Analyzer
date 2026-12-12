/**
 * Fees and features (11 §3; 08 §5; OWNER_DECISIONS.md 7.P6): the fee schedule of each family of
 * checking accounts, from a preset (None, Low, Medium, High) or control by control, and the digital
 * features the bank buys.
 *
 * Fees and features are a decision area (26 §1-§2; 7.P9): by hand the player's own; in Policy the
 * player's schedules and features, a family's fees taken a preset lower each quarter its customers'
 * score stands under the policy's floor and back as it recovers; a department head keeps the preset a
 * bank of the bank's business model opens at, buys no feature, and flags a score near the floor
 * (`agents/fee-policy.ts`).
 */
import { FEE_CONTROLS, FEE_WAIVERS, type FeeAmount, type FeeControl, type FeeSchedule } from '@denovo/config';
import { cutSchedule, familyStanding, type FeeRule } from '../../agents/fee-policy';
import { controlUnused, presetOf, presetSchedule } from '../../bank/fees';
import type { Catalog } from '../../bank/catalog';
import type { BusinessModel } from '@denovo/config';
import type { ControlSet } from './types';

export interface FeeSettings {
  /** By family of `customers/fees.json`: the fee schedule set. */
  feeSchedules: FeeSchedule[];
  /** By feature of `customers/fees.json`: true where the bank buys it. */
  features: boolean[];
  /** Policy mode (26 §2): the floor on the customers' satisfaction fees are held to. */
  feePolicy: FeeRule;
}

export interface FeeDecisions {
  readonly feeSchedules: readonly Readonly<FeeSchedule>[];
  readonly features: readonly boolean[];
  /** By family: how many presets under the player's own schedule the policy ran its fees this month; all 0 but in Policy. */
  readonly feeCuts: readonly number[];
}

export interface FeePatch {
  /** A family's schedule set to a preset, by the family's id and the preset's. */
  readonly feeLevels?: Readonly<Record<string, string>>;
  /** Controls of a family's schedule, by the family's id: set after any preset. Only what is named changes. */
  readonly feeSchedules?: Readonly<Record<string, Partial<Readonly<FeeSchedule>>>>;
  /** Features bought (true) or dropped (false), by id. */
  readonly features?: Readonly<Record<string, boolean>>;
  /** The fee policy: only what is named changes. */
  readonly feePolicy?: Partial<Readonly<FeeRule>>;
}

/** A department head's schedules: by family, the preset a bank of the business model opens at. */
export function houseSchedules(catalog: Catalog, model: BusinessModel | null | undefined): FeeSchedule[] {
  const config = catalog.config.fees;
  const preset = config.presets.findIndex((entry) => entry.id === config.opening[model ?? 'default']);
  return config.families.map((_, f) => presetSchedule(catalog, f, preset));
}

/** What a control's change is told in, in the change list: dollars as cents, the earnings credit as a share, the cap as a count, the waiver by name. */
function told(control: FeeControl, value: number | string): { readonly value: number | string; readonly unit: 'cents' | 'share' | 'level' | 'text' } {
  if (control === 'waiver') return { value, unit: 'text' };
  if (control === 'earningsCredit') return { value, unit: 'share' };
  if (control === 'dailyCap') return { value, unit: 'level' };
  return { value: Math.round((value as number) * 100), unit: 'cents' };
}

export const feeControls: ControlSet<FeeSettings, FeeDecisions> = {
  defaults: (catalog, { model }) => {
    const config = catalog.config.fees;
    const preset = config.presets.findIndex((entry) => entry.id === config.opening[model ?? 'default']);
    return { feeSchedules: config.families.map((_, f) => presetSchedule(catalog, f, preset)), features: config.features.map(() => false), feePolicy: { ...catalog.config.policies.fees.house } };
  },
  patch({ catalog, patch, next, issues, inRange, whole }) {
    const config = catalog.config.fees;
    const floor = patch.feePolicy?.floor;
    const limits = catalog.config.policies.fees;
    if (floor !== undefined && inRange('feePolicy.floor', floor, limits.lowestFloor, limits.highestFloor)) next.feePolicy.floor = floor;
    for (const [id, preset] of Object.entries(patch.feeLevels ?? {})) {
      const family = config.families.findIndex((entry) => entry.id === id);
      const at = config.presets.findIndex((entry) => entry.id === preset);
      if (family < 0 || at < 0) issues.push({ control: `feeLevels.${id}`, code: 'unknown' });
      else next.feeSchedules[family] = presetSchedule(catalog, family, at);
    }
    for (const [id, controls] of Object.entries(patch.feeSchedules ?? {})) {
      const family = config.families.findIndex((entry) => entry.id === id);
      const schedule = next.feeSchedules[family];
      const entry = config.families[family];
      if (!entry || !schedule || controls === null || typeof controls !== 'object') {
        issues.push({ control: `feeSchedules.${id}`, code: 'unknown' });
        continue;
      }
      for (const [name, value] of Object.entries(controls)) {
        const control = `feeSchedules.${id}.${name}`;
        if (!(FEE_CONTROLS as readonly string[]).includes(name)) issues.push({ control, code: 'unknown' });
        else if (!entry.controls.includes(name as FeeControl)) issues.push({ control, code: 'notAllowed' });
        else if (name === 'waiver') {
          if ((FEE_WAIVERS as readonly unknown[]).includes(value)) schedule.waiver = value as FeeSchedule['waiver'];
          else issues.push({ control, code: 'unknown' });
        } else {
          const amount = name as FeeAmount;
          const limit = config.limits[amount];
          if (typeof value !== 'number') issues.push({ control, code: 'unknown' });
          else if (amount === 'dailyCap' ? whole(control, value, limit.lowest, limit.highest) : inRange(control, value, limit.lowest, limit.highest)) schedule[amount] = value;
        }
      }
      // A control the family has not stays as nothing.
      for (const control of FEE_CONTROLS) if (control !== 'waiver' && !entry.controls.includes(control)) schedule[control] = controlUnused(catalog, control);
    }
    for (const [id, bought] of Object.entries(patch.features ?? {})) {
      const at = config.features.findIndex((entry) => entry.id === id);
      if (at < 0 || typeof bought !== 'boolean') issues.push({ control: `features.${id}`, code: 'unknown' });
      else next.features[at] = bought;
    }
  },
  // By hand and in Policy the player's schedules (a policy's cut where satisfaction has fallen) and features; a department head the house's preset and none.
  decide: ({ catalog, settings, rates, automation, model }) => {
    const mode = settings.modes.fees;
    const families = catalog.config.fees.families;
    if (mode === 'delegated') return { feeSchedules: houseSchedules(catalog, model), features: catalog.config.fees.features.map(() => false), feeCuts: families.map(() => 0) };
    const cuts = families.map((_, f) => (mode === 'policy' ? (automation.feeCuts[f] ?? 0) : 0));
    return { feeSchedules: settings.feeSchedules.map((schedule, f) => cutSchedule(catalog, f, schedule, cuts[f] ?? 0, rates.fedFunds)), features: [...settings.features], feeCuts: cuts };
  },
  // A schedule the policy cut, or gave back, is the policy's, with the score and the floor; any other change is the player's own, or the rule's in the month it took charge.
  changes({ catalog, previous, next, digest, changes, handed }) {
    const config = catalog.config.fees;
    const mode = next.modes.fees;
    const name = (family: number, schedule: Readonly<FeeSchedule> | undefined) => (schedule ? (config.presets[presetOf(catalog, family, schedule)]?.id ?? 'custom') : '');
    const scores = digest?.signals?.fees?.scores ?? null;
    config.families.forEach((family, f) => {
      const was = previous.feeSchedules[f];
      const now = next.feeSchedules[f];
      const preset = name(f, now);
      const from = name(f, was);
      const ruled = mode === 'policy' && previous.modes.fees === 'policy' && (previous.feeCuts[f] ?? 0) !== (next.feeCuts[f] ?? 0);
      if (ruled && from !== preset) {
        const value = scores ? familyStanding(catalog, f, scores)?.value : undefined;
        changes.push({ month: next.month, area: 'fees', mode, kind: 'setting', control: `feeLevel.${family.id}`, from, to: preset, unit: 'text', reason: { code: (next.feeCuts[f] ?? 0) > (previous.feeCuts[f] ?? 0) ? 'satisfactionUnderFloor' : 'satisfactionRestored', ...(value !== undefined ? { value } : {}), ...(digest?.feeFloor !== undefined ? { limit: digest.feeFloor } : {}) } });
        return;
      }
      handed('fees', `feeLevel.${family.id}`, from, preset, 'text');
      // A schedule set to a preset is told as the preset; one set control by control, control by control.
      if (!was || !now || preset !== 'custom') return;
      for (const control of family.controls) {
        const before = told(control, was[control]);
        const after = told(control, now[control]);
        handed('fees', `fee.${family.id}.${control}`, before.value, after.value, after.unit);
      }
    });
    config.features.forEach((feature, i) => handed('fees', `feature.${feature.id}`, previous.features[i] === true, next.features[i] === true, 'flag'));
  },
  // Taking fees back by hand starts from the schedules and features in force, where the patch does not say otherwise (26 §1: no reset).
  takeBack({ catalog, patch, settings, last, taken }) {
    if (!taken('fees')) return;
    catalog.config.fees.families.forEach((family, f) => {
      const schedule = last.feeSchedules[f];
      if (patch.feeLevels?.[family.id] === undefined && patch.feeSchedules?.[family.id] === undefined && schedule) settings.feeSchedules[f] = { ...schedule };
    });
    catalog.config.fees.features.forEach((feature, i) => {
      if (patch.features?.[feature.id] === undefined) settings.features[i] = last.features[i] === true;
    });
  },
};
