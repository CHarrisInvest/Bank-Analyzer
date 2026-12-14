import type { DecisionPatch, ImpactView } from '@denovo/sim';
import { askForecaster } from '../engine/forecast-client';
import { useProjection } from './use-ask';

export interface Impact {
  readonly view: ImpactView | null;
  readonly pending: boolean;
  readonly retry?: () => void;
}

/** Preview only the settled draft, against this revision's applied decisions. */
export function useImpact(patch: DecisionPatch | null): Impact {
  const { value, pending, failed, retry } = useProjection(
    (revision) => askForecaster(revision, (worker) => worker.previewImpact(patch ?? {})),
    patch ? JSON.stringify(patch) : '', 200,
  );
  return { view: value, pending, ...(failed ? { retry } : {}) };
}
