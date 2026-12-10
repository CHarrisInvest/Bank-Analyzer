/**
 * The back office (13 §3): whether each function is bought from a vendor or run by the bank
 * itself. The player's own in every mode until technology and the back office become a decision
 * area of their own (Phase 7 stage 9; 7.P9). A function brought in-house is staffed as people can
 * be hired; one sent out is bought from the month it is decided.
 */
import { BACK_OFFICE_FUNCTIONS, SOURCINGS, type BackOfficeFunction, type Sourcing } from '@denovo/config';
import type { ControlSet } from './types';

export interface BackOfficeSettings {
  /** By function, in the order of `BACK_OFFICE_FUNCTIONS`: its sourcing's position in `SOURCINGS`. */
  backOffice: number[];
}

export interface BackOfficeDecisions {
  readonly backOffice: readonly number[];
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
  decide: ({ settings }) => ({ backOffice: [...settings.backOffice] }),
  changes({ previous, next, setting }) {
    BACK_OFFICE_FUNCTIONS.forEach((id, at) => setting('corporate', `backOffice.${id}`, SOURCINGS[previous.backOffice[at] ?? OUTSOURCED] ?? 'outsourced', SOURCINGS[next.backOffice[at] ?? OUTSOURCED] ?? 'outsourced', 'text'));
  },
};
