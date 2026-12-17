import { instruments } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { treasuryYield, type MarketRates } from '../bank/market-rates';
import { pow } from '../core/dmath';
import { roundHalfAway } from '../core/money';
import type { GameState } from '../game/state';
import type { IndustryModel } from '../industry/model';
import { entry } from './instrument-books';
import { band, DEFAULT, DISTRESS, notch } from './scorecard';
import { marketShift, type Bond, type Ticket } from './terms';

// A secondary claim on an existing filing. The instrument's standardized
// coupon and maturity are simulation terms, never attributed to the filer.
export function offered(model: IndustryModel | null, s: GameState, b: number, r = instruments) {
  const a = s.industry;
  if (!model || !a || !model.filed[b] || Number(a.closed[b]) >= 0) return null;
  const col = model.sheet.columns.indexOf('subordinatedDebt');
  const supply = col < 0 ? 0 : Math.floor(Number(a.sheet[b * model.sheet.count + col]) * 100);
  const grade = a.agency?.grade[b] ?? 0;
  if (supply <= 0 || grade >= DISTRESS) return null;
  const held = s.bank.finance.holdings;
  const own = held.reduce((v, h) => v + (h.issuer === b ? h.par : 0), 0);
  const total = held.reduce((v, h) => v + h.par, 0);
  const cap = s.bank.capital?.cet1 ?? 0;
  const room = Math.floor(Math.max(0, Math.min(cap * r.single - own, supply - own, cap * r.aggregate - total)));
  return {
    month: s.meta.monthIndex,
    issuer: b,
    name: model.banks[b]?.name ?? String(b),
    grade,
    rating: band(grade)[0],
    supply,
    room,
    ...notePrice(s.rates, grade, r.bondTerm, r.bondCoupon, r),
  };
}
export function notePrice(rates: MarketRates, grade: number, left: number, coupon: number, r = instruments) {
  const spread = band(notch(grade, 1))[4] / 10000 + r.liquidity_bps / 10000 + marketShift(rates, r);
  const yieldRate = Math.max(0, treasuryYield(rates, left) + spread);
  let price = 0,
    weighted = 0,
    second = 0;
  for (let n = left; n > 0; n -= 3) {
    const pv = ((n === left ? 1 : 0) + coupon / 4) * pow(1 + yieldRate / 4, -n / 3);
    price += pv;
    weighted += n * pv;
    second += (n / 3) * (n / 3 + 1) * pv;
  }
  const accrued = (((3 - (left % 3)) % 3) * coupon) / 12;
  return {
    price: price - accrued,
    duration: price > accrued ? weighted / (price - accrued) / 12 / (1 + yieldRate / 4) : 0,
    convexity: price > accrued ? second / (price - accrued) / ((4 + yieldRate) * (4 + yieldRate)) : 0,
    yield: yieldRate,
  };
}
export function trade(
  c: Catalog,
  s: GameState,
  m: number,
  o: Ticket,
  model: IndustryModel | null,
  available: number,
) {
  const r = c.config.instruments;
  const t = o.command,
    f = s.bank.finance;
  const { book, cash } = entry(c, s, m, 1, o.id);
  if (t.action === 'buyBond' && o.bond) {
    const terms = s.industry ? offered(model, s, t.issuer, r) : o.bond;
    const held = f.holdings.reduce((v, h) => v + h.par, 0);
    const issuer = f.holdings.reduce((v, h) => v + (h.issuer === t.issuer ? h.par : 0), 0);
    const cap = s.bank.capital?.cet1 ?? 0;
    if (
      !terms ||
      terms.yield - o.bond.yield > r.slippage ||
      t.amount > terms.room ||
      t.amount % (r.institutional * 100) ||
      issuer + t.amount > Math.min(cap * r.single, terms.supply) ||
      held + t.amount > cap * r.aggregate
    )
      return false;
    const mark = notePrice(s.rates, terms.grade, r.bondTerm, r.bondCoupon, r);
    const cost = roundHalfAway(mark.price * t.amount);
    if (available < cost || cost <= 0) return false;
    book('securities.purchased', '1330', cash, cost);
    f.holdings.push({
      id: o.id,
      issuer: t.issuer,
      name: model?.banks[t.issuer]?.name ?? String(t.issuer),
      failed: false,
      bought: m,
      due: m + r.bondTerm,
      grade: terms.grade,
      coupon: r.bondCoupon,
      cost,
      mark: 0,
      par: t.amount,
      accrued: 0,
      yield: mark.yield,
      duration: mark.duration,
      convexity: mark.convexity,
    });
    return true;
  }
  if (t.action === 'sellBond') {
    const h = f.holdings.find((h) => h.id === t.id);
    if (!h || t.amount !== h.par || h.grade >= DISTRESS) return false;
    dispose(c, s, m, h, roundHalfAway((h.cost + h.mark) * (1 - r.bid)), false);
    return true;
  }
  return false;
}
function dispose(c: Catalog, s: GameState, m: number, h: Bond, price: number, failed: boolean) {
  const { book, cash, event } = entry(c, s, m, 1, h.id);
  book('bond.mark', '9510', '1335', h.mark);
  book('securities.sold', cash, '1330', h.cost);
  book('securities.sold', cash, '7510', price - h.cost);
  book('bond.interestPaid', failed ? '7510' : cash, c.roles.accruedInterestReceivable, h.accrued);
  if (failed) event('Issuing bank closed. Subordinated claim left in receivership.', true);
  s.bank.finance.holdings = s.bank.finance.holdings.filter((p) => p !== h);
}
export function revalue(c: Catalog, s: GameState, m: number) {
  const r = c.config.instruments;
  for (const h of s.bank.finance.holdings) {
    const { book, cash, event } = entry(c, s, m, 1, h.id);
    const closed = (s.industry?.closed[h.issuer] ?? -1) >= 0;
    const grade = s.industry?.agency?.grade[h.issuer] ?? h.grade;
    if (h.failed || closed || grade === DEFAULT) {
      dispose(c, s, m, h, roundHalfAway(h.par * r.recovery), true);
      continue;
    }
    if (grade > h.grade) event('Issuer downgraded to ' + band(grade)[0], true);
    h.grade = grade;
    const interest = roundHalfAway((h.par * h.coupon) / 12);
    book('bond.interest', c.roles.accruedInterestReceivable, '4226', interest);
    h.accrued += interest;
    const left = h.due - m;
    const amort = roundHalfAway((h.par - h.cost) / (left + 1));
    book('bond.accretion', '1330', '4226', amort);
    h.cost += amort;
    if (left === 0) {
      dispose(c, s, m, h, h.par, false);
      continue;
    }
    if (left % 3 === 0) {
      book('bond.interestPaid', cash, c.roles.accruedInterestReceivable, h.accrued);
      h.accrued = 0;
    }
    const price = notePrice(s.rates, grade, left, h.coupon, r);
    const mark = roundHalfAway(price.price * h.par) - h.cost;
    book('bond.mark', '1335', '9510', mark - h.mark);
    h.mark = mark;
    h.duration = price.duration;
    h.convexity = price.convexity;
    h.yield = price.yield;
  }
}
