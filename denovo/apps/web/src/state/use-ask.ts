import { useEffect, useMemo, useState } from 'react';
import { engine, type EngineClient } from '../engine/client';
import { useGame } from './game';

export interface Answer<T> {
  readonly value: T | null;
  readonly pending: boolean;
  readonly failed: boolean;
  readonly retry: () => void;
}

/** A new request hides its predecessor at render time, even during debounce.
 * An empty key disables the request. Identity also separates A → B → A edits. */
export function useProjection<T>(ask: (revision: number) => Promise<T>, key: string, delay = 0): Answer<T> {
  const revision = useGame((s) => s.revision);
  const game = useGame((s) => s.gameId);
  const [attempt, setAttempt] = useState(0);
  const retry = () => setAttempt(n => n + 1);
  const request = useMemo(() => ({ game, revision, key, attempt }), [game, revision, key, attempt]);
  const [result, setResult] = useState<{ request: typeof request; value: T | null; failed: boolean } | null>(null);
  useEffect(() => {
    if (!request.key) return;
    let current = true;
    const run = async () => {
      try {
        const value = await ask(request.revision);
        if (current) setResult({ request, value, failed: false });
      } catch {
        if (current) setResult({ request, value: null, failed: true });
      }
    };
    const timer = delay ? setTimeout(() => void run(), delay) : undefined;
    if (!delay) void run();
    return () => {
      current = false;
      clearTimeout(timer);
    };
    // The caller includes every input of its fresh closure in the request key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request, delay]);
  return result?.request === request
    ? { value: result.value, pending: false, retry, failed: result.failed }
    : { value: null, pending: Boolean(key), retry, failed: false };
}

/** The same answer with the last one kept in its place while the next is on its way: a panel taken away between the two would lose what it has just said, and the focus with it. */
export function useKept<T>(answer: Answer<T>): Answer<T> {
  const [last, keep] = useState<T | null>(null);
  useEffect(() => {
    if (answer.value !== null) keep(() => answer.value);
  }, [answer.value]);
  return { ...answer, value: answer.value ?? last };
}

export function useAsk<T>(ask: (client: EngineClient) => Promise<T>, key: string, delay = 200): Answer<T> {
  return useProjection(() => ask(engine()), key, delay);
}
