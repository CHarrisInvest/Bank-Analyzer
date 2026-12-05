import { useCallback, useEffect, useState } from 'react';
import { deleteSave, listSaves, type SaveInfo } from '../persist/db';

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
  useEffect(refresh, [refresh]);
  const remove = useCallback(
    async (id: number) => {
      await deleteSave(id);
      refresh();
    },
    [refresh],
  );
  return { saves, failed, refresh, remove };
}
