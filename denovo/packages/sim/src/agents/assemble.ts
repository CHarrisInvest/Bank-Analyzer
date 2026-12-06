/**
 * Decision assembly, tick phase 0 (26_automation_and_delegation.md §10): each area's controls
 * come from the player's own settings (Manual), from the player's policy (Policy), or from the
 * department head (Delegated), merged into one `PlayerDecisions`.
 *
 * Pricing follows the rule the other banks follow (`funding-rule.ts`). Deposit rates track
 * what the bank's markets pay, plus the player's offset in Policy, plus a premium that rises
 * when loans outgrow the bank's funding and falls when funding is to spare. Loan pricing starts
 * from the level the player chose (the house level when Delegated) and is moved dearer or
 * cheaper by the same need, within a set number of levels. Credit standards are held where the
 * player left them in every mode. A product the player has taken over keeps the player's own
 * setting while the rest of its area is automated.
 */
import type { ControlMode } from '@denovo/config';
import type { PlayerBank } from '../bank/bank';
import type { Catalog } from '../bank/catalog';
import { surveyedDepositRate } from '../bank/demand';
import type { MarketRates } from '../bank/market-rates';
import { grossLoans, netAssets, totalDeposits } from '../bank/measures';
import { defaultSecuritiesPolicy, type PlayerDecisions, type PlayerSettings, type SecuritiesPolicy } from '../game/decisions';
import { bandGap, moveToward, postureWanted, premiumWanted, type Band } from './funding-rule';

/** Where the bank's automated pricing stands: carried from month to month, since it moves part of the way each month. */
export interface Automation {
  /** Added to what the bank's markets pay on deposits, decimal; below zero when funding is to spare. */
  depositPremium: number;
  /** Dispersions of loan rates the bank prices above (below zero: under) the level it started from. */
  loanPosture: number;
}

export const NO_AUTOMATION: Readonly<Automation> = { depositPremium: 0, loanPosture: 0 };

/**
 * Loans as a share of deposits and capital: what the pricing policies steer by. Capital counts
 * because a new bank funds its first loans with it. Null while the bank has no funding at all.
 */
export function fundingRatio(catalog: Catalog, bank: PlayerBank): number | null {
  const balances = bank.ledger.balances;
  const funding = totalDeposits(catalog, balances) + netAssets(catalog, balances);
  return funding > 0 ? grossLoans(catalog, balances) / funding : null;
}

/** The band an area steers by: the player's in Policy, the house's when Delegated. */
export function bandOf(catalog: Catalog, mode: ControlMode, settings: PlayerSettings): Band {
  return mode === 'policy' ? settings.fundingBand : catalog.config.player.fundingBand;
}

/** A month's move of the bank's automated pricing, given where its funding stands. An area run by hand has none. */
export function stepAutomation(catalog: Catalog, settings: PlayerSettings, automation: Readonly<Automation>, ratio: number | null): Automation {
  const { deposits: need, loans: lending } = { deposits: catalog.config.marketDynamics.deposits.fundingNeed, loans: catalog.config.marketDynamics.loans.fundingNeed };
  const { depositPricing, loanPricing } = settings.modes;
  return {
    depositPremium: depositPricing === 'manual' ? 0 : moveToward(automation.depositPremium, premiumWanted(need, bandGap(ratio, bandOf(catalog, depositPricing, settings))), need.adjustmentPerMonth),
    loanPosture: loanPricing === 'manual' ? 0 : moveToward(automation.loanPosture, postureWanted(lending, bandGap(ratio, bandOf(catalog, loanPricing, settings))), lending.adjustmentPerMonth),
  };
}

/** Deposit rates for the month, by product. `survey` is what the banks of the bank's counties offered last month, where the bank is in the county markets; `premium` what its funding adds. */
export function decideDepositRates(catalog: Catalog, mode: ControlMode, settings: PlayerSettings, rates: MarketRates, survey: Readonly<Record<string, number>> | null = null, premium = 0): number[] {
  const offset = mode === 'policy' ? settings.depositOffsetVsMarket : catalog.config.player.depositOffsetVsMarket;
  const cap = catalog.config.player.maxDepositRate;
  return catalog.deposits.map((p, i) => {
    if (p.type === 'nib') return 0;
    if (mode === 'manual' || settings.takenOver.deposits[i]) return settings.depositRates[i] as number;
    return Math.min(cap, Math.max(0, surveyedDepositRate(catalog, rates, i, survey) + offset + premium));
  });
}

