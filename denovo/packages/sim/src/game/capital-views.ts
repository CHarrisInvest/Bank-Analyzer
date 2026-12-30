/**
 * Read model for the capital the Risk screens show (10_capital_and_regulation.md §2-§5;
 * 19_ui_ux_spec.md §3, Risk > Regulatory status): the bank's capital and what it is made of,
 * what is weighted for risk on and off the balance sheet, each ratio beside its lines, the
 * conservation buffer, the community bank leverage ratio's tests and grace, the de novo
 * condition, the bank's own targets and how far it could grow before one binds; and how the
 * other banks stand. Dollars; ratios decimal.
 */
import { itemPart } from '../businesses/community-book';
import { PCA_CATEGORIES, type PcaCategory } from '@denovo/config';
import { periodRecord } from '../accounting/ledger';
import type { Catalog } from '../bank/catalog';
import { CAPITAL_TARGETS, capitalRoom, cblrBars, cblrTests, targetRatio, targetsMissed, type CapitalTarget, type CblrStatus, type CblrTest } from '../bank/capital';
import { capitalCounts, type IndustryCapital } from '../industry/capital';
import type { IndustryModel } from '../industry/model';
import type { GameState } from './state';

const CENTS = 100;
const dollars = (cents: number) => cents / CENTS;

/** A group of what is weighted for risk: loans paying and past due, commitments, securities, and the rest. */
export type RiskGroup = 'cash' | 'loans' | 'pastDue' | 'heldForSale' | 'securities' | 'otherOnBalance' | 'commitments' | 'hedgeAddOn' | 'otherOffBalance';

export interface RiskItemView {
  readonly id: string;
  readonly group: RiskGroup;
  readonly exposure: number;
  readonly weight: number;
  readonly weighted: number;
}

export interface RatioView {
  readonly id: 'cet1' | 'tier1' | 'total' | 'leverage';
  readonly value: number;
  /** The least for an adequately capitalized bank and for a well capitalized one. */
  readonly adequate: number | null;
  readonly well: number | null;
}

export interface CapitalView {
  /** The month the figures are of; null before the first month has closed. */
  readonly period: number | null;
  readonly components: {
    readonly commonStockAndSurplus: number;
    readonly retainedEarnings: number;
    readonly accumulatedOci: number;
    /** What accumulated OCI counts for in capital: nothing while it is left out. */
    readonly accumulatedOciIncluded: number;
    readonly deductedDeferredTax: number;
    readonly cet1: number;
    readonly tier1: number;
    readonly tier2: number;
    readonly totalCapital: number;
  };
  readonly riskWeighted: { readonly items: readonly RiskItemView[]; readonly onBalance: number; readonly offBalance: number; readonly total: number; readonly totalAssets: number; readonly leverageAssets: number };
  readonly ratios: readonly RatioView[];
  /** Tangible equity over assets, and the line at or under which a bank is critically undercapitalized. */
  readonly tangibleEquity: { readonly value: number; readonly critical: number };
  readonly category: PcaCategory;
  readonly wellCapitalized: boolean;
  readonly buffer: { readonly value: number | null; readonly required: number; readonly maxPayoutShare: number };
  readonly cblr: {
    readonly elected: boolean;
    readonly status: CblrStatus;
    readonly tests: {
      readonly assets: { readonly value: number; readonly limit: number; readonly pass: boolean };
      readonly offBalance: { readonly value: number; readonly limit: number; readonly pass: boolean };
      /** Trading assets and liabilities, of assets. */
      readonly trading: { readonly value: number; readonly limit: number; readonly pass: boolean };
      readonly leverage: { readonly value: number; readonly limit: number; readonly grace: number; readonly pass: boolean };
    };
    /** The tests that keep the bank from electing it now; none while it may, or while its election is in force. */
    readonly bars: readonly CblrTest[];
    readonly graceQuartersInRow: number;
    readonly graceQuartersInRowAllowed: number;
    readonly graceQuartersInWindow: number;
    readonly graceQuartersInWindowAllowed: number;
    readonly windowQuarters: number;
  };
  readonly deNovo: { readonly monthsLeft: number; readonly minLeverage: number; readonly shortfall: boolean };
  /** The bank's own targets: each beside its ratio, and how far it could grow before it binds; and the least of those in assets. */
  readonly targets: { readonly byTarget: readonly { readonly id: CapitalTarget; readonly target: number; readonly ratio: number; readonly room: number }[]; readonly assetsRoom: number; readonly missed: readonly CapitalTarget[] };
  /**
   * How the other banks stand; null in a game without them. `payoutLimited`: held in what they pay
   * out by the buffer; `planPayout` and `planGrowth`: by their own capital plan, under their target
   * paying out less, and further under growing more slowly.
   */
  readonly industry: { readonly byCategory: readonly { readonly category: PcaCategory; readonly banks: number }[]; readonly payoutLimited: number; readonly planPayout: number; readonly planGrowth: number } | null;
}

