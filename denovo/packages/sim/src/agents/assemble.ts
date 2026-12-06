/**
 * Decision assembly, tick phase 0 (26_automation_and_delegation.md §10): each area's controls
 * come from the player's own settings (Manual), from the player's policy (Policy), or from the
 * department head (Delegated), merged into one `PlayerDecisions`.
 *
 * Phase 1 policies are deliberately plain: deposit rates follow the market median plus an
 * offset, and spare cash is invested along one rule. Loan pricing and credit standards are held
 * where the player left them in every mode. The AI-bank policies of Phase 3 take over these
 * functions, so player automation and AI banks share one code path.
 */
import type { ControlMode } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { surveyedDepositRate } from '../bank/demand';
import type { MarketRates } from '../bank/market-rates';
import { defaultSecuritiesPolicy, type PlayerDecisions, type PlayerSettings, type SecuritiesPolicy } from '../game/decisions';

/** Deposit rates for the month, by product. `survey` is what the banks of the bank's counties offered last month, where the bank is in the county markets. */
export function decideDepositRates(catalog: Catalog, mode: ControlMode, settings: PlayerSettings, rates: MarketRates, survey: Readonly<Record<string, number>> | null = null): number[] {
  const offset = mode === 'policy' ? settings.depositOffsetVsMarket : catalog.config.player.depositOffsetVsMarket;
  const cap = catalog.config.player.maxDepositRate;
  return catalog.deposits.map((p, i) => {
    if (p.type === 'nib') return 0;
    if (mode === 'manual') return settings.depositRates[i] as number;
    return Math.min(cap, Math.max(0, surveyedDepositRate(catalog, rates, i, survey) + offset));
  });
}

/** What to do with spare cash: nothing in Manual, the player's rule in Policy, the house rule when Delegated. */
export function decideAutoInvest(catalog: Catalog, mode: ControlMode, settings: PlayerSettings): SecuritiesPolicy | null {
  if (mode === 'manual') return null;
  return mode === 'policy' ? { ...settings.securitiesPolicy } : defaultSecuritiesPolicy(catalog);
}

export function assembleDecisions(catalog: Catalog, settings: PlayerSettings, rates: MarketRates, month: number, survey: Readonly<Record<string, number>> | null = null): PlayerDecisions {
  const { modes } = settings;
  return {
    month,
    modes: { ...modes },
    depositRates: decideDepositRates(catalog, modes.depositPricing, settings, rates, survey),
    loanPricingLevel: [...settings.loanPricingLevel],
    loanStandardsLevel: [...settings.loanStandardsLevel],
    orders: settings.orders.map((o) => ({ ...o })),
    autoInvest: decideAutoInvest(catalog, modes.securities, settings),
    minimumCashShareOfDeposits: modes.funding === 'delegated' ? catalog.config.player.minimumCashShareOfDeposits : settings.minimumCashShareOfDeposits,
    cblrElected: settings.cblrElected,
    loanOffered: [...settings.loanOffered],
    depositOffered: [...settings.depositOffered],
    // Opening an office is the player's own decision in every mode.
    offices: settings.offices.map((order) => ({ ...order })),
  };
}
