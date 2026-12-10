/** The open game as the UI holds it: the shell read model, a revision counter, and the actions. */
import type { AdvanceRequest, DecisionPatch, ShellView, ValidationResult } from '@denovo/sim';
import { create } from 'zustand';
import type { LoadFailure, NewGameRequest, RecapView, Snapshot } from '../engine/api';
import { gameDataIfAvailable } from '../data/use-game-data';
import { engine, onEngineFailure } from '../engine/client';
import { forgetForecastGame } from '../engine/forecast-client';
import { refusalText } from '../labels';
import { latestAutosave, readSave, writeSave } from '../persist/db';

export type SaveState = 'idle' | 'saving' | 'saved' | 'failed';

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
  /** Something went wrong that the player should know about, in plain words. */
  readonly problem: string | null;
  /** True from the end of a run of several months until its recap has been read. */
  readonly recapUnread: boolean;
  /** The apply action of a screen holding changes that are not in force yet, e.g. "Set deposit rates". */
  readonly pendingDraft: string | null;

  start(request: NewGameRequest): Promise<void>;
  open(saveId: number): Promise<LoadFailure | 'gone' | null>;
  importFile(bytes: Uint8Array): Promise<LoadFailure | null>;
  close(): Promise<void>;
  advance(request: AdvanceRequest): Promise<void>;
  submit(patch: DecisionPatch): Promise<ValidationResult>;
  /** Puts the game back to its newest autosave; false when there is none to go back to. */
  restoreAutosave(): Promise<boolean>;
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
  const apply = (snapshot: Snapshot) => set({ shell: snapshot.shell, revision: snapshot.revision });
  const reasonOf = (error: unknown) => (error instanceof Error ? error.message : '');

  /**
   * Autosaving after a month. A save of a game with every bank in it keeps the engine busy for
   * about a second, so it waits until the screen has asked the engine for the month's figures,
   * and months played in quick succession share one save.
   */
  let autosaveTimer: ReturnType<typeof setTimeout> | null = null;
  let autosaveRunning: Promise<void> | null = null;
  let autosaveWanted = false;
  const runAutosave = (): Promise<void> => {
    autosaveWanted = false;
    autosaveRunning = get()
      .save('auto')
      .then(() => {
        autosaveRunning = null;
        if (autosaveWanted) autosaveSoon();
      });
    return autosaveRunning;
  };
  const autosaveSoon = () => {
    autosaveWanted = true;
    if (autosaveTimer !== null || autosaveRunning) return;
    set({ autosave: 'saving' });
    autosaveTimer = setTimeout(() => {
      autosaveTimer = null;
      void runAutosave();
    }, AUTOSAVE_DELAY_MS);
  };
  /** Saves now whatever a month has left waiting, and waits for a save under way: before the game is left or another is opened. */
  const settleAutosave = async (): Promise<void> => {
    if (autosaveTimer !== null) {
      clearTimeout(autosaveTimer);
      autosaveTimer = null;
      await runAutosave();
    }
    while (autosaveRunning) await autosaveRunning;
  };

  // The worker itself failing (its script not loading, an error outside a call) answers no call.
  onEngineFailure(() => set({ advancing: false, problem: 'The game engine stopped working. Reload the page; the game continues from its last autosave.' }));

  return {
    gameId: null,
    shell: null,
    revision: 0,
    advancing: false,
    recap: null,
    founding: false,
    autosave: 'idle',
    problem: null,
    recapUnread: false,
    pendingDraft: null,

    async start(request) {
      await settleAutosave();
      const snapshot = await engine().newGame(request);
      set({ gameId: newId(), founding: true, recap: null, recapUnread: false, autosave: 'idle', problem: null });
      apply(snapshot);
      await get().save('auto');
    },

    async open(saveId) {
      const record = await readSave(saveId);
      if (!record) return 'gone';
      // Decisions made since the last month closed are in no save yet: keep them before the game is replaced.
      await settleAutosave();
      if (get().shell) await get().save('auto');
      // A save from before the economy was simulated needs the starting data to gain one.
      await gameDataIfAvailable();
      const outcome = await engine().loadGame(record.bytes);
      if (!outcome.ok) return outcome.code;
      set({ gameId: record.gameId, founding: false, recap: null, recapUnread: false, autosave: 'idle', problem: null });
      apply(outcome.value);
      return null;
    },

    async importFile(bytes) {
      await settleAutosave();
      await gameDataIfAvailable();
      const outcome = await engine().loadGame(bytes);
      if (!outcome.ok) return outcome.code;
      set({ gameId: newId(), founding: false, recap: null, recapUnread: false, autosave: 'idle', problem: null });
      apply(outcome.value);
      await get().save('auto');
      return null;
    },

    async close() {
      // A month just played may still be waiting to be saved.
      await settleAutosave();
      await engine().closeGame();
      forgetForecastGame();
      set({ gameId: null, shell: null, recap: null, recapUnread: false, pendingDraft: null, founding: false, autosave: 'idle' });
    },

    async advance(request) {
      const { shell, advancing } = get();
      if (!shell || advancing || shell.status !== 'active') return;
      set({ advancing: true });
      let played = false;
      try {
        const { recap, snapshot } = await engine().advance(request);
        apply(snapshot);
        set({ recap, recapUnread: recap.months > 1, founding: false });
        played = true;
      } catch (error) {
        // The engine may have stopped part-way through a month. Go back to the last state known to be whole.
        const said = `The month could not be played. ${reasonOf(error)}`.trim();
        const restored = await get().restoreAutosave();
        set({ problem: restored ? `${said} The game has been returned to its last autosave.` : `${said} Reload the page before playing on.` });
      } finally {
        set({ advancing: false });
      }
      // The month is on screen; it is saved once the screen has its figures, without holding up the next month.
      if (played) autosaveSoon();
    },

    async submit(patch) {
      try {
        const { result, snapshot } = await engine().submitDecisions(patch);
        apply(snapshot);
        // Screens check entries before they are sent, so this means the bank's limits moved underneath them.
        if (!result.ok) set({ problem: `The change was not accepted. ${refusalText(result.issues) ?? 'A value is outside what the bank allows. Check the entries on the screen and apply them again.'}` });
        return result;
      } catch (error) {
        set({ problem: `The change could not be made. ${reasonOf(error)}`.trim() });
        return { ok: false, issues: [] };
      }
    },

    async restoreAutosave() {
      const { gameId } = get();
      if (!gameId) return false;
      try {
        const record = await latestAutosave(gameId);
        if (!record) return false;
        const outcome = await engine().loadGame(record.bytes);
        if (!outcome.ok) return false;
        set({ recap: null, recapUnread: false });
        apply(outcome.value);
        return true;
      } catch {
        return false;
      }
    },

    async save(kind, name = '') {
      const { gameId, shell } = get();
      if (!gameId || !shell) return false;
      if (kind === 'auto') set({ autosave: 'saving' });
      try {
        const savedAt = new Date().toISOString();
        const saved = await engine().saveGame(savedAt);
        await writeSave({
          gameId,
          kind,
          name,
          bankName: saved.bankName,
          charterNumber: shell.charterNumber,
          monthIndex: saved.monthIndex,
          year: saved.month.year,
          monthOfYear: saved.month.monthOfYear,
          status: saved.status,
          savedAt,
          stateHash: saved.stateHash,
          bytes: saved.bytes,
        });
        if (kind === 'auto') set({ autosave: 'saved' });
        return true;
      } catch {
        if (kind === 'auto') set({ autosave: 'failed' });
        return false;
      }
    },

    async exportFile() {
      const saved = await engine().saveGame(new Date().toISOString());
      const stem = saved.bankName.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'bank';
      return { bytes: saved.bytes, fileName: `${stem}-${saved.month.year}-${String(saved.month.monthOfYear).padStart(2, '0')}.denovo` };
    },

    dismissFounding: () => set({ founding: false }),
    dismissRecap: () => set({ recapUnread: false }),
    dismissProblem: () => set({ problem: null }),
    report: (problem) => set({ problem }),
    setPendingDraft: (applyLabel) => set({ pendingDraft: applyLabel }),
  };
});
