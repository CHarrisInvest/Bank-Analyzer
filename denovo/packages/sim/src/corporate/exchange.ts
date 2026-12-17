/** 15 §8.2. Prices are indications in fractional cents. A close requires volume.
 * Net register changes belong exclusively to the settlement engine. */
import type { TradingRules, Tier } from '@denovo/config';
import { exp, log, log1p } from '../core/dmath';
import { fromDollars } from '../core/money';
import type { Rng } from '../core/rng';
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import { treasuryYield } from '../bank/market-rates';
import { environment } from './ratings';
import { unit } from './scorecard';
import { median } from './comparables';

export const bound = (x: number, maximum: number) => Math.min(maximum, Math.max(-maximum, x));

export function factors(c: Catalog, s: GameState) {
  const { at } = c.macro.layout;
  return {
    equity: Number(s.macro?.values[at.equityReturn] ?? 0),
    slope: treasuryYield(s.rates, c.config.valuation.treasuryMonths) - s.rates.fedFunds,
    credit: Number(s.macro?.values[at.bbbSpread] ?? 0),
    stress: environment(c, s).stress,
    failures: s.alerts.find((x) => x.kind === 'banksClosed')?.ratio ?? 0,
  };
}
type Factors = ReturnType<typeof factors>;
export function sectorReturn(r: TradingRules['sector'], x: Factors, last: Factors = x) {
  // Changes, not the repeated level of an existing shock. A failure wave and
  // a contemporaneous bank-stress shock are competing contagion indicators.
  return bound(
    r.equity * x.equity +
      r.slope * (x.slope - last.slope) -
      r.credit * (x.credit - last.credit) -
      Math.max(x.failures ? r.failure * Math.sqrt(x.failures) : -Infinity, r.stress * (x.stress - last.stress)),
    r.maximum,
  );
}

export interface Membership {
  members: number[];
  rank: number | null;
  sample: number;
  through: number | null;
  flow: number;
  temporary: number;
  premium: number;
}
export function rebalance(
  r: TradingRules['market'],
  last: Membership | undefined,
  june: boolean,
  eligible: boolean,
  cap: number | null,
  streak: boolean,
  peers: number[],
  through: number | null,
): Membership {
  const before = last?.members ?? [];
  let members = before,
    rank = last?.rank ?? null,
    sample = last?.sample ?? 0,
    source = last?.through ?? null;
  if (!eligible || june) {
    members = [];
    rank = null;
    sample = 0;
    source = null;
    if (eligible && cap !== null) {
      // A dollar book proxy within the issuer's filed comparison set.
      // The size rank does not impute prices, listings or shares to peers.
      source = through;
      sample = peers.length;
      rank = sample ? 1 + peers.filter((value) => fromDollars(value) > cap).length : null;
      if (cap >= fromDollars(r.regional) && cap < fromDollars(r.large)) members.push(0);
      if (rank !== null && rank > sample * r.smallRank && cap < fromDollars(r.large)) members.push(1);
      if (streak) members.push(2);
      if (cap >= fromDollars(r.large)) members.push(3);
    }
  }
  const change = Math.sign(members.length - before.length);
  const flow = change * r.demand;
  const prior = last?.temporary ?? 0;
  const temporary = flow || Math.sign(prior) * Math.max(0, Math.abs(prior) - r.demand / r.reversal) || 0;
  return { members, rank, sample, through: source, flow, temporary, premium: members.length ? r.premium : 0 };
}

export function activity(
  r: TradingRules,
  tier: Tier,
  available: number,
  shares: number,
  included: boolean,
  weak: boolean,
  draw: Rng | null,
) {
  const t = r[tier],
    m = r.market;
  const depth = unit(available / shares / m.thin) * (weak ? 1 - m.thin : 1);
  const turnover = Math.min(1, t.turnover * depth * (included ? 1 + m.lift : 1));
  const inactive = 1 - (1 - t.inactive) * depth;
  const volume =
    !draw || draw.chance(inactive) ? 0 : Math.floor(available * turnover * draw.range(1 - m.flow, 1 + m.flow));
  return {
    volume: Math.min(available, volume),
    turnover,
    inactive,
    spread: depth ? Math.min(1, t.spread / depth) : null,
    sigma: t.sigma * (2 - depth),
    speed: t.speed * depth,
    beta: t.beta,
  };
}

export function discover(
  r: TradingRules['market'],
  base: number,
  fair: number | null,
  speed: number,
  systematic: number,
  news: number,
  noise: number,
  priorPremium: number,
  premium: number,
  ex: number,
  shares: number,
) {
  const convergence = fair && fair > 0 ? speed * (log(fair) - log(base) + priorPremium) : 0;
  // Strip the previous temporary overlay before applying its replacement.
  // This lets both a deletion and a dividend penalty unwind exactly once.
  const raw = systematic + convergence + news + noise + premium - priorPremium;
  const move = bound(raw, r.move);
  const beforeEx = base * exp(move);
  // No penny or recovery floor. Suspend if the ex-distribution indication
  // has no residual or the aggregate cannot be represented safely.
  const price = beforeEx - ex;
  return { convergence, raw, move, price: price > 0 && price * shares <= Number.MAX_SAFE_INTEGER ? price : null };
}
export function coverage(r: TradingRules, tier: Tier | null, cap: number | null, liquid: boolean, weak: boolean) {
  if (!tier || !cap || !liquid || (tier === 'otc' && cap < fromDollars(r.research.micro))) return 0;
  const tierBase = r[tier].coverage;
  const normal =
    cap >= fromDollars(r.research.large)
      ? 10 + tierBase
      : Math.min(6, tierBase + Math.floor(cap / fromDollars(r.research.scale)));
  return weak ? Math.floor(normal / 2) : normal;
}
export function tracking(
  rows: readonly {
    price: number | null;
    volume: number;
    deviation: number | null;
    tsr: number | null;
    sector: number;
    month: number;
  }[],
) {
  const traded = rows.filter((x) => x.price !== null && x.price > 0);
  const returns = rows.flatMap((x) => (x.tsr === null ? [] : [x.tsr]));
  const sum = (a: number[]) => a.reduce((n, x) => n + x, 0);
  const mean = sum(returns) / Math.max(1, returns.length);
  return {
    months: rows.length,
    observations: traded.length,
    volume: sum(rows.map((x) => x.volume)),
    medianDeviation: median(traded.flatMap((x) => (x.deviation === null ? [] : [x.deviation]))),
    volatility:
      returns.length > 1 ? Math.sqrt(sum(returns.map((x) => (x - mean) * (x - mean))) / (returns.length - 1)) : null,
    sector: exp(sum(rows.map((x) => x.sector))) - 1,
    total: returns.length ? returns.reduce((value, x) => value * (1 + x), 1) - 1 : null,
  };
}
export function overlay(index: Membership, penalty: number, beats: number) {
  return log1p(index.premium) + log1p(index.temporary) + log1p(-penalty) + log1p(beats);
}
