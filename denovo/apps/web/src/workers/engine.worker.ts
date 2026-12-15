/** The engine's worker: the simulation never runs on the UI thread (01_architecture.md §4). */
import { expose, transfer } from 'comlink';
import { createHost } from '../engine/host';

// The accounting invariants run every month in development, and in builds made for the end-to-end tests.
const host = createHost({ checkInvariants: import.meta.env.DEV || import.meta.env.VITE_CHECK_INVARIANTS === '1' });
expose({
  ...host,
  async saveGame(savedAt: string) {
    const result = await host.checkpoint(savedAt);
    return transfer(result, [result.bytes.buffer]);
  },
  forecastSnapshot(revision: number) {
    const bytes = host.forecastSnapshot(revision);
    return transfer(bytes, [bytes.buffer]);
  },
});
