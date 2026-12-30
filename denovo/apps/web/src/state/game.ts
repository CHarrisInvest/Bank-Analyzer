/** The open game as the UI holds it: the shell read model, a revision counter, and the actions. */
import type { AdvanceRequest, DecisionPatch, OrderRef, ValidationResult, WithdrawResult } from '@denovo/sim';
import { savesConfig } from '@denovo/config';
import { transfer } from 'comlink';
import { create } from 'zustand';
import type { LoadFailure, NewGameRequest, RecapView, SavedGame, Shell, Snapshot } from '../engine/api';
import { gameDataIfAvailable, giveEngineDataAgain } from '../data/use-game-data';
import { engine, onEngineFailure, restartEngine } from '../engine/client';
import { forgetForecastGame } from '../engine/forecast-client';
import { savedMonth, saveMonth } from '../figures';
import { isUnsavable } from '../engine/unsavable';
import { LOAD_PROBLEMS, monthName, refusalText } from '../labels';
import { deleteSave, hasSave, lineOf, onSavesChanged, readSave, savesOf, writeSave, type SaveInfo, type SaveRecord } from '../persist/db';
import { claimGame, tellStanding, type Claim } from '../persist/writer';
import { within } from '../within';

/** `unsavable`: the game could not open a save of this position again, so none was written. */
export type SaveState = 'idle' | 'deleted' | 'saving' | 'saved' | 'failed' | 'unsavable';

interface GameStore {
  readonly gameId: string | null;
  /** Names what is on screen: another once another game is, and the same where this one goes on as a copy, so that a draft on a page stays. */
  readonly session: string | null;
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
  /** A month stopped part-way, or the engine did, and nothing was found to go back to: this game is neither played on nor saved. */
  readonly broken: boolean;
  /** The engine stopped twice and is not started again: only a reload helps. */
  readonly engineGone: boolean;
  /** Once the engine is gone: the month of the file this page alone still holds. */
  readonly heldMonth: string | null;
  /** The player has been offered a file, or has taken one, since the browser last failed to keep this game. */
  readonly fileOffered: boolean;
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
  importFile(file: Blob | Uint8Array): Promise<LoadFailure | null>;
  close(discard?: boolean): Promise<boolean>;
  removeSave(id: number): Promise<void>;
  advance(request: AdvanceRequest): Promise<void>;
  submit(patch: DecisionPatch, expectedRevision?: number): Promise<ValidationResult>;
  /** Takes back an order signed for the month about to be played. A refusal is the caller's to show; null where the engine did not answer. */
  withdraw(order: OrderRef): Promise<WithdrawResult | null>;
  save(kind: 'auto' | 'manual', name?: string): Promise<boolean>;
  exportFile(): Promise<{ bytes: Uint8Array; fileName: string }>;
  /** Marks the offer of a file before a month as made. */
  offeredFile(): void;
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

const when = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' });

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
  /** Set while an engine that stopped is started again and the game put back. */
  let mending: Promise<void> | null = null;
  /** Counts the engines that have stopped: a command given to one is not carried out by the next, which holds another position. */
  let stops = 0;
  const enqueue = <T>(command: () => Promise<T>): Promise<T> => {
    const given = stops;
    const result = commands.then(async () => {
      if (mending) await mending;
      if (given !== stops) throw new Error('The game engine stopped before this was done.');
      return command();
    });
    commands = result.then(() => undefined, () => undefined);
    return result;
  };

  /**
   * The line of play on screen. A game founded or imported is on its first; opening a save that has
   * others after it on its line starts another, which goes back to that save and to its own.
   */
  let line = '';
  let origin: number | null = null;
  /** The last position the engine made a file of that the browser would not keep: with no storage, the one to go back to. */
  let kept: { readonly line: string; readonly saved: SavedGame } | null = null;

  /** The player has been told that positions cannot be saved: not again until one has been. */
  let toldUnsavable = false;

