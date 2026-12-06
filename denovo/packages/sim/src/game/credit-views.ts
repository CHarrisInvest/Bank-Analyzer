/**
 * Read model of Lending > Credit quality (19_ui_ux_spec.md §3; 07_lending_and_credit.md §7):
 * what the bank's loans are losing, what the credit model expects them to lose as things stand,
 * and what is moving it: the economy where the bank lends, the age of its loans, the terms they
 * were made on, the worth of their collateral, and the bank's own concentration.
 */
import { CREDIT_DRIVERS, type CreditDriver, type LoanFamily } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { exp } from '../core/dmath';
import { MONTHS_PER_YEAR } from '../core/time';
import { DRIVER_AT } from '../credit/model';
import { createLossRates, exposureMultiple, lossRates } from '../credit/losses';
import type { RegionalModel } from '../regional/model';
import { bankConcentration, createConditionsWork, playerConditions } from './credit';
import type { FranchiseModel } from './franchise';
import type { GameState } from './state';

const CENTS = 100;

export interface CreditDriverView {
  readonly id: CreditDriver;
  /** The nation's figure, and the same where the bank's loans are (null where the game has no counties, or the figure is the nation's everywhere). */
  readonly nation: number;
  readonly bank: number | null;
}

export interface CreditProductView {
  readonly id: string;
  readonly name: string;
  readonly family: LoanFamily;
  /** Dollars. */
  readonly balance: number;
  readonly chargedOff: number;
  readonly allowance: number;
  /** Yearly rates: what the credit model expects the loans to lose as things stand, and the product's figures for the whole cycle and for the worst of a severe recession. */
  readonly expectedRate: number;
  readonly overCycle: number;
  readonly severe: number;
  /** The yearly probability of default and the loss on a default, averaged over what is owed. */
  readonly probability: number;
  readonly lossGivenDefault: number;
  /** What a default loses in ordinary times. */
  readonly ordinaryLoss: number;
  /** What each of these multiplies the odds of default by, averaged over what is owed: the economy, the age of the loans, and the terms they were made on. */
  readonly economy: number;
  readonly age: number;
  readonly terms: number;
  /** What a line is drawn to before default, against ordinary times; 1 for a loan that is not a line. */
  readonly exposure: number;
}

export interface CreditQualityView {
  /** Dollars. */
  readonly loans: number;
  readonly chargedOff: number;
  readonly allowance: number;
  /** Yearly rates over loans: the month's net charge-offs, what the model expects as things stand, and the products' figures for the whole cycle weighed by what is owed. */
  readonly chargeOffRate: number;
  readonly expectedRate: number;
  readonly overCycle: number;
  /** True where the economy of the bank's own counties is in the figures. */
  readonly local: boolean;
  /** Null in a game without a simulated economy. */
  readonly drivers: readonly CreditDriverView[] | null;
  /** Months the rise in rates and the change in farm prices are measured over. */
  readonly rateRiseMonths: number;
  readonly farmMonths: number;
  /** The supervisors' two measures of commercial real estate lending, as multiples of total capital, with the guidance for each and what the bank's standing multiplies its answer to the cycle by. */
  readonly concentration: {
    readonly construction: number;
    readonly commercialRealEstate: number;
    readonly constructionGuidance: number;
    readonly commercialRealEstateGuidance: number;
    readonly multiple: number;
  };
  /** Products the bank has loans of, in catalog order. */
  readonly products: readonly CreditProductView[];
}

