import { beforeAll, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  brokerageContract,
  brokerageSchema,
  bankConfig,
  serviceConfig,
  DECISION_AREAS,
} from '@denovo/config';
import { engine, play, sign } from '../bin/treasury';
import { openBroker, example } from '../bin/brokerage';
import { network, openWealth, partner } from '../bin/wealth';
import { openTrust, attach } from '../bin/trust';
import { coverage, brokerMonth, commissioning } from '../src/businesses/brokerage';
import { brokerageStudy } from '../src/businesses/brokerage-economics';
import { brokerAvailable } from '../src/businesses/brokerage-books';
import { brokeredPosition } from '../src/bank/wholesale';
import { recheck } from '../src/businesses/lifecycle';
import type { GameState } from '../src/game/state';
function need<T>(x: T | null | undefined) {
  if (x === null || x === undefined) throw Error('Missing observation');
  return x;
}
const c = engine.catalog;
const desk = (s: GameState) => need(s.entityBooks?.services?.desks.find((x) => x.brokerage));
const last = (s: GameState) => need(desk(s).history.at(-1));
const terms = { ...network, network: { ...need(network.network), brokerage: example } };
let saved: ReturnType<typeof engine.save>;
beforeAll(() => {
  const s = openBroker();
  play(s, 14);
  saved = engine.save(s);
});
const start = () => engine.load(saved);
it('requires signed evidence, separate collateral and an earlier option approval', () => {
  expect(brokerageContract.parse(example)).toEqual(example);
  for (const patch of [
    { internal: true },
    { options: undefined },
    { margin: { ...example.margin, after: 2 } },
    { sweep: { ...example.sweep, records: false } },
    { annuity: { ...example.annuity, licensed: false } },
    { robo: { ...example.robo, registered: false } },
    { credit: { ...example.credit, adoption: 0.8 } },
    { crypto: { ...example.crypto, aml: false } },
  ])
    expect(brokerageContract.safeParse({ ...example, ...patch }).success).toBe(false);
  expect(brokerageSchema.safeParse({ ...bankConfig.brokerage, cap: 50000000 }).success).toBe(false);
  expect(commissioning(bankConfig, example, 11).find((a) => a.product === 'margin')?.ready).toBe(18);
});
it('uses only remaining ownership-category room, including fractional grouped accounts', () => {
  expect(coverage(60000000, 2, 1, 24000000, 25000000, true)).toBe(26000000);
  expect(coverage(60000000, 2, 1, 24000000, 25000000, false)).toBe(0);
  fc.assert(
    fc.property(
      fc.integer({ min: 1, max: 500 }),
      fc.integer({ min: 0, max: 100000000 }),
      fc.integer({ min: 0, max: 40000000 }),
      (owners, balance, existing) => {
        const insured = coverage(balance, owners, owners, existing, 25000000, true);
        expect(insured).toBeLessThanOrEqual(balance);
        expect(insured).toBeGreaterThanOrEqual(0);
        expect(insured).toBeLessThanOrEqual(owners * Math.max(0, 25000000 - existing));
      },
    ),
  );
});
it('commissions equities before add-ons and ties the custody, deposit, loan and fee books', () => {
  const s = start(),
    d = desk(s);
  const first = need(d.history.find((h) => h.stock));
  expect(first.wealth?.broker?.live).toEqual([]);
  expect(first.wealth?.rows.every((r) => !r.advisory)).toBe(true);
  const h = last(s),
    w = need(h.wealth),
    b = need(w.broker),
    x = need(h.custody);
  expect(b.live).toHaveLength(8);
  expect(b.trades).toBeGreaterThan(0);
  expect(b.options).toBeGreaterThan(0);
  expect(b.margin).toBeGreaterThan(0);
  expect(x.debt).toBeGreaterThan(0);
  expect(x.unused).toBeGreaterThan(0);
  expect(x.allowance + x.reserve).toBeGreaterThan(0);
  expect(x.sweep).toBeGreaterThan(0);
  expect(brokeredPosition(c, s.bank).brokered).toBeGreaterThanOrEqual(x.sweep);
  expect(b.insured + b.uninsured).toBe(x.sweep);
  expect(w.total).toBe(w.providerAssets + x.sweep);
  expect(w.total).toBe(b.cash + b.equities + b.sweep + b.crypto + b.pending + b.robo);
  expect(w.cash + w.claim - w.due).toBe(w.income);
  expect(w.billed).toBe(Math.round(w.gross * partner.bankShare));
  expect(w.billed + w.provider).toBe(b.gross);
  expect(b.bankPledge + b.dealerPledge).toBeLessThanOrEqual(b.equities);
  const view = engine.businesses(s).cases[0];
  const profit = engine
    .profitability(s, { method: 'revenue', span: 'month' })
    .health.find((l) => l.name === 'networking');
  expect(view?.economics?.curves[0]?.contribution).toBe(profit?.pretax);
  expect(profit?.interestExpense).toBe(x.expense);
  expect(profit?.provision).toBe(x.provision);
  expect(d.history.some((m) => m.wealth?.insuranceIncome)).toBe(true);
  expect(s.businesses.cases[0]?.reviews.some((r) => r.kind === 'license' && r.granted)).toBe(true);
});
it('prices options, advisor and research separately and liquidates disjoint collateral on a crash', () => {
  const s = start(),
    h = last(s),
    x = need(h.wealth?.inputs.broker);
  const price = (equity: number) =>
    brokerMonth(
      bankConfig,
      terms,
      h,
      11,
      { ...x, policy: example.policy, debt: 2500000, paying: 2500000 },
      equity,
      0,
      1,
      10000000,
      0,
      1,
    );
  const flow = {
    opening: 25000000,
    invested: 25000000,
    additions: 0,
    accounts: 1,
    billable: 1,
    price: 1,
    loss: 0,
    before: {
      ending: 25000000,
      annuity: 0,
      cash: 0,
      sweep: 0,
      insured: 0,
      crypto: 0,
      pending: 0,
      robo: 0,
      margin: 4000000,
      bankPledge: 10000000,
      dealerPledge: 10000000,
    },
  };
  const ordinary = price(0).mark(flow);
  expect(ordinary.commissions).toBe(1013);
  expect(ordinary.research).toBe(500);
  expect(ordinary.advice).toBe(3750);
  const shock = price(-0.8);
  const lot = shock.mark(flow);
  expect(lot.bankSale).toBe(2000000);
  expect(lot.dealerSale).toBe(2000000);
  expect(lot.dealerLoss).toBe(2000000);
  expect(lot.ending).toBe(1000000);
  expect(shock.finish()).toMatchObject({ halt: true, bankCalls: 1, dealerCalls: 1 });
});
it('locks recurring terms under each style, keeps drafts isolated and honors zero staffing', () => {
  const s = start();
  const edit = {
    month: s.meta.monthIndex,
    lines: [{ id: 1, policy: serviceConfig.defaults, brokerage: { rate: 0.03, ltv: 0.5, free: false } }],
  };
  const hash = engine.hash(s);
  engine.previewService(s, edit, { months: 2 });
  expect(engine.hash(s)).toBe(hash);
  sign(s, { service: edit });
  play(s);
  expect(last(s).wealth?.broker?.policy).toEqual(edit.lines[0]?.brokerage);
  expect(last(s).wealth?.broker?.research).toBeGreaterThan(0);
  sign(s, { style: 'chair' });
  play(s);
  expect(last(s).policy.mode).toBe('delegated');
  sign(s, { modes: Object.fromEntries(DECISION_AREAS.map((k) => [k, 'policy'])) });
  play(s);
  expect(last(s).policy.mode).toBe('policy');
  sign(s, {
    service: {
      month: s.meta.monthIndex,
      lines: [{ id: 1, policy: { ...serviceConfig.defaults, producers: 0 } }],
    },
  });
  play(s);
  expect(last(s).wealth?.billed).toBe(0);
  expect(last(s).queue).toBeGreaterThan(0);
  expect(brokerAvailable(s, 'credit')).toBe(false);
});
it('preserves supervision stops, claims and a required explicit restart', () => {
  const s = start(),
    old = s.compliance.strength.slice();
  s.compliance.strength.fill(0);
  recheck(c, null, s);
  expect(brokerAvailable(s, 'credit')).toBe(false);
  s.compliance.strength.set(old);
  play(s, 2);
  expect(last(s).wealth?.billed).toBe(0);
  sign(s, { business: { action: 'restart', id: 1, month: s.meta.monthIndex } });
  play(s);
  expect(last(s).authority).toBe(true);
});
it('settles the open book once through runoff and discharge', () => {
  const s = start(),
    copy = engine.load(engine.save(s));
  play(s, 3);
  play(copy, 3);
  expect(engine.hash(copy)).toBe(engine.hash(s));
  sign(s, { business: { action: 'runoff', id: 1, month: s.meta.monthIndex } });
  play(s, 90);
  const d = desk(s);
  expect(d.completed).toBeDefined();
  expect(d.history.filter((h) => h.termination)).toHaveLength(1);
  expect(last(s).custody).toMatchObject({ debt: 0, sweep: 0, outstanding: false });
  expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
}, 30000);
it('preserves finite Trust and advisory competition, interrupted custody and independent continuation', () => {
  const s = openTrust();
  attach(s, 'collective');
  openWealth('privateBanking', s);
  openBroker(example, s);
  play(s, 14);
  const pool = need(s.entityBooks?.services?.markets.find((p) => p.pool === 'wealth'));
  expect(pool.awards).toHaveLength(3);
  expect(pool.ai + pool.outside + pool.unserved + pool.awards.reduce((n, r) => n + r.stock, 0)).toBeCloseTo(
    pool.tam,
    6,
  );
  const prior = need(last(s).wealth);
  expect(prior.linked).toBeGreaterThan(0);
  expect(engine.statements(s, { span: 'month' }).schedules?.rcT?.managed).toBe(
    s.entityBooks?.services?.desks[0]?.history.at(-1)?.trust?.managed,
  );
  s.incidents.tail = 2;
  const copy = engine.load(engine.save(s));
  play(s);
  play(copy);
  expect(engine.hash(copy)).toBe(engine.hash(s));
  expect(last(s).wealth?.rows.reduce((n, r) => n + r.opening, 0)).toBe(prior.total);
  expect(last(s).wealth?.reversal).toBe(prior.claim);
  expect(last(s).wealth?.billed).toBe(0);
}, 30000);
it('retains obligations across a provider exit, refuses self-transfer and accepts consented transfer', () => {
  const s = openWealth('networking', undefined, partner, {
    ...terms,
    network: { ...terms.network, review: { afterMonths: 14, minimumAssets: 100000000000 } },
  });
  play(s, 15);
  expect(last(s).wealth?.providerTerminated).toBe(true);
  const transfer = {
    id: 1,
    action: 'transfer',
    counterparty: 'next',
    cost: 0,
    clientConsent: true,
    successorQualified: true,
  } as const;
  expect(engine.submitDecisions(s, { wealthTransfer: { ...transfer, month: s.meta.monthIndex } }).ok).toBe(
    false,
  );
  for (let n = 0; n < 35 && last(s).custody?.outstanding; n++) play(s);
  expect(
    engine.submitDecisions(s, {
      wealthTransfer: { ...transfer, counterparty: 'outside', month: s.meta.monthIndex },
    }).ok,
  ).toBe(false);
  sign(s, { wealthTransfer: { ...transfer, month: s.meta.monthIndex } });
  play(s);
  expect(last(s).handoff?.counterparty).toBe('next');
  expect(last(s).wealth?.total).toBe(0);
}, 30000);
it('rejects invented bank exposure, client money and changed gross on recovery', () => {
  for (const key of ['bankPledge', 'sweep', 'gross'] as const) {
    const s = start();
    need(last(s).wealth?.broker)[key]++;
    expect(() => engine.load(engine.save(s))).toThrow();
  }
});
it('checks a long bounded packet against the full book without mutating it', () => {
  const s = start();
  play(s, 40);
  const hash = engine.hash(s),
    packet = engine.loadForecast(engine.forecastPacket(s));
  expect(desk(packet).history.length).toBeLessThan(desk(s).history.length);
  expect(engine.forecast(packet, { months: 3 })).toEqual(engine.forecast(s, { months: 3 }));
  expect(engine.hash(s)).toBe(hash);
}, 30000);
it('independently brackets the lean example without hiding overhead or stress misses', () => {
  const study = brokerageStudy(bankConfig);
  const lean = need(
    study.paths.find(
      (p) =>
        p.ticket === 1 &&
        p.trades === 2 &&
        p.share === 0.35 &&
        p.rate === 0.02 &&
        p.cash === 0.1 &&
        !p.use &&
        !p.adoption &&
        p.stress === 1 &&
        !p.seats,
    ),
  );
  expect(lean.crossings).toEqual([{ units: 73, before: -2400, after: 1317 }]);
  expect(lean.recovery).toBe(13);
  expect(study.paths.every((p) => p.crossings.every((a) => a.before < 0 !== a.after < 0))).toBe(true);
  expect(study.unattainable).toBeGreaterThan(0);
});
it('does not replenish a running sweep or double-count simultaneous withdrawals', () => {
  const s = start(),
    before = need(last(s).custody).sweep;
  Object.assign(s.runs.player, { months: 1, severity: 0.4, score: c.config.runs.score.certain });
  play(s);
  const h = last(s),
    b = need(h.wealth?.broker);
  expect(b.flight).toBeGreaterThan(0);
  expect(b.sweep + b.flight).toBeLessThanOrEqual(before);
  expect(s.runs.player.fled).toBeGreaterThanOrEqual(b.flight);
  expect(s.bank.deposits.balance[c.deposits.findIndex((p) => p.id === 'sweep_brokerage')]).toBe(b.sweep);
});
it('keeps subscription and annuity recognition separate and reverses only the open claim', () => {
  const s = openBroker({ ...example, annuity: { ...need(example.annuity), arrangement: 'trail' } });
  sign(s, {
    service: {
      month: s.meta.monthIndex,
      lines: [{ id: 1, policy: serviceConfig.defaults, brokerage: example.policy }],
    },
  });
  play(s, 14);
  const w = need(last(s).wealth);
  const lines = engine.statements(s, { span: 'month' }).schedules?.lines;
  expect(w.insuranceIncome).toBeGreaterThan(0);
  expect(w.dataIncome).toBeGreaterThan(0);
  expect(lines?.find((r) => r.line === 'RI 5.d.(3)')?.amount).toBe(w.insuranceIncome);
  expect(lines?.find((r) => r.line === 'RI 5.d.(1)')?.amount).toBe(
    w.income - need(w.dataIncome) - need(w.insuranceIncome),
  );
  s.incidents.tail = 1;
  play(s);
  expect(last(s).wealth?.income).toBe(-w.claim);
});
it('limits service after expiry and denies a recovery beyond the final month', () => {
  const s = openWealth('networking', undefined, partner, { ...terms, expires: 27 });
  play(s, 14);
  const curves = engine.businesses(s).cases[0]?.economics?.curves;
  expect(curves?.every((a) => a.cases.every((x) => x.payback === null))).toBe(true);
  play(s, 2);
  expect(last(s).wealth?.billed).toBe(0);
  expect(last(s).wealth?.broker?.live).toEqual([]);
  expect(brokerAvailable(s, 'sweep')).toBe(false);
  expect(last(s).wealth?.total).toBeGreaterThan(0);
});
it('keeps a cash-only brokerage outside the bank when no programs were signed', () => {
  const s = openBroker({ supervised: true, policy: example.policy });
  play(s, 15);
  const w = need(last(s).wealth);
  expect(w.broker?.trades).toBeGreaterThan(0);
  expect(w.broker?.live).toEqual([]);
  expect(w.rows.every((row) => row.advisory === 0)).toBe(true);
  expect(w.broker?.cash).toBeGreaterThan(0);
  expect(last(s).custody).toMatchObject({ sweep: 0, debt: 0, unused: 0 });
  expect(
    engine.submitDecisions(s, { poolSales: [{ product: 'securities_based', kind: 'paying', share: 1 }] }).ok,
  ).toBe(false);
});
