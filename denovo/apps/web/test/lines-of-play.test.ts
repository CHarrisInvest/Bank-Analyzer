import { savesConfig } from '@denovo/config';
import type * as Sim from '@denovo/sim';
import type { Engine } from '@denovo/sim';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { NewGameRequest } from '../src/engine/api';
import { createHost } from '../src/engine/host';
import type { SaveInfo, SaveRecord } from '../src/persist/db';
import type * as Saves from '../src/persist/db';
import { useGame } from '../src/state/game';
import { macroFixture } from '../../../packages/sim/test/macro-fixture';

/** What a game goes back to when a month or the engine fails (the review of Phase 9, finding 4.4). The engine and the saves are the real ones; the worker and the browser's storage are stood in for. */
const kit = vi.hoisted(() => ({ failing: false, full: false, deaf: 0, failed: (): void => undefined, starts: 0, dead: false, data: 0 }));
vi.mock('@denovo/sim', async (original) => {
  const sim = await original<typeof Sim>();
  return {
    ...sim,
    createEngine: (...args: Parameters<typeof sim.createEngine>): Engine => {
      const engine = sim.createEngine(...args);
      return { ...engine, advance: (state, request, stops) => {
        if (!kit.failing) return engine.advance(state, request, stops);
        // Half of a month, and then no more.
        engine.advanceMonth(state);
        throw new Error('A figure did not tie.');
      } };
    },
  };
});
const start = () => {
  const made = createHost({ checkInvariants: true });
  kit.starts++;
  return made;
};
let host = start();
vi.mock('../src/engine/client', () => ({
  engine: () => kit.dead ? new Proxy({}, { get: () => () => Promise.reject(new Error('The game engine stopped.')) }) : host,
  onEngineFailure: (heard: () => void) => { kit.failed = heard; },
  restartEngine: () => { kit.dead = false; host = start(); },
}));
vi.mock('../src/data/use-game-data', () => ({ gameDataIfAvailable: vi.fn(), giveEngineDataAgain: async () => { kit.data++; host.setStartingData(macroFixture()); } }));
const slots = new Map<number, SaveRecord>();
let next = 1;
vi.mock('../src/persist/db', async (original) => {
  const db = await original<typeof Saves>();
  return {
    ...db,
    readSave: async (id: number) => slots.get(id),
    hasSave: async (id: number, hash?: string) => {
      if (kit.deaf > 0 && kit.deaf--) throw new Error('Browser storage does not answer.');
      return slots.has(id) && (hash === undefined || slots.get(id)?.stateHash === hash);
    },
    savesOf: async (gameId: string): Promise<SaveInfo[]> => [...slots.values()].filter((slot) => slot.gameId === gameId).map(({ bytes, ...slot }) => ({ ...slot, id: slot.id as number, size: bytes.length })).reverse(),
    deleteSave: async (id: number) => { slots.delete(id); },
    writeSave: async (record: SaveRecord) => {
      if (kit.full) throw new Error('quota');
      slots.set(next, { ...record, id: next });
      return next++;
    },
  };
});

const request: NewGameRequest = {
  seed: 'OAK-7', bankName: 'Kestrel Bank', homeState: 'AR', countyName: 'Pulaski County', countyDeposits: 3_000_000_000,
  charter: 'stateNonmember', charterNumber: 25017, businessModel: 'consumer', style: 'balanced',
  capital: 30_000_000, preOpeningCosts: 1_500_000, volatility: 'historical',
};
const game = useGame.getState;
const month = async () => {
  await game().advance({ target: { months: 1 }, stopOn: [] });
  await vi.advanceTimersByTimeAsync(1000);
};
const rate = (mmda: number) => game().submit({ modes: { depositPricing: 'manual' }, depositRates: { mmda } });
const hash = () => host.saveGame('').stateHash;
/** The worker is gone: what is asked of it is refused, and so was what it was doing. */
const stop = () => {
  kit.dead = true;
  kit.failed();
};

