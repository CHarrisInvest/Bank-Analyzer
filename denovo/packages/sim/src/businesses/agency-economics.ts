import type { BankConfig, AgencyContract } from '@denovo/config';
import { roundHalfAway as round } from '../core/money';
import { sweep, type Model } from './economics';
import type { ServiceClose } from './service';
import { activeInsurance, ticketDensity } from './agency';

export function insuranceCurves(
  c: BankConfig,
  m: Model,
  live?: { t: AgencyContract; h: ServiceClose; active: boolean; expense: number; ftp: number },
) {
  const q = c.agency,
    team = c.service.pools.insurance;
  const h = live?.h,
    x = h?.agency,
    t = live?.t;
  const cutoff =
    t && h
      ? Math.min(
          ...[
            t.expires,
            t.appointmentEnd,
            t.failure,
            t.withdrawal,
            t.alternate?.end,
            t.interruption?.start,
          ].filter((date): date is number => date !== undefined && date > h.month),
        )
      : Infinity;
  const horizon = h ? Math.min(q.horizon, Math.max(0, cutoff - h.month - 1)) : q.horizon;
  const enabled =
    !live || (live.active && activeInsurance(live.h) && horizon > 0 && live.h.month + 1 < live.t.expires);
  const signed = x?.premium ? x.rows.reduce((n, r) => n + r.premium * r.rate, 0) / x.premium : undefined;
  const rate = t ? t.mix.reduce((n, r) => n + q.products[r.product].rate * r.share, 0) : q.blended;
  const retention = x?.eligible ? x.renewals / x.eligible : q.retention;
  const ticket = team.unit * 100;
  const fixed =
    live && h && x
      ? live.expense -
        h.payout -
        h.unitCost -
        h.step -
        x.administration -
        (x.acquisition === null ? 0 : x.inputs.media) +
        q.oversight * h.prices
      : m.fixed + q.oversight * m.prices;
  const costPerUnit =
    team.each * m.prices +
    (h?.stock && x ? Math.max(0, x.administration - q.oversight * h.prices - (live?.ftp ?? 0)) / h.stock : 0);
  const max = live
    ? Math.min(m.capacity * live.h.policy.utilization, live.h.stock + live.h.growth * horizon)
    : m.capacity;
  const capacity = Math.floor(enabled ? (t?.loans ? Math.min(max, h?.stock ?? 0) : max) : 0);
  const model = { ...m, capacity };
  const mix = x?.premium ? x.primaryVolume / x.premium : 1 - (t?.alternate?.share ?? 0);
  return (['discount', 'standard', 'premium'] as const).flatMap((price) =>
    [1, q.stress].map((cost) => {
      const demand = cost > 1 ? c.profit.stressVolume : 1;
      // The signed mix is premium-weighted. Only attributed media wins
      // paid CAC. Convert incremental units to policies at the offered ticket.
      const policiesPerUnit = t ? ticketDensity(c, t, c.service.pricing[price]) : null;
      const paidShare = x?.admitted ? Math.min(1, x.mediaWins / x.admitted) : 0;
      const acquisitionPerUnit = (x?.acquisition ?? 0) * paidShare * (policiesPerUnit ?? 0);
      const contribution = (n: number, placed: number, old: number, acquired: number) => {
        const gross = ticket * (old * (signed ?? rate) + (placed - old) * rate);
        const bonus = [mix, 1 - mix].reduce((a, fraction) => {
          const amount = fraction * placed * ticket;
          return a + (amount >= q.threshold ? amount * q.contingency : 0);
        }, 0);
        const net = round((gross + bonus) * m.share * (1 - (1 - q.collection) * q.dispute) * (1 - q.payout));
        const expense = round(
          cost *
            (fixed +
              n * costPerUnit +
              (n >= team.stepAt ? team.step * m.prices : 0) +
              acquisitionPerUnit * acquired),
        );
        return net - expense;
      };
      // Level book for the crossing. Ramp cohorts bill exactly on entry and
      // every twelfth close. Lost accounts must be reacquired within intake.
      const steady = (n: number) =>
        contribution(n, n / 12, Math.min(n, h?.stock ?? 0) / 12, (n * (1 - retention)) / 12);
      const vintages = new Float64Array(12);
      let held = 0;
      const ramp = (target: number, _prior: number, month: number) => {
        if (month === 1) {
          held = 0;
          vintages.fill(0);
        }
        const index = (month - 1) % 12;
        const due = Number(vintages[index]);
        const renew = due * retention;
        held -= due - renew;
        const won = Math.min(Math.max(0, target - held), h?.growth ?? target);
        held += won;
        vintages[index] = renew + won;
        return contribution(held, renew + won, renew, won);
      };
      const result = sweep(c.service, team, model, price, cost, horizon, demand, steady, ramp);
      return {
        ...result,
        policiesPerUnit,
        paidShare,
        acquisitionPerUnit,
        horizon,
        retention,
        rate,
        expense: fixed,
        costPerUnit,
        cases: result.cases.map((k) => ({
          ...k,
          payback:
            k.pretax < 0 || !enabled || k.volume > (h?.growth ?? k.volume) * horizon ? null : k.payback,
        })),
      };
    }),
  );
}

// Independent installed-book check. Dollars converted to cents
// once at the annual boundary. No invoice code, product engine or sweep calls.
export function agencyStudy(c: BankConfig) {
  const q = c.agency,
    t = c.service.pools.insurance;
  const paths = [];
  for (const annual of q.study.fixed)
    for (const rate of q.study.rates)
      for (const retention of q.study.retention)
        for (const payout of q.study.payout)
          for (const share of q.study.shares)
            for (const stress of [1, q.stress]) {
              const target = q.scale / (100 * t.unit);
              const cost = (n: number) =>
                round(stress * (annual / 12 + n * t.each + (n >= t.stepAt ? t.step : 0)));
              const contribution = (n: number) => {
                const premium = (n * t.unit * 100) / 12;
                const fees = round(
                  (premium * rate + (premium >= q.threshold ? premium * q.contingency : 0)) * share,
                );
                return (
                  fees -
                  round(fees * payout) -
                  cost(n) -
                  round((n * (10000 - round(10000 * retention)) * q.study.replacement) / (12 * 10000))
                );
              };
              let first: number | null = null,
                previous = contribution(0);
              const crossings = [];
              for (let n = 1; n <= q.studyLimit; n++) {
                const value = contribution(n);
                if (value < 0 !== previous < 0) {
                  crossings.push({ units: n, before: previous, after: value });
                  first ??= n;
                }
                previous = value;
              }
              let balance = -q.study.setup,
                recovery: number | null = null;
              for (let i = 1; i <= q.horizon; i++) {
                balance += contribution(Math.min(target, Math.floor((i * target) / q.study.ramp)));
                if (balance < 0) recovery = null;
                else recovery ??= i;
              }
              const atTarget = contribution(target);
              const next = crossings.find((x) => x.units > target && x.after >= 0);
              paths.push({
                annual,
                rate,
                retention,
                payout,
                share,
                stress,
                first,
                crossings,
                atTarget,
                distance: atTarget >= 0 ? 0 : next ? next.units - target : null,
                recovery,
              });
            }
  return {
    band: q.band,
    recovery: q.recovery,
    paths,
    crossings: paths.reduce((n, p) => n + p.crossings.length, 0),
    unattainable: paths.filter((p) => p.first === null).length,
    recovered: paths.filter((p) => p.recovery !== null).length,
  };
}
