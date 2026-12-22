/**
 * The conditions the player's loans meet each month (07_lending_and_credit.md §7): the nation's
 * drivers of default, moved by the economies of the counties where the bank's loans of each
 * kind are, the factors lenders share, and what the bank's own concentration adds.
 */
import type { Catalog } from '../bank/catalog';
import { collateralGrowth, concentrationMultiple, countyDrivers, createBookConditions, createDrivers, cycleOf, macroSource, nationalDrivers, ordinaryConditions, stressOf, type BookConditions, type CreditState, type Drivers } from '../credit/conditions';
import { createAllowanceForecast, ordinaryForecast, readForecast, type AllowanceForecast } from '../credit/allowance';
import { pathSources } from '../credit/conditions';
import { titledLoans, type AllowanceBasis } from '../bank/loan-book';
import { consensusPath } from '../macro/outlook';
import type { MacroPath } from '../macro/path';
import { scenarioPath } from '../macro/scenarios';
import { MONTHS_PER_QUARTER, MONTHS_PER_YEAR } from '../core/time';
import { DRIVER_AT } from '../credit/model';
import { past, type MacroState } from '../macro/state';
import type { DemandInputs } from '../markets/loan-demand';
import type { RegionalModel } from '../regional/model';
import { examinedOverlay } from './findings';
import type { FranchiseModel } from './franchise';
import type { GameState } from './state';

/** The economy as the loan markets read it (05 §3.2, §3.4), from the same measures the credit model reads. */
export function demandInputs(catalog: Catalog, macro: MacroState): DemandInputs {
  const { layout } = catalog.macro;
  const drivers = nationalDrivers(catalog.credit, macroSource(catalog.credit, catalog.macro, macro), createDrivers(catalog.credit));
  const value = (name: string) => {
    const at = layout.index[name];
    return at === undefined ? 0 : (macro.values[at] as number);
  };
  const types = catalog.credit.propertyTypes.length;
  return {
    outputGap: macro.values[layout.at.outputGap] as number,
    unemploymentGap: drivers.values[DRIVER_AT.unemploymentGap] as number,
    housePrices: drivers.values[DRIVER_AT.housePrices] as number,
    commercialRealEstate: drivers.property[types] as number,
    vehiclePrices: drivers.values[DRIVER_AT.vehiclePrices] as number,
    farmPrices: drivers.values[DRIVER_AT.farmPrices] as number,
    rateRise: drivers.values[DRIVER_AT.rateRise] as number,
    rateFall: Math.max(0, past(layout, macro, layout.at.mortgage30y, MONTHS_PER_YEAR) - (macro.values[layout.at.mortgage30y] as number)),
    spread: (macro.values[layout.at.bbbSpread] as number) - catalog.config.marketDynamics.loans.nonbank.normalSpread,
    tighteningConsumer: value('tighteningConsumer'),
    tighteningBusiness: value('tighteningBusiness'),
    tighteningCommercialRealEstate: value('tighteningCommercialRealEstate'),
  };
}

/** Working values of the month's conditions; rebuilt every month, never part of the state. */
export interface ConditionsWork {
  readonly national: Drivers;
  /** One set of drivers for each county the bank is in, grown as it enters counties. */
  readonly counties: Drivers[];
  readonly weights: number[];
  readonly conditions: BookConditions;
  /** The allowance's forecasts: the consensus (or the path the economy is made to follow), the adverse scenario and the severely adverse one. */
  readonly forecasts: readonly [AllowanceForecast, AllowanceForecast, AllowanceForecast];
  readonly ahead: Drivers;
}

export function createConditionsWork(catalog: Catalog): ConditionsWork {
  const forecast = () => createAllowanceForecast(catalog.credit);
  return { national: createDrivers(catalog.credit), counties: [], weights: [], conditions: createBookConditions(catalog.credit), forecasts: [forecast(), forecast(), forecast()], ahead: createDrivers(catalog.credit) };
}

/**
 * What the month's allowance is reckoned on (07_lending_and_credit.md §9): the consensus
 * forecast, with the adverse and severely adverse scenarios at the weights the bank has decided
 * on, and its overlay. Where the economy is being made to follow a path (a projection), that
 * path stands for the consensus: it is what the forecast would turn out to be. `conditions` is
 * the month's, and `nextMonthOfYear` the calendar month after the one in hand (1 = January).
 */
export function allowanceBasis(catalog: Catalog, state: GameState, conditions: BookConditions, followed: MacroPath | null, month: number, nextMonthOfYear: number, work: ConditionsWork): AllowanceBasis {
  const model = catalog.credit;
  const settings = state.decisions?.allowance ?? state.settings.allowance;
  const { macro } = state;
  // While examiners' finding on the allowance stands, it is built to what the model calls for (07 §9).
  const overlay = examinedOverlay(state, settings.overlay);
  if (!macro) return { forecasts: [{ weight: 1, forecast: ordinaryForecast(model, work.forecasts[0]) }], amplify: conditions.amplify, overlay };
  const { local, factor } = state.credit;
  const base = followed ?? consensusPath(macro.outlook);
  const next = Math.max(0, month + 1 - base.start);
  const forecasts = [{ weight: 1 - settings.adverseWeight - settings.severelyAdverseWeight, forecast: readForecast(model, pathSources(model, catalog.macro, macro, base, next), local, factor, conditions.stress, work.ahead, work.forecasts[0]) }];
  const months = model.config.allowance.forecastQuarters * MONTHS_PER_QUARTER;
  for (const [weight, scenario, slot] of [[settings.adverseWeight, 'adverse', 1], [settings.severelyAdverseWeight, 'severelyAdverse', 2]] as const) {
    if (!(weight > 0)) continue;
    const path = scenarioPath(catalog.macro, macro, { month: month + 1, monthOfYear: nextMonthOfYear }, months, scenario);
    // A severe scenario draws on lines as a severe recession does.
    forecasts.push({ weight, forecast: readForecast(model, pathSources(model, catalog.macro, macro, path), local, factor, scenario === 'severelyAdverse' ? 1 : Math.max(conditions.stress, 0.5), work.ahead, work.forecasts[slot]) });
  }
  return { forecasts, amplify: conditions.amplify, overlay };
}

