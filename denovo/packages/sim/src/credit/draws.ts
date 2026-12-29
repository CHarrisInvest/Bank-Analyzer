/**
 * Commitments and what is drawn on them (07_lending_and_credit.md §5, §7.3). A line of credit
 * is a commitment partly drawn: its borrowers draw more of it in a downturn. A construction
 * loan is a commitment drawn in equal parts over the months of building. Each cohort keeps what
 * share of its commitment is drawn (`LoanGrid.used`); what the month draws is added to what it
 * owes.
 */
import { roundHalfAway } from '../core/money';
import { lateIn, type LoanGrid } from '../kernels/loan-grid';
import type { CreditModel } from './model';

/** By cell of a bank's grid: cohorts holding loans kept one by one that draw on commitments of their own (`bank/commitments.ts`). What those of them that pay owe and draw this month; and what the rest of the cohort owes, and is committed for. */
export type OwnDraws = ReadonlyMap<number, { readonly paying: number; readonly draws: number; readonly balance: number; readonly commitment: number }>;

/**
 * A month of draws on one bank's commitments. `stress` is how hard lines are drawn on, 0 in
 * ordinary times to 1 in a severe recession. `out` takes what each product's borrowers drew
 * (below zero where they paid their lines down). Loans made this month and loans that are
 * behind draw nothing. In the cohorts of `own` the loans kept one by one draw as it says, and
 * only the rest by the cohort's share; the caller then sets that share again.
 */
export function drawCommitments(model: CreditModel, grid: LoanGrid, bank: number, stress: number, out: Float64Array, own?: OwnDraws): void {
  const { products, tiers, buckets, balance, fresh, late, made, used, quantized } = grid;
  out.fill(0);
  if (!used) return;
  const { adjustmentPerMonth, highest } = model.config.exposure.utilization;
  for (let p = 0; p < products; p++) {
    if(grid.issuing?.[p])continue;
    const use = model.use[p] as number;
    const months = model.drawMonths[p] as number;
    if (use === 0 && months === 0) continue;
    const goal = Math.min(highest, use + (model.useStressAdd[p] as number) * stress);
    let drawn = 0;
    for (let t = 0; t < tiers; t++) {
      const row = (bank * products + p) * tiers + t;
      for (let k = 0; k < buckets; k++) {
        const cell = row * buckets + k;
        const held = balance[cell] as number;
        if (held === 0) continue;
        const share = used[cell] as number;
        const apart = own?.get(cell);
        if (apart && months > 0) {
          const able = held - (late ? lateIn(late, cell) : 0) - (k === 0 ? (fresh[row] as number) : 0) - apart.paying;
          // What rounding leaves of the last part goes with it.
          const share = apart.commitment > 0 ? apart.balance / apart.commitment + 1 / months : 0, next = share > 1 - 1e-6 ? 1 : share;
          const pool = able > 0 && apart.commitment > apart.balance ? able * ((next * apart.commitment) / apart.balance - 1) : 0;
          const delta = apart.draws + (quantized ? roundHalfAway(pool) : pool);
          balance[cell] = held + delta;
          if (made && delta > 0) made[cell] = (made[cell] as number) + delta;
          drawn += delta;
          continue;
        }
        // Nothing left to draw.
        if (!(share > 0)) continue;
        const able = held - (late ? lateIn(late, cell) : 0) - (k === 0 ? (fresh[row] as number) : 0);
        if (!(able > 0)) continue;
        // A commitment drawn over months takes its next part; a line moves toward where its borrowers want it.
        const next = months > 0 ? Math.min(1, share + 1 / months) : share + adjustmentPerMonth * (goal - share);
        let delta = able * (next / share - 1);
        if (quantized) delta = roundHalfAway(delta);
        if (delta === 0) continue;
        balance[cell] = held + delta;
        // The commitment is what it was: what is drawn of it has moved with the balance.
        const now = (share * (held + delta)) / held;
        // The last part of a commitment drawn over months leaves nothing to come, whatever a cent of rounding says.
        used[cell] = next >= 1 || now >= 1 ? 0 : now;
        if (made && delta > 0) made[cell] = (made[cell] as number) + delta;
        drawn += delta;
      }
    }
    out[p] = drawn;
  }
}

/** What borrowers may still draw on a bank's commitments, by product, in the grid's units. */
export function undrawnByProduct(grid: LoanGrid, bank: number, out: Float64Array): Float64Array {
  const { products, tiers, buckets, balance, used } = grid;
  out.fill(0);
  if (!used) {
    if(grid.ndfi)out[grid.ndfi.product]=grid.ndfi.unused;
    if(grid.abl)out[grid.abl.product]=grid.abl.unused;
    if(grid.warehouse)out[grid.warehouse.product]=grid.warehouse.unused;
    if(grid.interbank)out[grid.interbank.product]=grid.interbank.unused;
    return out;
  }
  const perProduct = tiers * buckets;
  for (let p = 0; p < products; p++) {
    let undrawn = 0;
    for (let cell = (bank * products + p) * perProduct, end = cell + perProduct; cell < end; cell++) {
      const share = used[cell] as number;
      if (share > 0) undrawn += ((balance[cell] as number) * (1 - share)) / share;
    }
    out[p] = grid.ndfi?.product===p?grid.ndfi.unused:grid.abl?.product===p?grid.abl.unused:grid.warehouse?.product===p?grid.warehouse.unused:grid.interbank?.product===p?grid.interbank.unused:grid.securedLine?.product===p?grid.securedLine.unused:grid.issuing?.[p]?.unused??undrawn;
  }
  return out;
}