beforeEach(async () => {
  vi.useFakeTimers();
  Object.assign(kit, { failing: false, full: false, deaf: 0, dead: false, data: 0 });
  slots.clear();
  next = 1;
  host.setStartingData(macroFixture());
  await game().start(request);
});
afterEach(async () => {
  Object.assign(kit, { failing: false, full: false, deaf: 0 });
  await game().close(true);
  game().dismissProblem();
  vi.useRealTimers();
});

it('goes on with its line from the newest save, and starts another from an older one', async () => {
  await month();
  await month();
  const line = slots.get(3)?.line;
  expect(new Set([...slots.values()].map((slot) => slot.line))).toEqual(new Set([line]));
  await game().open(3);
  await month();
  expect(slots.get(4)?.line).toBe(line);
  await game().open(1);
  await month();
  expect(slots.get(5)).toMatchObject({ gameId: slots.get(1)?.gameId, monthIndex: 1 });
  expect(slots.get(5)?.line).not.toBe(line);
});

it('an old save played on while writes fail goes back to its own last month, never to the later line', async () => {
  await month();
  await month();
  await month();
  await game().open(1);
  kit.full = true;
  expect((await rate(0.045)).ok).toBe(true);
  await month();
  const own = hash();
  expect(game()).toMatchObject({ savedId: null, autosave: 'failed' });
  kit.failing = true;
  await month();
  expect(hash()).toBe(own);
  expect(game().shell?.month.period).toBe(1);
  expect(game().problem).toBe('The month could not be played. A figure did not tie. The game has been returned to August 2026, the last position that was checked. The browser has not kept it: download a save file in Settings.');
  expect(game()).toMatchObject({ savedId: null, autosave: 'failed', broken: false, offer: null });
  kit.failing = false;
  kit.full = false;
  await month();
  expect(game().autosave).toBe('saved');
});

it('goes back to the save it began at where its own have gone', async () => {
  await month();
  await month();
  const opened = slots.get(1)?.stateHash;
  await game().open(1);
  await month();
  await game().removeSave(4);
  kit.failing = true;
  await month();
  expect(hash()).toBe(opened);
  expect(game()).toMatchObject({ savedId: 1, autosave: 'saved', broken: false });
  expect(game().problem).toMatch(/returned to its last autosave, of July 2026\.$/);
});

it('offers the save of another line with its bank, month and time, and opens it only when asked', async () => {
  await month();
  await month();
  await game().open(1);
  // The save it began at goes, and nothing of the new line has been written.
  slots.delete(1);
  kit.failing = true;
  await month();
  expect(game()).toMatchObject({ broken: true, savedId: null, autosave: 'failed', offer: { id: 3, monthIndex: 2 } });
  expect(game().problem).toMatch(/^The month could not be played\. A figure did not tie\. This line of play has no save to go back to\. Another one of Kestrel Bank was saved in September 2026, on [A-Z][a-z]{2} \d+, 20\d\d, .+ It can hold other decisions\.$/);
  // The half-played month is neither saved nor played on.
  const writes = next;
  expect(await game().save('auto')).toBe(false);
  await month();
  expect(next).toBe(writes);
  kit.failing = false;
  await game().takeOffer();
  expect(game()).toMatchObject({ broken: false, savedId: 3, autosave: 'saved', problem: null });
  await month();
  expect(game().shell?.month.period).toBe(3);
});

