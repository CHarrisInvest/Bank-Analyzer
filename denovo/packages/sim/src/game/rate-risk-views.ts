import type { Forecast, ForecastOutcome } from './loop';
/**
 * Read model for Treasury > Interest-rate risk and the ALCO summary (09_securities_alm_irr.md
 * §4, §5, §7; 19_ui_ux_spec.md §3): the gap report, net interest income and the economic value
 * of equity under each shock to rates, the board's limits, the one figure of asset sensitivity
 * with what is behind it, and what the bank assumes of its deposits without a term beside what
 * they have done. Dollars.
 */
import { RATE_RISK_MEASURES, type RateRiskMeasure, type RateScenario } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { netAssets, totalAssets } from '../bank/measures';
import { houseDepositAssumptions, lineIsAsset, lineIsHedge, rateMoneyAssumptions, ratePositions, RATE_LINES, type Position, type RateLine } from '../bank/rate-positions';
import { checkAssumptions, economicValue, gapReport, incomeWork, rateLimitIds, rateRiskStanding, repricingWithin, staticIncome, type GapReport } from '../bank/rate-risk';
import { ownedPositions } from '../businesses/owned-rates';
import { MONTHS_PER_YEAR } from '../core/time';
import type { GameState } from './state';

const CENTS = 100;

/** The maturity the bank buys securities at, which is what a bond that comes due is taken to be replaced by: the rule's in force, or the player's own before a month has been decided. */
function reinvestMonths(catalog: Catalog, state: Pick<GameState, 'settings' | 'decisions'>): number {
  const rule = state.decisions ? state.decisions.autoInvest : state.settings.securitiesPolicy;
  return rule?.maturityMonths ?? catalog.config.player.securitiesPolicy.maturityMonths;
}

/** A figure under a scenario: what it comes to, and how far that is from the figure with rates unmoved (as a share of it; null where there is nothing to take a share of). */
export interface ShockedFigure {
  readonly amount: number;
  readonly change: number;
  readonly changeShare: number | null;
}

export interface RateScenarioView {
  readonly id: string;
  readonly label: string;
  readonly kind: RateScenario['kind'];
  /** Net interest income over each span of `horizons`, the balance sheet held as it is. */
  readonly income: readonly ShockedFigure[];
  /** The economic value of equity at once after the move; null for a ramp, which is no single move. */
  readonly value: ShockedFigure | null;
  /** Net interest income over each span as the forecast has the bank grow, on the consensus with the move laid over it; null where it was not asked for or the game's rates are frozen, and a span is null where either path closed before its end. */
  readonly dynamic: readonly (ShockedFigure | null)[] | null;
}

export interface RateLineView {
  readonly id: RateLine;
  readonly asset: boolean;
  /** True for a row of hedges: what a swap receives, and what it pays. Its amount is notional, and no balance of the bank's. */
  readonly hedge: boolean;
  readonly amount: number;
  /** What the line earns or pays today, by balance. */
  readonly rate: number;
  /** By bucket: what reprices or comes due in it, with deposits without a term spread as the bank assumes of them; and with all of them repricing at once, as their contracts have it. */
  readonly byBucket: readonly number[];
  readonly byContract: readonly number[];
}

/** One reading of the gap report, by bucket. */
export interface GapView {
  readonly assets: readonly number[];
  readonly liabilities: readonly number[];
  readonly gap: readonly number[];
  readonly cumulative: readonly number[];
  /** The cumulative gap as a share of the bank's assets. */
  readonly cumulativeShare: readonly number[];
}

export interface RateLimitView {
  /** "netInterestIncome.200": the measure and the move in basis points. */
  readonly id: string;
  readonly measure: RateRiskMeasure;
  readonly shock: number;
  /** The most the measure may fall, and how far the bank may set that. */
  readonly limit: number;
  readonly lowest: number;
  readonly highest: number;
  /** What a rise and a fall of the size would do, as shares of the measure with rates unmoved, and the worse of them; null where there is nothing to take a share of. */
  readonly up: number | null;
  readonly down: number | null;
  readonly worst: number | null;
  readonly outside: boolean;
}

export interface DepositAssumptionView {
  readonly id: string;
  readonly name: string;
  /** What the kind of depositor holds without a term. */
  readonly balance: number;
  /** What the bank assumes, and what a bank opens assuming. */
  readonly lifeYears: number;
  readonly betaRising: number;
  readonly betaFalling: number;
  readonly house: { readonly lifeYears: number; readonly betaRising: number; readonly betaFalling: number };
}

