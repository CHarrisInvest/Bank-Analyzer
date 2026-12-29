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
const kit = vi.hoisted(() => ({ failing: false, full: false, failed: (): void => undefined, starts: 0, dead: false, data: 0 }));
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
    hasSave: async (id: number, hash?: string) => slots.has(id) && (hash === undefined || slots.get(id)?.stateHash === hash),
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
  Object.assign(kit, { failing: false, full: false, dead: false, data: 0 });
  slots.clear();
  next = 1;
  host.setStartingData(macroFixture());
  await game().start(request);
});
afterEach(async () => {
  Object.assign(kit, { failing: false, full: false });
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