it('a stopped engine is started again with the same data and the last save, with no reload', async () => {
  await month();
  const saved = hash(), revision = game().revision, starts = kit.starts;
  // One order under way, one behind it, and one given while the engine is started again: none is carried out by the next engine.
  const orders = [rate(0.045), rate(0.05)];
  stop();
  orders.push(rate(0.055));
  expect(await Promise.all(orders)).toEqual(Array(3).fill({ ok: false, issues: [] }));
  await vi.advanceTimersByTimeAsync(1000);
  expect(kit).toMatchObject({ starts: starts + 1, data: 1 });
  expect(game().problem).toBe('The game engine stopped and was started again. The game has been returned to its last autosave, of August 2026. What came after that was not kept.');
  expect(game().revision).toBeGreaterThan(revision);
  expect(hash()).toBe(saved);
  expect((await rate(0.045)).ok).toBe(true);
  await vi.advanceTimersByTimeAsync(1000);
  await month();
  expect(game().shell?.month.period).toBe(2);
  // A month has been played since: another stop is again the first.
  stop();
  await vi.advanceTimersByTimeAsync(1000);
  expect(kit.starts).toBe(starts + 2);
  expect(game().broken).toBe(false);
});

it('with no storage, a failed month and a stopped engine go back to the last position that was checked', async () => {
  await game().close(true);
  kit.full = true;
  host.setStartingData(macroFixture());
  await game().start(request);
  await month();
  const last = hash();
  kit.failing = true;
  await month();
  expect(hash()).toBe(last);
  expect(game().problem).toMatch(/The browser has not kept it: download a save file/);
  kit.failing = false;
  stop();
  await vi.advanceTimersByTimeAsync(1000);
  expect(hash()).toBe(last);
  expect(game()).toMatchObject({ broken: false, autosave: 'failed', shell: { month: { period: 1 } } });
  // The file is that position too.
  expect((await game().exportFile()).fileName).toBe('Kestrel-Bank-2026-08.denovo');
});

it('makes one file at a time, and one for a save and an export of the same position', async () => {
  const files: (() => void)[] = [], make = host.saveGame.bind(host);
  let open = 0, most = 0;
  const saveGame = vi.spyOn(host, 'saveGame').mockImplementation(((at: string) => {
    most = Math.max(most, ++open);
    const file = make(at);
    return new Promise((resolve) => { files.push(() => { open--; resolve(file); }); });
  }) as unknown as typeof host.saveGame);
  const settle = () => vi.advanceTimersByTimeAsync(1000);
  await month();
  const exported = game().exportFile(), named = game().save('manual', 'Mine');
  await settle();
  // The month's autosave is being made: the export and the named save wait for that one.
  expect(files).toHaveLength(1);
  files.shift()?.();
  await settle();
  expect((await exported).fileName).toBe('Kestrel-Bank-2026-08.denovo');
  files.shift()?.();
  expect(await named).toBe(true);
  // What the browser holds is not made again.
  const made = saveGame.mock.calls.length;
  expect((await game().exportFile()).bytes).toBe(slots.get(game().savedId as number)?.bytes);
  expect(saveGame).toHaveBeenCalledTimes(made);
  // Months played faster than files are made: the newest is made next, and no two at once.
  for (let i = 0; i < 3; i++) await game().advance({ target: { months: 1 }, stopOn: [] });
  await settle();
  const rest = game().exportFile();
  await settle();
  while (files.length) {
    files.shift()?.();
    await settle();
  }
  await rest;
  expect(most).toBe(1);
  expect(game()).toMatchObject({ autosave: 'saved', shell: { month: { period: 4 } } });
  // One the browser would not keep is the one exported.
  kit.full = true;
  await month();
  files.shift()?.();
  await settle();
  const count = saveGame.mock.calls.length;
  expect(game().autosave).toBe('failed');
  expect((await game().exportFile()).fileName).toBe('Kestrel-Bank-2026-12.denovo');
  expect(saveGame).toHaveBeenCalledTimes(count);
  saveGame.mockRestore();
});

it('refuses a file too large before reading it, with the open game as it was', async () => {
  const now = hash(), { savedId } = game();
  const large = { size: savesConfig.limits.fileBytes + 1, arrayBuffer: vi.fn() };
  expect(await game().importFile(large as unknown as Blob)).toBe('tooLarge');
  expect(large.arrayBuffer).not.toHaveBeenCalled();
  expect(hash()).toBe(now);
  expect(game()).toMatchObject({ savedId, autosave: 'saved', switching: false });
  await month();
  expect(game().shell?.month.period).toBe(1);
});

