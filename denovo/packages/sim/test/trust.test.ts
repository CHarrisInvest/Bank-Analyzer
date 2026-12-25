import { beforeAll, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  businessCommandSchema,
  trustConfig as q,
  trustSchema,
  serviceConfig,
  DECISION_AREAS,
} from '@denovo/config';
import { engine, play, sign } from '../bin/treasury';
import { applyTrust, attach, build, contract, openTrust, trustExample } from '../bin/trust';
import { custody, personal, performance, statement } from '../src/businesses/trust';
import type { liveTrust } from '../src/businesses/trust-economics';
import { profile, schedule } from '../src/businesses/powers';
import { recheck } from '../src/businesses/lifecycle';
import { delegationDigest, type GameState } from '../src/index';

const c = engine.catalog;
function assertTrustCurve(curve: unknown): asserts curve is ReturnType<typeof liveTrust>[number] {
  if (!curve || typeof curve !== 'object' || !('observed' in curve)) throw Error('Missing trust curve');
}
function need<T>(x: T | undefined) {
  if (!x) throw Error('No record');
  return x;
}
const desk = (s: GameState) => need(s.entityBooks?.services?.desks[0]);
const last = (s: GameState) => need(desk(s).history.at(-1));
const record = (s: GameState) => need(last(s).trust);
let initial: ReturnType<typeof engine.save>;
beforeAll(() => {
  initial = engine.save(openTrust());
});
function start(n = 6) {
  const s = engine.load(initial);
  play(s, n);
  return s;
}

