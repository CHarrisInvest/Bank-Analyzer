/** The market rates the bank's books are priced from, read off the economy for the month. */
import type { MarketRates } from '../bank/market-rates';
import type { MacroModel, MacroState } from './state';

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
  };
}
