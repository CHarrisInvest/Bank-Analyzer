/**
 * The credit model's month over a loan grid (07_lending_and_credit.md §7): what each cohort is
 * expected to lose. One pass over a bank's cells; the caller takes the losses from its books.
 *
 * Until loans are followed through delinquency, a default is taken as a loss in the month it
 * happens: balance × monthly probability of default × loss given default × what a line is drawn
 * to first.
 */
import { expm1, log, log1p } from '../core/dmath';
import { MONTHS_PER_YEAR } from '../core/time';
import type { LoanGrid } from '../kernels/loan-grid';
import type { BookConditions } from './conditions';
import { balanceLeft, lossGivenCover, probabilityAt, type CreditModel } from './model';

/** One bank's cells, in the grid's order from the bank's first. */
export interface LossRates {
  /** Share of the balance expected to be lost this month. */
  readonly month: Float64Array;
  /**
   * The monthly share the allowance is reckoned on, for the rest of the cohort's life: the
   * product's loss on a default in ordinary times, moved by part of how the cohort's collateral
   * stands against the ordinary for its age, with the cycle counted in part and no account of
   * where the loans are on their seasoning curve.
   */
  readonly allowance: Float64Array;
  /** The yearly probability of default and the loss on a default behind `month`. */
  readonly probability: Float32Array;
  readonly lossGivenDefault: Float32Array;
}

export function createLossRates(grid: LoanGrid): LossRates {
  const cells = grid.products * grid.tiers * grid.buckets;
  return { month: new Float64Array(cells), allowance: new Float64Array(cells), probability: new Float32Array(cells), lossGivenDefault: new Float32Array(cells) };
}

/** The monthly probability that gives a yearly one. */
export function monthlyHazard(yearly: number): number {
  return yearly >= 1 ? 1 : -expm1(log1p(-yearly) / MONTHS_PER_YEAR);
}

/** What a line of the product is drawn to before default, against ordinary times (07 §7.3): 1 for a loan that is not a line. */
export function exposureMultiple(model: CreditModel, product: number, stress: number): number {
  const spare = model.spare[product] as number;
  if (!(spare > 0)) return 1;
  const base = model.conversionBase[product] as number;
  const now = base + ((model.conversionStress[product] as number) - base) * stress;
  return (1 + now * spare) / (1 + base * spare);
}

/** Each cohort's collateral is worth what the month made of it. Call once a month, before `lossRates`. */
export function growCollateral(model: CreditModel, grid: LoanGrid, bank: number, conditions: BookConditions): void {
  const { value, balance } = grid;
  if (!value) return;
  const perProduct = grid.tiers * grid.buckets;
  for (let p = 0; p < grid.products; p++) {
    if ((model.collateral[p] as number) < 0) continue;
    const growth = 1 + (conditions.growth[p] as number);
    const start = (bank * grid.products + p) * perProduct;
    for (let i = start, end = start + perProduct; i < end; i++) if ((balance[i] as number) !== 0) value[i] = (value[i] as number) * growth;
  }
}

/**
 * The month's expected loss rates of one bank's cohorts. `allowanceShare` is how much of the
 * cycle the allowance's rate counts (a stand-in until the allowance has its own forecast).
 */
export function lossRates(model: CreditModel, grid: LoanGrid, bank: number, conditions: BookConditions, allowanceShare: number, out: LossRates): void {
  const { products, tiers, buckets, balance, coupon, remTerm, value, risk, severity } = grid;
  if (products !== model.products || tiers !== model.tiers || buckets !== model.buckets) throw new RangeError('the loan grid is not the shape the credit model was built for');
  let cell = (bank * products) * tiers * buckets;
  let at = 0;
  for (let p = 0; p < products; p++) {
    const answer = (model.scale[p] as number) * (conditions.amplify[p] as number) * (conditions.cycle[p] as number);
    const exposure = exposureMultiple(model, p, conditions.stress);
    const followed = (model.collateral[p] as number) >= 0;
    const ordinaryLoss = model.lgd[p] as number;
    const recovery = model.recovery[p] as number;
    const elasticity = model.elasticity[p] as number;
    const floor = model.floor[p] as number;
    const amortMonths = model.amortMonths[p] as number;
    const shortfall = model.shortfall[p] as number;
    const limit = model.config.shortfallLimit;
    for (let t = 0; t < tiers; t++) {
      const level = model.intercept[p * tiers + t] as number;
      for (let k = 0; k < buckets; k++, cell++, at++) {
        if ((balance[cell] as number) === 0) {
          out.month[at] = 0;
          out.allowance[at] = 0;
          out.probability[at] = 0;
          out.lossGivenDefault[at] = 0;
          continue;
        }
        const made = level + (risk ? (risk[cell] as number) : 0);
        let lost = ordinaryLoss;
        // What the cohort's collateral adds to its defaults: its cover against the ordinary for loans of its age.
        let short = 0;
        if (followed) {
          const left = balanceLeft(coupon[cell] as number, remTerm[cell] as number, amortMonths);
          const worth = value ? (value[cell] as number) : 1;
          lost = left > 0 ? lossGivenCover(recovery, elasticity, floor, worth / left) : floor;
          if (shortfall > 0 && value && left > 0 && worth > 0) short = shortfall * Math.max(-limit, Math.min(limit, log(((model.ordinaryCover[p * buckets + k] as number) * left) / worth)));
        }
        const terms = severity ? (severity[cell] as number) : 1;
        const typical = model.ordinaryLoss[p * buckets + k] as number;
        const over = followed && typical > 0 ? lost / typical : 1;
        lost = Math.min(1, lost * terms);
        const probability = probabilityAt(made + answer + short + (model.seasoning[p * buckets + k] as number));
        out.probability[at] = probability;
        out.lossGivenDefault[at] = lost;
        out.month[at] = Math.min(1, monthlyHazard(probability) * lost * exposure);
        const lifeLoss = Math.min(1, ordinaryLoss * (1 + allowanceShare * (over - 1)) * terms);
        out.allowance[at] = Math.min(1, monthlyHazard(probabilityAt(made + allowanceShare * (answer + short))) * lifeLoss * (1 + allowanceShare * (exposure - 1)));
      }
    }
  }
}
