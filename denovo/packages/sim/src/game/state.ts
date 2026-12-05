/**
 * The whole game as one plain, serializable object (01_architecture.md §4.1). Phase 1 holds a
 * single player bank; the economy, markets and industry join in later phases.
 */
import type { ControlMode, DecisionArea, ManagementStyle, PcaCategory } from '@denovo/config';
import { capitalize, createPlayerBank, type PlayerBank } from '../bank/bank';
import type { Catalog } from '../bank/catalog';
import { marketDepositRate } from '../bank/demand';
import type { MarketRates } from '../bank/market-rates';
import { monthIndex } from '../core/ids';
import type { Cents } from '../core/money';
import { initialStreamStates, parseSeed } from '../core/rng';
import type { MetaState } from '../core/tick';
import { defaultSettings, type PlayerDecisions, type PlayerSettings } from './decisions';

export interface NewGameSetup {
  readonly seed: string;
  readonly bankName: string;
  /** State or territory of the bank's home county, by postal abbreviation. */
  readonly homeState: string;
  /** Deposits of every institution in the home county, dollars. */
  readonly countyDeposits: number;
  readonly commonStock: Cents;
  readonly surplus: Cents;
  readonly preOpeningCosts: Cents;
  /** Market rates at the start; held for the whole game until the macro model exists. */
  readonly rates: MarketRates;
  readonly style?: ManagementStyle;
}

export const ALERT_KINDS = ['borrowedFunds', 'securitiesSoldForCash', 'cashBelowMinimum', 'notWellCapitalized', 'deNovoLeverageShortfall', 'criticallyUndercapitalized', 'liquidityFailure', 'capitalFailure'] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];

/** Something the month produced that the player should see. Wording is the UI's, keyed by kind. */
export interface Alert {
  readonly kind: AlertKind;
  readonly severity: 'red' | 'amber';
  readonly month: number;
  /** Cents, where the alert is about an amount. */
  readonly amount?: number;
  /** Decimal, where it is about a ratio. */
  readonly ratio?: number;
}

/** One line of the month change list: a control that moved, a mode that changed, or an action taken. */
export interface ChangeEntry {
  readonly month: number;
  readonly area: DecisionArea | 'corporate';
  /** Who made the change: the player (manual), their policy, or the department head. */
  readonly mode: ControlMode;
  readonly kind: 'setting' | 'mode' | 'action';
  /** The control or action, e.g. "depositRate.savings" or "securities.invested". */
  readonly control: string;
  readonly from?: number | string | boolean;
  readonly to: number | string | boolean;
  readonly unit: 'rate' | 'level' | 'share' | 'months' | 'cents' | 'flag' | 'text';
}

/** Month-end figures kept for the Home screen and recaps. Money in cents. */
export interface MonthSummary {
  readonly month: number;
  readonly totalAssets: number;
  readonly cash: number;
  readonly loans: number;
  readonly securities: number;
  readonly deposits: number;
  readonly borrowed: number;
  readonly equity: number;
  readonly netInterestIncome: number;
  readonly provision: number;
  readonly noninterestExpense: number;
  readonly pretaxIncome: number;
  readonly netIncome: number;
  readonly leverageRatio: number;
  readonly category: PcaCategory;
  readonly wellCapitalized: boolean;
}

export interface GameState {
  meta: MetaState;
  setup: { bankName: string; homeState: string; countyDeposits: number };
  rates: MarketRates;
  bank: PlayerBank;
  settings: PlayerSettings;
  /** What the last resolved month ran with; null before the first. */
  decisions: PlayerDecisions | null;
  /** The last resolved month's change list and alerts. */
  changes: ChangeEntry[];
  alerts: Alert[];
  /** Latest month ends, oldest first. */
  summaries: MonthSummary[];
  /** Consecutive month ends spent critically undercapitalized. */
  criticalMonths: number;
  status: 'active' | 'failed';
  failure: { month: number; reason: 'liquidity' | 'capital' } | null;
}

export function newGameState(catalog: Catalog, setup: NewGameSetup): GameState {
  if (setup.bankName.trim() === '') throw new RangeError('the bank needs a name');
  if (catalog.config.tax.stateRates[setup.homeState] === undefined) throw new RangeError(`unknown home state "${setup.homeState}"`);
  if (!(setup.countyDeposits > 0)) throw new RangeError(`county deposits must be positive, got ${setup.countyDeposits}`);
  const bank = createPlayerBank(catalog, setup.bankName);
  capitalize(catalog, bank, { commonStock: setup.commonStock, surplus: setup.surplus, preOpeningCosts: setup.preOpeningCosts });
  const startingRates = catalog.deposits.map((p, i) => (p.type === 'nib' ? 0 : marketDepositRate(catalog, setup.rates, i)));
  return {
    meta: { seed: setup.seed, monthIndex: monthIndex(0), rng: initialStreamStates(parseSeed(setup.seed)) },
    setup: { bankName: setup.bankName, homeState: setup.homeState, countyDeposits: setup.countyDeposits },
    rates: { ...setup.rates, curveMonths: [...setup.rates.curveMonths], curveYields: [...setup.rates.curveYields] },
    bank,
    settings: defaultSettings(catalog, startingRates, setup.style),
    decisions: null,
    changes: [],
    alerts: [],
    summaries: [],
    criticalMonths: 0,
    status: 'active',
    failure: null,
  };
}
