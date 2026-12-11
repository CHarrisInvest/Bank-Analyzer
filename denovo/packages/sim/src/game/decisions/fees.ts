/**
 * Fees and features (11 §3; 08 §5; OWNER_DECISIONS.md 7.P6): the fee schedule of each family of
 * checking accounts, from a preset (None, Low, Medium, High) or control by control, and the digital
 * features the bank buys. The player's own in every mode until fees and features become a decision
 * area of their own (Phase 7 stage 9; 7.P9).
 */
import { FEE_CONTROLS, FEE_WAIVERS, type FeeAmount, type FeeControl, type FeeSchedule } from '@denovo/config';
import { controlUnused, presetOf, presetSchedule } from '../../bank/fees';
import type { ControlSet } from './types';

export interface FeeSettings {
  /** By family of `customers/fees.json`: the fee schedule set. */
  feeSchedules: FeeSchedule[];
  /** By feature of `customers/fees.json`: true where the bank buys it. */
  features: boolean[];
}

export interface FeeDecisions {
  readonly feeSchedules: readonly Readonly<FeeSchedule>[];
  readonly features: readonly boolean[];
}

export interface FeePatch {
  /** A family's schedule set to a preset, by the family's id and the preset's. */
  readonly feeLevels?: Readonly<Record<string, string>>;
  /** Controls of a family's schedule, by the family's id: set after any preset. Only what is named changes. */
  readonly feeSchedules?: Readonly<Record<string, Partial<Readonly<FeeSchedule>>>>;
  /** Features bought (true) or dropped (false), by id. */
  readonly features?: Readonly<Record<string, boolean>>;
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
    return { feeSchedules: config.families.map((_, f) => presetSchedule(catalog, f, preset)), features: config.features.map(() => false) };
  },
  patch({ catalog, patch, next, issues, inRange, whole }) {
    const config = catalog.config.fees;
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
  decide: ({ settings }) => ({ feeSchedules: settings.feeSchedules.map((schedule) => ({ ...schedule })), features: [...settings.features] }),
  changes({ catalog, previous, next, setting }) {
    const config = catalog.config.fees;
    const name = (family: number, schedule: Readonly<FeeSchedule> | undefined) => (schedule ? (config.presets[presetOf(catalog, family, schedule)]?.id ?? 'custom') : '');
    config.families.forEach((family, f) => {
      const was = previous.feeSchedules[f];
      const now = next.feeSchedules[f];
      const preset = name(f, now);
      setting('corporate', `feeLevel.${family.id}`, name(f, was), preset, 'text');
      // A schedule set to a preset is told as the preset; one set control by control, control by control.
      if (!was || !now || preset !== 'custom') return;
      for (const control of family.controls) {
        const from = told(control, was[control]);
        const to = told(control, now[control]);
        setting('corporate', `fee.${family.id}.${control}`, from.value, to.value, to.unit);
      }
    });
    config.features.forEach((feature, i) => setting('corporate', `feature.${feature.id}`, previous.features[i] === true, next.features[i] === true, 'flag'));
  },
};
