import type { BankConfig } from '@denovo/config';
import { roundHalfAway as round } from '../core/money';
import { sweep, type Model } from './economics';

export interface Mix {
  funds: number;
  ftp: number;
  deposit: number;
  placement: number;
  commitment: number;
  usage: number;
  fee: number;
  months: number;
  pace: number;
}
// A steady-state replacement book. All principal is treasury funded at one month.
// The ramp pays idle payroll from signing, with neither launch proceeds nor terminal value.
export function interbankCurves(c: BankConfig, model: Model, m: Mix) {
  const q = c.correspondent,
    t = c.service.pools.correspondent,
    p = c.loanProducts.find((p) => p.id === 'loans_to_depositories');
  if (!p) throw Error('Missing respondent credit');
  const capacity = Math.min(q.roster, Math.floor(model.capacity));
  const duration = Math.min(m.months, c.profit.paybackMonths);
  return (['discount', 'standard', 'premium'] as const).flatMap((price) =>
    [false, true].map((stress) => {
      const cost = stress ? c.profit.stressCost : 1,
        demand = stress ? c.profit.stressVolume : 1;
      const rate = Math.max(
        0,
        m.funds -
          q.depositSpread +
          (price === 'premium' ? -q.priceStep : price === 'discount' ? q.priceStep : 0),
      );
      const used = round(m.commitment * (stress ? 1 : m.usage));
      const service = (n: number) => {
        const fee = round(round(n * t.fee * m.fee * c.service.pricing[price]) * model.share);
        const earnings =
          n *
          (round((used * (m.funds + p.rate.spread)) / 12) +
            (stress ? 0 : round((m.placement * Math.max(0, m.funds - q.placementSpread)) / 12)));
        const interest = round((n * m.deposit * rate) / 12);
        const ftp =
          round((n * m.deposit * (m.ftp - c.profit.optionDeposit)) / 12) -
          round((n * used * m.ftp) / 12) -
          round((n * m.placement * m.ftp) / 12);
        const expense =
          round(n * (t.each * model.prices + q.transactions * q.processing) * cost) +
          round(fee * t.payout) +
          round((n * m.commitment * (stress ? p.credit.severeNco : p.credit.ttcNco)) / 12) +
          round(model.fixed * cost) +
          (n >= t.stepAt ? round(t.step * model.prices * cost) : 0);
        return fee + earnings + ftp - interest - expense;
      };
      const pace = Math.floor(m.pace * demand);
      const curve = sweep(
        c.service,
        t,
        { ...model, integerRamp: true, capacity },
        price,
        cost,
        duration,
        demand,
        service,
        (n, _, month) => service(Math.min(n, month * pace)),
      );
      return {
        ...curve,
        cases: curve.cases.map((r) => ({ ...r, payback: r.volume > pace * duration ? null : r.payback })),
      };
    }),
  );
}
