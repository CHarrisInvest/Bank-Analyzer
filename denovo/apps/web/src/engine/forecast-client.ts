import { transfer, wrap, type Remote } from 'comlink';
import type { MacroInitialState } from '@denovo/data-schema';
import type { EngineAssets } from '@denovo/sim';
import type { ForecastApi } from './api';
import { engine } from './client';

export type ForecastClient = Remote<ForecastApi>;
let client: ForecastClient | null = null;
let data: Parameters<ForecastApi['setStartingData']> | null = null;
let dataSent: Promise<void> | null = null;
let snapshot: { revision: number; ready: Promise<void> } | null = null;
const pending = new Set<(error: Error) => void>();

function worker(): ForecastClient {
  if (!client) {
    const thread = new Worker(new URL('../workers/forecast.worker.ts', import.meta.url), { type: 'module', name: 'de-novo-forecast' });
    const target = wrap<ForecastApi>(thread);
    const failed = () => {
      if (client !== target) return;
      thread.terminate();
      client = null;
      snapshot = null;
      dataSent = null;
      for (const reject of pending) reject(new Error('The forecast worker stopped.'));
      pending.clear();
    };
    thread.addEventListener('error', failed);
    thread.addEventListener('messageerror', failed);
    client = target;
  }
  return client;
}

export function giveForecasterData(macro: MacroInitialState, industry: NonNullable<EngineAssets['industry']> | null, markets: NonNullable<EngineAssets['markets']> | null): void {
  forgetForecastGame();
  data = industry && markets ? [macro, industry, markets] : null;
  dataSent = null;
}

/** One handover per revision. Check identity before installing bytes and before
 * dispatching the query. A late snapshot must never replace a newer bank. */
async function query<T>(revision: number, ask: (target: ForecastClient) => Promise<T>): Promise<T> {
  if (snapshot && revision < snapshot.revision) throw new Error('The forecast has been superseded.');
  const target = worker();
  if (snapshot?.revision !== revision) {
    const send = async () => {
      if (data) await (dataSent ??= target.setStartingData(...data));
      const bytes = await engine().forecastSnapshot(revision);
      if (snapshot !== entry) throw new Error('The forecast has been superseded.');
      await target.setGame(transfer(bytes, [bytes.buffer]), revision);
    };
    const entry = { revision, ready: send() };
    snapshot = entry;
    entry.ready.catch(() => {
      if (snapshot === entry) {
        snapshot = null;
        dataSent = null;
      }
    });
  }
  const requested = snapshot;
  await requested.ready;
  if (snapshot !== requested) throw new Error('The forecast has been superseded.');
  const result = await ask(target);
  if (snapshot !== requested) throw new Error('The forecast has been superseded.');
  return result;
}

/** Comlink calls alone never settle after a worker error. Allow a new request to start fresh. */
export function askForecaster<T>(revision: number, ask: (target: ForecastClient) => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    pending.add(reject);
    void query(revision, ask).then(resolve, reject).finally(() => pending.delete(reject));
  });
}

export function forgetForecastGame(): void {
  for (const reject of pending) reject(new Error('The forecast has been superseded.'));
  pending.clear();
  snapshot = null;
  if (client) void Promise.resolve(client.clearGame()).catch(() => undefined);
}
