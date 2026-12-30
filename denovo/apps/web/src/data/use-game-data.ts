import { useEffect, useState } from 'react';
import { engine } from '../engine/client';
import { giveForecasterData } from '../engine/forecast-client';
import { DataError, loadGameData, type GameData } from './assets';

let pending: Promise<GameData> | null = null;

/** The data folder the app is served with. */
const fetchAsset = (path: string) => fetch(`${import.meta.env.BASE_URL}data/${path}`, { cache: 'no-cache' });

export type GameDataState = { readonly status: 'loading' } | { readonly status: 'ready'; readonly data: GameData } | { readonly status: 'failed'; readonly path: string | null; readonly message: string };

const toEngine = (data: GameData) => engine().setStartingData(data.macro, data.regional ?? undefined, data.industry ?? undefined, data.markets ?? undefined, data.dataVersion);

/** Reads the data and hands the engine the part it starts from. */
async function load(): Promise<GameData> {
  const data = await loadGameData(fetchAsset);
  await toEngine(data);
  // The forecast worker reads the same banks and markets to know the bank's place in them; it is handed them when it starts.
  giveForecasterData(data.macro, data.industry, data.markets);
  return data;
}

/** The data if it can be read, for callers that can do without it; null when it cannot. */
export async function gameDataIfAvailable(): Promise<GameData | null> {
  pending ??= load();
  try {
    return await pending;
  } catch {
    pending = null;
    return null;
  }
}

/** Hands an engine started again the data the one before it had. Nothing is read twice, and what was never read is left to whoever asks for it. */
export async function giveEngineDataAgain(): Promise<void> {
  const held = pending;
  if (!held) return;
  const data = await held.catch(() => null);
  if (data) await toEngine(data);
}

/** The new-game data, loaded once per visit. A failed load is tried again on the next mount. */
export function useGameData(): GameDataState {
  const [state, setState] = useState<GameDataState>({ status: 'loading' });
  useEffect(() => {
    let current = true;
    pending ??= load();
    pending.then(
      (data) => {
        if (current) setState({ status: 'ready', data });
      },
      (error: unknown) => {
        pending = null;
        if (current) setState({ status: 'failed', path: error instanceof DataError ? error.path : null, message: error instanceof Error ? error.message : 'The data could not be read.' });
      },
    );
    return () => {
      current = false;
    };
  }, []);
  return state;
}
