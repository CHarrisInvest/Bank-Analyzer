import type { BankConfig } from '@denovo/config';
import { roundHalfAway as round } from '../core/money';
import { sweep, type Model } from './economics';
import { type Ndfi } from './ndfi';

export interface NdfiQuote {
  limit: number; advance: number; segment:'fund'|'specialty'|'mixed'; months: number; growth: number;
  utilization: number; sofr: number; ftp: number; live?: Ndfi;
}

// Replacement book, equal commitments. Hold today's team and allocated
// costs fixed. A steady contribution spreads audits and fees. The ramp
// instead pays the credit reviewer on each cohort's actual anniversary.
// A mixed mandate shows two stand-alone replacement sensitivities.
// Neither quote borrows the other pool's volume, credit or collateral.
export function ndfiCurves(c: BankConfig, m: Model, v: NdfiQuote) {
  return v.segment==='mixed'
    ? [...segmentCurves(c,m,{...v,segment:'fund'}), ...segmentCurves(c,m,{...v,segment:'specialty'})]
    : segmentCurves(c,m,v);
}
function segmentCurves(c: BankConfig, m: Model, v: NdfiQuote) {
  const q = c.ndfi, t = c.service.pools.ndfi, p = c.loanProducts.find(x => x.id === 'ndfi_fund_finance');
  if (!p) throw Error('Missing NDFI');
  const capacity = Math.min(q.maximum, Math.floor(m.capacity)), r = v.segment==='specialty'?q.specialty:{...p.credit,...p.fees,...p.term,...p.rate,usage:q.usage}, term = r.months;
  const months = Math.min(term, v.months, c.profit.paybackMonths);
  const u = v.live?.input;
  return (['discount', 'standard', 'premium'] as const).flatMap(price => [false, true].map(stress => {
    const cost = stress ? c.profit.stressCost : 1, demand = stress ? c.profit.stressVolume : 1;
    const factor = c.service.pricing[price], limit = v.limit;
    const collateral = Math.floor(limit * Math.min(1,(v.segment==='specialty'?1:q.multiple*v.advance)*(stress?1-q.tighten:1)));
    const used = Math.min(round(limit * (r.usage+(stress?q.stressDraw:0))),collateral);
    const fee = round(round(limit * r.upfront) * m.share);
    const coupon = round(used * Math.max(0, v.sofr + r.spread * factor) / 12);
    const nco = stress ? r.severeNco : r.ttcNco;
    const loss = round(used * nco / 12);
    const expenses = (n: number) => round(m.fixed * cost) + round(t.each * n * m.prices * cost) + (n >= t.stepAt ? round(t.step * m.prices * cost) : 0);
    const matched = (n: number) => round(used * n * v.ftp / 12);
    const result = (n: number) => n * (coupon - loss) + round(fee * n / term) - matched(n) - expenses(n) - round(q.audit * n * m.prices * cost / q.auditEvery);
    const flow = v.segment==='fund'?u?.fund:v.segment==='specialty'?u?.specialty:u?.flow;
    const pace = Math.floor(q.contacts * demand * (u?.demand??1) / (1+c.service.outsideWeight*factor))*limit;
    const curve = sweep(c.service, t, { ...m, capacity, integerRamp: true }, price, cost, months, demand, result);
    const limits = {
      physical: capacity, policy: Math.floor(capacity * v.utilization), growth: Math.floor(v.growth) * months,
      national:Math.floor((flow??0)/limit), sponsors:q.sponsors*Math.floor((u?.single??0)/limit), demand: Math.floor(pace * months / limit), collateral: used ? capacity : 0, single: u && limit <= u.single ? capacity : 0,
      concentration: Math.floor((u?.aggregate ?? 0) / limit), cash: Math.floor((u?.cash ?? 0) / limit),
      capital: Math.floor((u?.capital ?? 0) / limit), authorization: u?.eligible ? capacity : 0
    };
    const attainable = Math.min(...Object.values(limits));
    const binding = Object.keys(limits).filter(k => limits[k as keyof typeof limits] === attainable);
    function path(target: number) {
      let pnl = -m.upfront, cash = pnl, trough = pnl, peak = -cash, capitalGap = 0, lastLoss = 0, activity = 0, achieved = 0;
      let suspended: number | null = null;
      const cohorts: number[] = [];
      const changes = [];
      for (let i = 1; i <= months; i++) {
        const prior = activity;
        activity = Math.min(prior + Math.floor(v.growth), Math.floor(i * pace / limit), target, Math.floor(i * target / Math.max(1, m.ramp)));
        cohorts.push(activity - prior);
        let audits = 0;
        for (let j = i - 1; j >= 0; j -= q.auditEvery)audits += Number(cohorts[j]);
        const expense = expenses(activity) + round(q.audit * audits * m.prices * cost);
        const committed = activity * limit;
        const resultBefore = pnl;
        // Ring-fence full commitments and this month's expenses before
        // collecting upfront fees. Only prior cohorts draw and pay interest.
        peak = Math.max(peak, committed + expense - cash);
        cash += (activity - prior) * fee + prior * (coupon - loss) - expense;
        pnl += prior * (coupon - loss) - matched(prior) + round(activity * fee / term) - expense;
        const provision = round(activity * limit * nco * term / 12);
        const damage = Math.max(0, provision - Math.min(resultBefore, pnl));
        if (u) capitalGap = Math.max(capitalGap, damage - u.leverage, damage + Math.ceil((committed - u.cet1) * u.cet1Target), damage + Math.ceil((committed - u.total) * u.totalTarget));
        if (!u?.eligible || activity > attainable || peak > u.cash || capitalGap) suspended ??= i;
        if (suspended === null) achieved = activity;
        if ((resultBefore < 0) !== (pnl < 0)) changes.push({ month: i, before: resultBefore, after: pnl });
        trough = Math.min(trough, pnl);
        if (pnl < 0) lastLoss = i;
      }
      const conditional = activity === target && lastLoss < months ? lastLoss + 1 : null;
      return {
        target, activity, achieved, operating: pnl, trough, changes, peak, cashGap: Math.max(0, peak - (u?.cash ?? 0)), capitalGap, suspended, conditional,
        funded: suspended === null ? conditional : null
      };
    }
    const paths = curve.cases.map(k => path(k.volume));
    const cases = curve.cases.map((k, i) => ({ ...k, payback: paths[i]?.funded ?? null }));
    const proof = curve.crossings.map(k => ({ ...k, ...path(k.volume) }));
    return {
      ...curve, segment:v.segment, cases, used, collateral, months, pace, limits, attainable, binding, paths, proof,
      atCapacity: result(capacity), atLimit: result(attainable), attainableFirst: proof.find(x => x.after >= 0 && !x.suspended && x.activity === x.volume)?.volume ?? null
    };
  }));
}
