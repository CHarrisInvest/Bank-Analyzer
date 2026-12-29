import type { BusinessCase } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { benchmarkRate } from '../bank/market-rates';
import { roundHalfAway as round } from '../core/money';
import type { GameState } from '../game/state';
import { allocate, unpack } from './profit';
import { sweep } from './economics';
import { exposure } from './powers';
import { closingMatch } from './transfer';
import type { LeaseDesk } from './equipment';

export interface Assumptions {
  ticket: number;
  months: number;
  residual: number;
  coupon: number;
  funding: number;
  vendor: number;
  seats: number;
  ramp: number;
  setup: number;
  overhead: number;
  current: number;
  limit: number;
  cutoff: number;
  purchase: boolean;
  renew: boolean;
  review: boolean;
  share: number;
}
// One discrete unit is one active lease. Approximate average outstanding
// by midpoint of cost and balloon. Replacement rate = 1 / signed life.
export function leaseCurves(c: Catalog, m: Assumptions) {
  const cfg = c.config,
    q = cfg.equipment,
    loan = c.loans.find((p) => p.id === 'equipment_lease');
  if (!loan) throw Error('Missing equipment product');
  const extension = m.renew && m.residual ? q.extension : 0;
  const life = m.months + extension;
  const capacity = Math.max(0, Math.floor((m.seats / (1 / q.support + 1 / (q.files * life))) * m.limit));
  return (['discount', 'standard', 'premium'] as const).flatMap((price, i) =>
    [false, true].map((stress) => {
      const cost = stress ? cfg.profit.stressCost : 1;
      const rate = m.coupon + Number(q.prices[i]);
      // One extension amortizes the remaining balloon to zero. Weight
      // the two outstanding intervals separately and charge no disposal.
      const balance = (m.ticket * (m.months / life + m.residual)) / 2;
      const margin =
        (balance * (rate - m.funding - (stress ? loan.credit.severeNco : loan.credit.ttcNco))) / 12;
      const disposal = m.purchase || m.renew ? 0 : m.ticket * m.residual * (stress ? 1 : q.saleCost);
      const fee = m.ticket * loan.fees.upfront;
      const perFile = fee * m.share - cost * (m.ticket * m.vendor * q.vendorFee + (m.review ? q.review : 0));
      const fixed = m.seats * q.producerCost + q.platform + m.overhead;
      const contribution = (n: number, admit = n / life, retire = n / life) =>
        round(
          n * (margin + fee / life - cost * q.service) -
            retire * disposal +
            admit * (perFile - fee) -
            cost * (fixed + Math.ceil(n / q.support) * q.supportCost),
        );
      const horizon = Math.min(q.horizon, m.cutoff);
      const result = sweep(
        cfg.service,
        cfg.service.pools.treasury,
        {
          integerRamp: true,
          capacity,
          current: m.current,
          prices: 1,
          share: 1,
          fixed,
          ramp: m.ramp,
          upfront: m.setup,
        },
        price,
        cost,
        horizon,
        stress ? cfg.profit.stressVolume : 1,
        (n) => contribution(n),
        (n, prior, month) => {
          const retire = month > life ? n / life : 0;
          return contribution(n, n - prior + retire, retire);
        },
      );
      return { ...result, life, stress, rate, horizon, margin, perFile, disposal, fixed };
    }),
  );
}
export function installation(c: Catalog) {
  const q = c.config.equipment,
    loan = c.loans.find((p) => p.id === 'equipment_lease');
  if (!loan) throw Error('Missing equipment product');
  return {
    ticket: q.tickets[1],
    months: q.terms[1],
    residual: q.residuals[1],
    coupon: q.discount + loan.rate.spread,
    funding: q.discount,
    vendor: 0.5,
    seats: 1,
    ramp: q.terms[1],
    setup: q.platform,
    overhead: 0,
    current: 0,
    limit: 1,
    cutoff: q.horizon,
    purchase: false,
    renew: false,
    review: false,
    share: 1,
  };
}
export function leaseStudy(c: Catalog) {
  const q = c.config.equipment;
  const paths = [];
  for (const ticket of q.tickets)
    for (const months of q.terms)
      for (const residual of q.residuals)
        for (const seats of [1, 3])
          for (const vendor of [0, q.vendorLimit])
            for (const limit of [0.5, 1])
              for (const funding of [q.discount, q.discount + q.prices[2]]) {
                const inputs = {
                  ...installation(c),
                  ticket,
                  months,
                  ramp: months,
                  residual,
                  seats,
                  vendor,
                  limit,
                  funding,
                };
                paths.push({ inputs, curves: leaseCurves(c, inputs) });
              }
  const curves = paths.flatMap((p) => p.curves);
  return {
    paths,
    crossings: curves.reduce((a, x) => a + x.crossings.length, 0),
    misses: curves.filter((x) => x.first === null).length,
    sustained: curves.flatMap((x) => x.cases).filter((x) => x.payback !== null).length,
  };
}
export function leaseQuote(c: Catalog, s: GameState, b: BusinessCase, d: LeaseDesk | undefined) {
  const t = b.terms.lease,
    r = b.terms.route,
    h = d?.history.at(-1);
  if (!t) return null;
  const total = d?.cohorts.reduce((v, x) => v + x.investment, 0) ?? 0;
  const weighted = (k: 'rate' | 'coupon') =>
    total ? (d?.cohorts.reduce((v, x) => v + x.investment * x[k], 0) ?? 0) / total : null;
  const model = installation(c),
    base = benchmarkRate(s.rates, 'ust3y');
  const extension = t.option === 'renew' && t.residual ? c.config.equipment.extension : 0;
  const funding =
    closingMatch(c, s).curve((t.months * (1 + t.residual) + extension * t.residual) / 2) +
    c.config.profit.optionLoan;
  const archive = s.management.history.at(-1);
  const company = s.entityBooks?.children.find((x) => x.scope === b.id);
  const owner = company?.id ?? 1;
  // Annualize paid secured-advance fees over the same twelve months of
  // company investment. Own equity has no booked interest charge. A fee
  // before first booking stays a fixed expense until there is exposure.
  const fees = company?.history.slice(-12).reduce((sum, x) => sum + x.fee, 0) ?? 0;
  const exposureMonths = d?.history.slice(-12).reduce((sum, x) => sum + x.stock, 0) ?? 0;
  const companyRate = exposureMonths ? (fees * 12) / exposureMonths : 0;
  const methods = (['revenue', 'rwa'] as const).map((method) => {
    const split = archive ? allocate(unpack(c, archive), method).filter((x) => x.product === 'business.' + b.id) : [];
    const own = split.find((x) => x.entity === owner), carried = owner === 1 ? undefined : split.find((x) => x.entity === 1);
    // A company's share of the bank's common costs stands on the bank's row of its line.
    const f = own && carried
      ? { ...own, allocated: carried.allocated, overhead: carried.overhead, pretax: own.pretax + carried.pretax, taxShare: carried.taxShare, net: own.net + carried.net }
      : own ?? null;
    const inputs = {
      ...model,
      ticket: t.ticket,
      months: t.months,
      residual: t.residual,
      seats: h?.seats ?? ('producers' in r ? r.producers : 1),
      setup: exposure(r),
      coupon: weighted('coupon') ?? base + model.coupon - model.funding,
      funding: owner === 1 ? funding : companyRate,
      overhead: (exposureMonths ? 0 : fees) + (h?.campaign ?? 0) + (f ? f.allocated + f.overhead : 0),
      purchase: t.option === 'purchase',
      renew: t.option === 'renew',
      limit: h?.reason || b.status !== 'effective' ? 0 : (d?.policy.utilization ?? 1),
      review: !!h?.reviewed,
      current: h?.files ?? 0,
      vendor: h?.opened
        ? h.vendor / h.opened
        : Math.min(c.config.equipment.vendorLimit, t.vendor?.share ?? 0),
      share: r.mode === 'partner' ? r.bankShare : 1,
      ramp: Math.max(t.months + extension, 'rampMonths' in r ? r.rampMonths : 0),
      cutoff: Math.max(0, (t.vendor?.expires ?? Infinity) - s.meta.monthIndex),
    };
    return { method, inputs, actual: f, curves: leaseCurves(c, inputs) };
  });
  const book = Math.max(0, (h?.stock ?? 0) - (h?.acl ?? 0));
  const annual =
    d?.history.slice(-12).reduce((v, x) => v + x.interest + x.penalty + x.gain - x.cost - x.provision, 0) ??
    0;
  const growth = h?.opening ? h.stock / h.opening - 1 : 0;
  const value = round(book + Math.max(0, annual) * (1 + growth));
  const admissions = (h?.opened ?? 0) / t.ticket;
  const cac = h && admissions ? round((h.commission + h.campaign) / admissions) : null;
  const lifetime = methods.map(({ inputs, method }) => ({
    method,
    contribution: round(
      ((inputs.coupon - inputs.funding) * t.ticket * (t.months + t.residual * (t.months + extension))) / 24 -
        c.config.equipment.service * (t.months + extension) -
        (cac ?? 0),
    ),
  }));
  return {
    owner,
    financing: { fees, exposureMonths, companyRate },
    desk: d,
    methods,
    cac,
    lifetime,
    paidWins: (h?.media ?? 0) / t.ticket,
    recommendedAssets: c.config.equipment.scale,
    yield: weighted('rate'),
    book,
    value,
    adverse: round(value * (1 - c.config.profit.cycleDiscount)),
    proceeds: 0,
    guidance:
      'Fixed equipment financing. A higher residual lowers rent and increases return risk. An appointed dealer shares awards with relationship managers. Stop intake at withdrawal. Servicing and collection continue. Proposals transfer no title.',
    reporting:
      '1471 RC-C / HC-C 10, interest and earned fees 4150 RI / HI 1.b. Disposition net 5.l. Legal owner retains title. No office lease or premises depreciation.',
  };
}
