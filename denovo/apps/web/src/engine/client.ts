import { wrap, type Remote } from 'comlink';
import type { EngineApi } from './api';

export type EngineClient = Remote<EngineApi>;

let client: EngineClient | null = null;

/** The engine, started on first use. */
export function engine(): EngineClient {
  if (!client) {
    const worker = new Worker(new URL('../workers/engine.worker.ts', import.meta.url), { type: 'module', name: 'de-novo-engine' });
    client = wrap<EngineApi>(worker);
  }
  return client;
}