export interface RateRiskView {
  /** Present only with dynamic income. Paths are in scenario order. */
  readonly outcomes?: { readonly base: ForecastOutcome; readonly moved: readonly ForecastOutcome[] };
  readonly buckets: readonly { readonly id: string; readonly label: string; readonly toMonths: number | null }[];
  readonly lines: readonly RateLineView[];
  readonly gap: GapView;
  readonly gapByContract: GapView;
  readonly totalAssets: number;
  readonly equity: number;
  /** Assets and liabilities that no rate moves: premises, property taken, loans that are behind, what is accrued and owed. */
  readonly notSensitive: { readonly assets: number; readonly liabilities: number };
  /** The spans net interest income is simulated over, months. */
  readonly horizons: readonly number[];
  /** With rates unmoved: net interest income over each span with the balance sheet held, the economic value of equity, and net interest income as the forecast has it on the consensus (null where not asked for). */
  readonly base: { readonly income: readonly number[]; readonly value: number; readonly dynamic: readonly (number | null)[] | null };
  readonly scenarios: readonly RateScenarioView[];
  /** The board's limits, judged on the balance sheet held as it is over `limitMonths`. `judged` is false while they are not: the bank has no more deposits than equity, or no net interest income to lose. */
  readonly limits: readonly RateLimitView[];
  readonly limitMonths: number;
  readonly judged: boolean;
  /** One figure of asset sensitivity (09 §5): what the indicator's move does to a year's net interest income, and what is behind it. */
  readonly indicator: {
    readonly scenario: string;
    readonly change: number;
    readonly changeShare: number | null;
    /** The shares of loans, of everything that earns and of everything that costs, that reprice or come due within a year; and the beta assumed of interest-bearing deposits, by balance. */
    readonly loansWithinYear: number;
    readonly assetsWithinYear: number;
    readonly liabilitiesWithinYear: number;
    readonly depositBeta: number;
  };
  readonly assumptions: {
    readonly segments: readonly DepositAssumptionView[];
    /** Money that came for the rate is taken to stay so long and to be paid so much of a move, whoever holds it. */
    readonly rateMoney: { readonly balance: number; readonly lifeYears: number; readonly betaRising: number; readonly betaFalling: number };
    /** What is left of a deposit without a term after this many months is taken to leave then. */
    readonly longestMonths: number;
    readonly lifeYearsLowest: number;
    readonly lifeYearsHighest: number;
    /** Set beside what the deposits have done (null until there is enough to say), and whether the difference is more than a supervisor would let stand. */
    readonly assumedBeta: number;
    readonly realizedBeta: number | null;
    readonly betaOff: boolean;
    readonly assumedDecay: number;
    readonly realizedDecay: number | null;
    readonly decayOff: boolean;
  };
}

const shocked = (amount: number, base: number): ShockedFigure => ({ amount: amount / CENTS, change: (amount - base) / CENTS, changeShare: base > 0 ? amount / base - 1 : null });

function gapView(report: GapReport, assets: number): GapView {
  const dollars = (values: Float64Array) => Array.from(values, (value) => value / CENTS);
  return { assets: dollars(report.assets), liabilities: dollars(report.liabilities), gap: dollars(report.gap), cumulative: dollars(report.cumulative), cumulativeShare: Array.from(report.cumulative, (value) => (assets > 0 ? value / assets : 0)) };
}

/** The bank's own positions as the game stands, on the assumptions in its settings: what it may hedge. */
export function bankPositions(catalog: Catalog, state: Pick<GameState, 'bank' | 'rates' | 'settings' | 'decisions' | 'meta'>): Position[] {
  return ratePositions(catalog, state.bank, state.rates, state.meta.monthIndex, state.settings.depositAssumptions, reinvestMonths(catalog, state));
}

/** The same with those of the companies the bank owns: what its interest-rate risk is measured on. */
export function gamePositions(catalog: Catalog, state: Pick<GameState, 'entityBooks' | 'bank' | 'rates' | 'settings' | 'decisions' | 'meta'>): Position[] {
  return [...bankPositions(catalog, state), ...ownedPositions(catalog, state, state.meta.monthIndex)];
}

