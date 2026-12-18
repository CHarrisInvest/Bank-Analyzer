/**
 * The credit model's month over a loan grid (07_lending_and_credit.md §7): for each cohort, the
 * probability that a loan of it defaults and what a default would lose. One pass over a bank's
 * cells. What becomes of the loans (falling behind, curing, being charged off) is
 * `delinquency.ts`; what they are expected to lose over the rest of their lives is `allowance.ts`.
 */
import { expm1, log, log1p } from '../core/dmath';
import { MONTHS_PER_YEAR } from '../core/time';
import type { LoanGrid } from '../kernels/loan-grid';
import type { BookConditions } from './conditions';
import { balanceLeft, lossGivenCover, probabilityAt, type CreditModel } from './model';

/** One bank's cells, in the grid's order from the bank's first. */
export interface LossRates {
  /** The probability that a performing loan of the cohort defaults this month. */
  readonly hazard: Float64Array;
  /** The share of a defaulted loan that is lost, with what a line is drawn to first; never more than all of it. */
  readonly loss: Float64Array;
  /** `hazard` × `loss`: the share of the performing balance the month's defaults will come to lose. */
  readonly month: Float64Array;
  /** The logit of the yearly default probability without the economy or the loans' age: the product's and tier's level, the terms the loans were made on, and how their collateral covers them. */
  readonly standing: Float64Array;
  /** The yearly probability of default and the loss on a default behind the above. */
  readonly probability: Float32Array;
  readonly lossGivenDefault: Float32Array;
}

export function createLossRates(grid: LoanGrid): LossRates {
  const cells = grid.products * grid.tiers * grid.buckets;
  return { hazard: new Float64Array(cells), loss: new Float64Array(cells), month: new Float64Array(cells), standing: new Float64Array(cells), probability: new Float32Array(cells), lossGivenDefault: new Float32Array(cells) };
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

/** Of what a line of the product is expected to lose, the share that is on what has yet to be drawn: what the reserve for unfunded commitments carries. 0 for a loan that is not a line. */
export function undrawnShare(model: CreditModel, product: number, stress: number): number {
  const spare = model.spare[product] as number;
  if (!(spare > 0)) return 0;
  const base = model.conversionBase[product] as number;
  const drawn = (base + ((model.conversionStress[product] as number) - base) * stress) * spare;
  return drawn / (1 + drawn);
}

/** `exposureMultiple` for a cohort that keeps what share of its commitment is drawn (`used`, above 0). */
export function exposureAt(model: CreditModel, product: number, stress: number, used: number): number {
  const base = model.conversionBase[product] as number;
  const now = base + ((model.conversionStress[product] as number) - base) * stress;
  return (1 + (now * (1 - used)) / used) / (1 + base * (model.spare[product] as number));
}

/** `undrawnShare` for a cohort that keeps what share of its commitment is drawn (`used`, above 0). */
export function undrawnShareAt(model: CreditModel, product: number, stress: number, used: number): number {
  const base = model.conversionBase[product] as number;
  const drawn = ((base + ((model.conversionStress[product] as number) - base) * stress) * (1 - used)) / used;
  return drawn / (1 + drawn);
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

/** The month's default probability and loss on a default of each of one bank's cohorts. */
export function lossRates(model: CreditModel, grid: LoanGrid, bank: number, conditions: BookConditions, out: LossRates): void {
  const { products, tiers, buckets, balance, coupon, remTerm, value, risk, severity, used, amort } = grid;
  if (products !== model.products || tiers !== model.tiers || buckets !== model.buckets) throw new RangeError('the loan grid is not the shape the credit model was built for');
  let cell = bank * products * tiers * buckets;
  // Reused output includes cohorts which have since run off. Clear the
  // six contiguous rows once instead of scattering six writes per empty cell.
  out.hazard.fill(0);
  out.loss.fill(0);
  out.month.fill(0);
  out.standing.fill(0);
  out.probability.fill(0);
  out.lossGivenDefault.fill(0);
  let at = 0;
  for (let p = 0; p < products; p++) {
    const answer = (model.scale[p] as number) * (conditions.amplify[p] as number) * (conditions.cycle[p] as number);
    const exposure = exposureMultiple(model, p, conditions.stress);
    const line = used !== undefined && (model.use[p] as number) > 0;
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
        if (balance[cell] === 0) continue;
        let lost = ordinaryLoss;
        // What the cohort's collateral adds to its defaults: its cover against the ordinary for loans of its age.
        let short = 0;
        if (followed) {
          const left = balanceLeft(coupon[cell] as number, remTerm[cell] as number, amort ? (amort[cell] as number) : amortMonths);
          const worth = value ? (value[cell] as number) : 1;
          lost = left > 0 ? lossGivenCover(recovery, elasticity, floor, worth / left) : floor;
          if (shortfall > 0 && value && left > 0 && worth > 0) short = shortfall * Math.max(-limit, Math.min(limit, log(((model.ordinaryCover[p * buckets + k] as number) * left) / worth)));
        }
        lost = Math.min(1, lost * (severity ? (severity[cell] as number) : 1));
        const standing = level + (risk ? (risk[cell] as number) : 0) + short;
        const probability = probabilityAt(standing + answer + (model.seasoning[p * buckets + k] as number));
        const hazard = monthlyHazard(probability);
        // A line loses on what its borrowers draw before they default: more where less of it is drawn already.
        const loss = Math.min(1, lost * (line && (used[cell] as number) > 0 ? exposureAt(model, p, conditions.stress, used[cell] as number) : exposure));
        out.standing[at] = standing;
        out.probability[at] = probability;
        out.lossGivenDefault[at] = lost;
        out.hazard[at] = hazard;
        out.loss[at] = loss;
        out.month[at] = hazard * loss;
      }
    }
  }
}
