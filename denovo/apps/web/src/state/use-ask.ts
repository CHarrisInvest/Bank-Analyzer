import { useEffect, useState } from 'react';
import { engine, type EngineClient } from '../engine/client';
import { useGame } from './game';

const SETTLE_MS = 200;

export interface Answer<T> {
  /** Null while there is nothing to ask, or nothing has come back yet. */
  readonly value: T | null;
  readonly pending: boolean;
}

/**
 * A figure the engine reckons for a draft, asked for once the draft has settled: what a hedge
 * not yet ordered would do to the measures of interest-rate risk, what a rule not yet in force
 * would order. `key` says what is asked (the draft, as text); an empty key asks nothing. The
 * last answer stays on screen while the next is on its way.
 */
export function useAsk<T>(ask: (client: EngineClient) => Promise<T>, key: string): Answer<T> {
  const revision = useGame((s) => s.revision);
  const [state, setState] = useState<Answer<T>>({ value: null, pending: false });
  useEffect(() => {
    if (!key) {
      setState({ value: null, pending: false });
      return;
    }
    let current = true;
    setState((s) => ({ value: s.value, pending: true }));
    const timer = setTimeout(() => {
      ask(engine()).then(
        (value) => {
          if (current) setState({ value, pending: false });
        },
        // No figure is better than one that never finishes calculating.
        () => {
          if (current) setState({ value: null, pending: false });
        },
      );
    }, SETTLE_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
    // `ask` is a fresh closure every render; what it reads is named by `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, revision]);
  return state;
}
