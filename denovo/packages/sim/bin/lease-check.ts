import type { Catalog } from '../src/bank/catalog';
import type { Assumptions, leaseCurves, leaseStudy } from '../src/businesses/lease-economics';
import { roundHalfAway as cents } from '../src/core/money';

// Fixed observations from the published month 23 bridge at 24377143.
// Freeze these before measuring corrected curves. They are sensitivities,
// independent of later changes in occupancy, market share or workout mix.
const allocations = { revenue: 4806771, rwa: 5190727 };

// Independent cash budget. Build each term's dollar-months and expenses
// directly. No selector, contribution callback or generic sweep is used.
export function budgets(c: Catalog, a: Assumptions) {
  const q = c.config.equipment,
    product = c.loans.find((x) => x.id === 'equipment_lease');
  if (!product) throw Error('Missing product');
  const extra = a.renew && a.residual ? q.extension : 0;
  const life = a.months + extra;
  const balloon = a.residual * a.ticket;
  const exposure = ((a.ticket + balloon) * a.months + balloon * extra) / 2;
  const slots = q.files * life;
  const capacity = Math.floor((a.seats * a.limit * slots * q.support) / (slots + q.support));
  const at = Math.min(capacity, Math.floor(a.current));
  const horizon = Math.min(a.cutoff, q.horizon);
  return q.prices.flatMap((step, i) =>
    [false, true].map((stress) => {
      const load = stress ? c.config.profit.stressCost : 1;
      const demand = stress ? c.config.profit.stressVolume : 1;
      const income = (exposure * (a.coupon + step)) / 12;
      const funding = (exposure * a.funding) / 12;
      const loss = (exposure * (stress ? product.credit.severeNco : product.credit.ttcNco)) / 12;
      const sale = a.purchase || a.renew ? 0 : balloon * (stress ? 1 : q.saleCost);
      const fee = product.fees.upfront * a.ticket;
      const acquisition =
        fee * (1 - a.share) + load * (a.ticket * a.vendor * q.vendorFee + (a.review ? q.review : 0));
      const close = (files: number, starts: number, ends: number) => {
        const desks =
          q.platform + a.seats * q.producerCost + a.overhead + Math.ceil(files / q.support) * q.supportCost;
        const receipts = (files * (income + fee)) / life;
        const costs =
          (files * (loss + funding)) / life +
          load * (desks + q.service * files) +
          starts * acquisition +
          ends * sale;
        return cents(receipts - costs);
      };
      const steady = Array.from({ length: capacity + 1 }, (_, n) => close(n, n / life, n / life));
      const crossings = steady.flatMap((after, volume) => {
        const before = steady[volume - 1];
        return before !== undefined && before < 0 !== after < 0 ? [{ volume, before, after }] : [];
      });
      const first = steady.findIndex((v) => v >= 0);
      const gap = steady.slice(at).findIndex((v) => v >= 0);
      const cases = [0.5, 0.75, 1].map((fraction) => {
        const volume = Math.floor(capacity * fraction * demand);
        let previous = 0,
          cash = -a.setup,
          lastLoss = 0;
        for (let month = 1; month <= horizon; month++) {
          const active = month >= a.ramp ? volume : Math.floor((volume * month) / a.ramp);
          const retire = month <= life ? 0 : active / life;
          cash += close(active, active - previous + retire, retire);
          if (cash < 0) lastLoss = month;
          previous = active;
        }
        return { volume, pretax: steady[volume], payback: lastLoss < horizon ? lastLoss + 1 : null };
      });
      return {
        price: ['discount', 'standard', 'premium'][i],
        stress,
        capacity,
        horizon,
        first: first < 0 ? null : first,
        distance: gap < 0 ? null : gap,
        contribution: steady[at],
        crossings,
        cases,
      };
    }),
  );
}

export function compareBudget(c: Catalog, a: Assumptions, quoted: ReturnType<typeof leaseCurves>) {
  const independent = budgets(c, a);
  for (const [i, b] of independent.entries()) {
    const q = quoted[i];
    // Different arithmetic orders may land on opposite sides of half a cent.
    if (
      !q ||
      b.first !== q.first ||
      b.distance !== q.distance ||
      b.capacity !== q.capacity ||
      b.crossings.length !== q.crossings.length ||
      Math.abs(Number(b.contribution) - q.contribution) > 1 ||
      b.crossings.some(
        (x, j) =>
          x.volume !== q.crossings[j]?.volume ||
          Math.abs(x.before - Number(q.crossings[j]?.before)) > 1 ||
          Math.abs(x.after - Number(q.crossings[j]?.after)) > 1,
      ) ||
      b.cases.some(
        (x, j) =>
          x.volume !== q.cases[j]?.volume ||
          x.payback !== q.cases[j]?.payback ||
          Math.abs(Number(x.pretax) - Number(q.cases[j]?.pretax)) > 1,
      )
    )
      throw Error('Lease budget discrepancy ' + JSON.stringify({ a, b, q }));
  }
  return independent;
}

export function allocatedStudy(c: Catalog, study: ReturnType<typeof leaseStudy>) {
  return Object.entries(allocations).map(([method, overhead]) => {
    const paths = study.paths.map(({ inputs }, index) => ({
      index,
      curves: budgets(c, { ...inputs, overhead }),
    }));
    const curves = paths.flatMap((x) => x.curves);
    return {
      method,
      overhead,
      paths,
      crossings: curves.reduce((v, x) => v + x.crossings.length, 0),
      misses: curves.filter((x) => x.first === null).length,
      sustained: curves.flatMap((x) => x.cases).filter((x) => x.payback !== null).length,
    };
  });
}
