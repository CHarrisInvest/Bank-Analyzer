import { useEffect, useState } from 'react';
import { engine, type EngineClient } from '../engine/client';
import { useGame } from './game';

/**
 * A read model from the engine, asked for again whenever the game changes or `deps` do. The
 * previous value stays on screen while the next one is on its way.
 */
export function useView<T>(ask: (client: EngineClient) => Promise<T>, deps: readonly unknown[]): T | null {
  const revision = useGame((s) => s.revision);
  const [value, setValue] = useState<T | null>(null);
  useEffect(() => {
    let current = true;
    void ask(engine()).then((next) => {
      if (current) setValue(next);
    });
    return () => {
      current = false;
    };
    // `ask` is a fresh closure every render; what it reads is listed in `deps`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revision, ...deps]);
  return value;
}
