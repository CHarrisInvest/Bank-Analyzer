import { transfer, wrap, type Remote } from 'comlink';
import type { ForecastApi } from './api';
import { engine } from './client';

export type ForecastClient = Remote<ForecastApi>;

let client: ForecastClient | null = null;
/** The revision of the game the worker was last handed, and the hand-over in progress. */
let sent: number | null = null;
let sending: { revision: number; done: Promise<void> } | null = null;

function worker(): ForecastClient {
  if (!client) {
    client = wrap<ForecastApi>(new Worker(new URL('../workers/forecast.worker.ts', import.meta.url), { type: 'module', name: 'de-novo-forecast' }));
  }
  return client;
}

/**
 * The forecast worker, holding the game as it stands at `revision`. The game is handed over as
 * a save file the first time it is needed after a change; later calls at the same revision reuse it.
 */
export async function forecaster(revision: number): Promise<ForecastClient> {
  const target = worker();
  if (sent === revision) return target;
  if (sending?.revision !== revision) {
    const done = (async () => {
      const bytes = await engine().forecastSnapshot();
      await target.setGame(transfer(bytes, [bytes.buffer]), revision);
      sent = revision;
    })();
    sending = { revision, done };
    // A failed hand-over is tried again by the next caller.
    done.catch(() => undefined).finally(() => {
      if (sending?.done === done) sending = null;
    });
  }
  await sending.done;
  return target;
}

/** Drops the worker's copy when the game is closed. */
export function forgetForecastGame(): void {
  sent = null;
  if (client) void client.clearGame();
}
