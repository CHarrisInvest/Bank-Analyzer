import { wrap, type Remote } from 'comlink';
import type { EngineApi } from './api';

export type EngineClient = Remote<EngineApi>;

let client: EngineClient | null = null;
let failureHandler: (() => void) | null = null;

export function onEngineFailure(handler: () => void): void {
  failureHandler = handler;
}

/** A dead live worker cannot resume from a partial month. Settle the command queue
 * and require reload from storage, including for requests arriving after the error. */
export function engine(): EngineClient {
  if (client) return client;
  const worker = new Worker(new URL('../workers/engine.worker.ts', import.meta.url), { type: 'module', name: 'de-novo-engine' });
  const remote = wrap<EngineApi>(worker);
  const pending = new Set<(error: Error) => void>();
  let stopped: Error | null = null;
  const failed = () => {
    if (stopped) return;
    stopped = new Error('The game engine stopped. Reload to open a saved game.');
    worker.terminate();
    for (const reject of pending) reject(stopped);
    pending.clear();
    failureHandler?.();
  };
  worker.addEventListener('error', failed);
  worker.addEventListener('messageerror', failed);
  client = new Proxy(remote, {
    get(target, key) {
      if (typeof key !== 'string' || key === 'then') return Reflect.get(target, key);
      return (...args: unknown[]) => new Promise((resolve, reject) => {
        if (stopped) return reject(stopped);
        pending.add(reject);
        Promise.resolve().then(() => Reflect.apply(Reflect.get(target, key), target, args))
          .then(resolve, reject).finally(() => pending.delete(reject));
      });
    },
  });
  return client;
}
