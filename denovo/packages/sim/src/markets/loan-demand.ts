/**
 * What moves each loan market's lending (05_markets_and_geography.md §3.2, §3.4): the economy
 * as it bears on that kind of loan, the time of year, and how hard lenders that are neither
 * banks nor credit unions compete for it.
 */
import type { MarketDynamicsConfig } from '@denovo/config';
import { exp } from '../core/dmath';
import { MONTHS_PER_YEAR } from '../core/time';

/** The month's demand for each loan market. */
export interface LoanDemand {
  /** Added to every county's yearly growth of lending in the market. */
  readonly shift: Float64Array;
  /** What the month's new lending is multiplied by for the time of year; the twelve months average 1. */
  readonly season: Float64Array;
  /** What the pull of other lenders (not banks, not credit unions) on new lending is multiplied by. */
  readonly nonbank: Float64Array;
}

export function createLoanDemand(markets: number): LoanDemand {
  return { shift: new Float64Array(markets), season: new Float64Array(markets).fill(1), nonbank: new Float64Array(markets).fill(1) };
}

/** The economy as the loan markets read it. Growth figures are over twelve months but for farm prices, which are as the credit model reads them. */
export interface DemandInputs {
  readonly outputGap: number;
  readonly unemploymentGap: number;
  readonly housePrices: number;
  readonly commercialRealEstate: number;
  readonly vehiclePrices: number;
  readonly farmPrices: number;
  /** How far the prime rate has risen, as the credit model reads it. */
  readonly rateRise: number;
  /** How far the mortgage rate has fallen over a year; 0 where it has risen. */
  readonly rateFall: number;
  /** The corporate bond spread over its usual level. */
  readonly spread: number;
  /** Net shares of banks tightening their standards. */
  readonly tighteningConsumer: number;
  readonly tighteningBusiness: number;
  readonly tighteningCommercialRealEstate: number;
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** What the economy multiplies a loan market's demand by: 1 in an economy at rest. */
export function demandMultiple(dynamics: MarketDynamicsConfig, market: string, inputs: DemandInputs): number {
  const { demand } = dynamics.loans;
  const answer = demand.markets[market] ?? demand.default;
  const sum =
    (answer.outputGap ?? 0) * inputs.outputGap +
    (answer.unemploymentGap ?? 0) * inputs.unemploymentGap +
    (answer.housePrices ?? 0) * (inputs.housePrices - demand.normalGrowth.housePrices) +
    (answer.commercialRealEstate ?? 0) * (inputs.commercialRealEstate - demand.normalGrowth.commercialRealEstate) +
    (answer.vehiclePrices ?? 0) * (inputs.vehiclePrices - demand.normalGrowth.vehiclePrices) +
    (answer.farmPrices ?? 0) * (inputs.farmPrices - demand.normalGrowth.farmPrices) +
    (answer.rateRise ?? 0) * inputs.rateRise;
  return clamp(exp(sum), demand.lowest, demand.highest);
}

/** What the economy multiplies the pull of other lenders by in a loan market: 1 in an economy at rest. */
export function nonbankMultiple(dynamics: MarketDynamicsConfig, market: string, inputs: DemandInputs): number {
  const { nonbank } = dynamics.loans;
  const answer = nonbank.markets[market];
  if (!answer) return 1;
  const sum =
    (answer.rateFall ?? 0) * inputs.rateFall +
    (answer.spread ?? 0) * inputs.spread +
    (answer.tighteningConsumer ?? 0) * inputs.tighteningConsumer +
    (answer.tighteningBusiness ?? 0) * inputs.tighteningBusiness +
    (answer.tighteningCommercialRealEstate ?? 0) * inputs.tighteningCommercialRealEstate;
  return clamp(exp(sum), nonbank.lowest, nonbank.highest);
}

/**
 * The month's demand in every loan market. `swing` is the points of yearly growth a market
 * gains or loses for each unit its demand stands from normal; `monthOfYear` runs from 1.
 */
export function loanDemand(dynamics: MarketDynamicsConfig, markets: readonly string[], inputs: DemandInputs, swing: number, monthOfYear: number, out: LoanDemand): LoanDemand {
  const { demand } = dynamics.loans;
  markets.forEach((market, m) => {
    out.shift[m] = swing * (demandMultiple(dynamics, market, inputs) - 1);
    out.season[m] = (demand.markets[market] ?? demand.default).seasonal?.[(monthOfYear - 1) % MONTHS_PER_YEAR] ?? 1;
    out.nonbank[m] = nonbankMultiple(dynamics, market, inputs);
  });
  return out;
}
