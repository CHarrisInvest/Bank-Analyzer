/**
 * Phase 2 stand-in for how the business cycle reaches the bank (23_roadmap.md, Phase 2): loan
 * losses rise with unemployment and loan demand falls with the output gap. The credit model of
 * Phase 4 and the market model of Phase 3 replace this; until then it keeps a recession from
 * passing the bank by, and gives the adverse scenarios of the forecast something to show.
 */
import { exp } from '../core/dmath';
import type { MacroState } from '../macro/state';
import type { Catalog } from './catalog';

export interface CycleEffects {
  /** Multiplies every product's through-the-cycle charge-off rate. */
  readonly lossMultiple: number;
  /** Multiplies the loss rate the allowance is built on: part of the way to `lossMultiple`. */
  readonly allowanceMultiple: number;
  /** Multiplies loan applications. */
  readonly demandMultiple: number;
}

/** No cycle: what a game with a frozen economy runs on. */
export const NO_CYCLE: CycleEffects = { lossMultiple: 1, allowanceMultiple: 1, demandMultiple: 1 };

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

export function cycleEffects(catalog: Catalog, macro: MacroState | null): CycleEffects {
  if (!macro) return NO_CYCLE;
  const { cycle } = catalog.config.standin;
  const { at } = catalog.macro.layout;
  const slack = (macro.values[at.unemploymentRate] as number) - (macro.values[at.nairu] as number);
  const lossMultiple = clamp(1 + cycle.lossPerUnemploymentGap * slack, cycle.lowestLossMultiple, cycle.highestLossMultiple);
  return {
    lossMultiple,
    allowanceMultiple: 1 + cycle.allowanceShare * (lossMultiple - 1),
    demandMultiple: clamp(exp(cycle.demandPerOutputGap * (macro.values[at.outputGap] as number)), cycle.lowestDemandMultiple, cycle.highestDemandMultiple),
  };
}
