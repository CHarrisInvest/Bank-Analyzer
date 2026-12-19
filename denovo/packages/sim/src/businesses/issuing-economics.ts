import type { Catalog } from '../bank/catalog';
import { roundHalfAway as round } from '../core/money';
import type { Processor } from '@denovo/config';
import { rewardRate, underwriting, type IssuingClose } from './issuing';
import { sweep, type Model } from './economics';

// Independent renewal budget. Transactors need one statement of funding,
// while a revolver's steady principal equals purchases / payment fraction.
export function assumptions(c: Catalog, t?: Processor, h?: IssuingClose) {
  const q = c.config.issuing,
    a = c.config.cards,
    s = q.study,
    policy = h?.policy ?? t?.policy;
  const consumer = c.loans.find((x) => x.id === 'credit_card_consumer');
  if (!consumer || consumer.rate.type !== 'floating') throw Error('Missing card terms');
  const apr = policy?.spread ?? consumer.rate.spread;
  const funded = h?.books.reduce((n, b) => n + b.balance, 0) ?? 0;
  const limits = h?.books.reduce((n, b) => n + b.limit, 0) ?? 0;
  const active = h?.active ?? 0;
  const stock = active + (h?.inactive ?? 0);
  return {
    spread: apr,
    prime: h ? Number(h.books[0]?.apr) - apr : s.prime,
    line: stock ? limits / stock : q.income[0] * Number(q.multiples[2]),
    approval: policy ? underwriting(c, policy).approval : a.approval,
    payment: q.payment,
    revolve: q.revolve,
    utilization: a.utilization,
    loss: consumer.credit.ttcNco,
    severe: consumer.credit.severeNco,
    reward: policy ? rewardRate(c, policy) : s.cash,
    interchange: t?.interchange ?? s.interchange,
    annual: policy?.annual ?? 0,
    brand: t?.coBrand ? q.coBrand : 0,
    fraud: q.fraud,
    processor: t?.processing ?? s.processor,
    cac: h?.incremental ? h.acquisition / h.incremental : s.cac,
    ftp: s.ftp,
    observed: funded,
  };
}
type Inputs = ReturnType<typeof assumptions>;
export function issueCurves(c: Catalog, m: Model, x = assumptions(c)) {
  const a = c.config.cards,
    q = c.config.issuing,
    t = c.config.service.pools.cards;
  return (['discount', 'standard', 'premium'] as const).flatMap((price, i) =>
    [false, true].map((stress) => {
      const spread = x.spread + (i - 1) * q.premiumPrice;
      const cost = stress ? c.config.profit.stressCost : 1;
      const demand = stress ? c.config.profit.stressVolume : 1;
      const net = Math.min(
        a.opportunity * m.prices * x.utilization * a.activation * (1 - a.returns),
        x.line / (2 - x.revolve + x.revolve / x.payment),
      );
      const revolving = (net * x.revolve) / x.payment;
      const held = net * (1 - x.revolve) + revolving;
      const income =
        (revolving * (1 - x.payment / 2) * (x.prime + spread)) / 12 +
        (x.annual * a.activation) / 12 +
        net * (x.interchange * m.share - x.reward - x.brand);
      const expense =
        (held * (x.ftp + (stress ? x.severe : x.loss))) / 12 +
        cost * (t.each * m.prices + net * (x.fraud + x.processor + q.network));
      // CAC includes reviews at the reference approval rate. Only charge
      // the additional (or saved) reviews for a changed acceptance rate.
      const acquisition = x.cac + (a.review * (1 / x.approval - 1 / a.approval)) / a.completion;
      const at = (n: number, prior = n) =>
        round(
          n * (income - expense) -
            acquisition * (n - prior + prior * a.attrition) -
            cost * (m.fixed + (n >= t.stepAt ? t.step * m.prices : 0)),
        );
      const path = sweep(c.config.service, t, m, price, cost, q.study.months, demand, at, at);
      for (const r of path.cases) if (r.pretax < 0) r.payback = null;
      return {
        ...path,
        spread,
        net,
        held,
        attainable: path.first !== null && path.first <= m.capacity * demand,
      };
    }),
  );
}
export function issueStudy(c: Catalog) {
  const x = assumptions(c),
    q = c.config.issuing,
    a = c.config.cards,
    b = q.study;
  const tests: { vary: string; input: Inputs }[] = [{ vary: 'base', input: x }];
  for (const key of [
    'line',
    'payment',
    'revolve',
    'approval',
    'utilization',
    'loss',
    'reward',
    'fraud',
    'processor',
    'cac',
    'interchange',
  ] as const) {
    const values =
      key === 'reward'
        ? [0, q.premium, 0.02]
        : key === 'interchange'
          ? [0.018, 0.022]
          : [
              x[key] * c.config.profit.stressVolume,
              Math.min(key === 'line' || key === 'cac' ? Infinity : 1, x[key] * c.config.profit.stressCost),
            ];
    for (const v of values) tests.push({ vary: key, input: { ...x, [key]: v } });
  }
  return tests.flatMap(({ vary, input }) =>
    a.study.scale.flatMap((capacity) =>
      issueCurves(
        c,
        {
          capacity,
          current: 0,
          fixed: b.fixed,
          prices: 1,
          share: 1,
          upfront: b.setup,
          ramp: b.ramp,
        },
        input,
      ).map((path) => ({ vary, input, ...path })),
    ),
  );
}
