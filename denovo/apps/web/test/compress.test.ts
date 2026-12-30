import { afterEach, expect, it, vi } from 'vitest';
import { createHost } from '../src/engine/host';
import { within } from '../src/within';
import { BUSINESS_GAMES, marketAssets } from './business-games';

const assets = await marketAssets();
const made = () => {
  const host = createHost({ checkInvariants: true });
  host.setStartingData(assets.macro, assets.regional, assets.industry, assets.markets, assets.dataVersion);
  return host;
};
const { engine, game } = BUSINESS_GAMES.atWork(assets);
const host = made(), opened = engine.hash(game);
host.loadGame(engine.save(game));
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

/** What the game is, whichever way its file was compressed. */
const sound = async (file: Promise<{ bytes: Uint8Array; stateHash: string }>) => {
  const { bytes, stateHash } = await file;
  expect(stateHash).toBe(opened);
  const other = made();
  expect(other.loadGame(bytes).ok).toBe(true);
  expect(other.saveGame('').stateHash).toBe(opened);
};

it('writes the same game by the browser’s compressor, by fflate and by the tools’ own way', async () => {
  await sound(host.checkpoint(''));
  vi.stubGlobal('CompressionStream', undefined);
  await sound(host.checkpoint(''));
  await sound(Promise.resolve(host.saveGame('')));
});

it.each([
  ['never answers', () => ({ writable: new WritableStream({ write: () => new Promise(() => undefined) }), readable: new ReadableStream() })],
  ['swallows everything and never ends', () => ({ writable: new WritableStream(), readable: new ReadableStream() })],
  ['fails', () => ({ writable: new WritableStream({ write: () => Promise.reject(new Error('no memory')) }), readable: new ReadableStream() })],
  ['cannot be made', () => { throw new TypeError('Unsupported'); }],
])('a compressor that %s holds nothing up: the same bytes are compressed another way', async (_, make) => {
  const made = vi.fn(function () { return make(); });
  vi.stubGlobal('CompressionStream', made);
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const file = host.checkpoint('');
  // Each wait begins once the engine's worker has had its turns, which are not timers.
  let done = false;
  void file.finally(() => { done = true; });
  for (let i = 0; i < 200 && !done; i++) {
    await new Promise((resume) => { setImmediate(resume); });
    await vi.advanceTimersByTimeAsync(1000);
  }
  expect(done).toBe(true);
  expect(made).toHaveBeenCalledOnce();
  await sound(file);
});

it.each([['by the browser', false], ['by fflate', true]])('the engine answers while a save is compressed %s', async (_, without) => {
  if (without) vi.stubGlobal('CompressionStream', undefined);
  let done = false, turns = 0;
  const file = host.checkpoint('').then((it) => { done = true; return it; });
  while (!done) {
    await new Promise((resume) => { setImmediate(resume); });
    expect(host.home()).toBeTruthy();
    turns++;
  }
  expect(turns).toBeGreaterThan(1);
  await sound(file);
});

it('ends every wait, and lets an answer that is there come first', async () => {
  await expect(within(0.01, new Promise(() => undefined), 'late')).rejects.toThrow('late');
  await expect(within(0.01, Promise.reject(new Error('own')), 'late')).rejects.toThrow('own');
  const answer = new Promise((resolve) => { setTimeout(() => resolve('there'), 12); });
  const waited = within(0.01, answer, 'late');
  // The thread is held past both.
  for (const until = performance.now() + 40; performance.now() < until;);
  await expect(waited).resolves.toBe('there');
});
