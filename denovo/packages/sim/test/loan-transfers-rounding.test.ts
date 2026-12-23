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

  /** The pool of $50,000 of a bank whose piece is all of it, but for `cents` of difference in the counties or the bank's own share. */
  function off(where: 'counties' | 'bank', cents: number) {
    const x = pool(5_000_000, [0, 0, 0]);
    if (where === 'counties') {
      x.s.loanRemote[0] = 50_000 + cents / 100;
      x.s.remoteShare[0] = 50_000 / (50_000 + cents / 100);
    } else {
      x.s.loanRemote[0] = 50_000;
      x.s.remoteShare[0] = (50_000 + cents / 100) / 50_000;
    }
    return x;
  }

  it.each([['counties', 0.6], ['counties', -0.6], ['bank', 0.6], ['bank', -0.6]] as const)('allows half a cent and no more: the %s off by %d', (where, cents) => {
    expect(() => off(where, cents).take(true)).toThrow('Invalid participant geography');
    // Four tenths of a cent the same way is rounding, once a pool has been thinned and not before.
    const { s, take } = off(where, cents * 2 / 3);
    take(true);
    expect(empty(s)).toBe(true);
  });

  it('allows a bank’s own dollars no rounding where no pool has been thinned', () => {
    // The counties have the piece to the cent, so that nothing but the allowance decides.
    expect(() => off('bank', -0.4).take(false)).toThrow('Invalid participant geography');
    expect(() => off('bank', 0.4).take(false)).toThrow('Invalid participant geography');
  });

  it('holds a bank to its share of the pool, though the dollars left would agree', () => {
    // Forty cents over the whole pool: less than the markets are held to (`MARKET_TOLERANCE`), and no rounding.
    for (const thinned of [true, false]) {
      const { s } = off('bank', 40), piece = [{ bank: 0, market: 0, county: 0, pair: -1, amount: 2_000_000 }];
      const model = { loanMarkets: [{ stock: new Float64Array(3).fill(1) }], counties: 3 } as unknown as MarketModel;
      expect(() => move(model, s, piece, -1, thinned)).toThrow('Invalid participant geography');
    }
  });

  it('allows half a cent to the whole pool and not to each bank in it', () => {
    /** Three banks with a piece each, and each of them short by so much. */
    const take = (cents: number) => {
      const s = { owner: new Int32Array(3), loanLocal: new Float64Array(0), loanRemote: Float64Array.of(300, 0),
        remoteShare: new Float64Array(3).fill((100 - cents / 100) / 300) } as unknown as MarketState;
      const model = { loanMarkets: [{ stock: new Float64Array(2).fill(1) }], counties: 2 } as unknown as MarketModel;
      move(model, s, [0, 1, 2].map(bank => ({ bank, market: 0, county: 0, pair: -1, amount: 10_000 })), -1, true);
      return empty(s);
    };
    expect(take(0.15)).toBe(true);
    expect(() => take(0.3)).toThrow('Invalid participant geography');
  });
});
