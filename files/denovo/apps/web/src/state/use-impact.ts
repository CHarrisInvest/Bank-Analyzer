import type { BusinessImpact, DecisionPatch, ImpactView } from '@denovo/sim';
import { useState } from 'react';
import type { ImpactAnswer, ImpactYears, LaunchAnswer, LaunchDraft } from '../engine/api';
import { engine } from '../engine/client';
import { askForecaster, type ForecastClient } from '../engine/forecast-client';
import { refusalText } from '../labels';
import { useProjection } from './use-ask';

export interface Impact {
  readonly view: ImpactView | null;
  readonly pending: boolean;
  readonly retry?: () => void;
  /** Why the game would refuse the draft as it is, in words. */
  readonly refused?: string | null;
  /** The lines of business the draft moves, and what is taken for granted of those not open yet. */
  readonly businesses?: BusinessImpact | null;
  /** The orders that open a business being started, which the projection signs and the player has yet to. */
  readonly launch?: LaunchAnswer['launch'];
  /** How far ahead is shown, on a screen that lets the player choose. */
  readonly horizon?: { readonly years: ImpactYears; readonly show: (years: ImpactYears) => void };
}

/** What a refusal says that gives no reason of its own. */
export const REFUSED = 'Something on this screen is outside what the bank allows. Check the entries marked, or put them back as they were.';

function useProjected<A extends ImpactAnswer>(ask: (worker: ForecastClient, years: ImpactYears) => Promise<A>, draft: string, fiveYears: boolean): Impact & { readonly answer: A | null } {
  const [years, show] = useState<ImpactYears>(1);
  const { value, pending, failed, retry } = useProjection((revision) => askForecaster(revision, (worker) => ask(worker, years)), draft ? JSON.stringify([years, draft]) : '', 200);
  return {
    answer: value,
    view: value?.impact ?? null,
    pending,
    refused: value && value.issues.length > 0 ? (refusalText(value.issues) ?? REFUSED) : null,
    businesses: value?.businesses ?? null,
    ...(fiveYears ? { horizon: { years, show } } : {}),
    ...(failed ? { retry } : {}),
  };
}

/**
 * Preview only the settled draft, against this revision's applied decisions. `fiveYears`: the screen offers five years beside
 * the usual one, for what takes longer than a year to pay (a new business). A draft of another horizon or another game never
 * shows: each is a request of its own (`useProjection`).
 */
export function useImpact(patch: DecisionPatch | null, fiveYears = false): Impact {
  return useProjected((worker, years) => worker.previewImpact(patch ?? {}, years), patch ? JSON.stringify(patch) : '', fiveYears);
}

/** The same of a launch, carried to its opening and past it. The forecast worker has no other banks: it is handed those the business would face. */
export function useLaunchImpact(launch: LaunchDraft | null): Impact {
  const { answer, ...impact } = useProjected(async (worker, years) => worker.previewLaunch(launch as LaunchDraft, years, await engine().launchRivals((launch as LaunchDraft).terms)), launch ? JSON.stringify(launch) : '', true);
  return { ...impact, launch: answer?.launch ?? null };
}
