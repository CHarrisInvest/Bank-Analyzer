import { useCallback, useEffect, useState } from 'react';
import { SAVE_VERSION, type SaveIdentity } from '@denovo/data-schema';
import { engine } from '../engine/client';
import { gameDataIfAvailable } from '../data/use-game-data';
import { useGame } from './game';
import { listSaves, onSavesChanged, type SaveInfo } from '../persist/db';

function compatibility(info: SaveInfo, now: SaveIdentity | null) {
  const prior = info.identity;
  if (info.saveVersion && info.saveVersion > SAVE_VERSION) return 'Newer build. Export to keep this file.';
  if (!prior || info.saveVersion !== SAVE_VERSION) return 'Earlier build. Export to keep this file.';
  if (!now) return 'Compatibility unchecked';
  if (prior.rules !== now.rules || prior.config !== now.config) return 'Incompatible game rules';
  if (prior.dataVersion !== now.dataVersion || prior.economy !== now.economy || prior.markets !== now.markets) return 'Incompatible starting data';
  return 'Compatible';
}

/** The saves in this browser. `null` while reading; `failed` when the browser will not store any. */
export function useSaves(): { saves: readonly (SaveInfo & { compatibility: string })[] | null; failed: boolean; refresh: () => void; remove: (id: number) => Promise<void> } {
  const [saves, setSaves] = useState<readonly SaveInfo[] | null>(null);
  const [failed, setFailed] = useState(false);
  const refresh = useCallback(() => {
    listSaves().then(
      (list) => {
        setSaves(list);
        setFailed(false);
      },
      () => {
        setSaves([]);
        setFailed(true);
      },
    );
  }, []);
  // Back navigation can reach the title while the active game is still saving.
  const savedId = useGame((s) => s.savedId);
  useEffect(refresh, [refresh, savedId]);
  // Another tab may save or delete while this list stands: it is read again when told of it, and on coming back.
  useEffect(() => {
    const shown = () => { if (!document.hidden) refresh(); };
    const off = onSavesChanged(refresh);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', shown);
    return () => {
      off();
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', shown);
    };
  }, [refresh]);
  const remove = useCallback(
    async (id: number) => {
      try {
        await useGame.getState().removeSave(id);
      } catch {
        useGame.getState().report('The save could not be deleted. Check browser storage and try again.');
      }
      refresh();
    },
    [refresh],
  );
  const [identity, setIdentity] = useState<SaveIdentity | null>(null);
  const check = saves?.some(s => s.identity) ?? false;
  useEffect(() => {
    if (!check) return;
    let current = true;
    void gameDataIfAvailable().then(data => data ? engine().identity() : null)
      .then(value => { if (current) setIdentity(value); }, () => { if (current) setIdentity(null); });
    return () => { current = false; };
  }, [check]);
  return { saves: saves?.map(s => ({ ...s, compatibility: compatibility(s, identity) })) ?? null, failed, refresh, remove };
}
