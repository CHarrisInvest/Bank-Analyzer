import { useCallback, useEffect, useState } from 'react';
import { useGame } from './game';
import { listSaves, type SaveInfo } from '../persist/db';

/** The saves in this browser. `null` while reading; `failed` when the browser will not store any. */
export function useSaves(): { saves: readonly SaveInfo[] | null; failed: boolean; refresh: () => void; remove: (id: number) => Promise<void> } {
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
  return { saves, failed, refresh, remove };
}
