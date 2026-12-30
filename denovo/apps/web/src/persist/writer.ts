import { savesConfig } from '@denovo/config';
import { within } from '../within';

/**
 * One writer for each game: two tabs that play the same one would save over each other. The tab
 * that has a game open holds the browser's lock of its name, which goes with the tab however it
 * is closed. `unwatched` where the browser has no locks: nothing then keeps a second tab out.
 */
export interface Claim {
  readonly standing: 'held' | 'taken' | 'unwatched';
  /** Another tab has taken it since, which can be before the game it is for is on screen. */
  lost(): boolean;
  release(): void;
}

const claimed = (standing: Claim['standing']): Claim => ({ standing, lost: () => false, release: () => undefined });

/** Asks for a game. `take` takes it from the tab that has it; `heard` is told when another tab takes it from this one. */
export async function claimGame(gameId: string, take: boolean, heard: () => void): Promise<Claim> {
  if (typeof navigator === 'undefined' || !('locks' in navigator)) return claimed('unwatched');
  const asked = new Promise<Claim>((resolve, reject) => {
    let holds = false, gone = false;
    const waits = new AbortController();
    const ask = (options: LockOptions) => navigator.locks.request(`de-novo-game:${gameId}`, options, (lock) => {
      if (!lock) {
        // A tab just closed can be gone before the browser lets go of its lock. One that is there
        // answers at once and has the game; where none does, its lock is waited for that long.
        ask({ signal: waits.signal });
        void askStanding(gameId).then(() => waits.abort());
        return undefined;
      }
      holds = true;
      return new Promise<void>((free) => resolve({ standing: 'held', lost: () => gone, release: () => { holds = false; free(); } }));
    }).catch((error: unknown) => {
      if (!holds && waits.signal.aborted) return resolve(claimed('taken'));
      if (!holds) return reject(error instanceof Error ? error : new Error('The browser refused the lock.'));
      gone = true;
      heard();
    });
    ask(take ? { steal: true } : { ifAvailable: true });
  });
  try {
    return await within(savesConfig.waits.storageSeconds, asked, 'The browser does not answer.');
  } catch {
    // Played as where there are no locks. One given after all is let go of.
    asked.then((late) => late.release(), () => undefined);
    return claimed('unwatched');
  }
}

/** Where a tab stands in its game: the month about to be played, and the save it is at, if it is at one. */
export interface Standing {
  readonly gameId: string;
  readonly month: string;
  readonly stateHash: string | null;
}
type Word = { readonly ask: string } | { readonly at: Standing };
/** How long a tab asked where it stands may take. One the browser has put to sleep does not answer at all. */
const ANSWER_MS = 700;
const channel = () => new BroadcastChannel('de-novo-games');

/** Answers other tabs that ask where this one stands. */
export function tellStanding(standing: () => Standing | null): void {
  if (typeof BroadcastChannel !== 'function') return;
  const talk = channel();
  talk.addEventListener('message', ({ data }: MessageEvent<Word>) => {
    const at = 'ask' in data ? standing() : null;
    if (at && 'ask' in data && at.gameId === data.ask) talk.postMessage({ at } satisfies Word);
  });
}

/** Asks the tab that has a game open where it stands. Null where none answers. */
export function askStanding(gameId: string): Promise<Standing | null> {
  if (typeof BroadcastChannel !== 'function') return Promise.resolve(null);
  return new Promise((resolve) => {
    const talk = channel();
    const end = (at: Standing | null) => {
      clearTimeout(timer);
      talk.close();
      resolve(at);
    };
    const timer = setTimeout(() => end(null), ANSWER_MS);
    talk.addEventListener('message', ({ data }: MessageEvent<Word>) => {
      if ('at' in data && data.at.gameId === gameId) end(data.at);
    });
    talk.postMessage({ ask: gameId } satisfies Word);
  });
}
