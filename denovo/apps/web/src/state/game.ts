/** The open game as the UI holds it: the shell read model, a revision counter, and the actions. */
import type { AdvanceRequest, DecisionPatch, OrderRef, ValidationResult, WithdrawResult } from '@denovo/sim';
import { savesConfig } from '@denovo/config';
import { create } from 'zustand';
import type { LoadFailure, NewGameRequest, RecapView, Shell, Snapshot } from '../engine/api';
import { gameDataIfAvailable } from '../data/use-game-data';
import { engine, onEngineFailure } from '../engine/client';
import { forgetForecastGame } from '../engine/forecast-client';
import { saveMonth } from '../figures';
import { isUnsavable } from '../engine/unsavable';
import { LOAD_PROBLEMS, refusalText } from '../labels';
import { deleteSave, hasSave, latestAutosave, onSavesChanged, readSave, writeSave, type SaveInfo, type SaveRecord } from '../persist/db';
import { claimGame, type Claim } from '../persist/writer';
import { within } from '../within';

/** `unsavable`: the game could not open a save of this position again, so none was written. */
export type SaveState = 'idle' | 'deleted' | 'saving' | 'saved' | 'failed' | 'unsavable';

interface GameStore {
  readonly gameId: string | null;
  readonly shell: Shell | null;
  readonly revision: number;
  /** A month is being played. */
  readonly advancing: boolean;
  readonly recap: RecapView | null;
  /** True until the founding message has been read. */
  readonly founding: boolean;
  readonly autosave: SaveState;
  /** The local slot holding this revision, cleared on every accepted change. */
  readonly savedId: number | null;
  readonly switching: boolean;
  /** Another tab has taken this game over: nothing more is played or saved here. */
  readonly taken: boolean;
  /** False where the browser cannot tell that another tab has the game open. */
  readonly watched: boolean;
  /** Something went wrong that the player should know about, in plain words. */
  readonly problem: string | null;
  /** A save the player may go back to, offered beside the problem. */
  readonly offer: SaveInfo | null;
  /** The last save known to hold a position of this game: where the player can go back to when the one on screen cannot be kept. */
  readonly lastGood: SaveInfo | null;
  /** True from the end of a run of several months until its recap has been read. */
  readonly recapUnread: boolean;
  /** The apply action of a screen holding changes that are not in force yet, e.g. "Set deposit rates". */
  readonly pendingDraft: string | null;

  start(request: NewGameRequest): Promise<void>;
  /**
   * `discard` leaves the position on screen behind without saving it: the player has been asked.
   * A game another tab has open is `elsewhere`, until the player says to take it over here or to
   * open it as a game of its own.
   */
  open(saveId: number, options?: { readonly discard?: boolean; readonly elsewhere?: 'take' | 'copy' }): Promise<LoadFailure | 'gone' | 'elsewhere' | null>;
  /** Goes on with the position on screen as a game of its own, once another tab has taken over the one it was. */
  keepCopy(): Promise<void>;
  importFile(bytes: Uint8Array): Promise<LoadFailure | null>;
  close(discard?: boolean): Promise<boolean>;
  removeSave(id: number): Promise<void>;
  advance(request: AdvanceRequest): Promise<void>;
  submit(patch: DecisionPatch, expectedRevision?: number): Promise<ValidationResult>;
  /** Takes back an order signed for the month about to be played. A refusal is the caller's to show; null where the engine did not answer. */
  withdraw(order: OrderRef): Promise<WithdrawResult | null>;
  save(kind: 'auto' | 'manual', name?: string): Promise<boolean>;
  exportFile(): Promise<{ bytes: Uint8Array; fileName: string }>;
  dismissFounding(): void;
  dismissRecap(): void;
  dismissProblem(): void;
  /** Opens the save offered beside the problem. */
  takeOffer(): Promise<void>;
  /** Tells the player about a failure; screens call this when the engine does not answer. */
  report(problem: string): void;
  setPendingDraft(applyLabel: string | null): void;
}

