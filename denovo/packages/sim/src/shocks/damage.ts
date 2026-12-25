import { balanceLeft, lossGivenCover } from '../credit/model';
import type { StruckBook } from '../credit/workout';
import type { Catalog } from '../bank/catalog';
import type { LoanBook } from '../bank/loan-book';
import { cellOf, type MaterialLoan } from '../bank/material';
import { inForeclosure } from '../bank/workouts';
import { roundHalfAway } from '../core/money';
import type { Rng } from '../core/rng';
import type { FranchiseModel } from '../game/franchise';
import type { GameState } from '../game/state';
import { LATE } from '../kernels/loan-grid';
import { ownersShare } from './disasters';
import { damageIn, fallBehind } from './effects';

/**
 * What a month's storms do to the bank's own loans and to property it has taken (04 §5; 07 §7.2,
 * §8.3). Three separate causes, each once: what is destroyed and not insured is taken off the
 * collateral; borrowers who were hit miss a payment, most of them to catch up; and lost jobs raise
 * the odds of default through the county's unemployment, which `credit/conditions.ts` reads for
 * itself. The allowance follows from those: nothing is added to it here.
 *
 * The bank keeps its loans by product, not by county: a product is struck by the share of its loans
 * in each county. A loan kept one by one, and a property held one by one, has a county of its own and
 * is struck there and nowhere else.
 */
export interface BankDamage {
  readonly counties: ReadonlyMap<number, number>;
  /** By loan product: the share of the value of buildings destroyed where its loans are, and of its paying loans that fall behind. */
  readonly destroyed: Float64Array;
  readonly late: Float64Array;
}

/** By loan product: 1 where land and buildings secure it. */
export const onRealProperty = (catalog: Catalog): Uint8Array => Uint8Array.from(catalog.loans, (product) => (catalog.config.shocks.late.realProperty.includes(product.collateral) ? 1 : 0));

/** What struck the bank's own counties this month, by where its loans are; null where nothing did. */
export function bankDamage(catalog: Catalog, franchise: FranchiseModel | null, state: GameState, month: number): BankDamage | null {
  const guest = state.franchise;
  if (!guest || !franchise || !state.shocks) return null;
  const counties = damageIn(state.shocks, month);
  // A loan kept one by one may be in a county where the bank has no office any more.
  const own = guest.counties.some((county) => counties.has(county)) || [...state.bank.loans.material.loans, ...state.bank.loans.workouts.properties].some((held) => counties.has(held.county));
  if (!own) return null;
  const { shocks } = catalog.config;
  const real = onRealProperty(catalog);
  const M = franchise.loanMarkets;
  const destroyed = new Float64Array(catalog.loans.length);
  const late = new Float64Array(catalog.loans.length);
  for (let p = 0; p < catalog.loans.length; p++) {
    // Where the bank's loans of the product's market are; with none yet, where its offices are (as `playerConditions` weighs its drivers).
    const market = franchise.marketOf[p] as number;
    const held = guest.counties.map((_, k) => (market >= 0 ? Math.max(0, guest.loans[k * M + market] as number) : 0));
    const weights = held.some((weight) => weight > 0) ? held : guest.counties.map((_, k) => (guest.branches[k] as number) + (guest.loanOffices[k] as number));
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    if (!(total > 0)) continue;
    guest.counties.forEach((county, k) => {
      const damage = counties.get(county);
      if (damage === undefined) return;
      const share = (weights[k] as number) / total;
      destroyed[p] = (destroyed[p] as number) + share * damage;
      late[p] = (late[p] as number) + share * fallBehind(shocks, damage, real[p] === 1);
    });
  }
  return { counties, destroyed, late };
}

/**
 * Takes what was destroyed and not insured off the collateral, before the month's loans are assessed:
 * each cohort's, for the part of it that is no loan of its own by where the product's loans are, and
 * for those kept one by one by the county of each; the collateral behind loans in foreclosure; and the
 * property the bank holds, whose fall the month's hold writes down once. Returns, for each loan kept
 * one by one, how its own loss on a default stands to its cohort's, whose collateral is one figure.
 */
