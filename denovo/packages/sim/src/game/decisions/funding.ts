/** Funding: the cash the bank keeps against its deposits, and the band its pricing policies steer between. */
import type { ControlSet } from './types';

export interface FundingSettings {
  minimumCashShareOfDeposits: number;
  /** Policy mode: loans as a share of deposits and capital that deposit and loan pricing steer between. */
  fundingBand: { low: number; high: number };
}

export interface FundingDecisions {
  readonly minimumCashShareOfDeposits: number;
}

export interface FundingPatch {
  readonly minimumCashShareOfDeposits?: number;
  readonly fundingBand?: { readonly low?: number; readonly high?: number };
}

export const fundingControls: ControlSet<FundingSettings, FundingDecisions> = {
  defaults: (catalog) => ({
    minimumCashShareOfDeposits: catalog.config.player.minimumCashShareOfDeposits,
    fundingBand: { ...catalog.config.player.fundingBand },
  }),
  patch({ patch, next, issues, inRange }) {
    if (patch.fundingBand) {
      const low = patch.fundingBand.low ?? next.fundingBand.low;
      const high = patch.fundingBand.high ?? next.fundingBand.high;
      if (inRange('fundingBand.low', low, 0, 2) && inRange('fundingBand.high', high, 0, 2)) {
        if (low < high) next.fundingBand = { low, high };
        else issues.push({ control: 'fundingBand', code: 'outOfRange', min: low, max: high });
      }
    }
    if (patch.minimumCashShareOfDeposits !== undefined && inRange('minimumCashShareOfDeposits', patch.minimumCashShareOfDeposits, 0, 1)) next.minimumCashShareOfDeposits = patch.minimumCashShareOfDeposits;
  },
  // A department head keeps the house's minimum.
  decide: ({ catalog, settings }) => ({
    minimumCashShareOfDeposits: settings.modes.funding === 'delegated' ? catalog.config.player.minimumCashShareOfDeposits : settings.minimumCashShareOfDeposits,
  }),
  changes({ previous, next, setting }) {
    setting('funding', 'minimumCashShareOfDeposits', previous.minimumCashShareOfDeposits, next.minimumCashShareOfDeposits, 'share');
  },
};
