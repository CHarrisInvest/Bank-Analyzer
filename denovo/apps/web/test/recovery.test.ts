import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { NewGameRequest } from '../src/engine/api';
import { createHost } from '../src/engine/host';
import { hasSave, readSave, writeSave } from '../src/persist/db';
import { useGame } from '../src/state/game';
import { macroFixture } from '../../../packages/sim/test/macro-fixture';

vi.mock('../src/engine/client', () => ({ engine: () => host, onEngineFailure: vi.fn() }));
vi.mock('../src/data/use-game-data', () => ({ gameDataIfAvailable: vi.fn() }));
vi.mock('../src/persist/db', () => ({ readSave: vi.fn(), hasSave: vi.fn(async () => true), writeSave: vi.fn(), savesOf: vi.fn(async () => []), lineOf: vi.fn() }));

const host = createHost({ checkInvariants: true });
const request: NewGameRequest = {
  seed: 'OAK-7', bankName: 'Kestrel Bank', homeState: 'AR', countyName: 'Pulaski County', countyDeposits: 3_000_000_000,
  charter: 'stateNonmember', charterNumber: 25017, businessModel: 'consumer', style: 'balanced',
  capital: 30_000_000, preOpeningCosts: 1_500_000, volatility: 'historical',
};
const game = useGame.getState;
const write = vi.mocked(writeSave);
const rate = (mmda: number) => game().submit({ modes: { depositPricing: 'manual' }, depositRates: { mmda } });
const month = () => game().advance({ target: { months: 1 }, stopOn: [] });

beforeEach(async () => {
  vi.useFakeTimers();
  host.setStartingData(macroFixture());
  write.mockReset().mockResolvedValue(1);
  await game().start(request);
  const first = write.mock.calls[0]?.[0];
  if (!first) throw new Error('Missing founding save');
  vi.mocked(readSave).mockResolvedValue({ ...first, id: 1 });
  write.mockClear();
});

afterEach(async () => {
  write.mockResolvedValue(1);
  await game().close();
  vi.useRealTimers();
});

it('does not save an editor draft or a refused patch, and coalesces rapid months', async () => {
  game().setPendingDraft('Set deposit pricing');
  expect((await rate(9)).ok).toBe(false);
  await vi.runAllTimersAsync();
  expect(write).not.toHaveBeenCalled();
  expect(game().autosave).toBe('saved');
  game().setPendingDraft(null);
  await month();
  await month();
  await vi.runAllTimersAsync();
  expect(write).toHaveBeenCalledTimes(1);
  expect(write.mock.calls[0]?.[0].monthIndex).toBe(2);
});

it.each(['success', 'failure'])('a late %s cannot acknowledge a newer decision or follow it into a different game', async (result) => {
  let finish!: () => void;
  write.mockImplementationOnce(() => new Promise<number>((resolve, reject) => {
    finish = () => result === 'success' ? resolve(2) : reject(new Error('quota'));
  }));
  await month();
  await vi.advanceTimersByTimeAsync(1000);
  expect(write).toHaveBeenCalledOnce();
  const original = game().gameId;
  expect((await rate(0.045)).ok).toBe(true);
  const hash = host.saveGame('').stateHash;
  const switching = game().start({ ...request, bankName: 'Second Bank' });
  expect(game().gameId).toBe(original);
  const acknowledgments: number[] = [];
  const unsubscribe = useGame.subscribe((state) => {
    if (state.autosave === 'saved' && state.gameId === original) acknowledgments.push(write.mock.calls.length);
  });
  finish();
  await switching;
  unsubscribe();
  await vi.runAllTimersAsync();
  expect(acknowledgments).not.toContain(1);
  expect(write.mock.calls.map(([record]) => record.gameId)).toEqual([original, original, game().gameId]);
  expect(write.mock.calls[1]?.[0].stateHash).toBe(hash);
  expect(game().gameId).not.toBe(original);
});

