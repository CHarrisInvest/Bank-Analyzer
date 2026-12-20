import type { BankConfig } from '@denovo/config';
import { roundHalfAway as round } from '../core/money';
import { sweep, type Model } from './economics';
import type { Warehouse } from './warehouse';

export interface WarehouseQuote {
  limit: number; advance: number; sofr: number; ftp: number; months: number; growth: number;
  utilization: number; live?: Warehouse; days?: number;
}

// A replacement installation at the measured team's fixed cost. The day-0
// parcel must fit alongside yesterday's second parcel. Repeat the same
// legal size in both windows. Quote no terminal value or automatic support.
export function warehouseCurves(c: BankConfig, m: Model, v: WarehouseQuote) {
  const t = c.service.pools.warehouse, q = c.warehouse, p = c.loanProducts.find(l => l.id === 'ndfi_warehouse');
  if (!p) throw Error('No warehouse terms');
  const w = v.live, u = w?.input;
  const capacity = Math.min(q.maximum, Math.floor(m.capacity));
  const months = Math.max(0, Math.min(v.months, c.profit.paybackMonths));
  return (['discount', 'standard', 'premium'] as const).flatMap(price => [false, true].map(stress => {
    const cost = stress ? c.profit.stressCost : 1, demand = stress ? c.profit.stressVolume : 1;
    const days = v.days ?? (stress ? q.days[1] : (q.days[0] + q.days[1]) / 2);
    const parcel = Math.min(Math.floor(v.limit / 2), round(v.limit * q.usage * 30 / days / 2));
    const used = round(parcel * 2 * days / 30);
    const multiple = c.service.pricing[price];
    const fee = 2 * round(round(parcel * p.fees.upfront) * m.share);
    const income = fee + 2 * round(parcel * Math.max(0, v.sofr + p.rate.spread * multiple) * days / 360);
    const loss = round(used * (stress ? p.credit.severeNco : p.credit.ttcNco) / 12);
    const external = (n: number) => n * (income - loss) - round(m.fixed * cost) - round(t.each * n * m.prices * cost) -
      (n >= t.stepAt ? round(t.step * m.prices * cost) : 0);
    const result = (n: number) => external(n) - round(used * n * v.ftp / 12);
    const competition = 1 + c.service.outsideWeight * multiple;
    const pace = Math.floor(Math.min(v.growth, q.contacts * (u?.demand ?? 1) * (u?.season ?? 1) * demand / competition));
    const curve = sweep(c.service, t, { ...m, capacity, integerRamp: true }, price, cost, months, demand, result,
      (n, _, i) => result(Math.min(n, pace * i)));
    const limits = {
      physical: capacity, policy: Math.floor(capacity * v.utilization), demand: pace * Math.min(q.term, months),
      pool: u ? Math.floor(u.stock / v.limit) : capacity,
      collateral: u && parcel ? Math.floor(u.flow * demand * v.advance / competition / (2 * parcel)) : capacity,
      single: u && u.single < v.limit ? 0 : capacity,
      concentration: u ? Math.floor(u.aggregate / v.limit) : capacity,
      cash: u ? Math.floor(u.cash / v.limit) : 0, capital: u ? Math.floor(u.capital / v.limit) : 0,
      authorization: u?.eligible ? capacity : 0
    };
    const attainable = Math.min(...Object.values(limits));
    const binding = Object.entries(limits).filter(([, n]) => n === attainable).map(([k]) => k);
    function path(target: number) {
      let operating = -m.upfront, cash = -m.upfront, trough = operating, peak = m.upfront;
      let lastLoss = 0, capitalGap = 0, cashGap = 0, suspended: number | null = null, activity = 0;
      let achieved = 0, realized = -m.upfront;
      const check = (line: number, i: number) => {
        peak = Math.max(peak, line - cash);
        cashGap = Math.max(cashGap, peak - (u?.cash ?? 0));
        // Existing cash replaces other assets. There is no incremental
        // leverage exposure, but losses erode all three numerators.
        const damage = Math.max(0, -cash);
        if (u) capitalGap = Math.max(capitalGap, damage - u.leverage,
          damage + Math.ceil((line - u.cet1) * u.cet1Target),
          damage + Math.ceil((line - u.total) * u.totalTarget));
        if (activity > attainable || cashGap || capitalGap || !u?.eligible) suspended ??= i;
      };
      for (let i = 1; i <= months; i++) {
        activity = Math.min(target, pace * i, Math.floor(target * Math.min(i, m.ramp) / m.ramp));
        const line = activity * v.limit;
        // Ring fence the entire commitment before any receipts. FTP
        // changes contribution only. Losses reduce capital room.
        check(line, i);
        cash += external(activity);
        operating += result(activity);
        check(line, i);
        if (suspended === null) { achieved = activity; realized = operating; }
        trough = Math.min(trough, operating);
        if (operating < 0) lastLoss = i;
      }
      const conditional = activity === target && lastLoss < months ? lastLoss + 1 : null;
      return {
        target, activity, achieved, realized, operating, trough, peak, cashGap, capitalGap, suspended, conditional,
        funded: suspended === null && conditional !== null && conditional <= q.term && months <= q.term ? conditional : null
      };
    }
    const paths = curve.cases.map(k => path(k.volume));
    const cases = curve.cases.map((k, i) => ({ ...k, payback: paths[i]?.conditional ?? null }));
    const proof = curve.crossings.map(x => ({ ...x, ...path(x.volume) }));
    return {
      ...curve, cases, days, parcel, used, limits, attainable, binding, paths, proof, months, atCapacity: result(capacity), atLimit: result(attainable),
      attainableFirst: proof.find(x => x.after >= 0 && !x.suspended)?.volume ?? null
    };
  }));
}
