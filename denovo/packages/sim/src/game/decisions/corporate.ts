import type { DisclosureCommand } from '@denovo/config';
import type { CommonCommand, InstrumentCommand, DividendCommand, RatingCommand } from '@denovo/config';
/**
 * Corporate elections and the bank's own capital targets (10 §4.3, §4.5), which are the player's
 * own in every mode, as the board's are.
 */
import { CAPITAL_TARGETS, type CapitalTarget } from '../../bank/capital';
import type { ControlSet } from './types';

export type CapitalTargets = Record<CapitalTarget, number>;

export interface CorporateSettings {
  cblrElected: boolean;
  /** The ratios the bank means to stay above, decimal: what its growth is measured against. */
  capitalTargets: CapitalTargets;
}

export interface CorporateDecisions {
  readonly cblrElected: boolean;
  readonly capitalTargets: Readonly<CapitalTargets>;
}

export interface CorporatePatch {
  readonly common?:CommonCommand;
  readonly disclosure?:DisclosureCommand;
  readonly instrument?: InstrumentCommand;
  readonly rating?: RatingCommand;
  readonly dividend?: DividendCommand;
  readonly cblrElected?: boolean;
  /** Only the targets named change. */
  readonly capitalTargets?: Partial<Readonly<CapitalTargets>>;
}

export const corporateControls: ControlSet<CorporateSettings, CorporateDecisions> = {
  defaults: (catalog) => ({ cblrElected: false, capitalTargets: { ...catalog.config.capital.targets.default } }),
  patch({ catalog, patch, settings, next, standing, issues, inRange }) {
    if (patch.cblrElected !== undefined) next.cblrElected = patch.cblrElected === true;
    // It is elected by a bank that meets all four tests (the owner, 9.R.1). One made already stands.
    if (next.cblrElected && !settings.cblrElected && standing?.cblrOpen !== true) issues.push({ control: 'cblrElected', code: 'notAllowed' });
    const { lowest, highest } = catalog.config.capital.targets;
    for (const [id, value] of Object.entries(patch.capitalTargets ?? {})) {
      const control = `capitalTargets.${id}`;
      if (!(CAPITAL_TARGETS as readonly string[]).includes(id) || typeof value !== 'number') issues.push({ control, code: 'unknown' });
      else if (inRange(control, value, lowest, highest)) next.capitalTargets[id as CapitalTarget] = value;
    }
  },
  decide: ({ settings }) => ({ cblrElected: settings.cblrElected, capitalTargets: { ...settings.capitalTargets } }),
  changes({ previous, next, setting }) {
    setting('corporate', 'cblrElected', previous.cblrElected, next.cblrElected, 'flag');
    for (const id of CAPITAL_TARGETS) setting('corporate', `capitalTarget.${id}`, previous.capitalTargets[id], next.capitalTargets[id], 'share');
  },
};
