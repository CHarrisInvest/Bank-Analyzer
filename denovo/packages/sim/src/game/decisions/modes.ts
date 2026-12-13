/** Who decides each area: the management style, an area's mode, and the products taken over from an automated area. */
import { CONTROL_MODES, DECISION_AREAS, MANAGEMENT_STYLES, type ControlMode, type DecisionArea, type ManagementStyle } from '@denovo/config';
import type { ControlSet } from './types';

export type Modes = Record<DecisionArea, ControlMode>;

export interface ModeSettings {
  modes: Modes;
  /** Products the player prices by hand while the rest of their area is automated, by product position. Cleared when the area's mode is set. */
  takenOver: { deposits: boolean[]; loans: boolean[] };
}

export interface ModeDecisions {
  readonly modes: Modes;
}

export interface ModePatch {
  readonly style?: ManagementStyle;
  readonly modes?: Partial<Modes>;
  /** Takes a product over from an automated area (true), or hands it back (false). Products are named by id. */
  readonly takeOver?: { readonly deposits?: Readonly<Record<string, boolean>>; readonly loans?: Readonly<Record<string, boolean>> };
}

export const modeControls: ControlSet<ModeSettings, ModeDecisions> = {
  defaults: (catalog, { style }) => ({
    modes: { ...catalog.config.player.styles[style ?? catalog.config.player.defaultStyle] },
    takenOver: { deposits: catalog.deposits.map(() => false), loans: catalog.loans.map(() => false) },
  }),
  patch({ catalog, patch, next, issues }) {
    /** Setting an area's mode hands every product of the area back to it. */
    const handBack = (area: string) => {
      if (area === 'depositPricing') next.takenOver.deposits.fill(false);
      if (area === 'loanPricing') next.takenOver.loans.fill(false);
    };
    if (patch.style !== undefined) {
      if (MANAGEMENT_STYLES.includes(patch.style)) {
        next.modes = { ...catalog.config.player.styles[patch.style] };
        DECISION_AREAS.forEach(handBack);
      } else issues.push({ control: 'style', code: 'unknown' });
    }
    for (const [area, mode] of Object.entries(patch.modes ?? {})) {
      if (!(DECISION_AREAS as readonly string[]).includes(area) || !CONTROL_MODES.includes(mode)) issues.push({ control: `modes.${area}`, code: 'unknown' });
      else {
        next.modes[area as DecisionArea] = mode;
        handBack(area);
      }
    }
    for (const [kind, products] of [['deposits', catalog.deposits], ['loans', catalog.loans]] as const) {
      for (const [id, taken] of Object.entries(patch.takeOver?.[kind] ?? {})) {
        const i = products.findIndex((p) => p.id === id);
        const control = `takeOver.${kind}.${id}`;
        if (i < 0 || typeof taken !== 'boolean') issues.push({ control, code: 'unknown' });
        // Only a product of an automated area can be taken over; one that pays no interest has nothing to set.
        else if (taken && (next.modes[kind === 'deposits' ? 'depositPricing' : 'loanPricing'] === 'manual' || (kind === 'deposits' && catalog.deposits[i]?.type === 'nib'))) issues.push({ control, code: 'notAllowed' });
        else next.takenOver[kind][i] = taken;
      }
    }
  },
  decide: ({ settings }) => ({ modes: { ...settings.modes } }),
  changes({ previous, next, changes }) {
    const { month, modes } = next;
    for (const area of Object.keys(modes).sort() as (keyof typeof modes)[]) {
      if (previous.modes[area] !== modes[area]) changes.push({ month, area, mode: modes[area], kind: 'mode', control: `mode.${area}`, from: previous.modes[area], to: modes[area], unit: 'text' });
    }
  },
};