function groupOf({ id, offBalance }: { readonly id: string; readonly offBalance?: true }): RiskGroup {
  if (id === 'cash') return 'cash';
  if (id.startsWith('loan:')) return 'loans';
  if (id.startsWith('pastDue:')) return 'pastDue';
  if (id.startsWith('sale:')) return 'heldForSale';
  if (id.startsWith('security:')) return 'securities';
  if (id.startsWith('commitment:')) return 'commitments';
  if (id === 'hedgeAddOn') return 'hedgeAddOn';
  // Loans to community development funds are loans, late ones past due, and what is promised a commitment. Deposits there, claims and funds are other assets.
  const part = itemPart(id);
  if (part === 'loans') return 'loans';
  if (part === 'late') return 'pastDue';
  if (part === 'undrawn') return 'commitments';
  // What a customer's swap might come to be worth is none of the balance sheet's; nor is what the bank still bears of a pool of which it holds nothing.
  if (offBalance) return /^swap:\d+:(customer|dealer):addOn$/.test(id) ? 'hedgeAddOn' : 'otherOffBalance';
  return 'otherOnBalance';
}

const OFF_BALANCE: ReadonlySet<RiskGroup> = new Set<RiskGroup>(['commitments', 'hedgeAddOn', 'otherOffBalance']);

const bitsSet = (value: number) => {
  let count = 0;
  for (let rest = value >>> 0; rest > 0; rest >>>= 1) count += rest & 1;
  return count;
};

