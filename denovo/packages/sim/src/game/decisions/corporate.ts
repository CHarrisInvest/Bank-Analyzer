/** Corporate elections, which are the player's own in every mode. */
import type { ControlSet } from './types';

export interface CorporateSettings {
  cblrElected: boolean;
}

export interface CorporateDecisions {
  readonly cblrElected: boolean;
}

export interface CorporatePatch {
  readonly cblrElected?: boolean;
}

export const corporateControls: ControlSet<CorporateSettings, CorporateDecisions> = {
  defaults: () => ({ cblrElected: false }),
  patch({ patch, next }) {
    if (patch.cblrElected !== undefined) next.cblrElected = patch.cblrElected === true;
  },
  decide: ({ settings }) => ({ cblrElected: settings.cblrElected }),
  changes({ previous, next, setting }) {
    setting('corporate', 'cblrElected', previous.cblrElected, next.cblrElected, 'flag');
  },
};
