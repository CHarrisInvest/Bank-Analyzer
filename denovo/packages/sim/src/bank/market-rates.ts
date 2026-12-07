/**
 * The market interest rates products are priced from. Phase 1 holds them at their June 2026
 * values; the macro model (Phase 2) moves them each month.
 */
import type { BenchmarkId } from '@denovo/config';
import { MONTHS_PER_YEAR } from '../core/time';

export interface MarketRates {
  readonly fedFunds: number;
  readonly iorb: number;
  readonly sofr: number;
  readonly prime: number;
  readonly mortgage30y: number;
  /** Treasury par curve: maturities in months, ascending, and their yields. */
  readonly curveMonths: readonly number[];
  readonly curveYields: readonly number[];
  /** What investment-grade corporate bonds yield over Treasuries; left out where the rates say nothing of credit markets, which are then taken to be at rest. */
  readonly creditSpread?: number;
}

/** Builds market rates from macro series values, by the column names of `macro/history.json`. */
export function marketRatesFromMacro(values: Readonly<Record<string, number>>): MarketRates {
  const need = (name: string): number => {
    const v = values[name];
    if (v === undefined || !Number.isFinite(v)) throw new RangeError(`macro series ${name} is missing`);
    return v;
  };
  return {
    fedFunds: need('fedFundsEffective'),
    iorb: need('interestOnReserves'),
    sofr: need('sofr'),
    prime: need('primeRate'),
    mortgage30y: need('mortgage30y'),
    curveMonths: [3, 6, 12, 24, 60, 120, 360],
    curveYields: [need('treasury3m'), need('treasury6m'), need('treasury1y'), need('treasury2y'), need('treasury5y'), need('treasury10y'), need('treasury30y')],
    ...(values.bbbSpread !== undefined && Number.isFinite(values.bbbSpread) ? { creditSpread: values.bbbSpread } : {}),
  };
}

/** Treasury yield at a maturity in months: straight lines between curve points, flat beyond the ends. */
export function treasuryYield(rates: MarketRates, months: number): number {
  const { curveMonths: m, curveYields: y } = rates;
  const last = m.length - 1;
  if (months <= (m[0] as number)) return y[0] as number;
  if (months >= (m[last] as number)) return y[last] as number;
  let i = 1;
  while ((m[i] as number) < months) i++;
  const m0 = m[i - 1] as number;
  const w = (months - m0) / ((m[i] as number) - m0);
  return (y[i - 1] as number) + ((y[i] as number) - (y[i - 1] as number)) * w;
}

const BENCHMARK_MONTHS: Partial<Record<BenchmarkId, number>> = {
  ust3m: 3,
  ust6m: 6,
  ust1y: MONTHS_PER_YEAR,
  ust2y: 2 * MONTHS_PER_YEAR,
  ust3y: 3 * MONTHS_PER_YEAR,
  ust5y: 5 * MONTHS_PER_YEAR,
  ust7y: 7 * MONTHS_PER_YEAR,
  ust10y: 10 * MONTHS_PER_YEAR,
  ust30y: 30 * MONTHS_PER_YEAR,
};

export function benchmarkRate(rates: MarketRates, benchmark: BenchmarkId): number {
  switch (benchmark) {
    case 'fedFunds':
      return rates.fedFunds;
    case 'iorb':
      return rates.iorb;
    case 'sofr':
      return rates.sofr;
    case 'prime':
      return rates.prime;
    case 'mortgage30y':
      return rates.mortgage30y;
    default:
      return treasuryYield(rates, BENCHMARK_MONTHS[benchmark] as number);
  }
}
