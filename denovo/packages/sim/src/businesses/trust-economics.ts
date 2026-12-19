import type { BankConfig, TrustContract, TrustModule } from '@denovo/config';
import { roundHalfAway as round } from '../core/money';
import { sweep, type Model } from './economics';
import { personal, custody } from './trust';
import type { TrustClose } from './trust';

interface Basis {
  modules: TrustModule[];
  terms: TrustContract;
  participants: number;
  size: number;
  retention: number;
  market: number;
  referral: number;
  administration: number;
  minimum: number;
  ftp: number;
}
function basis(c: BankConfig, terms?: TrustContract, t?: TrustClose, ftp = 0): Basis {
  const q = c.trust;
  return {
    terms: terms ?? {
      custodyBps: 4,
      equity: 0.6,
      schedule: 'blended',
      engagement: 'qualified',
      expires: 120,
    },
    modules: t?.inputs.enabled ?? [],
    participants: q.participants,
    size: 1,
    retention: 1 - (t?.attrition ?? 0),
    market: 1,
    referral: c.service.referral,
    administration: 1,
    minimum: q.minimum,
    ftp,
  };
}

// Solve for original $250k units. Fixed team and the observed allocation
// stay in place. Runoff replacements incur referral and part-period drag.
export function trustCurves(c: BankConfig, m: Model, b: Basis) {
  const q = { ...c.trust, minimum: b.minimum },
    t = q.team;
  const lines = (['personal', 'estate', 'custody', 'institutional', 'retirement'] as const).filter(
    (k) => k === 'personal' || b.modules.includes(k),
  );
  const sum = lines.reduce((v, k) => v + q.mix[k][0], 0);
  return (['discount', 'standard', 'premium'] as const).flatMap((price) =>
    [false, true].map((stress) => {
      const cost = stress ? c.profit.stressCost : 1;
      const demand = stress ? c.profit.stressVolume : 1;
      const p = c.service.pricing[price];
      const fees = lines.map((k) => {
        const [w, ticket] = q.mix[k];
        const count = w / sum / ticket / b.size;
        const amount = q.team.unit * 100 * ticket * b.size * b.market;
        const fund = b.modules.includes('collective') ? amount * q.fundShare * q.fund : 0;
        const annual =
          k === 'personal'
            ? personal(q, amount, 1, b.terms.schedule, p) + fund
            : k === 'estate'
              ? amount * q.estate * q.settle * 12 * p
              : k === 'retirement'
                ? b.participants * q.participant * p + fund
                : custody(amount, Math.max(2, Math.min(5, p * b.terms.custodyBps)));
        return { count, annual };
      });
      const monthly = fees.reduce((n, r) => n + r.count * r.annual, 0) / 12;
      const result = (volume: number, prior = volume) => {
        const added = Math.max(0, volume - prior * b.retention);
        const revenue = round(monthly * (volume - added * (1 - q.partial)) * m.share);
        const operating =
          (volume * t.each * b.administration +
            (volume >= t.stepAt ? t.step : 0) +
            q.controlCost +
            q.moduleCost * b.modules.length +
            q.examCost / q.examMonths +
            added * fees.reduce((n, r) => n + r.count, 0) * b.referral * q.referralCost) *
          m.prices;
        return revenue - round(revenue * t.payout) + b.ftp - round(cost * (m.fixed + operating));
      };
      const curve = sweep(c.service, t, m, price, cost, c.profit.paybackMonths, demand, result, result);
      return {
        ...curve,
        attainable: curve.first !== null,
        capacityGap: result(curve.capacity),
        crossingAum: curve.first === null ? null : round(curve.first * t.unit * 100 * b.market),
        accountsPerUnit: fees.reduce((n, f) => n + f.count, 0),
      };
    }),
  );
}
export function liveTrust(c: BankConfig, m: Model, terms?: TrustContract, t?: TrustClose, ftp = 0) {
  return trustCurves(c, m, basis(c, terms, t, ftp));
}
export function trustStudy(c: BankConfig) {
  const q = c.trust;
  const b = basis(c);
  const all: TrustModule[] = ['estate', 'custody', 'institutional', 'retirement', 'collective'];
  const scenarios: Record<string, Partial<Basis>> = {
    personal: {},
    mixed: { modules: all },
    large: { size: 24, terms: { ...b.terms, schedule: 'tiered' } },
    plans: { modules: ['retirement', 'collective'], participants: 500 },
    noFloor: { minimum: 0 },
    losses: { market: 0.7, retention: 0.9, modules: all },
    appreciation: { market: 2 },
    referrals: { retention: 0.95, referral: 1 },
    outsourcing: { administration: 2 },
  };
  const budgets = Object.entries(scenarios).flatMap(([name, patch]) =>
    [1, 2, 3].map((seats) => {
      const team = q.team;
      const salary = (id: string) => Number(c.staffing.roles[id]?.salary);
      const pay = round(
        (seats *
          (salary(team.producer) +
            salary(team.manager) * team.managerRatio +
            salary(team.support) * team.supportRatio) *
          100 *
          c.staffing.pay.loading) /
          12,
      );
      const model = {
        capacity: seats * team.capacity,
        current: 0,
        fixed: pay + team.fixed + c.service.sharedCents,
        share: 1,
        prices: 1,
        upfront: 10000000,
        ramp: 6,
      };
      return { name, seats, model, curves: trustCurves(c, model, { ...b, ...patch }) };
    }),
  );
  const curves = budgets.flatMap((r) => r.curves);
  const base = budgets
    .find((r) => r.name === 'personal' && r.seats === 2)
    ?.curves.find((r) => r.price === 'standard' && r.cost === 1);
  return {
    band: q.band,
    payback: q.payback,
    base,
    crossings: curves.reduce((v, r) => v + r.crossings.length, 0),
    unattainable: curves.filter((r) => !r.attainable).length,
    recoveries: curves.flatMap((r) => r.cases).filter((x) => x.payback !== null).length,
    budgets,
  };
}