export function capitalView(catalog: Catalog, industry: { readonly model: IndustryModel; readonly capital: IndustryCapital } | null, state: Pick<GameState, 'bank' | 'settings' | 'meta' | 'industry'>): CapitalView {
  const rules = catalog.config.capital;
  const position = state.bank.capital;
  const row = (category: PcaCategory) => rules.pca.find((entry) => entry.category === category);
  const adequate = row('adequatelyCapitalized');
  const well = row('wellCapitalized');
  const items = (position?.items ?? []).map((item) => ({ id: item.id, group: groupOf(item), exposure: dollars(item.exposure), weight: item.weight, weighted: dollars(item.exposure * item.weight) }));
  let onBalance = 0;
  let offBalance = 0;
  for (const item of items) {
    if (OFF_BALANCE.has(item.group)) offBalance += item.weighted;
    else onBalance += item.weighted;
  }
  const targets = state.settings.capitalTargets;
  const room = position ? capitalRoom(position, targets) : null;
  const value = (id: RatioView['id']) => (position ? (id === 'cet1' ? position.cet1Ratio : id === 'tier1' ? position.tier1Ratio : id === 'total' ? position.totalRatio : position.leverageRatio) : 0);
  const totalAssets = position?.totalAssets ?? 0;
  const ledger = state.bank.ledger;
  const tests = cblrTests(catalog, position ? periodRecord(ledger, position.period).closing : ledger.balances, position ?? { totalAssets, offBalanceSheet: 0, leverageRatio: 0 });
  const ofAssets = (test: 'offBalance' | 'trading', limit: number) => ({ value: totalAssets > 0 ? tests[test].value / totalAssets : 0, limit, pass: tests[test].pass });
  const deNovoMonthsLeft = Math.max(0, rules.deNovo.months - state.meta.monthIndex);
  const counts = industry && state.industry ? capitalCounts(industry.model, industry.capital, state.industry) : null;
  return {
    period: position?.period ?? null,
    components: {
      commonStockAndSurplus: dollars(position?.commonStockAndSurplus ?? 0),
      retainedEarnings: dollars(position?.retainedEarnings ?? 0),
      accumulatedOci: dollars(position?.accumulatedOci ?? 0),
      accumulatedOciIncluded: dollars(position?.accumulatedOciIncluded ?? 0),
      deductedDeferredTax: dollars((position?.deductedLossCarryforwardDta ?? 0) + (position?.deductedTimingDta ?? 0)),
      cet1: dollars(position?.cet1 ?? 0),
      tier1: dollars(position?.tier1 ?? 0),
      tier2: dollars(position?.tier2 ?? 0),
      totalCapital: dollars(position?.totalCapital ?? 0),
    },
    riskWeighted: { items, onBalance, offBalance, total: dollars(position?.riskWeightedAssets ?? 0), totalAssets: dollars(totalAssets), leverageAssets: dollars(position?.leverageAssets ?? 0) },
    ratios: (['cet1', 'tier1', 'total', 'leverage'] as const).map((id) => ({ id, value: value(id), adequate: adequate?.[id] ?? null, well: well?.[id] ?? null })),
    tangibleEquity: { value: position?.tangibleEquityRatio ?? 0, critical: rules.criticallyUndercapitalizedTangibleEquityRatio },
    category: position?.category ?? 'wellCapitalized',
    wellCapitalized: position?.wellCapitalized ?? true,
    buffer: { value: position?.buffer ?? null, required: rules.buffer.conservation, maxPayoutShare: position?.maxPayoutShare ?? 1 },
    cblr: {
      elected: state.bank.cblrElected,
      status: position?.cblr ?? (state.bank.cblrElected ? 'qualifying' : 'notElected'),
      tests: {
        assets: { value: dollars(tests.assets.value), limit: rules.cblr.maxTotalAssets, pass: tests.assets.pass },
        offBalance: ofAssets('offBalance', rules.cblr.maxOffBalanceShareOfAssets),
        trading: ofAssets('trading', catalog.config.securitization.tradingLimit),
        leverage: { value: tests.leverage.value, limit: tests.leverage.limit, grace: rules.cblr.graceMinLeverage, pass: tests.leverage.pass },
      },
      bars: cblrBars(catalog, state.bank),
      graceQuartersInRow: state.bank.cblrGraceQuartersUsed,
      graceQuartersInRowAllowed: rules.cblr.graceQuarters,
      graceQuartersInWindow: bitsSet(state.bank.cblrGraceHistory),
      graceQuartersInWindowAllowed: rules.cblr.graceQuartersInWindow,
      windowQuarters: rules.cblr.windowQuarters,
    },
    deNovo: { monthsLeft: deNovoMonthsLeft, minLeverage: rules.deNovo.minLeverage, shortfall: position?.deNovoLeverageShortfall ?? false },
    targets: {
      byTarget: CAPITAL_TARGETS.map((id) => ({ id, target: targets[id], ratio: position ? targetRatio(position, id) : 0, room: dollars(room?.byTarget[id] ?? 0) })),
      assetsRoom: dollars(room?.assets ?? 0),
      missed: position ? targetsMissed(position, targets) : [],
    },
    industry: counts ? { byCategory: PCA_CATEGORIES.map((category, i) => ({ category, banks: counts.byCategory[i] as number })), payoutLimited: counts.payoutLimited, planPayout: counts.planPayout, planGrowth: counts.planGrowth } : null,
  };
}
