/**
 * Prepayment that answers to rates (07_lending_and_credit.md §5): each cohort of a fixed-rate
 * loan prepays at its product's pace at rest, moved by the cohort's age, by how far its rate
 * stands from what the market would give the same borrower today, by how much of the cohort
 * has prepaid already, and for home loans by the housing market and the time of year.
 */
import type { PrepaymentResponse } from '@denovo/config';
import { exp, pow } from '../core/dmath';
import { MONTHS_PER_QUARTER, MONTHS_PER_YEAR } from '../core/time';
import { balanceLeft } from '../credit/model';
import type { LoanGrid } from '../kernels/loan-grid';
import type { Catalog } from './catalog';
import { benchmarkRate, type MarketRates } from './market-rates';

/** The S-curve of refinancing: the share of its most that a gap between a loan's rate and the market's brings. */
function refinancing(response: PrepaymentResponse, gap: number): number {
  return 1 / (1 + exp(-(gap - response.refinance.midpoint) / response.refinance.width));
}

/** The yearly rate a monthly share of prepayment comes to, and back. */
export function cprOf(smm: number): number {
  return 1 - pow(1 - smm, MONTHS_PER_YEAR);
}
function smmOf(cpr: number): number {
  return 1 - pow(1 - cpr, 1 / MONTHS_PER_YEAR);
}

/**
 * The yearly pace at which a cohort prepays. `base` is the product's pace at rest; `gap` the
 * cohort's rate less the market's for the same borrower today; `ageMonths` its age; `left`
 * what is still owed over what its schedule alone would have left; `turnover` the multiple the
 * housing market and the season put on the ordinary pace.
 */
export function cohortCpr(response: PrepaymentResponse, highest: number, base: number, gap: number, ageMonths: number, left: number, turnover: number, held = 1): number {
  return pace(response, highest, base, gap, ageMonths, left, turnover, held, refinancing(response, 0));
}

function pace(response: PrepaymentResponse, highest: number, base: number, gap: number, ageMonths: number, left: number, turnover: number, held: number, atRest: number): number {
  const ramp = response.ramp ? Math.min(1, response.ramp.start + ((1 - response.ramp.start) * ageMonths) / response.ramp.months) : 1;
  const ordinary = base * ramp * turnover;
  const now = refinancing(response, gap);
  // Rates over the loan's: borrowers stay put, down to the share of the ordinary pace the config allows.
  if (gap <= 0) return Math.min(highest, ordinary * (response.lockIn + ((1 - response.lockIn) * now) / atRest));
  const burnout = left >= 1 ? 1 : pow(Math.max(0, left), response.burnout);
  const penalty = response.penalty ? Math.min(1, response.penalty.start + ((1 - response.penalty.start) * ageMonths) / response.penalty.months) : 1;
  // `held`: what a penalty the bank wrote into the cohort's own loans leaves of refinancing.
  return Math.min(highest, ordinary + ((response.refinance.mostCpr * (now - atRest)) / (1 - atRest)) * ramp * burnout * penalty * held);
}

/**
 * What a prepayment penalty the bank wrote into a cohort's loans (07 §3.3) leaves of their
 * refinancing: `carried` is how much of the penalty they carry, from none to all; it lets
 * through the config's share in a loan's first month and everything once its years are up.
 */
export function refinancingHeld(penalty: { readonly years: number; readonly refinancingKept: number }, carried: number, ageMonths: number): number {
  if (!(carried > 0)) return 1;
  const through = Math.min(1, penalty.refinancingKept + ((1 - penalty.refinancingKept) * ageMonths) / (penalty.years * MONTHS_PER_YEAR));
  return 1 - carried * (1 - through);
}

/** What the housing market and the time of year do to a kind of loan's ordinary pace. `monthOfYear` runs from 1. */
export function turnoverMultiple(response: PrepaymentResponse, housePriceGrowth: number | null, monthOfYear: number): number {
  const season = response.seasonal ? (response.seasonal[(monthOfYear - 1) % MONTHS_PER_YEAR] as number) : 1;
  const t = response.turnover;
  if (!t || housePriceGrowth === null) return season;
  return season * Math.min(t.highest, Math.max(t.lowest, 1 + t.perHousePriceGrowth * (housePriceGrowth - t.normalGrowth)));
}

/**
 * The share of every cohort of the bank's loans that prepays this month, into `out` (one entry
 * a cell of `grid`, which holds one bank). A product whose pace does not answer to rates keeps
 * its own. `economy` is the national economy's values, or null for one at rest.
 */
export function prepaySpeeds(catalog: Catalog, grid: LoanGrid, rates: MarketRates, economy: ArrayLike<number> | null, monthOfYear: number, out: Float64Array): Float64Array {
  return speeds(catalog, grid, rates, economy, monthOfYear, out);
}

/**
 * The pace each cohort would keep to if rates stood where `rates` has them for the rest of its
 * life, as a share a month: `prepaySpeeds` without the season and the housing market, which pass.
 * What a balance is worth, and when it comes back, is reckoned on it (09 §4, §5).
 */
export function lastingSpeeds(catalog: Catalog, grid: LoanGrid, rates: MarketRates, out: Float64Array): Float64Array {
  return speeds(catalog, grid, rates, null, 0, out);
}

/** `monthOfYear` 0: no season. */
function speeds(catalog: Catalog, grid: LoanGrid, rates: MarketRates, economy: ArrayLike<number> | null, monthOfYear: number, out: Float64Array): Float64Array {
  const { tiers, buckets, balance, coupon, remTerm, made, amort, penalty } = grid;
  const { prepayment } = catalog.config;
  const housing = economy ? (economy[catalog.macro.layout.at.housePriceGrowth12m] as number) : null;
  const tierSets = catalog.config.tiers;
  let cell = 0;
  catalog.loans.forEach((p, i) => {
    const smm = catalog.loanSmm[i] as number;
    const response = catalog.loanPrepayResponse[i];
    if (!response) {
      out.fill(smm, cell, cell + tiers * buckets);
      cell += tiers * buckets;
      return;
    }
    const base = cprOf(smm);
    const atRest = refinancing(response, 0);
    const turnover = monthOfYear > 0 ? turnoverMultiple(response, housing, monthOfYear) : 1;
    const benchmark = benchmarkRate(rates, p.rate.benchmark);
    const rateAdd = tierSets[p.credit.tiers].rateAdd;
    for (let t = 0; t < tiers; t++) {
      // What the market would quote the same borrower today.
      const market = Math.max(p.rate.floor ?? 0, benchmark + p.rate.spread + (rateAdd[t] as number));
      for (let k = 0; k < buckets; k++, cell++) {
        const held = balance[cell] as number;
        if (!(held > 0)) {
          out[cell] = smm;
          continue;
        }
        // Burnout and penalties affect only the refinancing branch.
        const gap = (coupon[cell] as number) - market;
        const lent = gap > 0 && made ? (made[cell] as number) : 0;
        const scheduled = lent > 0 ? lent * balanceLeft(coupon[cell] as number, remTerm[cell] as number, amort ? (amort[cell] as number) : p.term.amortMonths) : 0;
        const left = scheduled > 0 ? held / scheduled : 1;
        const age = k * MONTHS_PER_QUARTER + 1;
        const kept = gap > 0 && penalty ? refinancingHeld(prepayment.penalty, penalty[cell] as number, age) : 1;
        out[cell] = smmOf(pace(response, prepayment.highestCpr, base, gap, age, left, turnover, kept, atRest));
      }
    }
  });
  return out;
}
