/** The market rates the bank's books are priced from, read off the economy for the month. */
import type { MarketRates } from '../bank/market-rates';
import { past, type MacroModel, type MacroState } from './state';

/** The market rates of earlier months, as far back as the economy's history goes: `at(0)` is the latest month. */
export function pastRatesOf(model: MacroModel, state: MacroState): { readonly months: number; at(monthsAgo: number): MarketRates } {
  const { layout } = model;
  const { at } = layout;
  const value = (series: number, monthsAgo: number) => past(layout, state, series, monthsAgo);
  return {
    months: state.historyRows,
    at: (monthsAgo) => ({
      fedFunds: value(at.fedFundsEffective, monthsAgo),
      iorb: value(at.interestOnReserves, monthsAgo),
      sofr: value(at.sofr, monthsAgo),
      prime: value(at.primeRate, monthsAgo),
      mortgage30y: value(at.mortgage30y, monthsAgo),
      curveMonths: [...layout.tenors],
      curveYields: layout.yieldAt.map((i) => value(i, monthsAgo)),
      creditSpread: value(at.bbbSpread, monthsAgo),
    }),
  };
}

export function marketRatesOf(model: MacroModel, state: MacroState): MarketRates {
  const { layout } = model;
  const { at } = layout;
  const v = state.values;
  return {
    fedFunds: v[at.fedFundsEffective] as number,
    iorb: v[at.interestOnReserves] as number,
    sofr: v[at.sofr] as number,
    prime: v[at.primeRate] as number,
    mortgage30y: v[at.mortgage30y] as number,
    curveMonths: [...layout.tenors],
    curveYields: layout.yieldAt.map((i) => v[i] as number),
    creditSpread: v[at.bbbSpread] as number,
  };
}