it('ordinary load checkpoints a just-submitted decision and leaves no timer', async () => {
  const original = game().gameId;
  const applying = rate(0.045);
  const loading = game().open(1);
  expect((await applying).ok).toBe(true);
  expect(await loading).toBeNull();
  await vi.runAllTimersAsync();
  expect(write).toHaveBeenCalledOnce();
  expect(write.mock.calls[0]?.[0].gameId).toBe(original);
  expect(write.mock.calls[0]?.[0].stateHash).not.toBe(host.saveGame('').stateHash);
});

it('failed writes block replacement until retry, including import and founding', async () => {
  const file = await game().exportFile();
  await rate(0.045);
  const current = host.saveGame('').stateHash;
  write.mockRejectedValue(new Error('quota'));
  await vi.runAllTimersAsync();
  expect(game().autosave).toBe('failed');
  for (const replace of [() => game().importFile(file.bytes), () => game().open(1), () => game().start(request)]) {
    await expect(replace()).rejects.toThrow(/current game could not be saved/i);
    expect(host.saveGame('').stateHash).toBe(current);
  }
  write.mockResolvedValue(2);
  expect(await game().save('auto')).toBe(true);
  expect(game().autosave).toBe('saved');
  expect(await game().importFile(new Uint8Array(1))).toBe('notASave');
  expect(host.saveGame('').stateHash).toBe(current);
});

it('does not lose a decision to a month that throws before the delayed save', async () => {
  await rate(0.045);
  const current = host.saveGame('').stateHash;
  write.mockImplementationOnce(async (record) => {
    vi.mocked(readSave).mockResolvedValue({ ...record, id: 2 });
    return 2;
  });
  vi.spyOn(host, 'advance').mockImplementationOnce(() => { throw new Error('interrupted'); });
  await month();
  expect(game().problem).toMatch(/returned to its last autosave/);
  expect(host.saveGame('').stateHash).toBe(current);
  expect(game().autosave).toBe('saved');
  vi.restoreAllMocks();
});

it('keeps the selected snapshot if a concurrent rotation retires its slot before the load finishes', async () => {
  const original = host.saveGame('').stateHash;
  // Looked up twice: the save of the game on screen before it is left, and the one opened once it has been read.
  vi.mocked(hasSave).mockResolvedValueOnce(true).mockResolvedValueOnce(false);
  write.mockResolvedValueOnce(4);
  expect(await game().open(1)).toBeNull();
  expect(write.mock.calls[0]?.[0].stateHash).toBe(original);
  expect(game().savedId).toBe(4);
});

it('commits the player dividend mandate and pending non-objection before switching games', async () => {
  const original = game().gameId;
  expect((await game().submit({ dividend: { action:'special',entity:1,authorized:true,
    amount:100,lag:1,declare:1,seekExcess:true } })).ok).toBe(true);
  await month();
  const hash = host.saveGame('').stateHash;
  await game().start({ ...request, bankName:'Second Bank' });
  const committed = write.mock.calls.findLast(([row]) => row.gameId === original)?.[0];
  expect(committed?.stateHash).toBe(hash);
  if (!committed) throw Error('Missing distribution save');
  vi.mocked(readSave).mockResolvedValue({ ...committed, id:2 });
  expect(await game().open(2)).toBeNull();
  expect(host.saveGame('').stateHash).toBe(hash);
  await month();
  await month();
  expect(host.saveGame('').stateHash).not.toBe(hash);
});

it('commits the appraisal anniversary and resumes the same issuer and valuation history', async () => {
  const original = game().gameId;
  expect((await game().submit({filings:{bhc:true}})).ok).toBe(true);
  await game().advance({target:{months:12},stopOn:[]});
  const view=host.valuation();
  expect(view.last?.month).toBe(11);
  const hash=host.saveGame('').stateHash;
  await game().start({...request,bankName:'Second Bank'});
  const committed=write.mock.calls.findLast(([row])=>row.gameId===original)?.[0];
  if(!committed)throw Error('Missing private appraisal save');
  expect(committed.stateHash).toBe(hash);
  vi.mocked(readSave).mockResolvedValue({...committed,id:2});
  expect(await game().open(2)).toBeNull();
  expect(host.valuation()).toEqual(view);
  await month();
  expect(host.valuation()).toMatchObject({age:1,stale:true,last:view.last});
});