export function rateRiskView(catalog: Catalog, state: Pick<GameState, 'entityBooks' | 'bank' | 'rates' | 'settings' | 'decisions' | 'meta'>): RateRiskView {
  const config = catalog.config.rateRisk;
  const { bank, rates, settings } = state;
  const positions = gamePositions(catalog, state);
  const B = config.buckets.length;
  const assumed = gapReport(catalog, positions, true);
  const byContract = gapReport(catalog, positions, false);
  const balances = bank.ledger.balances;
  const assets = totalAssets(catalog, balances);
  const equity = netAssets(catalog, balances);

  const horizons = config.horizonsMonths;
  const work = incomeWork(positions, Math.max(...horizons, config.limits.horizonMonths));
  const baseIncome = horizons.map((months) => staticIncome(catalog, positions, work, rates, months, null));
  const baseValue = economicValue(catalog, bank, positions, rates, null,state.entityBooks?.servicing);
  const scenarios = config.scenarios.map((scenario): RateScenarioView => ({
    id: scenario.id,
    label: scenario.label,
    kind: scenario.kind,
    income: horizons.map((months, h) => shocked(staticIncome(catalog, positions, work, rates, months, scenario), baseIncome[h] as number)),
    value: scenario.kind === 'ramp' ? null : shocked(economicValue(catalog, bank, positions, rates, scenario,state.entityBooks?.servicing), baseValue),
    dynamic: null,
  }));

  // The limits, each against the parallel moves of its size.
  const standing = rateRiskStanding(catalog, bank, positions, rates, settings.rateRiskLimits,state.entityBooks?.servicing);
  const ids = rateLimitIds(catalog);
  const limitSpan = horizons.indexOf(config.limits.horizonMonths);
  const parallel = (shift: number) => scenarios[config.scenarios.findIndex((entry) => entry.kind === 'parallel' && Math.abs(entry.shift - shift) < 1e-12)];
  const limits = RATE_RISK_MEASURES.flatMap((measure, m) =>
    config.limits.shocks.map((shock, i): RateLimitView => {
      const at = m * config.limits.shocks.length + i;
      const figure = (entry: RateScenarioView | undefined) => (measure === 'netInterestIncome' ? entry?.income[limitSpan]?.changeShare : entry?.value?.changeShare) ?? null;
      const up = figure(parallel(shock));
      const down = figure(parallel(-shock));
      const range = config.limits[measure][i];
      return { id: ids[at] ?? '', measure, shock, limit: settings.rateRiskLimits[measure][i] as number, lowest: range?.lowest ?? 0, highest: range?.highest ?? 1, up, down, worst: up === null || down === null ? null : Math.min(up, down), outside: standing.outside[at] === true };
    }),
  );

  // What is behind the one figure: how much reprices within a year, and what deposits are taken to be paid of a move.
  const indicator = scenarios.find((entry) => entry.id === config.indicator);
  const yearSpan = Math.max(0, horizons.indexOf(MONTHS_PER_YEAR));
  const check = checkAssumptions(catalog, bank, positions, rates.fedFunds);
  let bearing = 0;
  let passed = 0;
  const depositsFrom = RATE_LINES.indexOf('deposits.nib');
  const depositsTo = RATE_LINES.indexOf('deposits.time');
  for (const position of positions) {
    if (position.line <= depositsFrom || position.line > depositsTo) continue;
    bearing += position.amount;
    passed += position.amount * position.passUp;
  }
  const isLoan = (line: number) => (RATE_LINES[line] ?? '').startsWith('loans.');

  // What each kind of depositor holds without a term, and what came for the rate.
  const S = catalog.depositSegments.length;
  const held = new Float64Array(S);
  let forRate = 0;
  catalog.deposits.forEach((_, i) => {
    if ((catalog.ladderOf[i] as number) >= 0) return;
    for (let s = 0; s < S; s++) {
      const part = bank.deposits.segmentBalance[i * S + s] as number;
      const rate = Math.min(part, bank.deposits.rateBalance[i * S + s] as number);
      held[s] = (held[s] as number) + part - rate;
      forRate += rate;
    }
  });
  const house = houseDepositAssumptions(catalog);
  const shopper = rateMoneyAssumptions(catalog);

  const rateOf = new Float64Array(RATE_LINES.length);
  for (const position of positions) rateOf[position.line] = (rateOf[position.line] as number) + position.amount * position.rate;
  let sensitiveAssets = 0;
  let sensitiveLiabilities = 0;
  const lines = RATE_LINES.map((id, line): RateLineView => {
    const amount = assumed.totals[line] as number;
    // A hedge's notional is no part of the balance sheet.
    if (!lineIsHedge(line)) {
      if (lineIsAsset(line)) sensitiveAssets += amount;
      else sensitiveLiabilities += amount;
    }
    const row = (report: GapReport) => Array.from(report.amounts.subarray(line * B, (line + 1) * B), (value) => value / CENTS);
    return { id, asset: lineIsAsset(line), hedge: lineIsHedge(line), amount: amount / CENTS, rate: amount > 0 ? (rateOf[line] as number) / amount : 0, byBucket: row(assumed), byContract: row(byContract) };
  });

  return {
    buckets: config.buckets.map((bucket) => ({ id: bucket.id, label: bucket.label, toMonths: bucket.toMonths })),
    lines,
    gap: gapView(assumed, assets),
    gapByContract: gapView(byContract, assets),
    totalAssets: assets / CENTS,
    equity: equity / CENTS,
    notSensitive: { assets: (assets - sensitiveAssets) / CENTS, liabilities: (assets - equity - sensitiveLiabilities) / CENTS },
    horizons: [...horizons],
    base: { income: baseIncome.map((amount) => amount / CENTS), value: baseValue / CENTS, dynamic: null },
    scenarios,
    limits,
    limitMonths: config.limits.horizonMonths,
    judged: standing.judged,
    indicator: {
      scenario: config.indicator,
      change: indicator?.income[yearSpan]?.change ?? 0,
      changeShare: indicator?.income[yearSpan]?.changeShare ?? null,
      loansWithinYear: repricingWithin(catalog, assumed, isLoan, MONTHS_PER_YEAR),
      assetsWithinYear: repricingWithin(catalog, assumed, lineIsAsset, MONTHS_PER_YEAR),
      liabilitiesWithinYear: repricingWithin(catalog, assumed, (line) => !lineIsAsset(line), MONTHS_PER_YEAR),
      depositBeta: bearing > 0 ? passed / bearing : 0,
    },
    assumptions: {
      segments: catalog.depositSegments.map((segment, s) => ({
        id: segment.id,
        name: segment.name,
        balance: (held[s] as number) / CENTS,
        lifeYears: settings.depositAssumptions.lifeYears[s] as number,
        betaRising: settings.depositAssumptions.betaRising[s] as number,
        betaFalling: settings.depositAssumptions.betaFalling[s] as number,
        house: { lifeYears: house.lifeYears[s] as number, betaRising: house.betaRising[s] as number, betaFalling: house.betaFalling[s] as number },
      })),
      rateMoney: { balance: forRate / CENTS, ...shopper },
      longestMonths: config.nonMaturity.longestMonths,
      lifeYearsLowest: config.nonMaturity.lifeYears.lowest,
      lifeYearsHighest: config.nonMaturity.lifeYears.highest,
      assumedBeta: check.assumedBeta,
      realizedBeta: check.realizedBeta,
      betaOff: check.off[0] === true,
      assumedDecay: check.assumedDecay,
      realizedDecay: check.realizedDecay,
      decayOff: check.off[1] === true,
    },
  };
}