/** How long after a month the autosave starts: long enough for the screen to ask the engine for the month's figures first. */
const AUTOSAVE_DELAY_MS = 400;

const newId = () => (typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now()}-${Math.round(Math.random() * 1e9)}`);

export const useGame = create<GameStore>((set, get) => {
  const reasonOf = (error: unknown) => (error instanceof Error ? error.message : '');

  /** Tells the player what went wrong, with a save to go back to where there is one. */
  const say = (problem: string, offer: SaveInfo | null = null) => set({ problem, offer });

  // Finish accepted commands in order. A switch closes admission before waiting for
  // these commands, so a late submit can neither escape the checkpoint nor hit the next bank.
  let commands = Promise.resolve();
  let submitting = 0;
  let decisionRevision: number | null = null;
  const enqueue = <T>(command: () => Promise<T>): Promise<T> => {
    const result = commands.then(command);
    commands = result.then(() => undefined, () => undefined);
    return result;
  };

  /** The player has been told that positions cannot be saved: not again until one has been. */
  let toldUnsavable = false;

  /** The game as a file. An engine that never answers must not hold the player: the wait ends in a refusal. */
  const pack = (savedAt: string) => within(savesConfig.waits.engineSeconds, engine().saveGame(savedAt), 'The game engine does not answer.');

  // One tab writes a game. The lock is held from before the game is on screen until another one is.
  let writer: Claim | null = null;
  const claim = async (gameId: string, take = false): Promise<Claim> => {
    const mine: Claim = await claimGame(gameId, take, () => {
      if (writer !== mine) return;
      cancelTimer();
      set({ taken: true, pendingDraft: null });
    });
    return mine;
  };
  const holds = (mine: Claim | null) => {
    if (writer !== mine) writer?.release();
    writer = mine;
    set({ taken: false, watched: mine?.standing !== 'unwatched' });
  };

  /** Whether the save of this position is still there: another tab can delete it, and one without locks can save over it. */
  const stillSaved = async (): Promise<boolean> => {
    const { savedId, lastGood } = get();
    try {
      return savedId !== null && await hasSave(savedId, lastGood?.stateHash);
    } catch {
      return false;
    }
  };
  /** Looks the save up again, and saves the position on screen again where it is gone. */
  const recheck = async () => {
    const { savedId, switching, taken } = get();
    if (savedId === null || switching || taken || await stillSaved()) return;
    if (get().savedId !== savedId || get().switching || get().taken) return;
    set({ savedId: null, lastGood: null, autosave: 'saving' });
    schedule();
  };

  // The worker can take seconds to compress a game. While IndexedDB writes that file
  // the player may already have played on. Only the exact revision written can say Saved.
  const write = async (kind: 'auto' | 'manual', name = ''): Promise<boolean> => {
    const { gameId, shell, revision, taken } = get();
    if (!gameId || !shell || taken) return false;
    let captured = revision;
    const auto = kind === 'auto';
    if (auto) set({ autosave: 'saving' });
    try {
      const savedAt = new Date().toISOString();
      const saved = await pack(savedAt);
      captured = saved.revision;
      if (get().taken) return false;
      const record = {
        gameId, kind, name, bankName: saved.bankName, charterNumber: shell.charterNumber,
        monthIndex: saved.monthIndex, year: saved.month.year, monthOfYear: saved.month.monthOfYear,
        status: saved.status, savedAt, stateHash: saved.stateHash, identity: saved.identity, saveVersion: saved.saveVersion,
      };
      const id = await writeSave({ ...record, bytes: saved.bytes });
      if (get().gameId === gameId) {
        set({ lastGood: { ...record, id, size: saved.bytes.byteLength } });
        toldUnsavable = false;
      }
      if (auto && get().gameId === gameId && get().revision === saved.revision) set({ savedId: id, autosave: 'saved' });
      return true;
    } catch (error) {
      if (get().gameId !== gameId || get().revision !== captured) return false;
      if (isUnsavable(error)) {
        set({ autosave: 'unsavable', savedId: null });
        if (!toldUnsavable) say(`${error.message} Nothing was written, and your earlier saves are as they were. You can play on, but no month is kept until one can be saved.`, get().lastGood);
        toldUnsavable = true;
      } else if (auto) set({ autosave: 'failed' });
      return false;
    }
  };

  let timer: ReturnType<typeof setTimeout> | null = null;
  let running: Promise<boolean> | null = null;
  const cancelTimer = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  const schedule = () => {
    if (timer !== null || running || get().switching || get().taken || get().autosave !== 'saving') return;
    timer = setTimeout(() => {
      timer = null;
      void autosave();
    }, AUTOSAVE_DELAY_MS);
  };
  const autosave = (): Promise<boolean> => {
    cancelTimer();
    running ??= write('auto').finally(() => {
      running = null;
      // A newer revision arrived during the write. Never retry a failed revision in a loop.
      schedule();
    });
    return running;
  };
  const changed = (snapshot: Snapshot) => {
    set({ ...snapshot, savedId: null, autosave: 'saving' });
    schedule();
  };

  // Called with commands held. Drain a delayed or in-flight write, then check the
  // actual revision still on screen. A failed write leaves the current game open.
  const checkpoint = async (force = false) => {
    cancelTimer();
    const pending = running;
    if (pending) {
      await pending;
      cancelTimer();
      if (get().autosave === 'failed' || get().autosave === 'unsavable') return false;
    }
    if (!get().shell || ((!force || pending) && await stillSaved())) return true;
    return (await autosave()) && get().savedId !== null;
  };
  const replace = async <T>(action: () => Promise<T>): Promise<T> => {
    if (get().switching) throw new Error('A game is already being opened or closed.');
    set({ switching: true });
    try {
      await commands;
      return await action();
    } finally {
      set({ switching: false });
      schedule();
    }
  };
  const keepCurrent = async () => {
    if (!(await checkpoint())) throw new Error(get().autosave === 'unsavable'
      ? 'This position cannot be saved, so opening another game would lose it. Go back to your last save, or leave without saving, in Settings.' :
      'The current game could not be saved. Retry or download a save file in Settings.');
  };
  const activate = (snapshot: Snapshot, gameId: string, founding: boolean, savedId: number | null, from: SaveInfo | null = null) => {
    decisionRevision = null;
    toldUnsavable = false;
    forgetForecastGame();
    set({
      ...snapshot, gameId, founding, savedId, autosave: savedId === null ? 'saving' : 'saved',
      recap: null, recapUnread: false, pendingDraft: null, problem: null, offer: null, lastGood: from,
    });
  };

  const infoOf = ({ bytes, ...record }: SaveRecord): SaveInfo => ({ ...record, id: record.id as number, size: bytes.byteLength });

  // Never try to serialize a partially played month. Give the last whole write a
  // chance to finish before looking up the newest recovery point.
  const restoreAutosave = async (): Promise<boolean> => {
    const { gameId } = get();
    if (!gameId) return false;
    cancelTimer();
    await running;
    cancelTimer();
    try {
      const { savedId } = get();
      const record = savedId === null ? await latestAutosave(gameId) : await readSave(savedId);
      if (!record?.id) return false;
      const outcome = await engine().loadGame(record.bytes);
      if (!outcome.ok) return false;
      activate(outcome.value, gameId, false, record.id, infoOf(record));
      return true;
    } catch {
      return false;
    }
  };

  /** Nothing is signed while a game is opened or closed, nor in one that another tab has taken over. */
  const refusesOrders = (): boolean => {
    if (get().taken) say('This game goes on in another tab, so nothing can be changed here.');
    return get().switching || get().taken || !get().shell;
  };

  /** Told by another tab, or found on coming back to this one: the save of this position may be gone. */
  if (typeof window !== 'undefined') {
    window.addEventListener('focus', () => void recheck());
    document.addEventListener('visibilitychange', () => { if (!document.hidden) void recheck(); });
    onSavesChanged(() => void recheck());
  }

  // An unload cannot await IndexedDB. Start early on backgrounding and let the
  // browser ask before abandoning an outstanding command or a failed write.
  if (typeof window !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && !get().switching && get().autosave === 'saving') void autosave();
    });
    window.addEventListener('beforeunload', (event) => {
      const { shell, savedId, advancing } = get();
      if (shell && (savedId === null || advancing || submitting)) {
        event.preventDefault();
        event.returnValue = true;
      }
    });
  }
  /** What is said once the engine has stopped, and said again to whatever is asked of it after: nothing else can be done until the page is reloaded. */
  let stopped: string | null = null;
  onEngineFailure(() => {
    cancelTimer();
    const committed = get().savedId !== null;
    stopped = committed
      ? 'The game engine stopped. Reload the page to reopen your last saved position. The interrupted action was not saved.'
      : 'The game engine stopped. Reload the page to open an earlier save if available. Unsaved changes may be lost.';
    set({
      advancing: false,
      autosave: committed ? 'saved' : 'failed',
      problem: stopped,
      offer: null,
    });
  });

  return {
    gameId: null,
    shell: null,
    revision: 0,
    advancing: false,
    switching: false,
    taken: false,
    watched: true,
    recap: null,
    founding: false,
    autosave: 'idle',
    savedId: null,
    problem: null,
    offer: null,
    lastGood: null,
    recapUnread: false,
    pendingDraft: null,

    start: (request) => replace(async () => {
      await keepCurrent();
      const gameId = newId();
      const founded = await engine().newGame(request);
      holds(await claim(gameId));
      activate(founded, gameId, true, null);
      await autosave();
    }),

    open: (saveId, { discard = false, elsewhere } = {}) => replace(async () => {
      // Read before rotation in case the selected point is about to roll off.
      const record = await readSave(saveId);
      if (!record) return 'gone';
      if (discard) {
        cancelTimer();
        await running;
      } else await keepCurrent();
      const gameId = elsewhere === 'copy' ? newId() : record.gameId;
      const mine = writer && !get().taken && get().gameId === gameId ? writer : await claim(gameId, elsewhere === 'take');
      if (mine.standing === 'taken') return 'elsewhere';
      try {
        const retained = gameId === record.gameId && await hasSave(saveId, record.stateHash);
        await gameDataIfAvailable();
        const outcome = await engine().loadGame(record.bytes);
        if (!outcome.ok) return outcome.code;
        holds(mine);
        activate(outcome.value, gameId, false, retained ? saveId : null, retained ? infoOf(record) : null);
        if (!retained) await autosave();
        return null;
      } finally {
        // The game on screen is still the one before.
        if (writer !== mine) mine.release();
      }
    }),

    keepCopy: () => replace(async () => {
      const gameId = newId();
      holds(await claim(gameId));
      set({ gameId, savedId: null, lastGood: null, autosave: 'saving' });
      await autosave();
    }),

    importFile: (bytes) => replace(async () => {
      await keepCurrent();
      await gameDataIfAvailable();
      const outcome = await engine().loadGame(bytes);
      if (!outcome.ok) return outcome.code;
      const gameId = newId();
      holds(await claim(gameId));
      activate(outcome.value, gameId, false, null);
      await autosave();
      return null;
    }),

    close: (discard = false) => replace(async () => {
      if (discard) {
        cancelTimer();
        await running;
      } else if (!(await checkpoint(true))) return false;
      await engine().closeGame();
      forgetForecastGame();
      holds(null);
      set({ gameId: null, shell: null, savedId: null, lastGood: null, recap: null, recapUnread: false, pendingDraft: null, founding: false, autosave: 'idle' });
      return true;
    }),

    advance(request) {
      const { shell, advancing, switching, taken } = get();
      if (!shell || advancing || switching || taken || shell.status !== 'active') return Promise.resolve();
      set({ advancing: true });
      return enqueue(async () => {
        try {
          // A failed month leaves no usable state in the worker. Protect decisions
          // before it starts, while uninterrupted runs of months still share a save.
          // Storage can be unavailable throughout a game played with file exports.
          if (get().revision === decisionRevision && get().savedId === null) await checkpoint();
          const { recap, snapshot } = await engine().advance(request);
          changed(snapshot);
          set({ recap, recapUnread: recap.months > 1 || recap.answers.length > 0, founding: false });
        } catch (error) {
          // A terminated worker cannot load a recovery point. Keep the committed slot.
          if (stopped) {
            say(stopped);
            return;
          }
          const said = `The month could not be played. ${reasonOf(error)}`.trim();
          const restored = await restoreAutosave();
          if (stopped) return;
          if (!restored) set({ autosave: 'failed', savedId: null });
          say(restored ? `${said} The game has been returned to its last autosave.` : `${said} Reload the page before playing on.`);
        } finally {
          set({ advancing: false });
        }
      });
    },

    submit(patch, expectedRevision) {
      if (refusesOrders()) return Promise.resolve({ ok: false, issues: [] });
      submitting++;
      return enqueue(async () => {
        try {
          if (expectedRevision !== undefined && (get().revision !== expectedRevision || get().shell?.status !== 'active')) {
            say('The game changed. Review these terms again.');
            return {ok:false,issues:[]};
          }
          const { result, snapshot } = await engine().submitDecisions(patch);
          if (result.ok || snapshot.revision !== get().revision) {
            decisionRevision = snapshot.revision;
            changed(snapshot);
          }
          if (!result.ok) say(`The change was not accepted. ${refusalText(result.issues) ?? 'A value is outside what the bank allows. Check the entries on the screen and apply them again.'}`);
          return result;
        } catch (error) {
          say(stopped ?? `The change could not be made. ${reasonOf(error)}`.trim());
          return { ok: false, issues: [] };
        } finally {
          submitting--;
        }
      });
    },

    withdraw({ key, action, id }) {
      if (refusesOrders()) return Promise.resolve(null);
      submitting++;
      return enqueue(async () => {
        try {
          const { result, snapshot } = await engine().withdraw({ key, action, id });
          if (result.ok) {
            decisionRevision = snapshot.revision;
            changed(snapshot);
          }
          return result;
        } catch (error) {
          say(stopped ?? `The order could not be withdrawn. ${reasonOf(error)}`.trim());
          return null;
        } finally {
          submitting--;
        }
      });
    },

    save(kind, name) {
      if (get().switching) return Promise.resolve(false);
      return enqueue(() => kind === 'auto' ? checkpoint(true) : write(kind, name));
    },

    removeSave(id) {
      if (get().switching) return Promise.reject(new Error('Wait for the game to open before deleting a save.'));
      return enqueue(async () => {
        await deleteSave(id);
        if (get().savedId === id) set({ savedId: null, autosave: 'deleted' });
      });
    },

    async exportFile() {
      if (get().switching) throw new Error('Wait for the game to open before downloading a file.');
      await commands;
      const saved = await pack(new Date().toISOString());
      const date = saveMonth(saved.month, saved.status);
      const stem = saved.bankName.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'bank';
      return { bytes: saved.bytes, fileName: `${stem}-${date.year}-${String(date.monthOfYear).padStart(2, '0')}.denovo` };
    },

    dismissFounding: () => set({ founding: false }),
    dismissRecap: () => set({ recapUnread: false }),
    dismissProblem: () => set({ problem: null, offer: null }),
    async takeOffer() {
      const { offer } = get();
      if (!offer) return;
      get().dismissProblem();
      try {
        const failure = await get().open(offer.id, { discard: true });
        if (failure) say(LOAD_PROBLEMS[failure]);
      } catch (error) {
        say(`The save could not be opened. ${reasonOf(error)}`.trim());
      }
    },
    report: (problem) => say(stopped ?? problem),
    setPendingDraft: (applyLabel) => set({ pendingDraft: applyLabel }),
  };
});
