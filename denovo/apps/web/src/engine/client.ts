import { wrap, type Remote } from 'comlink';
import type { EngineApi } from './api';

export type EngineClient = Remote<EngineApi>;

let client: EngineClient | null = null;
let failureHandler: (() => void) | null = null;

/**
 * Registers what to do when the worker itself fails (its script does not load, or it throws
 * outside a call). Calls already waiting on it never answer, so the app has to say so.
 */
export function onEngineFailure(handler: () => void): void {
  failureHandler = handler;
}

/** The engine, started on first use. */
export function engine(): EngineClient {
  if (!client) {
    const worker = new Worker(new URL('../workers/engine.worker.ts', import.meta.url), { type: 'module', name: 'de-novo-engine' });
    worker.addEventListener('error', () => failureHandler?.());
    worker.addEventListener('messageerror', () => failureHandler?.());
    client = wrap<EngineApi>(worker);
  }
  return client;
}
