import type { ValuationRules } from '@denovo/config';
import { roundHalfAway } from '../core/money';
import { MONTHS_PER_YEAR as YEAR } from '../core/time';
import { unit } from './scorecard';
import type { Comparison } from './comparables';

export interface Claim {
  month: number;
  shares: number;
  assets: number;
  book: number;
  economic: number;
  earnings: number;
  coe: number;
  baseCost: number;
  growth: number;
  streak: number;
  months: number;
  failed: boolean;
}

/** Price a continuing common claim, cents. Losses have no perpetuity.
 * Retain a separately identified one-year residual sensitivity, never a floor.
 * Avoid dividing by very small capital or a nearly vanishing discount spread. */
export function fundamental(x: Claim, peers: Comparison | null, r: ValuationRules) {
  const { month, book, coe, shares, earnings, economic, assets, baseCost } = x;
  const thin = assets <= 0 || Math.min(economic, book) <= r.thin * assets;
  const rotce = thin ? null : earnings / book;
  const eps = earnings / shares;
  const tbvps = book / shares;
  const stale = !!peers && month - peers.published >= r.staleMonths;
  const usable = !!peers && month >= peers.published && !stale && peers.usable >= r.minimumPeers;
  // Only capitalize growth which creates value and leaves distributable earnings.
  const growth =
    rotce !== null && rotce > coe ? Math.min(r.growth, Math.max(0, x.growth), Math.max(0, coe - r.spread)) : 0;
  const reason = x.failed
    ? 'failed'
    : thin
      ? 'thin capital'
      : coe < r.spread
        ? 'insufficient discount spread'
        : earnings <= 0
          ? 'nonpositive earning power'
          : x.months < YEAR
            ? 'short history'
            : null;
  const justified = reason || rotce === null ? null : (rotce - growth) / (coe - growth);
  function multiple(peer: number | null) {
    if (!usable || peer === null || peer <= 0 || baseCost < r.spread || rotce === null || justified === null)
      return null;
    // Proxies at the common size/curve anchor, before issuer risk. Translate
    // half of the return difference, then discount once at the issuer cost.
    const g = Math.min(peer > baseCost ? r.growth : 0, baseCost - r.spread, coe - r.spread);
    const ptbv = (peer - g) / (baseCost - g);
    const adjusted =
      (Math.max(0, ptbv + (r.returnPass * (rotce - peer)) / (baseCost - g)) * (baseCost - g)) / (coe - g);
    const pe = ptbv / peer;
    const adjustedPe = (pe * (baseCost - g)) / (coe - growth);
    return { g, ptbv, adjusted, pe, adjustedPe };
  }
  const proxy = multiple(peers?.rotce ?? null);
  const consistency = x.streak >= r.dividendYears ? r.consistency : 0;
  const blend = (p: typeof proxy) =>
    justified === null
      ? null
      : (p ? justified * (1 - r.peerWeight) + p.adjusted * r.peerWeight : justified) * (1 + consistency);
  const blended = blend(proxy);
  const stress = blend(multiple(peers?.withoutTop ?? null));
  const check = proxy ? roundHalfAway(earnings * proxy.adjustedPe) : null;
  const value = x.failed ? 0 : blended === null ? null : roundHalfAway(book * blended);
  return {
    reason,
    rotce,
    eps,
    tbvps,
    stale,
    growth,
    justified,
    proxy,
    consistency,
    blended,
    value,
    price: value === null ? null : value / shares,
    check,
    checkPrice: check === null ? null : check / shares,
    difference: value === null || check === null ? null : value - check,
    withoutTop: stress === null ? null : roundHalfAway(book * stress),
    residual: x.failed ? 0 : roundHalfAway(Math.max(0, economic + Math.min(0, earnings)) / (1 + Math.max(0, coe))),
  };
}

export function appraisal(month: number, issuer: number, value: number | null, shares: number, r: ValuationRules) {
  const amount = value === null ? null : roundHalfAway(value * (1 - r.discount));
  return { month, issuer, shares, discount: r.discount, amount, price: amount === null ? null : amount / shares };
}

export function growthRoom(retained: number, book: number, capital: number, funding: number, blocked: boolean) {
  return blocked || book <= 0 ? 0 : unit(Math.min(retained / book, capital, funding));
}
