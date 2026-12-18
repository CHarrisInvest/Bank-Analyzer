import { monthIndex } from '../core/ids';
import { createCalendar } from '../core/time';
import { tenderBand, type Offering } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import { fromDollars, roundHalfAway } from '../core/money';
import { scale, type Position, type Register } from './register';
type Action = Offering['action'];
export const retirement = (a: Action) => ['repurchase', 'market', 'tender', 'accelerated'].includes(a);
export const tenderPrice = (quote: number, price: number) =>
  price >= roundHalfAway(quote * (1 + tenderBand.minimum)) && price <= roundHalfAway(quote * (1 + tenderBand.maximum));
export const registeredSale = (a: Action) => a === 'atm' || a === 'followOn';
export const program = (a: Action) => registeredSale(a) || a === 'split' || (retirement(a) && a !== 'repurchase');
export const affiliate = (p: Position, row: Register, threshold: number) =>
  ['organizers', 'director', 'sponsor'].includes(p.holder) ||
  (p.holder !== 'retail' && p.shares / row.shares >= threshold);

/** The last independent month's volume underwrites one window only.
 * One scheduled open-market execution day. ATM agents work all sessions.
 * Neither a program print nor a scenario indication supplies depth. */
export function termsAt(
  c: Catalog,
  s: GameState,
  a: Action,
  size: number,
  m: number,
): {
  month: number;
  quote: number | null;
  volume: number;
  adv: number;
  capacity: number;
  discount: number;
  price: number;
  fee: number;
  impact: number;
} {
  const r = c.config.common.market;
  const x = s.trading.rows.findLast((t) => t.month === m - 1);
  const pending = s.common.orders.at(-1);
  // Preview only: carry the originally observed book for ONE conditional
  // tranche. Scenario rows never contribute a trade to the reference.
  if (pending?.illustrative && pending.terms.action === a && pending.quote.q.market && x?.scenario)
    return { ...pending.quote.q.market, impact: (pending.quote.q.market.impact * size) / pending.terms.shares };
  const quote = x?.volume && !x.scenario ? x.price : null;
  const volume = quote && x ? x.volume : 0;
  const adv = Math.floor(volume / r.days);
  const cap =
    a === 'market'
      ? adv * r.adv
      : a === 'atm'
        ? volume * r.atm
        : a === 'accelerated'
          ? volume * r.block
          : a === 'followOn'
            ? volume * r.bookMonths
            : Number.MAX_SAFE_INTEGER;
  const pressure = Math.min(1, size / Math.max(1, cap));
  const condition = s.valuation.history.at(-1)?.signals.condition ?? 1;
  const discount =
    a === 'followOn'
      ? r.discount + (r.maximum - r.discount) * Math.min(1, pressure + condition)
      : a === 'tender'
        ? -r.premium
        : a === 'accelerated'
          ? -r.dealer
          : a === 'market'
            ? -r.impact * pressure
            : 0;
  const price = roundHalfAway((quote ?? 0) * (1 - discount));
  const fee = a === 'atm' ? r.fee : a === 'followOn' ? r.followFee : 0;
  return {
    month: m - 1,
    quote,
    volume,
    adv,
    capacity: Math.floor(cap),
    discount,
    price,
    fee,
    impact: a === 'split' ? 0 : (retirement(a) ? 1 : -1) * r.impact * Math.min(1, size / Math.max(1, volume)),
  };
}

/** Simplified §4501. Incremental cash reserve, including a release when
 * later primary issuance reduces the same issuer's calendar-year base. */
export function exchangeTax(s: GameState, m: number): boolean {
  const tier = s.trading.rows.findLast((x) => x.month === m - 1)?.tier;
  return tier === 'national' || tier === 'premier';
}
export function excise(c: Catalog, s: GameState, t: Offering, m: number, gross: number): number {
  const r = c.config.common.market;
  const yearStart = m - createCalendar(c.config.game.startDate).monthOfYear(monthIndex(m)) + 1;
  let bought = 0,
    sold = 0,
    paid = 0;
  for (const o of s.common.orders) {
    if (!o.result || !o.final || o.terms.issuer !== t.issuer || o.terms.settle < yearStart || o.terms.settle >= m)
      continue;
    if (retirement(o.terms.action)) {
      if (o.terms.action !== 'repurchase' && o.final.taxable) bought += o.final.gross;
    } else if (o.terms.action !== 'takePrivate') sold += o.final.gross;
    paid += o.final.tax;
  }
  if (retirement(t.action)) {
    if (exchangeTax(s, m)) bought += gross;
  } else sold += gross;
  return (bought > fromDollars(r.exemption) ? roundHalfAway(Math.max(0, bought - sold) * r.excise) : 0) - paid;
}
export function reference(s: GameState, m: number, prior?: { price: number | null; month: number }) {
  return prior?.price ? prior.price / scale(s, prior.month, m) : null;
}
