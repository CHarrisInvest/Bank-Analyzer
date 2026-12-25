// Independent check for the signed five-product example. Rebuild from its
// individual annual tickets and the closed books, without the demand, invoice,
// pricing, sweep or payback helpers. All amounts below are cents.
import { engine, play } from './treasury';
import { openAgency, mandate } from './agency';
import { team } from './wealth';
import type { GameState } from '../src/index';

export function auditAgency(s: GameState) {
  const h = s.entityBooks?.services?.desks[0]?.history.at(-1);
  const x = h?.agency;
  const view = engine.businesses(s).cases[0];
  const pnl = engine
    .profitability(s, { method: 'revenue', span: 'month' })
    .health.find((r) => r.name === 'agency');
  if (!h || !x || !pnl || !view?.economics || !x.premium || !x.mediaWins || !x.eligible)
    throw Error('Missing signed book');
  const admitted = 50000 * (0.4 / 1500 + 0.3 / 6000 + 0.1 / 1800 + 0.1 / 4800 + 0.1 / 20000);
  const perPolicy = Math.round(x.inputs.media / x.mediaWins);
  const channel = x.inputs.leads / h.won;
  // The desk's floor takes in its line's share of the bank's common costs, as a desk of the bank's own does.
  const fixed = h.payroll + h.shared + h.fixed + 100000 * h.prices + pnl.allocated + pnl.overhead;
  const variable = 150 * h.prices + (x.administration - 100000 * h.prices) / h.stock;
  const renewal = x.renewals / x.eligible;
  const oldRate = x.rows.reduce((a, r) => a + r.rate * r.premium, 0) / x.premium;
  const newRate = 0.4 * 0.135 + 0.3 * 0.16 + 0.1 * 0.18 + 0.1 * 0.1 + 0.1 * 0.06;
  const primary = x.primaryVolume / x.premium;
  const max = Math.floor(Math.min(h.limit * h.policy.utilization, h.stock + 60 * h.growth));
  const closingCost =
    h.payroll + h.fixed + h.shared + h.step + h.unitCost + x.inputs.media + x.administration + h.payout;
  const closingCash = x.immediate + x.collected - x.clawback - closingCost;
  const closingProfit = closingCash + x.claim - x.due;
  // Its own result: the share of the bank's common costs stands on its line at the bank (Stage 34, C5).
  if (closingProfit !== pnl.pretax + pnl.allocated + pnl.overhead || closingCost !== pnl.direct || closingCash !== pnl.cash)
    throw Error('Unreconciled agency close');
  const audit = view.economics.curves.map((curve) => {
    const multiplier = curve.price === 'standard' ? 1 : curve.price === 'discount' ? 0.9 : 1.1;
    const paidUnit = (perPolicy * channel * admitted) / (25 * multiplier);
    const profit = (stock: number, old: number, fresh: number, recruits: number) => {
      const placed = (old + fresh) * 200000;
      const volume = [primary, 1 - primary].map((share) => placed * share);
      const override = volume.filter((v) => v >= 20000000).reduce((a, v) => a + v * 0.005, 0);
      const revenue = (oldRate * old + newRate * fresh) * 200000 + override;
      const cost = fixed + stock * variable + (stock >= 500 ? 80000 * h.prices : 0) + recruits * paidUnit;
      return Math.round(revenue * 0.998 * 0.65) - Math.round(curve.cost * cost);
    };
    const level = (n: number) =>
      profit(n, Math.min(n, h.stock) / 12, Math.max(0, n - h.stock) / 12, (n * (1 - renewal)) / 12);
    const values = Array.from({ length: max + 1 }, (_, n) => level(n));
    const crossings = values.flatMap((after, volume) => {
      const before = values[volume - 1];
      return before !== undefined && before < 0 !== after < 0 ? [{ volume, before, after }] : [];
    });
    const current = Math.min(max, Math.floor(h.stock));
    const first = values.findIndex((n) => n >= 0);
    const gap = values.slice(current).findIndex((n) => n >= 0);
    const cases = [0.5, 0.75, 1].map((use) => {
      const volume = Math.floor(max * use * (curve.cost === 1 ? 1 : 0.5));
      const cohorts: number[] = [];
      let cash = -1000000,
        lastDeficit = 0;
      for (let month = 1; month <= 60; month++) {
        const due = cohorts.length === 12 ? Number(cohorts.shift()) : 0;
        const continuing = cohorts.reduce((a, b) => a + b, 0) + due * renewal;
        const target = Math.floor(volume * Math.min(month / 6, 1));
        const arrivals = Math.min(h.growth, Math.max(0, target - continuing));
        cohorts.push(due * renewal + arrivals);
        cash += profit(continuing + arrivals, due * renewal, arrivals, arrivals);
        if (cash < 0) lastDeficit = month;
      }
      return {
        volume,
        pretax: level(volume),
        payback: level(volume) < 0 || cash < 0 || volume > 60 * h.growth ? null : lastDeficit + 1,
      };
    });
    if (
      curve.capacity !== max ||
      curve.current !== current ||
      curve.contribution !== values[current] ||
      curve.first !== (first < 0 ? null : first) ||
      curve.distance !== (gap < 0 ? null : gap) ||
      JSON.stringify(curve.crossings) !== JSON.stringify(crossings) ||
      JSON.stringify(curve.cases) !== JSON.stringify(cases)
    )
      throw Error('Independent agency curve differs at ' + curve.price + ' / ' + curve.cost);
    return {
      price: curve.price,
      cost: curve.cost,
      paidUnit,
      current,
      contribution: values[current],
      max,
      crossings,
      distance: curve.distance,
      cases,
    };
  });
  return {
    month: h.month,
    admitted,
    perPolicy,
    channel,
    paid25: Math.round(admitted * perPolicy * channel),
    closingCost,
    closingCash,
    closingProfit,
    audit,
  };
}
export function agencyCorrections() {
  const s = openAgency(mandate, { ...team, producers: 1 });
  play(s, 19);
  return auditAgency(s);
}
