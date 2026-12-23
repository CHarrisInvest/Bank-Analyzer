/**
 * The growth gate (10 §4.5; 26 §1-§2): while lending is not run by hand, the month's new loans are
 * held to what keeps the bank inside its own capital targets and its cap on construction and
 * commercial real estate, on its capital as last measured. A policy holds to the player's cap, a
 * department head to the house's; the targets are the player's own in every mode. What the gate
 * holds back is turned away: those borrowers go to other lenders. A product the player has taken
 * over from the area is the player's own, and is not held.
 *
 * Construction is held to its share of the guidance first, then construction and commercial real
 * estate together to theirs; then every product the area runs to what the risk-based targets leave
 * (new loans add their risk weight to the bank's risk-weighted assets, whatever funds them). The
 * leverage target holds the deposits the bank pays for growth (`agents/assemble.ts`), not lending.
 */
import { capitalRoom, type CapitalPosition, type CapitalTarget } from '../bank/capital';
import type { Catalog } from '../bank/catalog';
import { titledLoans, type Closings, type LoanBook } from '../bank/loan-book';
import type { LoanGrid } from '../kernels/loan-grid';
import type { GrowthGate } from './decisions/lending';

/** What held the month's lending back: construction or commercial real estate at the cap, or a risk-based capital target. */
export const GATE_HOLDS = ['construction', 'commercialRealEstate', 'cet1', 'total', 'creditQuality'] as const;
export type GateHold = (typeof GATE_HOLDS)[number];

export interface GateResult {
  /** What the gate held back, cents. */
  readonly held: number;
  /** What held back the most; null where nothing was held. */
  readonly by: GateHold | null;
}

/** By loan product: what the bank holds, its titles to other banks' loans among it, cents. */
function owedByProduct(catalog: Catalog, grid: LoanGrid, matched: LoanBook['matched']): Float64Array {
  const perProduct = grid.tiers * grid.buckets;
  const owed = new Float64Array(catalog.loans.length);
  for (let i = 0; i < catalog.loans.length; i++) {
    let sum = titledLoans({ matched }, i).owed;
    for (let cell = i * perProduct, end = cell + perProduct; cell < end; cell++) sum += grid.balance[cell] as number;
    owed[i] = sum;
  }
  return owed;
}

/**
 * Holds the month's closings (product × tier, cents) to the gate, scaling down the rows it holds
 * alike. `position` is the bank's capital as last measured: before it is first measured nothing is
 * held. `takenOver` marks the products the player runs by hand, and `matched` is what the bank holds by title, off the grid.
 */
export function holdToGate(catalog: Catalog, grid: LoanGrid, position: CapitalPosition | null, targets: Readonly<Record<CapitalTarget, number>>, gate: GrowthGate, takenOver: readonly boolean[], closing: Closings, creditHold=false, reservedRwa=0, matched?: LoanBook['matched']): GateResult {
  if (!position) return { held: 0, by: null };
  const T = catalog.tiers;
  const { volume } = closing;
  const model = catalog.credit;
  const guidance = catalog.config.credit.concentration;
  let held = 0;
  let by: GateHold | null = null;
  let most = 0;
  const note = (what: GateHold, amount: number) => {
    held += amount;
    if (amount > most) {
      most = amount;
      by = what;
    }
  };
  /** Scales the rows of the products picked, that the area runs, so that their weighted sum comes to no more than `room`; what is cut. */
  const holdRows = (pick: (product: number) => boolean, weight: (product: number) => number, room: number): number => {
    let wanted = 0;
    for (let i = 0; i < catalog.loans.length; i++) {
      if (takenOver[i] || !pick(i)) continue;
      for (let t = 0; t < T; t++) wanted += (volume[i * T + t] as number) * weight(i);
    }
    // Nothing wanted, or all of it within the room: nothing to hold (the room may be below nothing, where the bank already stands past it).
    if (!(wanted > 0) || !(wanted > room)) return 0;
    const keep = Math.max(0, room) / wanted;
    let cut = 0;
    for (let i = 0; i < catalog.loans.length; i++) {
      if (takenOver[i] || !pick(i)) continue;
      for (let t = 0; t < T; t++) {
        const row = i * T + t;
        const was = volume[row] as number;
        const now = Math.floor(was * keep);
        volume[row] = now;
        cut += was - now;
      }
    }
    return cut;
  };
  const once = () => 1;
  if (creditHold) note('creditQuality',holdRows(()=>true, once, 0));

  // ---- Construction and commercial real estate, at most the cap's multiple of the guidance on total capital ----
  const owed = owedByProduct(catalog, grid, matched);
  let construction = 0;
  let property = 0;
  for (let i = 0; i < catalog.loans.length; i++) {
    if (model.inConstruction[i] === 1) construction += owed[i] as number;
    if (model.inCommercialRealEstate[i] === 1) property += owed[i] as number;
  }
  const capital = Math.max(0, position.totalCapital);
  note('construction', holdRows((i) => model.inConstruction[i] === 1, once, gate.concentrationCap * guidance.construction.ofCapital * capital - construction));
  note('commercialRealEstate', holdRows((i) => model.inCommercialRealEstate[i] === 1, once, gate.concentrationCap * guidance.commercialRealEstate.ofCapital * capital - property));

  // ---- Every product the area runs, to what the risk-based targets leave of risk-weighted assets ----
  // A risk-based target is not judged while nothing is at risk (`targetsMissed`).
  if (position.riskWeightedAssets > 0) {
    const room = capitalRoom(position, targets).byTarget;
    const binding: GateHold = room.cet1 <= room.total ? 'cet1' : 'total';
    note(binding, holdRows(() => true, (i) => catalog.loanRiskWeight[i] as number, Math.min(room.cet1, room.total) - reservedRwa));
  }
  return { held, by };
}
