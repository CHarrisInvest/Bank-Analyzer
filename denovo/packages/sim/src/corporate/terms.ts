import { groupConfig, instruments, type InstrumentCommand, type Issue } from '@denovo/config';
import { pow } from '../core/dmath';
import { treasuryYield, type MarketRates } from '../bank/market-rates';
import type { Catalog } from '../bank/catalog';
import { fromDollars, roundHalfAway } from '../core/money';
import { MONTHS_PER_YEAR as Y } from '../core/time';
import type { GameState } from '../game/state';
import type { offered } from './bank-notes';
import { ratingView } from './ratings';

export const secured = (t: Issue) => t.kind === 'term' || t.kind === 'line';
export const junior = (t: Issue) => t.kind === 'sub' || t.kind === 'perpetual';
export function validIssue(t: Issue, r = instruments) {
  const par = fromDollars(t.retail ? r.retail : r.institutional);
  if (
    (t.minimum ?? 0) > t.amount ||
    (!secured(t) && t.amount % par) ||
    (t.retail && t.kind !== 'preferred') ||
    (t.rate === 'reset' && t.kind !== 'preferred') ||
    (t.rate === 'hybrid' && t.months && t.months <= r.reset)
  )
    return false;
  if (t.kind === 'preferred')
    return !t.months && t.rate !== 'floating' && t.callable !== false && (t.price ?? 1) === 1;
  if (t.kind === 'perpetual') return !t.months && (t.price ?? 1) === 1;
  if (t.kind === 'sub') return t.months >= r.reset && t.months <= r.longest;
  if (t.entity !== 2) return false;
  if (t.kind === 'senior') return t.months >= r.seniorMin && t.months <= r.seniorMax;
  return (
    !t.callable &&
    (t.price ?? 1) === 1 &&
    t.months >= r.loanMin &&
    t.months <= r.loanMax &&
    (t.rate === 'floating' || (t.kind === 'term' && t.rate === 'fixed'))
  );
}

// Price relative to par. A premium buys the investor a higher contractual
// coupon. Assume a level index for floating periods. Resetting the index
// leaves this negotiated margin intact.
export function couponMargin(t: Issue, marketYield: number) {
  if (!t.price || t.price === 1 || !t.months) return 0;
  const periods = t.months / 3;
  const annuity = marketYield > 0 ? (1 - pow(1 + marketYield / 4, -periods)) / marketYield : periods / 4;
  return (t.price - 1) / annuity;
}
export const marketShift = (rates: MarketRates, r = instruments) =>
  (rates.creditSpread ?? r.benchmark) - r.benchmark;
/** Use the indicated issue grade once. The residual placement and liquidity
 * adjustments concern the offering itself, not another issuer downgrade. */
