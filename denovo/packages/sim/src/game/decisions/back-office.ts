/**
 * The back office (13 §3): whether each function is bought from a vendor or run by the bank
 * itself. A function brought in-house is staffed as people can be hired; one sent out is bought
 * from the month it is decided. Part of the technology area (26 §2; 7.P9): by hand the player's own;
 * in Policy and under a department head by the outsourcing preference (`agents/technology-policy.ts`).
 */
import { BACK_OFFICE_FUNCTIONS, SOURCINGS, type BackOfficeFunction, type Sourcing } from '@denovo/config';
import { sourcingFor } from '../../agents/technology-policy';
import { technologyRuleOf } from './technology';
import type { ControlSet } from './types';

export interface BackOfficeSettings {
  /** By function, in the order of `BACK_OFFICE_FUNCTIONS`: its sourcing's position in `SOURCINGS`. */
  backOffice: number[];
}

export interface BackOfficeDecisions {
  readonly backOffice: readonly number[];
  /** True where the outsourcing preference sourced the back office this month (Policy or Delegated, a preference other than the player's own as set). */
  readonly backOfficeRuled: boolean;
}

export interface BackOfficePatch {
  /** Only the functions named change. */
  readonly backOffice?: Partial<Readonly<Record<BackOfficeFunction, Sourcing>>>;
}

const OUTSOURCED = SOURCINGS.indexOf('outsourced');

export const backOfficeControls: ControlSet<BackOfficeSettings, BackOfficeDecisions> = {
  defaults: () => ({ backOffice: BACK_OFFICE_FUNCTIONS.map(() => OUTSOURCED) }),
  patch({ patch, next, issues }) {
    for (const [id, sourcing] of Object.entries(patch.backOffice ?? {})) {
      const at = (BACK_OFFICE_FUNCTIONS as readonly string[]).indexOf(id);
      const how = (SOURCINGS as readonly string[]).indexOf(sourcing as string);
      if (at < 0 || how < 0) issues.push({ control: `backOffice.${id}`, code: 'unknown' });
      else next.backOffice[at] = how;
    }
  },
  decide: ({ catalog, settings, technology }) => {
    const mode = settings.modes.technology;
    if (mode === 'manual') return { backOffice: [...settings.backOffice], backOfficeRuled: false };
    const rule = technologyRuleOf(catalog, mode, settings);
    return { backOffice: sourcingFor(catalog.config.policies.technology, rule, technology, settings.backOffice), backOfficeRuled: rule.sourcing !== 'asSet' };
  },
  // A function the preference brought in or sent out is the rule's, with how the bank would do it against a vendor; any other change is the player's own, or the rule's in the month it took charge.
  changes({ previous, next, digest, changes, handed }) {
    const mode = next.modes.technology;
    const signals = digest?.signals?.technology ?? null;
    // Under the player's own preference ("as set") the sourcing is the player's.
    const byRule = mode !== 'manual' && previous.modes.technology === mode && previous.backOfficeRuled && next.backOfficeRuled;
    BACK_OFFICE_FUNCTIONS.forEach((id, at) => {
      const control = `backOffice.${id}`;
      const from = SOURCINGS[previous.backOffice[at] ?? OUTSOURCED] ?? 'outsourced';
      const to = SOURCINGS[next.backOffice[at] ?? OUTSOURCED] ?? 'outsourced';
      if (byRule && from !== to) changes.push({ month: next.month, area: 'technology', mode, kind: 'setting', control, from, to, unit: 'text', reason: { code: to === 'inHouse' ? 'inHouseBetter' : 'vendorBetter', ...(signals ? { value: signals.inHouse[at] ?? 0, limit: signals.vendor[at] ?? 0 } : {}) } });
      else handed('technology', control, from, to, 'text');
    });
  },
  // Taking technology back by hand starts from the sourcing in force, where the patch does not say otherwise (26 §1: no reset).
  takeBack({ patch, settings, last, taken }) {
    if (!taken('technology')) return;
    BACK_OFFICE_FUNCTIONS.forEach((id, at) => {
      if (patch.backOffice?.[id] === undefined) settings.backOffice[at] = last.backOffice[at] ?? OUTSOURCED;
    });
  },
};