export function damageCollateral(catalog: Catalog, book: LoanBook, damage: BankDamage): ReadonlyMap<number, number> {
  const uninsured = ownersShare(catalog.config);
  const model = catalog.credit;
  const { grid, workouts, material } = book;
  const covers = new Map<number, number>();
  const real = onRealProperty(catalog);
  const inCounty = (county: number) => damage.counties.get(county) ?? 0;
  const { value } = grid;
  const singles = new Map<number, MaterialLoan[]>();
  for (const loan of material.loans) {
    const cell = cellOf(grid, material, loan);
    const known = singles.get(cell);
    if (known) known.push(loan);
    else singles.set(cell, [loan]);
  }
  const perProduct = grid.tiers * grid.buckets;
  for (let p = 0; p < grid.products; p++) {
    if (!value || real[p] !== 1 || (model.collateral[p] as number) < 0) continue;
    for (let cell = p * perProduct, end = cell + perProduct; cell < end; cell++) {
      const held = grid.balance[cell] as number;
      if (!(held > 0)) continue;
      const own = singles.get(cell) ?? [];
      const apart = own.reduce((sum, loan) => sum + loan.balance, 0);
      const lost = (uninsured * (Math.max(0, held - apart) * (damage.destroyed[p] as number) + own.reduce((sum, loan) => sum + loan.balance * inCounty(loan.county), 0))) / Math.max(held, apart);
      if (!(lost > 0)) continue;
      const before = value[cell] as number;
      value[cell] = before * (1 - lost);
      const left = own.length ? balanceLeft(grid.coupon[cell] as number, grid.remTerm[cell] as number, grid.amort ? (grid.amort[cell] as number) : (model.amortMonths[p] as number)) : 0;
      if (!(left > 0) || !(before > 0)) continue;
      const loss = (worth: number) => lossGivenCover(model.recovery[p] as number, model.elasticity[p] as number, model.floor[p] as number, worth / left);
      for (const loan of own) {
        // A guaranteed loan sold in part keeps a loss of its own, which its cohort's collateral does not move.
        const cohort = loss(loan.sbaSeverity === undefined ? (value[cell] as number) : before);
        if (cohort > 0) covers.set(loan.id, loss(before * (1 - uninsured * inCounty(loan.county))) / cohort);
      }
    }
  }
  const stock = inForeclosure(catalog, grid, new Float64Array(grid.products));
  for (let p = 0; p < grid.products; p++) {
    if (!catalog.loanProperty[p]) continue;
    const standing = stock[p] as number;
    if (standing > 0) {
      const own = material.loans.filter((loan) => loan.product === p && loan.stage === LATE.liquidation);
      const apart = own.reduce((sum, loan) => sum + loan.balance, 0);
      const lost = (uninsured * (Math.max(0, standing - apart) * (damage.destroyed[p] as number) + own.reduce((sum, loan) => sum + loan.balance * inCounty(loan.county), 0))) / Math.max(standing, apart);
      workouts.foreclosing[p] = Math.max(0, roundHalfAway((workouts.foreclosing[p] as number) * (1 - lost)));
    }
    workouts.value[p] = Math.max(0, roundHalfAway((workouts.value[p] as number) * (1 - uninsured * (damage.destroyed[p] as number))));
  }
  for (const property of workouts.properties) property.value = Math.max(0, roundHalfAway(property.value * (1 - uninsured * inCounty(property.county))));
  return covers;
}

/** What the month's pass over the bank's loans does to those that were struck: how many of the paying miss a payment, and which of the loans kept one by one. */
export function struckBook(catalog: Catalog, book: LoanBook, damage: BankDamage, covers: ReadonlyMap<number, number>, draws: Rng | null): StruckBook {
  const { shocks } = catalog.config;
  const real = onRealProperty(catalog);
  const late = Float64Array.from(damage.late);
  // A loan on securities is called when they fall, and answers to nothing else.
  if (book.grid.securedLine) late[book.grid.securedLine.product] = 0;
  return {
    late,
    troubled: shocks.late.troubled,
    single: (loan) => fallBehind(shocks, damage.counties.get(loan.county) ?? 0, real[loan.product] === 1),
    cover: (loan) => covers.get(loan.id) ?? 1,
    draws,
  };
}

