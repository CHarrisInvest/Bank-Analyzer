/**
 * What is left of the Phase 2 stand-in for how the business cycle reaches a bank
 * (23_roadmap.md, Phase 2): loan demand falls with the output gap, for a bank in no county
 * market and for the banks' books that are no county market. Losses are the credit model's
 * (Phase 4), and the county loan markets have their own drivers.
 */
import { exp } from '../core/dmath';
import type { MacroState } from '../macro/state';
import type { Catalog } from './catalog';

export interface CycleEffects {
  /** Multiplies loan applications. */
  readonly demandMultiple: number;
}

/** No cycle: what a game with a frozen economy runs on. */
export const NO_CYCLE: CycleEffects = { demandMultiple: 1 };

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

export function cycleEffects(catalog: Catalog, macro: MacroState | null): CycleEffects {
  if (!macro) return NO_CYCLE;
  const { cycle } = catalog.config.standin;
  const { at } = catalog.macro.layout;
  return {
    demandMultiple: clamp(exp(cycle.demandPerOutputGap * (macro.values[at.outputGap] as number)), cycle.lowestDemandMultiple, cycle.highestDemandMultiple),
  };
}