export function creditQualityView(catalog: Catalog, regional: RegionalModel | null, franchise: FranchiseModel | null, state: GameState): CreditQualityView {
  const model = catalog.credit;
  const { grid } = state.bank.loans;
  const work = createConditionsWork(catalog);
  const conditions = playerConditions(catalog, regional, franchise, state, work, false);
  const rates = createLossRates(grid);
  lossRates(model, grid, 0, conditions, catalog.config.standin.cycle.allowanceShare, rates);

  const { tiers, buckets } = grid;
  const products: CreditProductView[] = [];
  let loans = 0;
  let expected = 0;
  let cycle = 0;
  catalog.loans.forEach((p, i) => {
    let owed = 0;
    let lost = 0;
    let probability = 0;
    let lossGivenDefault = 0;
    let age = 0;
    let terms = 0;
    for (let t = 0; t < tiers; t++) {
      for (let k = 0; k < buckets; k++) {
        const cell = (i * tiers + t) * buckets + k;
        const held = grid.balance[cell] as number;
        if (held === 0) continue;
        owed += held;
        lost += held * (rates.month[cell] as number);
        probability += held * (rates.probability[cell] as number);
        lossGivenDefault += held * (rates.lossGivenDefault[cell] as number);
        age += held * exp(model.seasoning[i * buckets + k] as number);
        terms += held * exp(grid.risk ? (grid.risk[cell] as number) : 0);
      }
    }
    if (!(owed > 0)) return;
    loans += owed;
    expected += lost * MONTHS_PER_YEAR;
    cycle += owed * p.credit.ttcNco;
    products.push({
      id: p.id,
      name: p.name,
      family: p.family,
      balance: owed / CENTS,
      chargedOff: (state.bank.loans.chargedOff[i] as number) / CENTS,
      allowance: (state.bank.loans.allowance[i] as number) / CENTS,
      expectedRate: (lost * MONTHS_PER_YEAR) / owed,
      overCycle: p.credit.ttcNco,
      severe: p.credit.severeNco,
      probability: probability / owed,
      lossGivenDefault: lossGivenDefault / owed,
      ordinaryLoss: p.credit.lgd,
      economy: exp((model.scale[i] as number) * (conditions.amplify[i] as number) * (conditions.cycle[i] as number)),
      age: age / owed,
      terms: terms / owed,
      exposure: exposureMultiple(model, i, conditions.stress),
    });
  });

  // The drivers: the nation's, and where the bank's loans are, each county weighed by what the bank has lent there.
  let drivers: CreditDriverView[] | null = null;
  let local = false;
  if (state.macro) {
    const guest = state.franchise;
    const types = model.propertyTypes.length;
    const K = guest && work.counties.length >= guest.counties.length && state.regional && regional ? guest.counties.length : 0;
    const weights = new Array<number>(K).fill(0);
    if (guest && franchise && K > 0) {
      const M = franchise.loanMarkets;
      for (let k = 0; k < K; k++) for (let m = 0; m < M; m++) weights[k] = (weights[k] as number) + Math.max(0, guest.loans[k * M + m] as number);
      if (!weights.some((weight) => weight > 0)) for (let k = 0; k < K; k++) weights[k] = (guest.branches[k] as number) + (guest.loanOffices[k] as number);
    }
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    local = total > 0;
    drivers = CREDIT_DRIVERS.map((id) => {
      const read = (set: (typeof work.counties)[number]) => (id === 'commercialRealEstate' ? (set.property[types] as number) : (set.values[DRIVER_AT[id]] as number));
      const nation = read(work.national);
      // The prime rate, used vehicle prices and farm prices are the nation's everywhere.
      const everywhere = id === 'rateRise' || id === 'vehiclePrices' || id === 'farmPrices';
      const bank = local && !everywhere ? weights.reduce((sum, weight, k) => sum + weight * read(work.counties[k] as (typeof work.counties)[number]), 0) / total : null;
      return { id, nation, bank };
    });
  }
  const concentration = bankConcentration(catalog, state);
  const guidance = model.config.concentration;
  const chargedOff = state.bank.loans.chargedOff.reduce((sum, amount) => sum + amount, 0);
  return {
    loans: loans / CENTS,
    chargedOff: chargedOff / CENTS,
    allowance: state.bank.loans.allowance.reduce((sum, amount) => sum + amount, 0) / CENTS,
    chargeOffRate: loans > 0 ? (chargedOff * MONTHS_PER_YEAR) / loans : 0,
    expectedRate: loans > 0 ? expected / loans : 0,
    overCycle: loans > 0 ? cycle / loans : 0,
    local,
    drivers,
    rateRiseMonths: model.config.drivers.rateRiseMonths,
    farmMonths: model.config.drivers.farmMonths,
    concentration: {
      construction: concentration.construction,
      commercialRealEstate: concentration.commercialRealEstate,
      constructionGuidance: guidance.construction.ofCapital,
      commercialRealEstateGuidance: guidance.commercialRealEstate.ofCapital,
      multiple: concentration.multiple,
    },
    products,
  };
}
