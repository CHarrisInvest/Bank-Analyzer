import { treasuryModules, type TreasuryModule } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { roundHalfAway as round } from '../core/money';
import { analysisInvoice } from '../bank/fees';
import { sweep, type Model } from './economics';
import type { TreasuryClose } from './treasury';

interface Case {
  readonly partner: boolean;
  readonly middle: number;
  readonly rate: number;
  readonly destination: string;
  readonly stress: boolean;
  readonly price: 'discount' | 'standard' | 'premium';
  /** The services on offer. */
  readonly modules: readonly TreasuryModule[];
  /** What the bank keeps of the fees, where that is not what the desk's own way says. */
  readonly share?: number;
}
// Independent steady-state unit budget. No credit for basic charges
// already earned or a second levy on the same operating balances.
function budget(c: Catalog, x: Case) {
  const { service, treasury: q, profit, fees } = c.config;
  const { partner, middle, rate, destination, stress, price } = x;
  const t = service.pools.treasury,
    b = q.study;
  const seg = c.depositSegments.findIndex((x) => x.id === 'commercial'),
    family = Number(c.feeFamilyOf[seg]);
  const schedule = fees.families[family]?.presets.find((p) => p.earningsCredit > 0);
  if (!schedule) throw Error('Missing analysis schedule');
  const units = middle ? q.middleUnits : 1,
    adoption = stress ? q.adoption : 1;
  const capacity = Math.floor(
    ((partner ? service.partnerCapacity : t.capacity) * (stress ? q.shockCapacity : 1)) / units,
  );
  const share = x.share ?? (partner ? Number(t.bankShare) : 1);
  const cost = stress ? profit.stressCost : 1;
  const fixed =
    (partner ? t.fixed * service.partnerCost : t.fixed + b.team) +
    service.sharedCents +
    b.overhead +
    x.modules.length * q.interface;
  const model = { capacity, current: 0, fixed, prices: 1, share, upfront: b.setup, ramp: b.ramp };
  let hard = 0,
    analysis = 0,
    processing = 0;
  for (const id of x.modules) {
    if (id === 'sweep' && destination === 'none') continue;
    const m = id === 'integratedPayables' ? q.payables : q.modules[id];
    if (m.hard) hard += m.price * m.units * units;
    else analysis += m.price * m.units * units;
    processing += m.cost * m.units * units;
  }
  const moved = destination === 'none' ? 0 : b.balance;
  const eligible = round((b.balance - moved) * q.collected);
  const invoice = analysisInvoice(
    c,
    seg,
    family,
    schedule,
    rate,
    eligible,
    1,
    round(analysis * service.pricing[price]),
  );
  const unit = round(hard * service.pricing[price]) + invoice.increment;
  // Flat matched curve for the sensitivity. The zero-rate bracket
  // leaves the basis comparison independent of the deposit franchise.
  const funding = round(
    ((b.balance - moved) * rate + (destination === 'repo' ? moved * Math.min(rate, b.spread) : 0)) / 12,
  );
  const month = (n: number) => {
    const paid = n * adoption,
      revenue = round(paid * unit * share);
    return (
      revenue -
      round(revenue * t.payout) +
      round(funding * paid) -
      round(cost * (fixed + n * t.each + processing * paid + (n >= t.stepAt ? t.step : 0)))
    );
  };
  return { model, adoption, cost, unit, funding, invoice, month };
}
export function treasuryStudy(c: Catalog) {
  const { service, treasury: q, profit } = c.config;
  const t = service.pools.treasury,
    b = q.study;
  const results = [];
  for (const partner of [true, false])
    for (const middle of [0, 1])
      for (const rate of b.rates)
        for (const destination of ['repo', 'mmf', 'none'])
          for (const stress of [false, true])
            for (const price of ['discount', 'standard', 'premium'] as const) {
              const { model, adoption, cost, unit, funding, invoice, month } = budget(c, { partner, middle, rate, destination, stress, price, modules: treasuryModules });
              const result = sweep(service, t, model, price, cost, b.months, stress ? profit.stressVolume : 1, month);
              const band = partner ? b.partnerBand : b.buildBand;
              if (
                !stress &&
                !middle &&
                !rate &&
                destination === 'repo' &&
                price === 'standard' &&
                (result.first === null || result.first < band[0] || result.first > band[1])
              )
                throw Error('Treasury bracket missed');
              results.push({
                partner,
                middle,
                adoption,
                rate,
                destination,
                stress,
                unit,
                funding,
                invoice,
                ...result,
              });
            }
  return results;
}

/**
 * One service of the desk by itself, before it is launched: what the study's desk earns with it less what it earns without
 * it, at the study's own base (small customers, fees alone, whatever their deposits earn beside them). `share` is what the
 * bank keeps of its fees, `capacity` how many customers those who run it can serve, and `setup` and `ramp` its launch's.
 */
export function moduleStudy(c: Catalog, id: TreasuryModule, x: { readonly share: number; readonly capacity: number; readonly setup: number; readonly ramp: number }, stress: boolean) {
  const { service, treasury: q, profit } = c.config;
  const at = (modules: readonly TreasuryModule[]) => budget(c, { partner: false, middle: 0, rate: Number(q.study.rates[0]), destination: 'repo', stress, price: 'standard', modules, share: x.share });
  const alone = at([]), added = at([id]), capacity = Math.floor(x.capacity * (stress ? q.shockCapacity : 1));
  return sweep(service, service.pools.treasury, { ...added.model, capacity, upfront: x.setup, ramp: x.ramp }, 'standard', added.cost, q.study.months, stress ? profit.stressVolume : 1, (n) => added.month(n) - alone.month(n));
}

// Live desk sensitivity at its actual paid mix, overhead, signed terms
// and closing FTP. Fixed expense includes interfaces and allocations.
export function liveTreasuryCurves(
  c: Catalog,
  model: Model,
  h: TreasuryClose,
  done: number,
  ftp: number,
  basePrice: number,
) {
  const { service, profit } = c.config,
    t = service.pools.treasury;
  return (['discount', 'standard', 'premium'] as const).flatMap((price) =>
    [false, true].map((stress) => {
      const cost = stress ? profit.stressCost : 1;
      return sweep(service, t, model, price, cost, profit.paybackMonths, stress ? profit.stressVolume : 1, (n) => {
        const scale = done ? n / done : 0;
        const revenue = round(((h.collected - h.partner) * scale * service.pricing[price]) / basePrice);
        return (
          revenue -
          round(revenue * t.payout) +
          round((ftp - h.interest) * scale) -
          round(
            cost *
              (model.fixed +
                h.interfaces +
                h.processing * scale +
                model.prices * (n * t.each + (n >= t.stepAt ? t.step : 0))),
          )
        );
      });
    }),
  );
}