it('uses a dated qualified engagement, concurrent plan and powers and explicit renewal at any scale', () => {
  const s = start(1),
    b = need(s.businesses.cases[0]);
  expect([b.filed, b.officer, b.earliest, b.consent, b.effective, desk(s).paid]).toEqual([
    1, 4, 10, 11, 11, 13,
  ]);
  expect(b.reviews.map((r) => [r.kind, r.due, r.granted])).toEqual([
    ['plan', 3, true],
    ['powers', 4, true],
  ]);
  expect(s.businesses.events.some((e) => e.message.includes('fresh consent'))).toBe(true);
  expect(last(s).staffing).toBe(false);
  expect(record(s).income).toBe(0);
  expect(schedule(c, profile(c, 'trust'), b.terms, 1, true).earliest).toBe(13);
  const unqualified = applyTrust({ ...contract, engagement: 'trainee' });
  expect(unqualified.businesses.cases[0]?.reviews.at(-1)).toMatchObject({
    kind: 'powers',
    granted: false,
    odds: 0,
  });
  expect(unqualified.entityBooks?.services).toBeUndefined();
});
it('rejects invented approvals, mismatched contracts and invalid schedules', () => {
  for (const patch of [
    { schemaVersion: 2 },
    { extra: true },
    { review: 2 },
    { collection: 2 },
    { team: { ...q.team, manager: 'branchManager' } },
  ])
    expect(trustSchema.safeParse({ ...q, ...patch }).success).toBe(false);
  for (const trust of [
    undefined,
    { ...contract, custodyBps: 1 },
    { ...contract, approved: true },
    { ...contract, equity: -1 },
  ])
    expect(
      businessCommandSchema.safeParse({
        month: 1,
        id: 1,
        action: 'launch',
        terms: { line: 'trust', route: build, trust },
      }).success,
    ).toBe(false);
});
it('reconciles independent annual marginal bands, floor and custody cents', () => {
  expect(personal(q, 600000000, 1, 'tiered')).toBe(4500000);
  expect(personal(q, 600000000, 1, 'blended')).toBe(4500000);
  expect(personal(q, 100000000, 1, 'tiered')).toBe(1000000);
  expect(personal(q, 500000000, 1, 'tiered')).toBe(4000000);
  expect([39999000, 40000000, 40001000].map((a) => personal(q, a, 1, 'blended'))).toEqual([
    300000, 300000, 300008,
  ]);
  expect([2, 5].map((bp) => custody(10000000000, bp))).toEqual([2000000, 5000000]);
  expect(performance(10000000, 0.6, -0.25, 0.05)).toEqual({ stock: -1500000, bond: 200000 });
  fc.assert(
    fc.property(fc.integer({ min: 0, max: 1000000000 }), (a) => {
      expect(personal(q, a, 1, 'tiered')).toBe(
        Math.max(
          300000,
          Math.round(
            (Math.min(a, 1e8) * 4 + Math.min(4e8, Math.max(0, a - 1e8)) * 3 + Math.max(0, a - 5e8) * 2) / 400,
          ),
        ),
      );
    }),
  );
});
it('collects half a monthly minimum for 25 admissions, reverses the uncollected claim on disruption', () => {
  const s = start(4),
    t = record(s);
  expect(t).toMatchObject({ total: 625000000, gross: 312500, claim: 6250, cash: 306250, returns: 0 });
  const form = engine.statements(s, { scope: 'bank', span: 'month' }).schedules;
  expect(form?.lines.find((x) => x.line === 'RI 5.a')?.amount).toBe(312500);
  expect(form?.rcT?.managed).toBe(t.total);
  expect(form?.rcT?.claim).toBe(6250);
  s.incidents.tail = 1;
  play(s);
  expect(record(s)).toMatchObject({ billed: 0, claim: 0, reversal: 6250, income: -6250, cash: 0 });
  expect(last(s).queue).toBeGreaterThan(0);
  expect(last(s).won).toBe(0);
});
// 2026-12-25, Stage 33: the loan origination provider fails in this seed's first month: $10,000, and customers put out. Before: -756, 1306537601, 4443169178, 146.0369155578192, -11779259, 1481219891, 3778915, 3779696, 5035690749.
it('delivers every service once, separates collective interests, and discharges duties after runoff', () => {
  const r = trustExample();
  const h = need(r.closes?.find((x) => x.month === 50));
  const t = need(h.trust);
  expect(t.rows.map((x) => x.kind)).toEqual(['personal', 'estate', 'custody', 'institutional', 'retirement']);
  expect(t.participants).toBeGreaterThan(0);
  expect(t.collective).toBeGreaterThan(0);
  expect(t.total).toBe(t.rows.reduce((n, x) => n + x.ending, 0));
  expect(t.managed + t.custodial).toBe(t.total);
  expect(t.rows.map((x) => x.gross).every((n) => n > 0)).toBe(true);
  for (const x of t.rows) {
    if (x.kind === 'retirement') expect(x.admin).toBe(Math.round(x.billable * 50000));
    if (x.kind === 'estate') expect(x.estate).toBe(Math.round(x.settlement * 0.02));
    if (x.custodial) expect(x.safekeeping).toBe(Math.round(Math.round(x.base * 0.0004) / 12));
    if (x.kind !== 'personal' && x.kind !== 'retirement') expect(x.collective).toBe(0);
  }
  let assets = 0,
    claim = 0;
  for (const h of r.closes ?? []) {
    const t = need(h.trust);
    for (const x of t.rows)
      assets +=
        x.additions +
        x.contribution -
        x.withdrawal -
        x.distribution -
        x.settlement +
        x.stock +
        x.bond -
        x.departed -
        x.transfer;
    claim += t.income - t.cash;
    expect([assets, claim]).toEqual([t.total, t.claim]);
    if (!h.authority) expect(t.gross).toBe(0);
  }
  expect([assets, claim]).toEqual([0, 0]);
  expect(r.completed).toBeGreaterThan(51);
  expect(r.reports[0]?.line?.fees).toBe(r.reports[1]?.line?.fees);
  expect(r.study.base?.capacityGap).toBe(-382500);
  expect(r.study.base?.first).toBeNull();
  expect(r.study.base?.cases.at(-1)?.payback).toBeNull();
  expect(r.study.crossings).toBe(14);
  expect(r.study.unattainable).toBe(150);
  expect(r.study.recoveries).toBe(7);
  const after = need(r.closes?.find((x) => x.month === 51)?.trust);
  // 2026-12-25, Stage 34, repairs 1 and 2 (the reserve on loans one payment behind, all the interest a borrower owes): was 1306537601, 4443169178; with
  // repair 1 alone 1306537843, 4443169625.
  expect(after).toMatchObject({
<<<<<<< 9803f736c6099098c28fbc0dd4240c76cffa085e
    collective: 1306537330,
    total: 4443168427,
=======
    collective: 1305893937,
    total: 4442927867,
>>>>>>> 25fecacddf65d208aa7c8a1c01c9ee5af72bc36b
    gross: 0,
    income: -755,
    claim: 0,
  });
  const live = need(r.view?.economics);
  for (const curve of live.curves) {
    assertTrustCurve(curve);
<<<<<<< 9803f736c6099098c28fbc0dd4240c76cffa085e
    // 2026-12-25, Stage 34, repairs 1 and 2 (the reserve on loans one payment behind, all the interest a borrower owes): was 146.0369155578192, 5035690749,
    // 1481219891, 3779696, 3778915, -11779259; with repair 1 alone 146.03694943566578, 5035691248, 1481220165, 3779697, 3778916, -11779145.
    expect(curve.accountsPerUnit * h.stock).toBeCloseTo(146.03688308199875, 9);
    expect(curve.observed).toMatchObject({
      aum: 5035689902,
      collective: 1481219582,
      billed: 3779694,
      income: 3778913,
      pretax: -11779608,
=======
    expect(curve.accountsPerUnit * h.stock).toBeCloseTo(145.9213587850433, 9);
    expect(curve.observed).toMatchObject({
      aum: 5035436147,
      collective: 1480487857,
      billed: 3777289,
      income: 3776509,
      pretax: -11502810,
>>>>>>> 25fecacddf65d208aa7c8a1c01c9ee5af72bc36b
    });
    if (curve.cost === 1) expect(curve.contribution).toBe(curve.observed.pretax);
    expect(curve.attainable).toBe(false);
  }
});
it('keeps client losses outside income, isolates pricing vintages and blocks stale capabilities', () => {
  const s = start(),
    h = last(s),
    t = record(s);
  const shock = statement(c, h, contract, 1, desk(s).history.at(-2)?.trust, {
    ...t.inputs,
    equityReturn: -1,
  });
  expect(shock.total).toBeLessThan(t.total);
  expect(shock.income).toBe(t.income);
  expect(shock.attrition).toBeGreaterThan(t.attrition);
  expect(
    engine.submitDecisions(s, {
      business: {
        action: 'launch',
        id: 2,
        month: s.meta.monthIndex,
        terms: { line: 'institutional', route: build },
      },
    }).ok,
  ).toBe(false);
  sign(s, {
    service: {
      month: s.meta.monthIndex,
      lines: [{ id: 1, policy: { ...serviceConfig.defaults, pricing: 'premium' } }],
    },
  });
  play(s);
  expect(record(s).rows.map((x) => x.price)).toEqual(['standard', 'premium']);
});
it('bounds drafts and supports manual overrides, set-all, style, digest, reload and worker projections', () => {
  const s = start(17);
  sign(s, { style: 'chair' });
  expect(desk(s).policy.mode).toBe('delegated');
  sign(s, { modes: Object.fromEntries(DECISION_AREAS.map((k) => [k, 'policy'])) });
  expect(desk(s).policy.mode).toBe('policy');
  const hash = engine.hash(s);
  const service = {
    month: s.meta.monthIndex,
    lines: [{ id: 1, policy: { ...serviceConfig.defaults, growth: 1, producers: 0 } }],
  };
  const preview = engine.previewService(s, service, { months: 2 });
  expect(engine.hash(s)).toBe(hash);
  sign(s, { service });
  const copy = engine.load(engine.save(s));
  const packet = engine.loadForecast(engine.forecastPacket(s));
  expect(engine.forecast(packet, { months: 2 })).toEqual(preview.forecast);
  play(s);
  expect(s.changes.some((x) => x.control === 'business.trust.service')).toBe(true);
  play(s);
  play(copy, 2);
  expect(engine.hash(s)).toBe(engine.hash(copy));
  expect(last(s).queue).toBeGreaterThan(0);
  expect(last(s).won).toBe(0);
  sign(s, { style: 'chair' });
  play(s);
  expect(delegationDigest(s).some((x) => x.control === 'business.trust.service')).toBe(true);
});
it('suspends on officer loss, continues servicing and requires a player restart', () => {
  const s = start();
  desk(s).team.producers = 0;
  recheck(c, null, s);
  expect(s.businesses.cases[0]?.status).toBe('suspended');
  play(s, 5);
  expect(last(s).authority).toBe(false);
  expect(last(s).revenue).toBeLessThanOrEqual(0);
  expect(last(s).stock).toBeGreaterThan(0);
  sign(s, { business: { action: 'restart', id: 1, month: s.meta.monthIndex } });
  play(s);
  expect(last(s).authority).toBe(true);
});
it('refuses a missing release and an unaffordable successor and settles a consented handoff once', () => {
  const s = start();
  sign(s, { business: { action: 'runoff', month: s.meta.monthIndex, id: 1 } });
  play(s);
  const transfer = {
    id: 1,
    month: s.meta.monthIndex,
    action: 'transfer',
    counterparty: 'successor',
    clientConsent: true,
    successorQualified: true,
    cost: 0,
  } as const;
  expect(engine.submitDecisions(s, { trustTransfer: { ...transfer, clientConsent: false as true } }).ok).toBe(
    false,
  );
  sign(s, { trustTransfer: { ...transfer, cost: 1e13 } });
  play(s);
  expect(record(s).total).toBeGreaterThan(0);
  const prior = record(s).total;
  sign(s, { trustTransfer: { ...transfer, month: s.meta.monthIndex } });
  play(s);
  expect(record(s).rows.reduce((v, r) => v + r.transfer, 0)).toBe(prior);
  expect(record(s).total).toBe(0);
  play(s, 2);
  expect(desk(s).completed).toBeDefined();
});
it('rejects cent shifts in historic gross flows, balances, participants, fees and claims', () => {
  const s = start();
  for (const key of ['claim', 'billed', 'participants', 'total', 'cash', 'reversal'] as const) {
    const copy = structuredClone(s);
    record(copy)[key]++;
    expect(() => engine.load(engine.save(copy))).toThrow();
  }
  const copy = structuredClone(s);
  const a = need(desk(copy).history[4]?.trust?.rows[0]);
  a.distribution++;
  a.contribution++;
  expect(() => engine.load(engine.save(copy))).toThrow();
});
it('pays a platform partner only for delivered service and withdraws privileges at expiry', () => {
  const route = { mode: 'partner', counterparty: 'vendor', bankShare: 0.6, setupCents: 10000 } as const;
  const s = applyTrust({ ...contract, expires: 17 }, route);
  expect(s.businesses.cases[0]?.effective).toBe(7);
  sign(s, { entityOrders: [{ id: 1, month: 11, action: 'commit', amount: 10000 }] });
  play(s, 5);
  expect(record(s).gross).toBeGreaterThan(0);
  expect(record(s).billed).toBe(Math.round(record(s).gross * 0.6));
  play(s, 2);
  expect(s.businesses.cases[0]?.status).toBe('suspended');
  expect(record(s).billed).toBe(0);
  expect(record(s).due).toBeGreaterThan(0);
  expect(record(s).total).toBeGreaterThan(0);
});
it('does not purchase client assets or presume consent to transfer during conversion', () => {
  const proposal = applyTrust(contract, {
    mode: 'buy',
    priceCents: 1000000,
    incomingBookCents: 1e9,
    integrationCents: 500000,
    integrationRisk: 0.25,
    seller: 'owner',
  });
  sign(proposal, { business: { action: 'renew', id: 1, month: 11 } });
  play(proposal);
  expect(proposal.businesses.cases[0]?.status).toBe('marketplace');
  expect(engine.businesses(proposal).cases[0]?.acquisition?.cases[1]).toMatchObject({
    clientAssets: 750000000,
    bankAssets: 0,
    netBookLessCost: null,
  });
  expect(proposal.entityBooks?.services).toBeUndefined();
  const s = start();
  sign(s, {
    business: {
      action: 'convert',
      id: 1,
      month: s.meta.monthIndex,
      counterparty: 'vendor',
      bankShare: 0.4,
      setupCents: 10000,
    },
  });
  play(s);
  expect(s.businesses.cases.map((b) => b.status)).toEqual(['runoff', 'review']);
  expect(record(s).total).toBeGreaterThan(0);
  expect(record(s).billed).toBe(0);
  expect(engine.load(engine.save(s)).businesses).toEqual(s.businesses);
});
it('caps lift-out wins at consented portable relationships and charges signing once', () => {
  const s = applyTrust(contract, {
    mode: 'liftout',
    signingCents: 2000000,
    guaranteesCents: 8000000,
    producers: 2,
    rampMonths: 2,
    portableClients: 10,
    disputeRisk: 0.2,
    attrition: 0.25,
  });
  sign(s, { business: { action: 'renew', id: 1, month: 11 } });
  play(s, 2);
  sign(s, { entityOrders: [{ id: 1, month: 13, action: 'commit', amount: 10000000 }] });
  play(s, 7);
  const moved = desk(s).history.filter((x) => x.moved > 0);
  expect(moved).toHaveLength(1);
  expect(moved[0]?.moved).toBeLessThanOrEqual(6);
  expect(record(s).accounts).toBeCloseTo(last(s).stock);
});

// 2026-12-25, Stage 33: the loan origination provider fails in this seed's first month: $10,000, and customers put out. Before: 898590090.
it('carries invested collective interests through an outage, recovery, runoff and signed transfer', () => {
  const s = engine.load(initial);
  attach(s, 'collective');
  play(s, 4);
<<<<<<< 9803f736c6099098c28fbc0dd4240c76cffa085e
  // 2026-12-25, Stage 34, repairs 1 and 2 (the reserve on loans one payment behind, all the interest a borrower owes): was 898590090; with repair 1 alone
  // 898590132.
  expect(record(s).collective).toBe(898590107);
=======
  expect(record(s).collective).toBe(898062302);
>>>>>>> 25fecacddf65d208aa7c8a1c01c9ee5af72bc36b
  const partial = { ...last(s), served: last(s).stock / 2 };
  const firstFund = statement(c, partial, contract, 1, desk(s).history.at(-2)?.trust, {
    ...record(s).inputs,
    enabled: ['collective'],
  });
  const row = need(firstFund.rows[0]);
  expect(row.managedBase).toBe(
    Math.round(
      (row.fund.opening - row.fund.departed - row.fund.released) / 2 +
        row.fund.subscribed -
        Math.round((row.additions * q.fundShare) / 2) * (1 - q.partial),
    ),
  );
  s.incidents.tail = 1;
  play(s);
  const interrupted = record(s);
  expect(interrupted.gross).toBe(0);
  expect(interrupted.collective).toBeGreaterThan(0);
  expect(interrupted.rows.every((r) => r.fund.subscribed === 0 && r.management === 0)).toBe(true);
  const erased = structuredClone(s);
  record(erased).collective = 0;
  expect(() => engine.load(engine.save(erased))).toThrow();
  const tampered = structuredClone(s);
  const broken = need(record(tampered).rows[0]);
  broken.fund.released++;
  broken.fund.subscribed++;
  expect(() => engine.load(engine.save(tampered))).toThrow();
  expect(engine.statements(s, { scope: 'bank', span: 'month' }).schedules?.rcT?.collective).toBe(
    interrupted.collective,
  );
  play(s, 2);
  expect(record(s).gross).toBeGreaterThan(0);
  sign(s, { business: { action: 'runoff', month: s.meta.monthIndex, id: 1 } });
  play(s);
  expect(record(s).collective).toBeGreaterThan(0);
  expect(record(s).gross).toBe(0);
  const pending = record(s).collective;
  sign(s, {
    trustTransfer: {
      action: 'transfer',
      id: 1,
      month: s.meta.monthIndex,
      counterparty: 'Successor',
      clientConsent: true,
      successorQualified: true,
      cost: 0,
    },
  });
  play(s);
  expect(record(s).collective).toBe(0);
  expect(record(s).rows.reduce((v, r) => v + r.fund.transfer, 0)).toBe(pending);
  let owned = 0;
  for (const h of desk(s).history) {
    const t = need(h.trust);
    for (const row of t.rows) {
      const f = row.fund;
      owned += f.subscribed + f.return - f.released - f.departed - f.transfer;
      expect(row.collective).toBeLessThanOrEqual(row.ending);
    }
    expect(owned).toBe(t.collective);
  }
  expect(owned).toBe(0);
  expect(engine.load(engine.save(s)).meta.monthIndex).toBe(s.meta.monthIndex);
});

it('rejects recomputed statements that contradict the actual equity or Treasury observation', () => {
  const s = start(8);
  for (const change of [{ equityReturn: -1 }, { yieldEnd: 0.21 }]) {
    const v = structuredClone(s),
      h = last(v);
    h.trust = statement(c, h, contract, 1, desk(v).history.at(-2)?.trust, { ...record(v).inputs, ...change });
    expect(h.trust.billed).toBe(record(s).billed);
    expect(h.trust.total).not.toBe(record(s).total);
    expect(() => engine.load(engine.save(v))).toThrow();
  }
  const matched = structuredClone(s);
  last(matched).trust = statement(c, last(matched), contract, 1, desk(matched).history.at(-2)?.trust, {
    ...record(s).inputs,
    equityReturn: -1,
  });
  need(desk(matched).trustBasis?.at(-1)).equity = -1;
  expect(() => engine.load(engine.save(matched))).toThrow();
  const early = need(desk(s).history[0]?.trust);
  early.inputs.equityReturn = 0.4;
  expect(() => engine.load(engine.save(s))).toThrow();
});

it('rebuilds historic and current trust capacity, including the compact forecast boundary', () => {
  const s = start(c.config.tax.valuationAllowance.lookbackMonths + 4);
  for (const i of [4, -1]) {
    const v = structuredClone(s);
    need(desk(v).history.at(i)).limit += 99999;
    expect(() => engine.load(engine.save(v))).toThrow();
    if (i === -1) expect(() => engine.loadForecast(engine.forecastPacket(v))).toThrow();
  }
  const badTeam = structuredClone(s);
  need(desk(badTeam).history[4]).team.managers += 0.5;
  expect(() => engine.load(engine.save(badTeam))).toThrow();
  const bad = structuredClone(s);
  need(desk(bad).history[4]?.trust).inputs.equityReturn = 0.7;
  expect(() => engine.loadForecast(engine.forecastPacket(bad))).toThrow();
  const p = engine.loadForecast(engine.forecastPacket(s));
  expect(desk(p).history.length).toBeLessThan(desk(s).history.length);
  expect(engine.forecast(p, { months: 2 })).toEqual(engine.forecast(s, { months: 2 }));
});

it('uses the signed book for live curves and stops quoting intake and revenue in runoff', () => {
  const s = start(5);
  sign(s, {
    service: {
      month: s.meta.monthIndex,
      lines: [{ id: 1, policy: { ...serviceConfig.defaults, pricing: 'premium' } }],
    },
  });
  attach(s, 'retirement');
  attach(s, 'collective');
  play(s, 5);
  const h = last(s),
    t = record(s);
  const view = () => need(engine.businesses(s).cases[0]?.economics);
  const active = view();
  expect(new Set(t.rows.map((r) => r.price)).size).toBe(2);
  const quotes = active.curves.map((curve) => {
    assertTrustCurve(curve);
    return curve.capacityGap;
  });
  expect(quotes[0]).not.toBe(quotes[4]);
  expect(t.participants).toBeGreaterThan(0);
  for (const curve of active.curves) {
    assertTrustCurve(curve);
    expect(curve.accountsPerUnit * h.stock).toBeCloseTo(t.accounts, 9);
    expect(curve.current).toBe(h.stock);
    expect(curve.observed).toMatchObject({
      accounts: t.accounts,
      aum: t.total,
      participants: t.participants,
      gross: t.gross,
      billed: t.billed,
      income: t.income,
      collective: t.collective,
    });
    expect(curve.contribution).toBe(
      t.income -
        h.payout +
        curve.observed.ftp -
        Math.round(
          curve.cost *
            (active.model.fixed + h.unitCost + h.step + t.oversight + t.referrals + t.inputs.media),
        ),
    );
  }
  sign(s, { business: { action: 'runoff', month: s.meta.monthIndex, id: 1 } });
  play(s);
  for (const curve of view().curves) {
    assertTrustCurve(curve);
    expect(curve.observed.billed).toBe(0);
    expect(curve.attainable).toBe(false);
    expect(curve.cases.every((r: { payback: number | null }) => r.payback === null)).toBe(true);
  }
});
