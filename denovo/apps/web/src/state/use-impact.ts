import type { DecisionPatch, ImpactView } from '@denovo/sim';
import { useEffect, useState } from 'react';
import { forecaster } from '../engine/forecast-client';
import { useGame } from './game';

const SETTLE_MS = 200;

export interface Impact {
  /** Null when there is nothing to preview or the patch is not valid. */
  readonly view: ImpactView | null;
  readonly pending: boolean;
}

/** The projected effect of a draft change, asked of the forecast worker once the draft has settled. */
export function useImpact(patch: DecisionPatch | null): Impact {
  const revision = useGame((s) => s.revision);
  const key = patch ? JSON.stringify(patch) : '';
  const [state, setState] = useState<Impact>({ view: null, pending: false });
  useEffect(() => {
    if (!key) {
      setState({ view: null, pending: false });
      return;
    }
    let current = true;
    setState((s) => ({ view: s.view, pending: true }));
    const timer = setTimeout(() => {
      void forecaster(revision)
        .then((worker) => worker.previewImpact(JSON.parse(key) as DecisionPatch))
        .then(
          (view) => {
            if (current) setState({ view, pending: false });
          },
          // No projection is better than one that never finishes calculating.
          () => {
            if (current) setState({ view: null, pending: false });
          },
        );
    }, SETTLE_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [key, revision]);
  return state;
}