/**
 * The view with net interest income as the forecast has it, on the consensus and on each
 * scenario's economy. Show a full span including any terminal closure, labelled
 * with its outcome. Never compare incomplete spans.
 */
export function withDynamicIncome(view: RateRiskView, consensus: Forecast, moved: readonly Forecast[]): RateRiskView {
  const outcome = ({ requestedMonths, simulatedMonths, failure }: Forecast): ForecastOutcome => ({ requestedMonths, simulatedMonths, failure });
  const spans = (path: Forecast) => view.horizons.map((months) => path.simulatedMonths >= months ? path.months.slice(0, months).reduce((sum, month) => sum + month.netInterestIncome, 0) : null);
  const base = spans(consensus);
  const byScenario = moved.map(spans);
  const dollars = (amount: number | null) => (amount === null ? null : amount / CENTS);
  return {
    ...view,
    outcomes: { base: outcome(consensus), moved: moved.map(outcome) },
    base: { ...view.base, dynamic: base.map(dollars) },
    scenarios: view.scenarios.map((scenario, i) => ({
      ...scenario,
      dynamic: (byScenario[i] ?? []).map((amount, h): ShockedFigure | null => {
        const unmoved = base[h] ?? null;
        return amount === null || unmoved === null ? null : shocked(amount, unmoved);
      }),
    })),
  };
}
