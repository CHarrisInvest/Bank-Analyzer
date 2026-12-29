import { savesConfig } from '@denovo/config';
import { within } from '../within';

/**
 * One writer for each game: two tabs that play the same one would save over each other. The tab
 * that has a game open holds the browser's lock of its name, which goes with the tab however it
 * is closed. `unwatched` where the browser has no locks: nothing then keeps a second tab out.
 */
export interface Claim {
  readonly standing: 'held' | 'taken' | 'unwatched';
  release(): void;
}

const UNWATCHED: Claim = { standing: 'unwatched', release: () => undefined };

/** Asks for a game. `take` takes it from the tab that has it; `lost` is told when another tab takes it from this one. */
export async function claimGame(gameId: string, take: boolean, lost: () => void): Promise<Claim> {
  if (typeof navigator === 'undefined' || !('locks' in navigator)) return UNWATCHED;
  const asked = new Promise<Claim>((resolve, reject) => {
    let holds = false;
    navigator.locks.request(`de-novo-game:${gameId}`, take ? { steal: true } : { ifAvailable: true }, (lock) => {
      if (!lock) {
        resolve({ standing: 'taken', release: () => undefined });
        return undefined;
      }
      holds = true;
      return new Promise<void>((free) => resolve({ standing: 'held', release: () => { holds = false; free(); } }));
    }).catch((error: unknown) => {
      if (holds) lost();
      else reject(error instanceof Error ? error : new Error('The browser refused the lock.'));
    });
  });
  // A page the browser refuses locks to is played as where there are none.
  return within(savesConfig.waits.storageSeconds, asked, 'The browser does not answer.').catch(() => UNWATCHED);
}