export function quote(c: Catalog, s: GameState, t: Issue) {
  const r = c.config.instruments;
  const ratings = ratingView(c, s);
  const opinion = t.entity === 1 ? ratings.bank : ratings.parent;
  const pref = t.kind === 'preferred';
  const loan = secured(t);
  const indication = opinion?.pricing[pref ? 'preferred' : junior(t) ? 'subordinated' : 'senior'];
  const room = s.organization.parent?.review;
  if (
    !validIssue(t, r) ||
    !opinion ||
    !indication ||
    !s.bank.capital ||
    (loan && (!room?.size.small || !s.bank.capital.wellCapitalized))
  )
    return null;
  // A correspondent relies on pledged stock and the subsidiary's capital.
  // A distressed unsecured issuer cannot obtain that quote for a note.
  const base = loan ? r.loan_bps : indication.spread_bps;
  if (base === null || (loan && (room?.order || room?.insolvent))) return null;
  const size = fromDollars(r.privateSize);
  const equity = t.entity === 1 ? s.bank.capital.tangibleEquity : (room?.capital.tangibleEquity ?? 0);

  const market = marketShift(s.rates, r);
  const demand = Math.min(1, Math.max(0, 1 - market / r.stressClose));
  const placed = s.bank.finance.issues.reduce(
    (v, i) => v + (i.terms.entity === t.entity && !secured(i.terms) ? i.par : 0),
    0,
  );
  const limit = loan
    ? Math.min(s.bank.capital.tangibleEquity * r.advance, room?.debt.headroom ?? Infinity)
    : Math.max(0, equity * r.capacity * demand - placed);
  const unit = loan ? 1 : fromDollars(t.retail ? r.retail : r.institutional);
  const subscribed = Math.floor(Math.min(t.amount, limit) / unit) * unit;
  const privatePlacement = !loan && (indication.grade === 'NR' || subscribed < size);
  const type = pref ? r.preferred_bps : t.kind === 'senior' ? r.senior_bps : 0;
  const sizeCost = loan ? 0 : r.size_bps * Math.max(0, 1 - subscribed / size);
  const liquidity = loan ? 0 : r.liquidity_bps + (privatePlacement ? r.placement_bps : 0);
  const spread = (base + type + sizeCost + liquidity) / 10000 + market;
  const benchmark =
    t.rate === 'floating'
      ? s.rates.sofr
      : treasuryYield(s.rates, t.rate === 'fixed' && t.months ? t.months : r.reset);
  const marketYield = Math.max(0, benchmark + spread);
  const margin = couponMargin(t, marketYield);
  const coupon = marketYield + margin;
  const fraction = loan
    ? r.loanFee
    : pref
      ? t.retail
        ? r.retailFee
        : r.institutionalFee
      : subscribed < size
        ? r.smallFee
        : r.largeFee;
  const legal = fromDollars(loan ? r.loanLegal : r.legal);
  const underwriting = roundHalfAway(subscribed * fraction);
  const proceeds = t.kind === 'line' ? 0 : roundHalfAway(subscribed * (t.price ?? 1));
  const net = proceeds - underwriting - legal;
  const available =
    coupon >= 0 &&
    (t.entity === 1 || net <= subscribed) &&
    subscribed > 0 &&
    subscribed > legal + underwriting &&
    subscribed >= (t.minimum ?? t.amount) &&
    (t.kind === 'line' || net > 0) &&
    (t.entity !== 2 ||
      pref ||
      !room?.size.small ||
      room.debt.debt + subscribed <= equity * groupConfig.debtToEquity);
  return {
    month: s.meta.monthIndex,
    grade: indication.grade,
    comparison: opinion.privateComparison?.grade ?? null,
    benchmark,
    base_bps: base,
    type_bps: type,
    size_bps: sizeCost,
    liquidity_bps: liquidity,
    market,
    demand,
    spread,
    margin,
    coupon,
    privatePlacement,
    subscribed,
    proceeds,
    underwriting,
    legal,
    net,
    available,
  };
}
export type Quote = NonNullable<ReturnType<typeof quote>>;
export interface Contract {
  id: number;
  terms: Issue;
  quote: Quote;
  start: number;
  maturity: number | null;
  par: number;
  adjustment: number;
  accrued: number;
  coupon: number;
  nextReset: number | null;
  purchased: number;
  tendered: number;
  missed: number | null;
  retired: number | null;
  skipped: number | null;
  declared: number | null;
  eligible: number;
}
export interface Ticket {
  id: number;
  command: InstrumentCommand;
  quote: Quote | null;
  filed: number;
  due: number;
  status: 'pending' | 'settled' | 'denied';
  reason: string;
  bond?: NonNullable<ReturnType<typeof offered>>;
}
export interface Bond {
  id: number;
  issuer: number;
  name: string;
  failed: boolean;
  bought: number;
  due: number;
  par: number;
  cost: number;
  mark: number;
  accrued: number;
  grade: number;
  coupon: number;
  yield: number;
  duration: number;
  convexity: number;
}
export interface Movement {
  month: number;
  entity: 1 | 2;
  id: number;
  source: string;
  debit: string;
  credit: string;
  amount: number;
}
export interface Finance {
  next: number;
  orders: Ticket[];
  issues: Contract[];
  holdings: Bond[];
  postings: Movement[];
  events: { month: number; id: number; detail: string; rate?: number; service?: 'missed' | 'cured' }[];
}
export const openingFinance = (): Finance => ({
  next: 1,
  orders: [],
  issues: [],
  holdings: [],
  postings: [],
  events: [],
});
export function compactFinance(f: Finance, month: number) {
  return {
    ...f,
    orders: f.orders.filter((o) => o.status === 'pending'),
    issues: f.issues.filter((i) => i.retired === null),
    postings: f.postings.filter((p) => p.month >= month - Y - (month % 3)),
    events: [],
  };
}
export function tierTwo(face: number, original: number, remaining: number | null, r = instruments) {
  if (remaining === null) return face;
  return original < r.reset
    ? 0
    : Math.floor((face * Math.min(r.reset / Y, Math.max(0, Math.floor(remaining / Y)))) / (r.reset / Y));
}
export function resetRate(i: Contract, rates: MarketRates, r = instruments) {
  return Math.max(
    0,
    (i.terms.rate === 'reset' ? treasuryYield(rates, r.reset) : rates.sofr) + i.quote.spread + i.quote.margin,
  );
}
export const debtDefault = (f: Finance, entity: number) =>
  f.issues.some((i) => i.terms.entity === entity && i.missed !== null);
export function flowsAt(f: Finance, month: number, entity: number) {
  return f.postings.filter((p) => p.month === month && p.entity === entity);
}
export function netDebit(rows: Movement[], code: string) {
  return rows.reduce((v, p) => v + (p.debit === code ? p.amount : p.credit === code ? -p.amount : 0), 0);
}

/** Income unavailable to common, including equity extinguishment costs.
 * For the common owner include prior claims at both issuers. */
export function preferredCost(f: Finance, from: number, end: number, bankOnly: boolean) {
  return f.postings.reduce(
    (sum, p) =>
      sum +
      (p.month >= from &&
      p.month < end &&
      (!bankOnly || p.entity === 1) &&
      (p.source === 'preferred.dividend' || p.source === 'preferred.premium')
        ? p.amount
        : 0),
    0,
  );
}
