/** The open game as the UI holds it: the shell read model, a revision counter, and the actions. */
import type { AdvanceRequest, DecisionPatch, OrderRef, ShellView, ValidationResult, WithdrawResult } from '@denovo/sim';
import { create } from 'zustand';
import type { LoadFailure, NewGameRequest, RecapView, Snapshot } from '../engine/api';
import { gameDataIfAvailable } from '../data/use-game-data';
import { engine, onEngineFailure } from '../engine/client';
import { forgetForecastGame } from '../engine/forecast-client';
import { saveMonth } from '../figures';
import { refusalText } from '../labels';
import { deleteSave, hasSave, latestAutosave, readSave, writeSave } from '../persist/db';

export type SaveState = 'idle' | 'deleted' | 'saving' | 'saved' | 'failed';

interface GameStore {
  readonly gameId: string | null;
  readonly shell: ShellView | null;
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
  /** Something went wrong that the player should know about, in plain words. */
  readonly problem: string | null;
  /** True from the end of a run of several months until its recap has been read. */
  readonly recapUnread: boolean;
  /** The apply action of a screen holding changes that are not in force yet, e.g. "Set deposit rates". */
  readonly pendingDraft: string | null;

  start(request: NewGameRequest): Promise<void>;
  open(saveId: number): Promise<LoadFailure | 'gone' | null>;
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
  /** Tells the player about a failure; screens call this when the engine does not answer. */
  report(problem: string): void;
  setPendingDraft(applyLabel: string | null): void;
}

/** How long after a month the autosave starts: long enough for the screen to ask the engine for the month's figures first. */
const AUTOSAVE_DELAY_MS = 400;

const newId = () => (typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now()}-${Math.round(Math.random() * 1e9)}`);

export const useGame = create<GameStore>((set, get) => {
  const reasonOf = (error: unknown) => (error instanceof Error ? error.message : '');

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

  // The worker can take seconds to compress a game. While IndexedDB writes that file
  // the player may already have played on. Only the exact revision written can say Saved.
  const write = async (kind: 'auto' | 'manual', name = ''): Promise<boolean> => {
    const { gameId, shell, revision } = get();
    if (!gameId || !shell) return false;
    let captured = revision;
    const auto = kind === 'auto';
    if (auto) set({ autosave: 'saving' });
    try {
      const savedAt = new Date().toISOString();
      const saved = await engine().saveGame(savedAt);
      captured = saved.revision;
      const id = await writeSave({
        gameId, kind, name, bankName: saved.bankName, charterNumber: shell.charterNumber,
        monthIndex: saved.monthIndex, year: saved.month.year, monthOfYear: saved.month.monthOfYear,
        status: saved.status, savedAt, stateHash: saved.stateHash, identity: saved.identity, saveVersion: saved.saveVersion, bytes: saved.bytes,
      });
      if (auto && get().gameId === gameId && get().revision === saved.revision) set({ savedId: id, autosave: 'saved' });
      return true;
    } catch {
      if (auto && get().gameId === gameId && get().revision === captured) set({ autosave: 'failed' });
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
    if (timer !== null || running || get().switching || get().autosave !== 'saving') return;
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
      if (get().autosave === 'failed') return false;
    }
    if (!get().shell || (get().savedId !== null && (!force || pending))) return true;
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
    if (!(await checkpoint())) throw new Error('The current game could not be saved. Retry or download a save file in Settings.');
  };
  const activate = (snapshot: Snapshot, gameId: string, founding: boolean, savedId: number | null) => {
    decisionRevision = null;
    forgetForecastGame();
    set({
      ...snapshot, gameId, founding, savedId, autosave: savedId === null ? 'saving' : 'saved',
      recap: null, recapUnread: false, pendingDraft: null, problem: null,
    });
  };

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
      activate(outcome.value, gameId, false, record.id);
      return true;
    } catch {
      return false;
    }
  };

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
    });
  });

  return {
    gameId: null,
    shell: null,
    revision: 0,
    advancing: false,
    switching: false,
    recap: null,
    founding: false,
    autosave: 'idle',
    savedId: null,
    problem: null,
    recapUnread: false,
    pendingDraft: null,

    start: (request) => replace(async () => {
      await keepCurrent();
      activate(await engine().newGame(request), newId(), true, null);
      await autosave();
    }),

    open: (saveId) => replace(async () => {
      // Read before rotation in case the selected point is about to roll off.
      const record = await readSave(saveId);
      if (!record) return 'gone';
      await keepCurrent();
      const retained = await hasSave(saveId);
      await gameDataIfAvailable();
      const outcome = await engine().loadGame(record.bytes);
      if (!outcome.ok) return outcome.code;
      activate(outcome.value, record.gameId, false, retained ? saveId : null);
      if (!retained) await autosave();
      return null;
    }),

    importFile: (bytes) => replace(async () => {
      await keepCurrent();
      await gameDataIfAvailable();
      const outcome = await engine().loadGame(bytes);
      if (!outcome.ok) return outcome.code;
      activate(outcome.value, newId(), false, null);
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
      set({ gameId: null, shell: null, savedId: null, recap: null, recapUnread: false, pendingDraft: null, founding: false, autosave: 'idle' });
      return true;
    }),

    advance(request) {
      const { shell, advancing, switching } = get();
      if (!shell || advancing || switching || shell.status !== 'active') return Promise.resolve();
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
            set({ problem: stopped });
            return;
          }
          const said = `The month could not be played. ${reasonOf(error)}`.trim();
          const restored = await restoreAutosave();
          if (stopped) return;
          if (!restored) set({ autosave: 'failed', savedId: null });
          set({ problem: restored ? `${said} The game has been returned to its last autosave.` : `${said} Reload the page before playing on.` });
        } finally {
          set({ advancing: false });
        }
      });
    },

    submit(patch, expectedRevision) {
      if (get().switching || !get().shell) return Promise.resolve({ ok: false, issues: [] });
      submitting++;
      return enqueue(async () => {
        try {
          if (expectedRevision !== undefined && (get().revision !== expectedRevision || get().shell?.status !== 'active')) {
            set({problem:'The game changed. Review these terms again.'});
            return {ok:false,issues:[]};
          }
          const { result, snapshot } = await engine().submitDecisions(patch);
          if (result.ok || snapshot.revision !== get().revision) {
            decisionRevision = snapshot.revision;
            changed(snapshot);
          }
          if (!result.ok) set({ problem: `The change was not accepted. ${refusalText(result.issues) ?? 'A value is outside what the bank allows. Check the entries on the screen and apply them again.'}` });
          return result;
        } catch (error) {
          set({ problem: stopped ?? `The change could not be made. ${reasonOf(error)}`.trim() });
          return { ok: false, issues: [] };
        } finally {
          submitting--;
        }
      });
    },

    withdraw({ key, action, id }) {
      if (get().switching || !get().shell) return Promise.resolve(null);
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
          set({ problem: stopped ?? `The order could not be withdrawn. ${reasonOf(error)}`.trim() });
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
      const saved = await engine().saveGame(new Date().toISOString());
      const date = saveMonth(saved.month, saved.status);
      const stem = saved.bankName.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'bank';
      return { bytes: saved.bytes, fileName: `${stem}-${date.year}-${String(date.monthOfYear).padStart(2, '0')}.denovo` };
    },

    dismissFounding: () => set({ founding: false }),
    dismissRecap: () => set({ recapUnread: false }),
    dismissProblem: () => set({ problem: null }),
    report: (problem) => set({ problem: stopped ?? problem }),
    setPendingDraft: (applyLabel) => set({ pendingDraft: applyLabel }),
  };
});
