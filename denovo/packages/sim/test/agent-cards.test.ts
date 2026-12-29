import { recheck } from '../src/businesses/lifecycle';
import { ENFORCEMENT_ACTIONS } from '@denovo/config';
import { beforeAll, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  businessCommandSchema,
  cardConfig as q,
  cardSchema,
  CUSTOMER_KINDS,
  HOLDINGS,
  MARKETING_TARGETS,
  MARKETING_CHANNELS,
  DECISION_AREAS,
  serviceConfig,
} from '@denovo/config';
import { application, contract, partner, launchCards, cardsExample } from '../bin/cards';
import { engine, play, sign, setup } from '../bin/treasury';
import { delegationDigest, periodRecord, type GameState } from '../src/index';
import { leafOf } from '../src/accounting/coa';
import { cardCAC, invoice, residual, cardContest, newFunnel } from '../src/businesses/cards';
const c = engine.catalog;
function need<T>(x: T | undefined) {
  if (x === undefined) throw Error('Missing test observation');
  return x;
}
const desk = (s: GameState) => need(s.entityBooks?.services?.desks[0]);
const last = (s: GameState) => need(desk(s).history.at(-1));
const row = (s: GameState) => need(last(s).cards);
let initial: ReturnType<typeof engine.save>;
beforeAll(() => {
  initial = engine.save(launchCards());
});
const start = () => engine.load(initial);

