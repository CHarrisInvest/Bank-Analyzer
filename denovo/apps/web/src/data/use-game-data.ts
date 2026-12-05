import { useEffect, useState } from 'react';
import { DataError, loadGameData, type GameData } from './assets';

let pending: Promise<GameData> | null = null;

/** The data folder the app is served with. */
const fetchAsset = (path: string) => fetch(`${import.meta.env.BASE_URL}data/${path}`, { cache: 'no-cache' });

export type GameDataState = { readonly status: 'loading' } | { readonly status: 'ready'; readonly data: GameData } | { readonly status: 'failed'; readonly path: string | null; readonly message: string };

/** The new-game data, loaded once per visit. A failed load is tried again on the next mount. */
export function useGameData(): GameDataState {
  const [state, setState] = useState<GameDataState>({ status: 'loading' });
  useEffect(() => {
    let current = true;
    pending ??= loadGameData(fetchAsset);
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
