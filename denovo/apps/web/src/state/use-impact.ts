import type { BusinessImpact, DecisionPatch, ImpactView } from '@denovo/sim';
import { useState } from 'react';
import type { ImpactYears } from '../engine/api';
import { askForecaster } from '../engine/forecast-client';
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
  /** How far ahead is shown, on a screen that lets the player choose. */
  readonly horizon?: { readonly years: ImpactYears; readonly show: (years: ImpactYears) => void };
}

/** What a refusal says that gives no reason of its own. */
export const REFUSED = 'Something on this screen is outside what the bank allows. Check the entries marked, or put them back as they were.';

/**
 * Preview only the settled draft, against this revision's applied decisions. `fiveYears`: the screen offers five years beside
 * the usual one, for what takes longer than a year to pay (a new business). A draft of another horizon or another game never
 * shows: each is a request of its own (`useProjection`).
 */
export function useImpact(patch: DecisionPatch | null, fiveYears = false): Impact {
  const [years, show] = useState<ImpactYears>(1);
  const { value, pending, failed, retry } = useProjection(
    (revision) => askForecaster(revision, (worker) => worker.previewImpact(patch ?? {}, years)),
    patch ? JSON.stringify([years, patch]) : '', 200,
  );
  return {
    view: value?.impact ?? null,
    pending,
    refused: value && value.issues.length > 0 ? (refusalText(value.issues) ?? REFUSED) : null,
    businesses: value?.businesses ?? null,
    ...(fiveYears ? { horizon: { years, show } } : {}),
    ...(failed ? { retry } : {}),
  };
}