/**
 * Loan pricing levels for the month, by product: the level nearest to where the bank started
 * (the player's level in Policy, the house level when Delegated) moved by `posture`
 * dispersions, no more levels down or up than the area allows.
 */
export function decideLoanPricing(catalog: Catalog, mode: ControlMode, settings: PlayerSettings, posture = 0): number[] {
  const { pricingLevels, defaultPricingLevel } = catalog.config.tiers;
  const moves = mode === 'policy' ? settings.loanPricingMoves : catalog.config.player.loanPricingMoves;
  return catalog.loans.map((_, i) => {
    const own = settings.loanPricingLevel[i] as number;
    if (mode === 'manual' || settings.takenOver.loans[i]) return own;
    const base = mode === 'policy' ? own : defaultPricingLevel;
    const wanted = (pricingLevels[base - 1]?.dispersions ?? 0) + posture;
    let best = base;
    let distance = Math.abs((pricingLevels[base - 1]?.dispersions ?? 0) - wanted);
    for (const level of pricingLevels) {
      if (level.level < base - moves.down || level.level > base + moves.up) continue;
      const away = Math.abs(level.dispersions - wanted);
      if (away < distance) {
        best = level.level;
        distance = away;
      }
    }
    return best;
  });
}

/** What to do with spare cash: nothing in Manual, the player's rule in Policy, the house rule when Delegated. */
export function decideAutoInvest(catalog: Catalog, mode: ControlMode, settings: PlayerSettings): SecuritiesPolicy | null {
  if (mode === 'manual') return null;
  return mode === 'policy' ? { ...settings.securitiesPolicy } : defaultSecuritiesPolicy(catalog);
}

export function assembleDecisions(catalog: Catalog, settings: PlayerSettings, rates: MarketRates, month: number, survey: Readonly<Record<string, number>> | null = null, automation: Readonly<Automation> = NO_AUTOMATION): PlayerDecisions {
  const { modes } = settings;
  return {
    month,
    modes: { ...modes },
    depositRates: decideDepositRates(catalog, modes.depositPricing, settings, rates, survey, automation.depositPremium),
    loanPricingLevel: decideLoanPricing(catalog, modes.loanPricing, settings, automation.loanPosture),
    loanStandardsLevel: [...settings.loanStandardsLevel],
    orders: settings.orders.map((o) => ({ ...o })),
    autoInvest: decideAutoInvest(catalog, modes.securities, settings),
    minimumCashShareOfDeposits: modes.funding === 'delegated' ? catalog.config.player.minimumCashShareOfDeposits : settings.minimumCashShareOfDeposits,
    cblrElected: settings.cblrElected,
    loanOffered: [...settings.loanOffered],
    depositOffered: [...settings.depositOffered],
    loanOpens: [...settings.loanOpens],
    // Opening an office is the player's own decision in every mode.
    offices: settings.offices.map((order) => ({ ...order })),
    // The allowance's overlay and forecast are management's own in every mode.
    allowance: { ...settings.allowance },
    // So are the term sheet and the tier limits, as credit standards are.
    loanTerms: [...settings.loanTerms],
    loanTierLimits: [...settings.loanTierLimits],
    // The loans kept one by one are management's own in every mode.
    material: { ...settings.material },
    loanActions: [...settings.loanActions],
    // Workouts are management's own in every mode until credit administration can be handed over (26 §2).
    workouts: { program: [...settings.workouts.program], disposition: [...settings.workouts.disposition] },
    propertyActions: [...settings.propertyActions],
    // Selling loans, approvals, partners and buying parts of loans are management's own in every mode until stage 10 hands them over (26 §2).
    loanSales: { mortgageShare: [...settings.loanSales.mortgageShare] },
    poolSales: settings.poolSales.map((sale) => ({ ...sale })),
    applications: [...settings.applications],
    partners: { ...settings.partners },
    partnerActions: settings.partnerActions.map((action) => ({ ...action })),
    participationOrders: settings.participationOrders.map((order) => ({ ...order })),
  };
}
