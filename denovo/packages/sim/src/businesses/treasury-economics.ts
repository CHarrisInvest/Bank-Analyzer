import type { Catalog } from '../bank/catalog';
import { roundHalfAway as round } from '../core/money';
import { analysisInvoice } from '../bank/fees';
import { sweep, type Model } from './economics';
import type { TreasuryClose } from './treasury';

// Independent steady-state unit budget. No credit for basic charges
// already earned or a second levy on the same operating balances.
export function treasuryStudy(c: Catalog) {
  const { service, treasury: q, profit, fees } = c.config;
  const t = service.pools.treasury,
    b = q.study;
  const seg = c.depositSegments.findIndex((x) => x.id === 'commercial'),
    family = Number(c.feeFamilyOf[seg]);
  const schedule = fees.families[family]?.presets.find((p) => p.earningsCredit > 0);
  if (!schedule) throw Error('Missing analysis schedule');
  const results = [];
  for (const partner of [true, false])
    for (const middle of [0, 1])
      for (const rate of b.rates)
        for (const destination of ['repo', 'mmf', 'none'])
          for (const stress of [false, true])
            for (const price of ['discount', 'standard', 'premium'] as const) {
              const units = middle ? q.middleUnits : 1,
                adoption = stress ? q.adoption : 1;
              const capacity = Math.floor(
                ((partner ? service.partnerCapacity : t.capacity) * (stress ? q.shockCapacity : 1)) / units,
              );
              const share = partner ? Number(t.bankShare) : 1;
              const cost = stress ? profit.stressCost : 1;
              const fixed =
                (partner ? t.fixed * service.partnerCost : t.fixed + b.team) +
                service.sharedCents +
                b.overhead +
                Object.keys(q.modules).length * q.interface;
              const model = { capacity, current: 0, fixed, prices: 1, share, upfront: b.setup, ramp: b.ramp };
              let hard = 0,
                analysis = 0,
                processing = 0;
              for (const [id, m] of Object.entries(q.modules)) {
                if (id === 'sweep' && destination === 'none') continue;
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
                ((b.balance - moved) * rate + (destination === 'repo' ? moved * Math.min(rate, b.spread) : 0)) /
                  12,
              );
              const result = sweep(
                service,
                t,
                model,
                price,
                cost,
                b.months,
                stress ? profit.stressVolume : 1,
                (n) => {
                  const paid = n * adoption,
                    revenue = round(paid * unit * share);
                  return (
                    revenue -
                    round(revenue * t.payout) +
                    round(funding * paid) -
                    round(cost * (fixed + n * t.each + processing * paid + (n >= t.stepAt ? t.step : 0)))
                  );
                },
              );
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
