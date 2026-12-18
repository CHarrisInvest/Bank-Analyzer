/** Legal votes are pooled by constituency. The dated subledger identifies
 * one record holder per beneficial owner, without nominee look-through. */
import type { Catalog } from '../bank/catalog';
import { allocate, cents } from '../core/money';
import type { GameState } from '../game/state';
import type { Organization } from './organization';
type Owners = Organization['entities'][number]['owners'];
export type Position = {
  id: string;
  holder: Exclude<Owners[number]['holder'], number>;
  shares: number;
  records?: number;
};
export type Register = { factor?: number; month: number; positions: Position[]; shares: number; change: boolean };
export function founding(c: Catalog, owners: Owners): Register {
  const positions: Position[] = [];
  for (const { holder, shares } of owners) {
    if (holder !== 'organizers' && holder !== 'local' && holder !== 'community') throw Error('Missing founding owners');
    allocate(cents(shares), Array<number>(c.config.common[holder]).fill(1)).forEach((n, i) => {
      if (n) positions.push({ id: holder + '-' + i, holder, shares: n });
    });
  }
  return { month: -1, positions, shares: owners.reduce((n, o) => n + o.shares, 0), change: false };
}
export function pool(row: Register) {
  const owners: Owners = [];
  for (const { holder, shares } of row.positions) {
    const found = owners.find((o) => o.holder === holder);
    if (found) found.shares += shares;
    else owners.push({ holder, shares });
  }
  return owners;
}
export function sharesAt(s: GameState, m: number) {
  return s.common.registers.findLast((r) => r.month <= m)?.shares ?? 0;
}
export function ownersAt(s: GameState, m: number) {
  const row = s.common.registers.findLast((r) => r.month <= m);
  return row && pool(row);
}
export function table(row: Register) {
  const holders = row.positions.map((p) => ({ ...p, votes: p.shares, ownership: p.shares / row.shares }));
  return {
    holders,
    count: holders.reduce((n, h) => n + (h.records ?? 1), 0),
    largest: holders.reduce((n, h) => Math.max(n, Math.ceil(h.shares / (h.records ?? 1)) / row.shares), 0),
  };
}
/** Rolling low through today's test, including the opening balance at
 * the window edge. Restart at the last ownership change. Use exact
 * fractions at the strict half boundary. */
export function ownershipTest(history: Register[], after: Register, r: Catalog['config']['common']) {
  const start = Math.max(after.month - r.window, history.findLast((x) => x.change)?.month ?? -1);
  const rows = history
    .slice(
      Math.max(
        0,
        history.findLastIndex((x) => x.month <= start),
      ),
    )
    .concat(after);
  const eligible = new Set<string>();
  const balances = rows.map((x) => {
    const byId = new Map<string, number>();
    for (const p of x.positions) {
      if (p.shares / x.shares >= r.holder) eligible.add(p.id);
      byId.set(p.id, p.shares);
    }
    return { byId, total: BigInt(x.shares) };
  });
  let numerator = 0n,
    denominator = 1n;
  const increases = [];
  for (const p of after.positions) {
    if (!eligible.has(p.id)) continue;
    let n = BigInt(p.shares),
      d = BigInt(after.shares);
    for (const row of balances) {
      const amount = BigInt(row.byId.get(p.id) ?? 0);
      if (amount * d < n * row.total) {
        n = amount;
        d = row.total;
      }
    }
    const gain = BigInt(p.shares) * d - n * BigInt(after.shares);
    if (!gain) continue;
    const divisor = d * BigInt(after.shares);
    increases.push({ id: p.id, low: Number(n) / Number(d), increase: Number(gain) / Number(divisor) });
    numerator = numerator * divisor + gain * denominator;
    denominator *= divisor;
  }
  return {
    start,
    increases,
    shift: increases.reduce((v, x) => v + x.increase, 0),
    change: numerator * 2n > denominator,
  };
}

/** Dated units are immutable. Compare in units of the later record. */
export function factor(s: GameState, m: number) {
  return s.common.registers.findLast((x) => x.month <= m)?.factor ?? 1;
}
export function scale(s: GameState, from: number, to: number) {
  return factor(s, to) / factor(s, from);
}
/** The subsidiary certificate stops following external splits at exchange.
 * Cap both dates, including for a new mandate signed after a parent split. */
export function dividendScale(s: GameState, bank: boolean, since: number, through: number) {
  const last = bank ? (s.organization.entities[1]?.since ?? Infinity) - 1 : Infinity;
  return scale(s, Math.min(since - 1, last), Math.min(through, last));
}
export function adjustedShares(s: GameState, m: number, through: number) {
  return sharesAt(s, m) * scale(s, m, through);
}
export function parAt(c: Catalog, row: Register) {
  return Math.round(c.config.newGame.share.par * 100) / (row.factor ?? 1);
}