  /** The file being made: one at a time, since each holds the whole game more than once while it is made. */
  let packing: { readonly revision: number; readonly file: Promise<SavedGame> } | null = null;
  /**
   * The game as a file. A save and an export of the same position share one, and one the browser
   * would not keep is still here. An engine that never answers must not hold the player: the wait
   * ends in a refusal.
   */
  const pack = async (): Promise<SavedGame> => {
    while (packing && packing.revision !== get().revision) await packing.file.catch(() => undefined);
    if (packing) return packing.file;
    const { revision, broken } = get();
    if (kept && (broken || kept.saved.revision === revision)) return kept.saved;
    const file = within(savesConfig.waits.engineSeconds, (async () => engine().saveGame(new Date().toISOString()))(), 'The game engine does not answer.');
    const mine = packing = { revision, file };
    const done = () => { if (packing === mine) packing = null; };
    file.then(done, done);
    return file;
  };
  /** Bytes the page is done with go to the engine as they are, not as a copy. */
  const handed = (bytes: Uint8Array) => transfer(bytes, [bytes.buffer]);

  // One tab writes a game. The lock is held from before the game is on screen until another one is.
  let writer: Claim | null = null;
  const claim = async (gameId: string, take = false): Promise<Claim> => {
    const asked: { mine?: Claim } = {};
    asked.mine = await claimGame(gameId, take, () => {
      // Before the game is on screen `holds` reads it of the claim.
      if (!asked.mine || writer !== asked.mine) return;
      cancelTimer();
      set({ taken: true });
      void recheck();
    });
    return asked.mine;
  };
  const holds = (mine: Claim | null) => {
    if (writer !== mine) writer?.release();
    writer = mine;
    set({ taken: mine?.lost() ?? false, watched: mine?.standing !== 'unwatched' });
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
  /** Looks the save up again, and saves the position on screen again where it is gone. A game another tab has taken over is not written: that it is no longer saved is what the player is told. */
  const recheck = async () => {
    const { savedId, switching, taken } = get();
    if (savedId === null || switching || await stillSaved()) return;
    if (get().savedId !== savedId || get().switching || get().taken !== taken) return;
    set({ savedId: null, lastGood: null, autosave: taken ? 'failed' : 'saving' });
    schedule();
  };

  // The worker can take seconds to compress a game. While IndexedDB writes that file
  // the player may already have played on. Only the exact revision written can say Saved.
  const write = async (kind: 'auto' | 'manual', name = ''): Promise<boolean> => {
    const { gameId, shell, revision, taken, broken } = get();
    if (!gameId || !shell || taken || broken) return false;
    const on = line;
    let captured = revision, saved: SavedGame | null = null;
    const auto = kind === 'auto';
    if (auto) set({ autosave: 'saving' });
    try {
      saved = await pack();
      const savedAt = new Date().toISOString();
      captured = saved.revision;
      if (get().taken) return false;
      const record = {
        gameId, line: on, kind, name, bankName: saved.bankName, charterNumber: shell.charterNumber,
        monthIndex: saved.monthIndex, year: saved.month.year, monthOfYear: saved.month.monthOfYear,
        status: saved.status, savedAt, stateHash: saved.stateHash, identity: saved.identity, saveVersion: saved.saveVersion,
      };
      const id = await writeSave({ ...record, bytes: saved.bytes });
      if (get().gameId === gameId) {
        set({ lastGood: { ...record, id, size: saved.bytes.byteLength }, fileOffered: false });
        toldUnsavable = false;
        kept = null;
      }
      if (auto && get().gameId === gameId && get().revision === saved.revision) set({ savedId: id, autosave: 'saved' });
      return true;
    } catch (error) {
      if (get().gameId !== gameId) return false;
      if (saved) kept = { line: on, saved };
      if (get().revision !== captured) return false;
      if (isUnsavable(error)) {
        set({ autosave: 'unsavable', savedId: null });
        if (!toldUnsavable) say(`${error.message} Nothing was written, and your earlier saves are as they were. You can play on, but no month is kept until one can be saved.`, get().lastGood);
        toldUnsavable = true;
      } else if (auto) set({ autosave: 'failed' });
      return false;
    }
  };

  /** The file of the position on screen: the one the browser holds, where it does, or a new one. */
  const filed = async (): Promise<Pick<SavedGame, 'bytes' | 'bankName' | 'month' | 'status'>> => {
    await running;
    const { savedId, lastGood } = get();
    const slot = savedId === null ? undefined : await readSave(savedId).catch(() => undefined);
    if (slot && slot.stateHash === lastGood?.stateHash) return { bytes: slot.bytes, bankName: slot.bankName, status: slot.status, month: { period: slot.monthIndex, year: slot.year, monthOfYear: slot.monthOfYear } };
    return pack();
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
  // A position still in storage, under whatever slot, is not written again: a save that
  // was only looked at would leave another copy of itself on a line nobody played.
  const checkpoint = async () => {
    cancelTimer();
    const pending = running;
    if (pending) {
      await pending;
      cancelTimer();
      if (get().autosave === 'failed' || get().autosave === 'unsavable') return false;
    }
    if (!get().shell) return true;
    if (await stillSaved()) {
      // Storage may have failed when last asked, and the player been told so.
      set({ autosave: 'saved' });
      return true;
    }
    return (await autosave()) && get().savedId !== null;
  };
  const replace = async <T>(action: () => Promise<T>): Promise<T> => {
    if (get().switching) throw new Error('A game is already being opened or closed.');
    set({ switching: true });
    try {
      await commands;
      if (mending) await mending;
      return await action();
    } finally {
      set({ switching: false });
      schedule();
      // Its save may have gone while it was being opened, and what was told then was not heard.
      void recheck();
    }
  };
  const keepCurrent = async () => {
    // What cannot be played on or saved is not kept from being left.
    if (!get().broken && !(await checkpoint())) throw new Error(get().taken
      ? 'The position here is not saved, and this game goes on in another tab. Keep a copy or download a save file first.' : get().autosave === 'unsavable'
      ? 'This position cannot be saved, so opening another game would lose it. Go back to your last save, or leave without saving, in Settings.' :
      'The current game could not be saved. Retry or download a save file in Settings.');
  };
  interface Opened {
    readonly gameId: string;
    readonly line: string;
    /** The save it was opened from, where that is still in the browser. */
    readonly from?: SaveInfo | null;
    /** The save this line of play began at. */
    readonly origin?: number | null;
    readonly founding?: boolean;
    /** The same page goes on with it, and what is drafted there is still not in force. */
    readonly goesOn?: boolean;
  }
  const activate = (snapshot: Snapshot, { gameId, from = null, founding = false, goesOn = false, ...on }: Opened) => {
    decisionRevision = null;
    toldUnsavable = false;
    if (on.line !== line) {
      kept = null;
      set({ fileOffered: false });
    }
    line = on.line;
    origin = on.origin ?? null;
    forgetForecastGame();
    set({
      ...snapshot, gameId, session: gameId === get().gameId ? get().session : newId(), founding, savedId: from?.id ?? null, autosave: from ? 'saved' : 'saving', broken: false,
      recap: null, recapUnread: false, ...(goesOn ? {} : { pendingDraft: null }), problem: null, offer: null, lastGood: from,
    });
  };

  const infoOf = ({ bytes, ...record }: SaveRecord): SaveInfo => ({ ...record, id: record.id as number, size: bytes.byteLength });

  /**
   * Puts the engine at the last good point of this line of play, and says where that is. A month
   * played part-way is never saved nor gone on with. Another line's save holds other decisions, so
   * it is not opened unasked, only offered: null, with the game left broken.
   */
  const recover = async (): Promise<string | null> => {
    const { gameId } = get();
    if (!gameId) return null;
    cancelTimer();
    await running;
    cancelTimer();
    const on = line, began = origin;
    const load = async (bytes: Uint8Array, from: SaveInfo | null) => {
      const outcome = await engine().loadGame(bytes, get().revision);
      if (outcome.ok) activate(outcome.value, { gameId, line: on, origin: began, from, goesOn: true });
      return outcome.ok;
    };
    const tried = new Set<number>();
    const back = async (id: number | null | undefined, stateHash?: string) => {
      if (id === null || id === undefined || tried.has(id)) return false;
      tried.add(id);
      try {
        const record = await readSave(id);
        return record !== undefined && (stateHash === undefined || record.stateHash === stateHash) && await load(record.bytes, infoOf(record));
      } catch {
        return false;
      }
    };
    const { savedId, lastGood } = get();
    let found = await back(savedId, lastGood?.stateHash);
    if (!found && kept?.line === on) {
      found = await load(kept.saved.bytes, null).catch(() => false);
      if (found) {
        set({ autosave: 'failed' });
        return `The game has been returned to ${monthName(get().shell?.month ?? kept.saved.month)}, the last position that was checked. The browser has not kept it: download a save file in Settings.`;
      }
    }
    const saves = found ? [] : await savesOf(gameId).catch(() => []);
    for (const save of saves) if (!found && lineOf(save) === on) found = await back(save.id);
    if (!found) found = await back(began);
    const now = get().lastGood;
    if (found && now) return `The game has been returned to its last ${now.kind === 'auto' ? 'autosave' : 'save'}, of ${savedMonth(now)}.`;
    set({ autosave: 'failed', savedId: null, lastGood: saves.find((save) => !tried.has(save.id)) ?? null, broken: true });
    return null;
  };
  /** Says what went wrong and where the game is now, or what there is to open instead. */
  const sayRecovered = (what: string, where: string | null) => {
    const other = get().lastGood;
    if (where !== null) say(`${what} ${where}`);
    else if (other) say(`${what} This line of play has no save to go back to. Another one of ${other.bankName} was saved in ${savedMonth(other)}, on ${when.format(new Date(other.savedAt))}. It can hold other decisions.`, other);
    else say(`${what} There is no save of this game to go back to. Open another game from the title screen.`);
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
    tellStanding(() => {
      const { gameId, shell, savedId, lastGood, taken } = get();
      return gameId && shell && !taken ? { gameId, month: monthName(saveMonth(shell.month, shell.status)), stateHash: savedId === null ? null : (lastGood?.stateHash ?? null) } : null;
    });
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
  /** What is said once a second engine has stopped with no month played in between, and said again to whatever is asked after: another would stop too. */
  let stopped: string | null = null;
  let failures = 0;
  const giveUp = () => {
    // What the browser would not keep is on this page alone, and is made into a file without the engine.
    const heldMonth = get().savedId === null && kept?.line === line ? monthName(saveMonth(kept.saved.month, kept.saved.status)) : null;
    stopped = heldMonth !== null
      ? `The game engine stopped again, so it was not started a third time. This page still holds the game as it was in ${heldMonth}, and the browser has not kept it. Download it as a save file, then reload the page and open the file.`
      : get().lastGood || get().savedId !== null
      ? 'The game engine stopped again, so it was not started a third time. Reload the page to reopen your last saved position.'
      : 'The game engine stopped again, so it was not started a third time. Reload the page to open an earlier save if there is one. What was not saved is lost.';
    set({ broken: true, engineGone: true, heldMonth, autosave: get().savedId !== null ? 'saved' : 'failed' });
    say(stopped);
  };
  // A stopped engine takes its game with it. One more is started with the same data and
  // given the last good point, so that nothing need be reloaded.
  const mend = async () => {
    set({ advancing: false, switching: true });
    try {
      await running;
      restartEngine();
      await giveEngineDataAgain();
      if (!get().shell) return;
      const where = await recover();
      if (failures > 1) return giveUp();
      sayRecovered('The game engine stopped and was started again.', where === null ? null : `${where} What came after that was not kept.`);
    } catch {
      giveUp();
    } finally {
      set({ switching: false });
    }
  };
  onEngineFailure(() => {
    stops++;
    failures++;
    // The one that was being given the game stopped as well: whoever waits for it hears so.
    if (mending) return;
    cancelTimer();
    if (failures > 1) {
      set({ advancing: false });
      giveUp();
      return;
    }
    mending = mend().finally(() => {
      mending = null;
      schedule();
      void recheck();
    });
  });
  /** What a command says of its own failure, unless the engine stopped, of which the player is told once. */
  const sayFailed = async (what: string, error: unknown) => {
    if (mending) await mending;
    else say(stopped ?? `${what} ${reasonOf(error)}`.trim());
  };

  return {
    gameId: null,
    session: null,
    shell: null,
    revision: 0,
    advancing: false,
    switching: false,
    taken: false,
    watched: true,
    broken: false,
    engineGone: false,
    heldMonth: null,
    fileOffered: false,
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
      activate(founded, { gameId, line: newId(), founding: true });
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
        // The newest save of its line is gone on with. An older one is where another line begins.
        const goesOn = retained && (await savesOf(gameId)).find((save) => lineOf(save) === lineOf(record))?.id === saveId;
        await gameDataIfAvailable();
        const from = retained ? infoOf(record) : null;
        const outcome = await engine().loadGame(handed(record.bytes));
        if (!outcome.ok) return outcome.code;
        holds(mine);
        activate(outcome.value, { gameId, line: goesOn ? lineOf(record) : newId(), origin: retained ? saveId : null, from });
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
      line = newId();
      origin = null;
      kept = null;
      set({ gameId, savedId: null, lastGood: null, autosave: 'saving' });
      await autosave();
    }),

    importFile: (file) => replace(async () => {
      // Its size is known before a byte of it is read.
      if ((file instanceof Uint8Array ? file.length : file.size) > savesConfig.limits.fileBytes) return 'tooLarge';
      const bytes = file instanceof Uint8Array ? file : new Uint8Array(await file.arrayBuffer());
      await keepCurrent();
      await gameDataIfAvailable();
      const outcome = await engine().loadGame(handed(bytes));
      if (!outcome.ok) return outcome.code;
      const gameId = newId();
      holds(await claim(gameId));
      activate(outcome.value, { gameId, line: newId() });
      await autosave();
      return null;
    }),

    close: (discard = false) => replace(async () => {
      if (discard) {
        cancelTimer();
        await running;
      } else if (!(await checkpoint())) return false;
      await engine().closeGame();
      forgetForecastGame();
      holds(null);
      kept = null;
      set({ broken: false, fileOffered: false, gameId: null, shell: null, savedId: null, lastGood: null, recap: null, recapUnread: false, pendingDraft: null, founding: false, autosave: 'idle' });
      return true;
    }),

    advance(request) {
      const { shell, advancing, switching, taken, broken } = get();
      if (!shell || advancing || switching || taken || broken || shell.status !== 'active') return Promise.resolve();
      set({ advancing: true });
      return enqueue(async () => {
        try {
          // A failed month leaves no usable state in the worker. Protect decisions
          // before it starts, while uninterrupted runs of months still share a save.
          // Storage can be unavailable throughout a game played with file exports.
          if (get().revision === decisionRevision && get().savedId === null) await checkpoint();
          const { recap, snapshot } = await engine().advance(request);
          failures = 0;
          changed(snapshot);
          set({ recap, recapUnread: recap.months > 1 || recap.answers.length > 0, founding: false });
        } catch (error) {
          if (mending || stopped) return await sayFailed('', error);
          const where = await recover();
          if (!mending && !stopped) sayRecovered(`The month could not be played. ${reasonOf(error)}`.trim(), where);
        } finally {
          set({ advancing: false });
        }
      }).catch(() => undefined);
    },

    submit(patch, expectedRevision) {
      const refused: ValidationResult = { ok: false, issues: [] };
      if (refusesOrders()) return Promise.resolve(refused);
      submitting++;
      return enqueue(async () => {
        try {
          if (expectedRevision !== undefined && (get().revision !== expectedRevision || get().shell?.status !== 'active')) {
            say('The game changed. Review these terms again.');
            return refused;
          }
          const { result, snapshot } = await engine().submitDecisions(patch);
          if (result.ok || snapshot.revision !== get().revision) {
            decisionRevision = snapshot.revision;
            changed(snapshot);
          }
          if (!result.ok) say(`The change was not accepted. ${refusalText(result.issues) ?? 'A value is outside what the bank allows. Check the entries on the screen and apply them again.'}`);
          return result;
        } catch (error) {
          await sayFailed('The change could not be made.', error);
          return refused;
        }
      }).catch(() => refused).finally(() => { submitting--; });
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
          await sayFailed('The order could not be withdrawn.', error);
          return null;
        }
      }).catch(() => null).finally(() => { submitting--; });
    },

    save(kind, name) {
      if (get().switching) return Promise.resolve(false);
      return enqueue(() => kind === 'auto' ? checkpoint() : write(kind, name)).catch(() => false);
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
      if (mending) await mending;
      set({ fileOffered: true });
      const { bytes, bankName, month, status } = await filed();
      const date = saveMonth(month, status);
      const stem = bankName.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'bank';
      return { bytes, fileName: `${stem}-${date.year}-${String(date.monthOfYear).padStart(2, '0')}.denovo` };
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
    // A screen's question to an engine that stopped is asked again once the game is back.
    report: (problem) => { if (!mending) say(stopped ?? problem); },
    offeredFile: () => set({ fileOffered: true }),
    setPendingDraft: (applyLabel) => set({ pendingDraft: applyLabel }),
  };
});