it('no two files are made at once where a named save follows a month whose own is still being made', async () => {
  const files: (() => void)[] = [], make = host.saveGame.bind(host);
  let open = 0, most = 0;
  const saveGame = vi.spyOn(host, 'saveGame').mockImplementation(((at: string) => {
    most = Math.max(most, ++open);
    const file = make(at);
    return new Promise((resolve) => { files.push(() => { open--; resolve(file); }); });
  }) as unknown as typeof host.saveGame);
  await month();
  expect(files).toHaveLength(1);
  await game().advance({ target: { months: 1 }, stopOn: [] });
  const named = game().save('manual', 'Mine');
  for (let i = 0; i < 6; i++) {
    await vi.advanceTimersByTimeAsync(1000);
    files.shift()?.();
  }
  expect(await named).toBe(true);
  expect(most).toBe(1);
  expect([...slots.values()].find((slot) => slot.name === 'Mine')?.monthIndex).toBe(2);
  saveGame.mockRestore();
});

it('a save that no longer holds the position on screen is neither handed over as it nor gone back to as it', async () => {
  await month();
  await month();
  const now = hash(), first = slots.get(1) as SaveRecord, second = slots.get(2) as SaveRecord;
  // Another program, or a tab without locks, has written another position under its number.
  slots.set(3, { ...first, id: 3, line: 'another' });
  const { bytes, fileName } = await game().exportFile();
  expect(fileName).toBe('Kestrel-Bank-2026-09.denovo');
  expect(host.loadGame(bytes.slice()).ok).toBe(true);
  expect(hash()).toBe(now);
  kit.failing = true;
  await month();
  expect(hash()).toBe(second.stateHash);
  expect(game().problem).toMatch(/of August 2026\.$/);
});

it('what is drafted on a page is still waiting after a failed month and a stopped engine, and not in another game', async () => {
  game().setPendingDraft('Set deposit pricing');
  stop();
  await vi.advanceTimersByTimeAsync(1000);
  expect(game().pendingDraft).toBe('Set deposit pricing');
  await month();
  game().setPendingDraft('Set deposit pricing');
  kit.failing = true;
  await month();
  expect(game().pendingDraft).toBe('Set deposit pricing');
  kit.failing = false;
  await game().start({ ...request, bankName: 'Second Bank' });
  expect(game().pendingDraft).toBeNull();
});

it('storage that fails as the player leaves and then answers again is found to hold the position still, and that is said', async () => {
  await month();
  const { savedId } = game(), stored = slots.size;
  // The look for the save fails, and so does the write that follows it. Then storage answers.
  Object.assign(kit, { deaf: 1, full: true });
  expect(await game().close()).toBe(false);
  expect(game()).toMatchObject({ savedId, autosave: 'failed' });
  kit.full = false;
  expect(await game().save('auto')).toBe(true);
  expect(game()).toMatchObject({ savedId, autosave: 'saved' });
  expect(slots.size).toBe(stored);
});

// Last: a page whose engine has stopped twice stays so.
it('stops after a second failure with no month between, and says so', async () => {
  await month();
  const starts = kit.starts;
  stop();
  await vi.advanceTimersByTimeAsync(1000);
  expect(game().broken).toBe(false);
  stop();
  await vi.advanceTimersByTimeAsync(1000);
  expect(kit.starts).toBe(starts + 1);
  expect(game()).toMatchObject({ broken: true, autosave: 'saved' });
  expect(game().problem).toMatch(/^The game engine stopped again, so it was not started a third time\. Reload the page/);
  game().dismissProblem();
  await rate(0.045);
  expect(game().problem).toMatch(/stopped again/);
  // As after a reload: nothing here outlives the page.
  kit.dead = false;
});