/** How much more sharply the bank answers to the cycle for its commercial real estate lending, from its books and its capital at the last month end. */
export function bankConcentration(catalog: Catalog, state: GameState): { readonly construction: number; readonly commercialRealEstate: number; readonly multiple: number } {
  const model = catalog.credit;
  const capital = state.bank.capital?.totalCapital ?? 0;
  if (!(capital > 0)) return { construction: 0, commercialRealEstate: 0, multiple: 1 };
  const { grid } = state.bank.loans;
  const perProduct = grid.tiers * grid.buckets;
  let construction = 0;
  let property = 0;
  for (let p = 0; p < grid.products; p++) {
    if (model.inConstruction[p] !== 1 && model.inCommercialRealEstate[p] !== 1) continue;
    let held = 0;
    for (let i = p * perProduct, end = i + perProduct; i < end; i++) held += grid.balance[i] as number;
    held += titledLoans(state.bank.loans, p).owed;
    if (model.inConstruction[p] === 1) construction += held;
    if (model.inCommercialRealEstate[p] === 1) property += held;
  }
  return { construction: construction / capital, commercialRealEstate: property / capital, multiple: concentrationMultiple(model, property / capital, construction / capital) };
}

/**
 * The month's conditions for the bank's loans, into `work.conditions`. With `record`, what the
 * bank's counties add to the nation's is kept in the credit state, for a projection (which has
 * no counties) to start from.
 */
export function playerConditions(catalog: Catalog, regional: RegionalModel | null, franchise: FranchiseModel | null, state: GameState, work: ConditionsWork, record: boolean): BookConditions {
  const model = catalog.credit;
  const out = work.conditions;
  const credit: CreditState = state.credit;
  if (!state.macro) {
    ordinaryConditions(model, out);
  } else {
    const national = nationalDrivers(model, macroSource(model, catalog.macro, state.macro), work.national);
    out.stress = stressOf(model, national);
    const guest = state.franchise;
    const known = regional !== null && guest !== null && guest.counties.every((county) => county < regional.count);
    const local = state.regional && regional && guest && franchise && known ? { regional, economy: state.regional, guest, franchise } : null;
    if (local) {
      const natural = state.macro.values[catalog.macro.layout.at.nairu] as number;
      const K = local.guest.counties.length;
      const M = local.franchise.loanMarkets;
      for (let k = 0; k < K; k++) {
        const drivers = (work.counties[k] ??= createDrivers(model));
        countyDrivers(model, local.regional, local.economy, national, natural, local.guest.counties[k] as number, drivers);
      }
      for (let p = 0; p < model.products; p++) {
        // Where the bank's loans of the product's market are; with none yet, where its offices are.
        const market = local.franchise.marketOf[p] as number;
        let total = 0;
        for (let k = 0; k < K; k++) {
          work.weights[k] = market >= 0 ? Math.max(0, local.guest.loans[k * M + market] as number) : 0;
          total += work.weights[k] as number;
        }
        if (!(total > 0)) {
          total = 0;
          for (let k = 0; k < K; k++) {
            work.weights[k] = (local.guest.branches[k] as number) + (local.guest.loanOffices[k] as number);
            total += work.weights[k] as number;
          }
        }
        if (!(total > 0)) {
          for (let k = 0; k < K; k++) work.weights[k] = 1;
          total = K;
        }
        let cycle = 0;
        let growth = 0;
        let area = 0;
        for (let k = 0; k < K; k++) {
          const share = (work.weights[k] as number) / total;
          if (share === 0) continue;
          const drivers = work.counties[k] as Drivers;
          cycle += share * cycleOf(model, p, drivers);
          growth += share * collateralGrowth(model, p, drivers);
          if (credit.area) area += share * (credit.area[local.regional.areaOf[local.guest.counties[k] as number] as number] as number);
        }
        const beyond = cycle + (model.areaLoading[p] as number) * area - cycleOf(model, p, national);
        if (record) credit.local[p] = beyond;
        out.cycle[p] = cycleOf(model, p, national) + beyond + (credit.factor[model.modelOf[p] as number] as number);
        out.growth[p] = (model.collateral[p] as number) >= 0 ? growth : 0;
      }
    } else {
      // No counties to read (a game without them, or a projection): the nation's drivers, with what the bank's counties last added.
      for (let p = 0; p < model.products; p++) {
        out.cycle[p] = cycleOf(model, p, national) + (credit.local[p] as number) + (credit.factor[model.modelOf[p] as number] as number);
        out.growth[p] = collateralGrowth(model, p, national);
      }
    }
  }
  const { multiple } = bankConcentration(catalog, state);
  for (let p = 0; p < model.products; p++) out.amplify[p] = model.concentrated[p] === 1 ? multiple : 1;
  return out;
}
