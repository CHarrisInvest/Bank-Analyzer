import type { BankConfig, TrustContract, TrustModule } from '@denovo/config';
import { roundHalfAway as round } from '../core/money';
import { sweep, type Model } from './economics';
import { personal, custody } from './trust';
import type { TrustClose } from './trust';
import type { ServiceClose } from './service';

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
function basis(c: BankConfig): Basis {
  const q = c.trust;
  return {
    terms: {
      custodyBps: 4,
      equity: 0.6,
      schedule: 'blended',
      engagement: 'qualified',
      expires: 120,
    },
    modules: [],
    participants: q.participants,
    size: 1,
    retention: 1,
    market: 1,
    referral: c.service.referral,
    administration: 1,
    minimum: q.minimum,
    ftp: 0,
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
/** `modules`: the services the department offers beside personal trusts. */
export function trustQuote(c: BankConfig, m: Model, modules: TrustModule[] = []) {
  return trustCurves(c, m, { ...basis(c), modules });
}

// The independent W8 quote above has no installed book. Live sensitivities
// preserve the exact current close. Only incremental business takes a new price.
export function liveTrust(
  c: BankConfig,
  m: Model,
  terms: TrustContract,
  h: ServiceClose,
  t: TrustClose,
  ftp: number,
  expense: number,
  active: boolean,
  enabled: TrustModule[],
) {
  const q = c.trust,
    team = q.team;
  const current = h.stock;
  const observed = {
    accounts: t.accounts,
    participants: t.participants,
    aum: t.total,
    collective: t.collective,
    gross: t.gross,
    billed: t.billed,
    income: t.income,
    ftp,
    expense,
    pretax: t.income + ftp - expense,
  };
  const accountsPerUnit = current ? t.accounts / current : 0;
  const canQuote =
    active &&
    terms.expires > h.month + 1 &&
    h.authority &&
    h.staffing &&
    h.operational &&
    h.funding &&
    current > 0;
  const served = t.rows.filter(
    (r) =>
      r.billable > 0 &&
      (r.kind === 'personal' ||
        (enabled.includes(r.kind) && (r.kind !== 'institutional' || enabled.includes('custody')))),
  );
  const eligible = served.reduce((v, r) => v + r.units, 0);
  const available = canQuote && eligible > 0;
  const room = available ? Math.max(0, h.limit - h.backlog) : 0;
  const unitAum = eligible ? served.reduce((v, r) => v + r.ending, 0) / eligible : 0;
  const unitAccounts = eligible ? served.reduce((v, r) => v + r.accounts, 0) / eligible : 0;
  const attrition = h.opening ? Math.min(1, h.lost / h.opening) : 0;
  const referral = t.newClients ? (t.attorney + t.cpa) / t.newClients : 0;
  const signedCosts = expense - h.payout;
  const overhead = signedCosts - h.unitCost - h.step - t.referrals;
  const atVolume = (n: number, held: number, extra: number) =>
    current && n <= current ? (held * n) / current : held + (n - current) * extra;

  return (['discount', 'standard', 'premium'] as const).flatMap((price) =>
    [false, true].map((stress) => {
      const cost = stress ? c.profit.stressCost : 1,
        demand = stress ? c.profit.stressVolume : 1;
      const rate = c.service.pricing[price];
      // Use observed tickets and fund interests, including the actual sponsor
      // and participant mix. Ineligible cohorts contribute no incremental fees.
      const newlyPriced = served.reduce((v, r) => {
        let fee: number;
        if (r.kind === 'personal') fee = personal(q, r.ending, r.accounts, terms.schedule, rate) / 12;
        else if (r.kind === 'estate') fee = r.settlement * q.estate * rate;
        else if (r.kind === 'retirement') fee = (r.participants * q.participant * rate) / 12;
        else fee = custody(r.ending, Math.max(2, Math.min(5, terms.custodyBps * rate))) / 12;
        const management = enabled.includes('collective') ? (r.collective * q.fund) / 12 : 0;
        return v + fee + management;
      }, 0);
      const pricePerUnit = available ? (newlyPriced * m.share) / eligible : 0;
      const offeredCost = unitAccounts * referral * q.referralCost * m.prices;
      const result = (n: number, prior = n) => {
        const fraction = current ? Math.min(n / current, 1) : 0;
        const extra = Math.max(0, n - current);
        const replacement = Math.max(0, extra - Math.max(0, prior - current) * (1 - attrition));
        const rampAdmissions = Math.max(0, Math.min(current, n) - prior);
        const billed = round(
          t.billed * fraction +
            extra * pricePerUnit -
            (1 - q.partial) *
              (replacement * pricePerUnit + (current ? (rampAdmissions * t.billed) / current : 0)),
        );
        const controls = round((n >= team.stepAt ? team.step : 0) * m.prices);
        const running =
          overhead +
          controls +
          round(Math.min(n + h.backlog, h.limit) * team.each * m.prices) +
          round(t.referrals * fraction + replacement * offeredCost);
        return (
          billed - round(t.reversal * fraction) - round(billed * team.payout) + ftp - round(cost * running)
        );
      };
      const curve = sweep(
        c.service,
        team,
        { ...m, capacity: room },
        price,
        cost,
        c.profit.paybackMonths,
        demand,
        result,
        result,
      );
      const contribution = t.income - h.payout + ftp - round(cost * signedCosts);
      const first = available ? curve.first : null;
      const next = curve.crossings.find((r) => r.volume > current && r.after >= 0);
      return {
        ...curve,
        observed,
        available,
        current,
        contribution,
        accountsPerUnit,
        first,
        attainable: first !== null,
        crossings: available ? curve.crossings : [],
        cases: available ? curve.cases : curve.cases.map((r) => ({ ...r, payback: null })),
        distance: available ? (contribution >= 0 ? 0 : next ? next.volume - current : null) : null,
        capacityGap: available ? result(curve.capacity) : null,
        crossingAum: first === null ? null : round(atVolume(first, t.total, unitAum)),
        crossingAccounts: first === null ? null : atVolume(first, t.accounts, unitAccounts),
      };
    }),
  );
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
