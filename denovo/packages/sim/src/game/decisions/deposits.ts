/** Deposit pricing: the rate offered on each product, and what the policy adds to the market's. */
import { decideDepositRates } from '../../agents/assemble';
import { roundHalfAway } from '../../core/money';
import type { ChangeReason } from '../state';
import type { ControlSet } from './types';

export interface DepositSettings {
  /** Rate offered on each deposit product: the player's own in Manual, the last rate set for them otherwise. */
  depositRates: number[];
  /** Policy mode: deposit rates relative to the market median, decimal. */
  depositOffsetVsMarket: number;
  /** Which deposit products the bank offers, by product position. Set by the business model at opening. */
  depositOffered: boolean[];
}

export interface DepositDecisions {
  readonly depositRates: readonly number[];
  readonly depositOffered: readonly boolean[];
}

export interface DepositPatch {
  readonly depositRates?: Readonly<Record<string, number>>;
  readonly depositOffsetVsMarket?: number;
}

export const depositControls: ControlSet<DepositSettings, DepositDecisions> = {
  defaults: (catalog, { startingDepositRates, model }) => ({
    depositRates: [...startingDepositRates],
    depositOffsetVsMarket: catalog.config.player.depositOffsetVsMarket,
    depositOffered: model ? [...catalog.models[model].deposits] : catalog.deposits.map(() => true),
  }),
  patch({ catalog, patch, settings, next, issues, inRange }) {
    for (const [id, rate] of Object.entries(patch.depositRates ?? {})) {
      const i = catalog.deposits.findIndex((p) => p.id === id);
      const control = `depositRates.${id}`;
      if (i < 0) issues.push({ control, code: 'unknown' });
      else if (catalog.deposits[i]?.type === 'nib' || !settings.depositOffered[i]) issues.push({ control, code: 'notAllowed' });
      else if (inRange(control, rate, 0, catalog.config.player.maxDepositRate)) next.depositRates[i] = rate;
    }
    if (patch.depositOffsetVsMarket !== undefined && inRange('depositOffsetVsMarket', patch.depositOffsetVsMarket, -0.05, 0.05)) next.depositOffsetVsMarket = patch.depositOffsetVsMarket;
  },
  decide: ({ catalog, settings, rates, survey, automation }) => ({
    depositRates: decideDepositRates(catalog, settings.modes.depositPricing, settings, rates, survey, automation.depositPremium),
    depositOffered: [...settings.depositOffered],
  }),
  changes({ catalog, previous, next, digest, changes, funding }) {
    const { month, modes } = next;
    catalog.deposits.forEach((p, i) => {
      const from = previous.depositRates[i] as number;
      const to = next.depositRates[i] as number;
      if (from === to) return;
      const control = `depositRate.${p.id}`;
      if (!digest || modes.depositPricing === 'manual' || digest.takenOver.deposits[i]) {
        changes.push({ month, area: 'depositPricing', mode: 'manual', kind: 'setting', control, from, to, unit: 'rate' });
        return;
      }
      // The rate moved with the market, or with the bank's own need for funding, whichever moved it more.
      const premium = digest.after.depositPremium - digest.before.depositPremium;
      const reason: ChangeReason = Math.abs(premium) > Math.abs(to - from - premium) ? funding(digest.depositBand) : { code: 'followedMarket' };
      changes.push({ month, area: 'depositPricing', mode: modes.depositPricing, kind: 'setting', control, from, to, unit: 'rate', reason, effect: { kind: 'annualInterestCost', amount: roundHalfAway((to - from) * (digest.depositBalances[i] as number)) } });
    });
  },
  // Settings follow what was decided, so an area switched back to Manual starts from here.
  locked(settings, decided) {
    settings.depositRates = [...decided.depositRates];
  },
};
