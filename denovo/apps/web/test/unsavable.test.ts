import { savesConfig } from '@denovo/config';
import type * as Sim from '@denovo/sim';
import type { Engine, GameState } from '@denovo/sim';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { NewGameRequest } from '../src/engine/api';
import { createHost } from '../src/engine/host';
import { isUnsavable } from '../src/engine/unsavable';
import { writeSave, type SaveRecord } from '../src/persist/db';
import { useGame } from '../src/state/game';
import { macroFixture } from '../../../packages/sim/test/macro-fixture';

/** The state the host holds, to be broken by hand: nothing the game offers a player is meant to. */
const held: { state: GameState | null } = { state: null };
vi.mock('@denovo/sim', async (original) => {
  const sim = await original<typeof Sim>();
  return {
    ...sim,
    createEngine: (...args: Parameters<typeof sim.createEngine>): Engine => {
      const engine = sim.createEngine(...args);
      return { ...engine, newGame: (...setup) => (held.state = engine.newGame(...setup)), load: (bytes) => (held.state = engine.load(bytes)) };
    },
  };
});
const slots = new Map<number, SaveRecord>();
vi.mock('../src/engine/client', () => ({ engine: () => host, onEngineFailure: vi.fn() }));
vi.mock('../src/data/use-game-data', () => ({ gameDataIfAvailable: vi.fn() }));
vi.mock('../src/persist/db', () => ({ readSave: vi.fn(async (id: number) => slots.get(id)), hasSave: vi.fn(async (id: number) => slots.has(id)), writeSave: vi.fn(), savesOf: vi.fn(async () => []), lineOf: vi.fn() }));

// As the web build has it: no month is checked.
const host = createHost({ checkInvariants: false });
const request: NewGameRequest = {
  seed: 'OAK-7', bankName: 'Kestrel Bank', homeState: 'AR', countyName: 'Pulaski County', countyDeposits: 3_000_000_000,
  charter: 'stateNonmember', charterNumber: 25017, businessModel: 'consumer', style: 'balanced',
  capital: 30_000_000, preOpeningCosts: 1_500_000, volatility: 'historical',
};
const game = useGame.getState;
const month = () => game().advance({ target: { months: 1 }, stopOn: [] });
/** One part of what is owed to depositors no longer ties to the ledger, by a cent. */
const breakBooks = () => {
  const balances = (held.state as GameState).bank.deposits.balance as unknown as number[] | Float64Array;
  balances[0] = (balances[0] as number) + 1;
};

beforeEach(async () => {
  vi.useFakeTimers();
  slots.clear();
  vi.mocked(writeSave).mockReset().mockImplementation(async (record) => {
    const id = slots.size + 1;
    slots.set(id, { ...record, id });
    return id;
  });
  host.setStartingData(macroFixture());
  await game().start(request);
});
afterEach(async () => {
  await game().close(true);
  game().dismissProblem();
  vi.useRealTimers();
});

it.each([['books that do not tie', breakBooks], ['a figure no file can hold', () => { (held.state as GameState).staff.assets = NaN; }]])('writes nothing over the last good save for %s, says so once, and offers that save', async (_, damage) => {
  await month();
  await vi.runAllTimersAsync();
  expect(game().autosave).toBe('saved');
  const good = game().savedId as number, writes = vi.mocked(writeSave).mock.calls.length, hash = slots.get(good)?.stateHash;
  damage();
  // As a change does: the position is no longer the one saved.
  useGame.setState({ savedId: null, autosave: 'saving' });
  expect(await game().save('auto')).toBe(false);
  expect(await game().save('manual', 'Mine')).toBe(false);
  expect(writeSave).toHaveBeenCalledTimes(writes);
  expect(game().autosave).toBe('unsavable');
  expect(game().savedId).toBeNull();
  expect(game().problem).toMatch(/^This position cannot be saved/);
  expect(game().offer).toMatchObject({ id: good, monthIndex: 1, bankName: 'Kestrel Bank' });
  // Nor is it handed over as a file, and another game does not take its place unasked.
  await expect(game().exportFile()).rejects.toSatisfy(isUnsavable);
  await expect(game().open(good)).rejects.toThrow(/cannot be saved/);
  game().dismissProblem();
  expect(await game().save('auto')).toBe(false);
  expect(game().problem).toBeNull();
  // Back to the save offered.
  useGame.setState({ offer: game().lastGood });
  await game().takeOffer();
  expect(game().problem).toBeNull();
  expect(game().autosave).toBe('saved');
  expect(host.saveGame('').stateHash).toBe(hash);
  await month();
  await vi.runAllTimersAsync();
  expect(game().autosave).toBe('saved');
});

it('refuses what a load would refuse, in the build that checks no month', () => {
  const file = host.saveGame('').bytes;
  expect(host.loadGame(file).ok).toBe(true);
  breakBooks();
  expect(() => host.saveGame('')).toThrow(/This position cannot be saved/);
  (held.state as GameState).staff.assets = NaN;
  for (const write of [() => host.saveGame(''), () => host.checkpoint('')]) expect(write).toThrow(/This position cannot be saved/);
});

it('says of a sound position that it can be saved, with businesses at work', async () => {
  const { BUSINESS_GAMES, marketAssets } = await import('./business-games');
  const assets = await marketAssets();
  for (const at of ['atWork', 'group'] as const) {
    const { engine, game: state } = BUSINESS_GAMES[at](assets);
    for (let i = 0; i < 2; i++) {
      expect(engine.saveProblem(state)).toBeNull();
      expect(engine.hash(engine.load(engine.save(state)))).toBe(engine.hash(state));
      engine.advanceMonth(state);
    }
  }
});

it('a game grown past what a load takes is not written either', async () => {
  const { limits } = savesConfig, was = { ...limits };
  try {
    Object.assign(limits, { decodedBytes: 1000 });
    expect(() => host.checkpoint('')).toThrow(/^This position cannot be saved: .*larger than the game can open/);
    Object.assign(limits, was, { fileBytes: 1000 });
    await expect(host.checkpoint('')).rejects.toSatisfy(isUnsavable);
  } finally {
    Object.assign(limits, was);
  }
});