it('appends ordered slots, rejects ambiguous share, unreviewed authority and out-of-range terms', () => {
  expect(MARKETING_TARGETS.indexOf('cards')).toBe(9);
  expect(MARKETING_CHANNELS.slice(13)).toEqual(['partnership', 'coBrand']);
  expect(HOLDINGS.indexOf('agentCard')).toBe(9);
  for (const patch of [
    { schemaVersion: 2 },
    { approval: 1.1 },
    { other: 1 },
    { partnerCapacity: 0 },
    { returns: -1 },
  ])
    expect(cardSchema.safeParse({ ...q, ...patch }).success).toBe(false);
  for (const bps of [9, 10, 15, 20, 21]) {
    const parse = (bankShare: number) =>
      businessCommandSchema.safeParse({
        month: 1,
        id: 1,
        action: 'launch',
        terms: { line: 'agentCards', route: { ...partner, bankShare }, cards: { ...contract, bps } },
      }).success;
    expect(parse(bps / 10000)).toBe(bps >= 10 && bps <= 20);
    expect(parse(0.5)).toBe(false);
  }
  expect(application(partner, { ...contract, accepted: false }).businesses.cases[0]?.status).toBe('refused');
});
it('pays on net eligible purchases, never inactive balances, and counts first activation once', () => {
  expect([10, 15, 20].map((x) => residual(100000000, x))).toEqual([100000, 150000, 200000]);
  expect(invoice(q, contract, 100, 10, 1, 0.5)).toEqual({
    purchases: 10000000,
    reversals: 200000,
    qualifying: 9800000,
    share: 14700,
    bounty: 75000,
    earned: 89700,
  });
  expect(invoice(q, contract, 0, 0, 1, 1).earned).toBe(0);
  expect(cardCAC(q, 3000000, 100)).toEqual({ cac: 300, comparison: 'within' });
  expect(cardCAC(q, 3000000, 0)).toEqual({ cac: null, comparison: 'undefined' });
  fc.assert(
    fc.property(fc.integer({ min: 0, max: 100000000 }), fc.integer({ min: 10, max: 20 }), (n, bp) => {
      expect(residual(n, bp)).toBe(Math.floor((n * bp + 5000) / 10000));
    }),
  );
});
it('enforces one pool across paid and organic channels, including displacement at capacity', () => {
  const market = { tam: 100, ai: 0, outside: 0, unserved: 100, rate: 0, aiWeight: 1, outsideWeight: 1 };
  const bid = { id: 1, stock: 0, churn: 0, weight: 2, room: 10, cross: 0, referrals: 0, portable: 0 };
  const f = newFunnel();
  const r = cardContest(c, market, [bid], 0, [{ channel: 13, applications: 20, more: 2 }], f);
  expect(f.baseline).toBe(10);
  expect(f.applications).toBe(60);
  expect(f.approvals).toBeCloseTo(40 * 0.65 + 20 * 0.65 * 1.025);
  expect(f.channels[13]).toBeGreaterThan(0);
  expect(r.awards[0]?.won).toBe(10);
  expect(r.ai + r.outside + r.unserved).toBe(90);
});
it('does not open accounts or book spend on an unfunded or inactive program', () => {
  const s = engine.newGame(setup);
  sign(s, {
    modes: { marketing: 'manual' },
    marketing: { mode: 'advanced', lines: [{ channel: 'coBrand', target: 'cards', monthly: 500 }] },
  });
  play(s);
  expect(s.marketing.spend.reduce((a, b) => a + b, 0)).toBe(0);
  expect(s.entityBooks?.services).toBeUndefined();
  const a = application();
  expect(
    engine.submitDecisions(a, { entityOrders: [{ action: 'commit', month: 11, id: 1, amount: 1 }] }).ok,
  ).toBe(false);
  const short = engine.load(engine.save(a));
  sign(short, { entityOrders: [{ action: 'commit', month: 11, id: 1, amount: partner.setupCents }] });
  expect(engine.forecast(short, { months: 3 }).businesses.at(-1)?.[0]?.service).toBeNull();
  play(a, 2);
  sign(a, { entityOrders: [{ action: 'commit', month: 13, id: 1, amount: partner.setupCents }] });
  const request = { months: 3 };
  const projected = engine.forecast(a, request);
  expect(projected).toEqual(engine.forecast(engine.loadForecast(engine.forecastPacket(a)), request));
  expect(projected.businesses.at(-1)?.[0]?.service?.cards?.earned).toBeGreaterThan(0);
});
// 2026-12-25, Stage 33: the loan origination provider fails in this seed's first month: $10,000, and customers put out. Before: 68.62788, 44.72912, 40.2562, 32.20496, 8.05124, 13675, 241537, 246418, 292655, 35376, 4881, -246418, -918, 397692, 443552.
it('ties approvals and spend to one household holding, fee claim, service journal and both allocations', () => {
  const s = start();
  play(s);
  const h = last(s),
    r = row(s);
  // 2026-12-26, Stage 34, on the owner’s word: the other banks’ fees now follow their own volume and not their size, so they spend and compete a little
  // differently. Was 67.16006, 43.77475, 39.3973, 31.51782, 7.87946, 291351, 236384, 241161, 34620, -241161, 241161, 241161, 396347, -898, 434090.
  expect(r.applications).toBeCloseTo(67.17203, 4);
  expect(r.approvals).toBeCloseTo(43.78251, 4);
  expect(h.won).toBeCloseTo(39.40426, 4);
  expect(r.active).toBeCloseTo(31.52341, 4);
  expect(r.inactive).toBeCloseTo(7.88085, 4);
  expect(r.attributed).toBeGreaterThan(r.incremental);
  expect(s.marketing.organic[9]).toBeCloseTo(r.baseline);
  expect(s.customers.holders[CUSTOMER_KINDS.indexOf('households') * HOLDINGS.length + 9]).toBe(h.stock);
  expect(r).toMatchObject({
    earned: 241203,
    share: 4777,
    bounty: 236426,
    settled: 0,
    media: 200000,
    review: 34626,
    commission: 13643,
    disclosure: 19450,
    acquisition: 291362,
  });
  const record = periodRecord(s.bank.ledger, 12);
  expect(record.activity[leafOf(c.chart, '7190')]).toBe(-241203);
  expect(record.closing[leafOf(c.chart, '1690')]).toBe(241203);
  for (const method of ['rwa', 'revenue'] as const) {
    const report = engine.profitability(s, { method, span: 'month' });
    expect(report.totals.ftp).toBe(0);
    expect(report.totals.net).toBe(report.statement.income.totals.netIncome);
    expect(report.health.find((l) => l.name === 'agentCards')).toMatchObject({
      provision: 0,
      expected: 0,
      interestIncome: 0,
      interestExpense: 0,
      originations: 0,
      fees: 241203,
      operational: 434165,
      averageBalance: 241203,
      rwa: 241203,
      ftp: -899,
      direct: 396357,
    });
  }
  play(s);
  expect(row(s).settled).toBe(r.earned);
  expect(row(s).bounty).toBe(Math.round(last(s).won * 0.8 * 7500));
});
it('retains due amounts during disruption, resumes settlement once and refuses forged histories', () => {
  const s = start();
  play(s);
  const due = row(s).earned;
  s.incidents.tail = 500;
  play(s);
  expect(row(s)).toMatchObject({ settled: 0, due, activated: 0, disrupted: true });
  const claim = row(s).receivable;
  expect(claim).toBe(due + row(s).share);
  play(s);
  expect(row(s).settled).toBe(claim);
  for (const key of [
    'bounty',
    'active',
    'earned',
    'settled',
    'qualifying',
    'commission',
    'acquisition',
    'incremental',
  ] as const) {
    const copy = engine.load(engine.save(s));
    row(copy)[key]++;
    expect(() => engine.load(engine.save(copy))).toThrow();
  }
});
it('preserves bounded forecasts, policy limits, styles, drafts, digest and exact continuation', () => {
  const s = start();
  play(s, 14);
  sign(s, { style: 'handsOn' });
  expect(desk(s).policy.mode).toBe('manual');
  sign(s, { modes: Object.fromEntries(DECISION_AREAS.map((k) => [k, 'policy'])) });
  expect(desk(s).policy.mode).toBe('policy');
  sign(s, { style: 'chair' });
  expect(desk(s).policy.mode).toBe('delegated');
  const hash = engine.hash(s);
  const service = {
    month: 26,
    lines: [{ id: 1, policy: { ...serviceConfig.defaults, mode: 'policy' as const, growth: 1 } }],
  };
  const p = engine.previewService(s, service, { months: 2 });
  expect(engine.hash(s)).toBe(hash);
  expect(p.forecast?.businesses[0]?.[0]?.service?.won).toBeLessThanOrEqual(1);
  sign(s, { service });
  const copy = engine.load(engine.save(s));
  expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)), { months: 2 })).toEqual(p.forecast);
  play(s);
  expect(delegationDigest(s).some((x) => x.control === 'business.agentCards.service')).toBe(true);
  play(s);
  play(copy, 2);
  expect(engine.hash(s)).toBe(engine.hash(copy));
});
it('keeps expired contracts servicing and runs the remaining stock to discharge', () => {
  const s = application(partner, { ...contract, expires: 13 });
  sign(s, { entityOrders: [{ month: 11, id: 1, action: 'commit', amount: partner.setupCents }] });
  play(s, 3);
  expect(s.businesses.cases[0]?.status).toBe('suspended');
  expect(last(s).won).toBe(0);
  expect(row(s).share).toBeGreaterThan(0);
  sign(s, { business: { month: 14, id: 1, action: 'runoff' } });
  play(s, 38);
  expect(desk(s).completed).toBeDefined();
  expect(row(s).receivable).toBe(0);
});
// 2026-12-25, Stage 33: the loan origination provider fails in this seed's first month: $10,000, and customers put out. Before: 431.32.
it('measures a complete second year, refuses excess cash and discharges only after settlement', () => {
  const x = cardsExample();
  // 2026-12-26, Stage 34, on the owner’s word: the other banks’ fees now follow their own volume and not their size, so they spend and compete a little
  // differently. Was 428.73.
  expect(x.years?.[0]?.cac).toBeCloseTo(428.777, 2);
  expect(x.completed).toBe(27);
  expect(x.closes?.at(-3)?.stock).toBeGreaterThan(0);
  expect(x.closes?.at(-2)?.handoff?.cost).toBe(12000);
  expect(x.study.length).toBe(162);
  const organic = need(x.study[2]);
  expect(x.study.every((r) => r.cases.every((p) => p.pretax >= 0 || p.payback === null))).toBe(true);
  expect(x.study[3]?.crossings.map((x) => x.volume)).toEqual([1345, 1500, 1766]);
  expect(x.study[3]?.attainable).toBe(false);
  expect(organic.first).toBe(990);
  expect(organic.first).toBeGreaterThan(q.band[1]);
  expect(organic.crossings[0]).toEqual({ volume: 990, before: -34, after: 129 });
  expect(x.study.filter((r) => r.first === null)).toHaveLength(142);
});
it('requires explicit restart after suspension, preserves service and accepts no live transfer', () => {
  const s = start();
  play(s);
  expect(
    engine.submitDecisions(s, {
      cardTransfer: { month: 13, action: 'transfer', counterparty: 'issuer', id: 1, cost: 0 },
    }).ok,
  ).toBe(false);
  s.enforcement.action = ENFORCEMENT_ACTIONS.indexOf('formal');
  recheck(c, null, s);
  s.enforcement.action = 0;
  play(s);
  expect(last(s)).toMatchObject({ authority: false, won: 0 });
  expect(row(s).share).toBeGreaterThan(0);
  sign(s, { business: { month: 14, action: 'restart', id: 1 } });
  play(s);
  expect(last(s).won).toBeGreaterThan(0);
  sign(s, { business: { month: 15, action: 'offer', id: 1, share: 1, askingCents: 100000 } });
  play(s);
  expect(engine.businesses(s).cases[0]?.economics?.sale.released).toBe(0);
  expect(last(s).stock).toBeGreaterThan(0);
});
it('requires the same issuer behind Build and Lift-out, honors staff overrides and portable attrition', () => {
  for (const route of [
    { mode: 'build', producers: 1, rampMonths: 2, platformCents: 10000 },
    {
      mode: 'liftout',
      producers: 1,
      rampMonths: 1,
      guaranteesCents: 4000,
      signingCents: 6000,
      portableClients: 10,
      attrition: 0.2,
      disputeRisk: 0.25,
    },
  ] as const) {
    const s = application(route);
    sign(s, { entityOrders: [{ month: 11, id: 1, action: 'commit', amount: 10000 }] });
    play(s);
    const policy = { ...serviceConfig.defaults, producers: 1, maximum: 1 };
    sign(s, { service: { month: 12, lines: [{ id: 1, policy }] } });
    play(s);
    expect(last(s).won).toBe(0);
    play(s, 4);
    expect(last(s).payroll).toBeGreaterThan(0);
    expect(last(s).won).toBeGreaterThan(0);
    expect(desk(s).history.reduce((n, h) => n + h.portable, 0)).toBe(route.mode === 'liftout' ? 6 : 0);
    sign(s, { service: { month: 17, lines: [{ id: 1, policy: { ...policy, producers: 0 } }] } });
    play(s);
    expect(last(s).queue).toBeGreaterThan(0);
    expect(last(s).won).toBe(0);
    expect(row(s).qualifying).toBe(0);
    expect(last(s).severance).toBeGreaterThan(0);
  }
});
it('keeps Buy a priced sensitivity with no incoming book or settlement', () => {
  const s = application({
    mode: 'buy',
    priceCents: 5000,
    incomingBookCents: 4000,
    integrationCents: 200,
    integrationRisk: 0.2,
    seller: 'seller',
  });
  const b = need(engine.businesses(s).cases[0]);
  expect(b.status).toBe('marketplace');
  expect(b.acquisition).toMatchObject({ available: false, cost: 5200, settled: 0 });
  expect(b.desk).toBeNull();
});
