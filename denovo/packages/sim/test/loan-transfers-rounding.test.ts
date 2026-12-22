/** Half a cent of rounding in a remote pool that a receiver has thinned (the owner, 2026-12-22). */
import { describe, expect, it } from 'vitest';
import { derivedRng } from '../src/core/rng';
import { move } from '../src/markets/loan-transfers';
import type { MarketModel } from '../src/markets/model';
import type { MarketState } from '../src/markets/state';

/** Bank 0 holds a piece of a credit in the first county. Bank 2, the only other remote lender, is paid off
 * and its share leaves every county evenly, as `releaseLoans` does. */
function pool(piece: number, others: readonly number[]) {
  const counties = others.length, remote = Float64Array.from(others);
  remote[0] = Number(remote[0]) + piece / 100;
  const total = remote.reduce((a, b) => a + b, 0), gone = 1 - piece / 100 / total;
  for (let c = 0; c < counties; c++) remote[c] = Number(remote[c]) - Number(remote[c]) * gone;
  const s = { owner: new Int32Array(3), loanLocal: new Float64Array(0), loanRemote: remote,
    remoteShare: Float64Array.of(piece / 100 / total / (1 - gone), 0, 0) } as unknown as MarketState;
  const model = { loanMarkets: [{ stock: new Float64Array(counties).fill(1) }], counties } as unknown as MarketModel;
  return { s, take: (thinned: boolean) => move(model, s, [{ bank: 0, market: 0, county: 0, pair: -1, amount: piece }], -1, thinned) };
}
const empty = (s: MarketState) => s.loanRemote.every(v => v === 0) && s.remoteShare.every(v => v === 0);

/** Pools of two to five counties. The others lend everywhere, or only where the piece is. */
const cases = (() => {
  const rng = derivedRng(27n, 'markets', 0, 0);
  return Array.from({ length: 4000 }, (_, i) => ({
    piece: 1 + Math.floor(rng.uniform() * 5e9),
    others: Array.from({ length: 2 + (i % 4) }, (_x, c) => (i % 2 || !c ? rng.uniform() * 1e7 : 0)),
  }));
})();

describe('the last piece out of a thinned pool', () => {
  it('empties the pool whatever the rounding', () => {
    for (const { piece, others } of cases) {
      const { s, take } = pool(piece, others);
      take(true);
      expect(empty(s)).toBe(true);
    }
  });

  it('is still refused where no bank has closed', () => {
    expect(() => pool(60_000, [0, 400, 400]).take(false)).toThrow('Invalid participant geography');
  });

  it.each([0.02, -0.02, 5])('still refuses counties that differ from the banks by $%d', gap => {
    const { s, take } = pool(5_000_000, [900, 0, 0]);
    s.loanRemote[0] = Number(s.loanRemote[0]) + gap;
    // The bank's own dollars stay as they were.
    const total = s.loanRemote.reduce((a, b) => a + b, 0);
    s.remoteShare[0] = 50_000 / total;
    expect(() => take(true)).toThrow('Invalid participant geography');
  });

  it.each([1, 5])('still refuses a bank that holds %d cents less than its piece', less => {
    const { s, take } = pool(5_000_000, [900, 0, 0]);
    s.remoteShare[0] = (50_000 - less / 100) / 50_000;
    expect(() => take(true)).toThrow('Invalid participant geography');
  });
});
