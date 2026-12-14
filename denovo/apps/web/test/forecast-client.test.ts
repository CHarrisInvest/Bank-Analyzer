import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { askForecaster, forgetForecastGame } from '../src/engine/forecast-client';
import { createForecastHost } from '../src/engine/host';
import { boundaryBank } from './forecast-fixture';

// Delay transport only. Snapshot loading, forecasts and the baseline cache are real.
vi.mock('../src/engine/client', () => ({ engine: () => ({ forecastSnapshot }) }));
vi.mock('comlink', () => ({ transfer: (bytes: Uint8Array) => bytes, wrap: () => worker }));
const worker = createForecastHost();
const forecastSnapshot = vi.fn<() => Promise<Uint8Array>>();
const bytes = (capital: number) => {
  const { engine, game } = boundaryBank(capital);
  return engine.save(game);
};
const earlier = bytes(2_500_000);
const later = bytes(4_500_000);
const read = (revision: number) => askForecaster(revision, (client) => client.forecast({ months: 12, scenario: 'consensus' }));
let thread: EventTarget;

beforeEach(() => {
  forecastSnapshot.mockReset();
  vi.stubGlobal('Worker', vi.fn(function () {
    thread = Object.assign(new EventTarget(), { terminate: vi.fn() });
    return thread;
  }));
});
afterEach(() => {
  forgetForecastGame();
  vi.unstubAllGlobals();
});

it('never installs an older snapshot delivered last and shares the new revision', async () => {
  let release!: (bytes: Uint8Array) => void;
  forecastSnapshot.mockReturnValueOnce(new Promise((resolve) => { release = resolve; })).mockResolvedValueOnce(later);
  const old = read(1);
  const [a, b] = await Promise.all([read(2), read(2)]);
  expect(a.failure?.month.period).toBe(11);
  expect(b).toEqual(a);
  release(earlier);
  await expect(old).rejects.toThrow(/superseded/);
  expect(worker.revision()).toBe(2);
  await expect(read(1)).rejects.toThrow(/superseded/);
  expect((await read(2)).failure?.month.period).toBe(11);
  expect(forecastSnapshot).toHaveBeenCalledTimes(2);
});

it('invalidates in-flight answers and handovers even across reuse of a revision number', async () => {
  forecastSnapshot.mockResolvedValueOnce(earlier).mockResolvedValueOnce(later);
  await read(1);
  let release!: (answer: number) => void;
  const slow = askForecaster(1, () => new Promise<number>((resolve) => { release = resolve; }));
  await Promise.resolve();
  forgetForecastGame();
  expect((await read(1)).failure?.month.period).toBe(11);
  release(1);
  await expect(slow).rejects.toThrow(/superseded/);
  forgetForecastGame();
  forecastSnapshot.mockResolvedValueOnce(earlier);
  const closing = read(3);
  forgetForecastGame();
  await expect(closing).rejects.toThrow(/superseded/);
  expect(worker.revision()).toBeNull();
});

it('settles worker errors, rejects a failed handover and can start again', async () => {
  forecastSnapshot.mockReturnValueOnce(new Promise(() => undefined)).mockRejectedValueOnce(new Error('no save')).mockResolvedValueOnce(later);
  const pending = read(1);
  thread.dispatchEvent(new Event('error'));
  await expect(pending).rejects.toThrow(/stopped/);
  await expect(read(1)).rejects.toThrow(/no save/);
  expect((await read(1)).failure?.month.period).toBe(11);
});

it('settles unanswered concurrent requests immediately when the game is replaced', async () => {
  forecastSnapshot.mockReturnValueOnce(new Promise(() => undefined));
  const waiting = Promise.allSettled([read(1), read(1)]);
  forgetForecastGame();
  expect(await Promise.race([waiting, new Promise(resolve => setTimeout(resolve, 100))]))
    .toEqual(Array(2).fill(expect.objectContaining({ status: 'rejected' })));
});
