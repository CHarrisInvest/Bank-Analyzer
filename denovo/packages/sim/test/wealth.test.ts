import { beforeAll, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  type BusinessTerms,
  businessCommandSchema,
  wealthConfig,
  wealthSchema,
  DECISION_AREAS,
  serviceConfig,
} from '@denovo/config';
import { engine, play, sign, setup } from '../bin/treasury';
import { advice, network, openWealth, partner, team } from '../bin/wealth';
import { openTrust, attach } from '../bin/trust';
import { annualAdvice, bankShare, wealthStatement } from '../src/businesses/wealth';
import { wealthStudy } from '../src/businesses/wealth-economics';
import { delegationDigest, type GameState } from '../src/index';
import { turnover } from '../src/businesses/trust-office';
import { recheck } from '../src/businesses/lifecycle';
import type { Rng } from '../src/core/rng';

const c = engine.catalog;
function need<T>(v: T | undefined) {
  if (!v) throw Error('Missing Wealth record');
  return v;
}
const desk = (s: GameState) => need(s.entityBooks?.services?.desks.at(-1));
const last = (s: GameState) => need(desk(s).history.at(-1));
const close = (s: GameState) => need(last(s).wealth);
let saved: ReturnType<typeof engine.save>;
beforeAll(() => {
  const s = openWealth();
  play(s, 10);
  saved = engine.save(s);
});
const start = () => engine.load(saved);
it('requires signed networking rules, bank share, RIA elections and bounded advisor commitments', () => {
  const valid = (line: string, wealth: unknown, route: unknown) =>
    businessCommandSchema.safeParse({ action: 'launch', id: 1, month: 1, terms: { line, route, wealth } })
      .success;
  for (const share of [0.2999, 0.3, 0.4, 0.4001])
    expect(valid('networking', network, { ...partner, bankShare: share })).toBe(share >= 0.3 && share <= 0.4);
  expect(valid('networking', advice, partner)).toBe(false);
  expect(
    valid('networking', { ...network, network: { ...network.network, referralsOnly: false } }, partner),
  ).toBe(false);
  expect(valid('privateBanking', { ...advice, fund: 0.2 }, team)).toBe(false);
  expect(valid('ria', { ...advice, fund: 0.6, model: 0.41 }, team)).toBe(false);
  expect(valid('advisory', undefined, team)).toBe(false);
  expect(valid('ria', { ...advice, qualified: false }, team)).toBe(false);
  expect(valid('ria', advice, { ...team, producers: 501 })).toBe(false);
  expect(wealthSchema.safeParse({ ...wealthConfig, registration: 2 }).success).toBe(false);
  expect(wealthSchema.safeParse({ ...wealthConfig, unused: true }).success).toBe(false);
});
it('prices marginal slices per client and rounds only the bank share', () => {
  expect(annualAdvice(c.config, 10000000000, 1, 'blended')).toBe(80000000);
  expect(annualAdvice(c.config, 600000000, 1, 'tiered')).toBe(4500000);
  expect(annualAdvice(c.config, 600000000, 6, 'tiered')).toBe(6000000);
  expect(bankShare(10000000, 0.3)).toBe(3000000);
  expect(bankShare(10000000, 0.4)).toBe(4000000);
  fc.assert(
    fc.property(fc.integer({ min: 0, max: 1e10 }), (a) => {
      const fee =
        Math.min(a, 1e8) / 100 + Math.max(0, Math.min(a - 1e8, 4e8)) * 0.0075 + Math.max(0, a - 5e8) / 200;
      expect(Math.abs(annualAdvice(c.config, a, 1, 'tiered') - fee)).toBeLessThanOrEqual(0.500001);
    }),
  );
});
it('conserves every vintage, including releases, partial awards, marks and collections', () => {
  const s = start(),
    w = close(s);
  expect(w.total).toBeGreaterThan(0);
  expect(w.rows.length).toBe(2);
  for (const h of desk(s).history) {
    const a = need(h.wealth);
    for (const r of a.rows)
      expect(r.opening + r.contribution + r.additions + r.stock + r.bond).toBe(
        r.departed + r.transfer + r.distribution + r.withdrawal + r.ending,
      );
    expect(a.cash + a.claim - a.due).toBe(h.revenue);
  }
  const h = last(s);
  const shock = wealthStatement(c.config, h, advice, 1, desk(s).paid, desk(s).history.at(-2)?.wealth, {
    ...w.inputs,
    equityReturn: -0.5,
    yieldEnd: w.inputs.yieldStart + 0.1,
  });
  expect(shock.returns).toBeLessThan(w.returns);
  expect(shock.score).toBeLessThan(w.score);
  expect(shock.billed).toBe(w.billed);
  expect(shock.attrition).toBeGreaterThan(w.attrition);
  const prior = w.rows.map((r) => r.price);
  sign(s, {
    service: {
      month: s.meta.monthIndex,
      lines: [{ id: 1, policy: { ...serviceConfig.defaults, pricing: 'premium' } }],
    },
  });
  play(s);
  for (const price of prior) expect(close(s).rows.some((r) => r.price === price)).toBe(true);
  expect(close(s).rows.some((r) => r.price === 'premium')).toBe(true);
});
it('keeps provider gross, client assets and claims separate through expiry and runoff', () => {
  const s = openWealth('networking', undefined, partner, { ...network, expires: 17 });
  play(s, 5);
  const w = close(s);
  expect(w.providerAssets).toBeGreaterThan(0);
  expect(w.managed).toBe(0);
  expect(w.billed).toBe(Math.round(w.gross * 0.35));
  expect(w.provider + w.billed).toBe(w.gross);
  expect(last(s).payout).toBe(0);
  const report = engine.statements(s, { span: 'month' });
  expect(report.schedules?.lines.find((l) => l.line === 'RI 5.d.(1)')?.amount).toBe(w.income);
  expect(report.schedules?.rcT).toBeUndefined();
  play(s);
  expect(s.businesses.cases[0]?.status).toBe('suspended');
  expect(close(s).billed).toBe(0);
  sign(s, { business: { action: 'runoff', id: 1, month: s.meta.monthIndex } });
  play(s);
  expect(engine.submitDecisions(s, { wealthTransfer: release(s) }).ok).toBe(false);
  play(s, 70);
  expect(desk(s).completed).toBeDefined();
  expect(close(s).total).toBe(0);
});
it('overlaps notice and one-quarter registration and allocates real RIA mandates without a second mark', () => {
  const s = openWealth('ria');
  const b = need(s.businesses.cases[0]);
  expect(b.reviews.find((r) => r.kind === 'license')?.due).toBe(Number(b.filed) + 3);
  expect(b.earliest).toBe(Number(b.filed) + 9);
  play(s, 10);
  const w = close(s);
  expect(w.model).toBeGreaterThan(0);
  expect(w.fund).toBeGreaterThan(0);
  expect(w.total).toBeGreaterThan(w.model + w.fund);
  expect(w.gross).toBe(w.rows.reduce((n, r) => n + r.advisory + r.management, 0));
  expect(w.rows.reduce((n, r) => n + r.internal, 0)).toBeGreaterThan(0);
  expect(engine.statements(s, { span: 'month', scope: 'bank' }).schedules?.wealth).toBeUndefined();
  expect(engine.statements(s, { span: 'month', scope: 'consolidated' }).schedules?.wealth?.claim).toBe(
    w.claim,
  );
  const view = engine.businesses(s).cases[0]?.economics;
  const curve = need(view?.curves[0]);
  if (!('observed' in curve)) throw Error('Missing signed projection');
  expect(curve.observed).toMatchObject({
    accounts: w.accounts,
    aum: w.total,
    gross: w.gross,
    income: w.income,
  });
  expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
});
it('competes with Trust, leaves collective interests intact during an interruption and replays both desks', () => {
  const s = openTrust();
  attach(s, 'collective');
  openWealth('privateBanking', s);
  play(s, 9);
  const trust = () => need(s.entityBooks?.services?.desks[0]?.history.at(-1)?.trust);
  expect(trust().collective).toBeGreaterThan(0);
  expect(close(s).total).toBeGreaterThan(0);
  const pool = need(s.entityBooks?.services?.markets.find((x) => x.pool === 'wealth'));
  expect(pool.awards.length).toBe(2);
  expect(pool.ai + pool.outside + pool.unserved + pool.awards.reduce((n, r) => n + r.stock, 0)).toBeCloseTo(
    pool.tam,
    7,
  );
  const report = engine.statements(s, { span: 'month' });
  expect(report.schedules?.rcT?.managed).toBe(trust().managed);
  expect(report.schedules?.wealth?.managed).toBe(close(s).total);
  s.incidents.tail = 2;
  play(s);
  expect(close(s).reversal).toBe(close(s).due);
  expect(close(s).billed + trust().billed).toBe(0);
  expect(trust().collective).toBeGreaterThan(0);
  const copy = engine.load(engine.save(s));
  play(copy, 3);
  play(s, 3);
  expect(engine.hash(copy)).toBe(engine.hash(s));
});
it('reacts to advisor departure and control failure and requires restart after supervision recovers', () => {
  const s = start();
  turnover(c, s, { uniform: () => 0 } as Rng);
  play(s);
  expect(close(s).inputs.departure).toBe(true);
  expect(close(s).attrition).toBeGreaterThanOrEqual(0.2);
  expect(close(s).billed).toBe(0);
  const old = s.compliance.strength.slice();
  s.compliance.strength.fill(0);
  recheck(c, null, s);
  expect(s.businesses.cases[0]?.status).toBe('suspended');
  s.compliance.strength.set(old);
  play(s, 5);
  expect(last(s).authority).toBe(false);
  sign(s, { business: { action: 'restart', id: 1, month: s.meta.monthIndex } });
  play(s);
  expect(last(s).authority).toBe(true);
});
function release(s: GameState) {
  return {
    id: 1,
    month: s.meta.monthIndex,
    action: 'transfer',
    counterparty: 'successor',
    clientConsent: true,
    successorQualified: true,
    cost: 0,
  } as const;
}
it('retains unbilled assets on a refused exit then transfers only with consent', () => {
  const s = start();
  sign(s, { business: { action: 'runoff', month: s.meta.monthIndex, id: 1 } });
  play(s);
  expect(close(s).billed).toBe(0);
  expect(
    engine.submitDecisions(s, { wealthTransfer: { ...release(s), clientConsent: false as true } }).ok,
  ).toBe(false);
  sign(s, { wealthTransfer: { ...release(s), cost: 1e13 } });
  play(s);
  const prior = close(s).total;
  expect(prior).toBeGreaterThan(0);
  sign(s, { wealthTransfer: release(s) });
  expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
  play(s);
  expect(close(s).rows.reduce((n, r) => n + r.transfer, 0)).toBe(prior);
  expect(close(s).total).toBe(0);
  play(s, 2);
  expect(desk(s).completed).toBeDefined();
});
it('locks manual overrides, set-all and styles independently of authorization and keeps worker projections bounded', () => {
  const s = start();
  play(s, 45);
  sign(s, { style: 'chair' });
  expect(desk(s).policy.mode).toBe('delegated');
  sign(s, { modes: Object.fromEntries(DECISION_AREAS.map((k) => [k, 'policy'])) });
  expect(desk(s).policy.mode).toBe('policy');
  const service = {
    month: s.meta.monthIndex,
    lines: [{ id: 1, policy: { ...serviceConfig.defaults, producers: 0 } }],
  };
  const hash = engine.hash(s),
    preview = engine.previewService(s, service, { months: 2 });
  expect(engine.hash(s)).toBe(hash);
  sign(s, { service });
  const packet = engine.loadForecast(engine.forecastPacket(s));
  expect(desk(packet).history.length).toBeLessThan(desk(s).history.length);
  expect(engine.forecast(packet, { months: 2 })).toEqual(preview.forecast);
  play(s);
  expect(last(s).won).toBe(0);
  expect(last(s).queue).toBeGreaterThan(0);
  sign(s, { style: 'chair' });
  play(s);
  expect(delegationDigest(s).some((x) => x.control === 'business.privateBanking.service')).toBe(true);
});
it('rejects fabricated historical capacity, staffing, invoices, and independently contradicted market inputs', () => {
  for (const field of ['limit', 'team', 'equityReturn', 'yieldEnd', 'gross'] as const) {
    const s = start(),
      d = desk(s),
      h = need(d.history[5]),
      w = need(h.wealth);
    if (field === 'limit') h.limit += 99999;
    else if (field === 'team') h.team.support++;
    else if (field === 'gross') w.gross++;
    else {
      const x = { ...w.inputs, [field]: -0.5 };
      h.wealth = wealthStatement(c.config, h, advice, 1, d.paid, d.history[4]?.wealth, x);
    }
    expect(() => engine.load(engine.save(s))).toThrow();
  }
});
it('keeps Buy off book and conversion subject to a second review', () => {
  const proposal = engine.newGame(setup);
  play(proposal);
  sign(proposal, {
    business: {
      action: 'launch',
      month: 1,
      id: 1,
      terms: {
        line: 'privateBanking',
        wealth: advice,
        route: {
          mode: 'buy',
          priceCents: 1e6,
          integrationCents: 1e5,
          incomingBookCents: 1e9,
          seller: 'seller',
          integrationRisk: 0.25,
        },
      },
    },
  });
  play(proposal, 8);
  sign(proposal, { business: { action: 'renew', month: 9, id: 1 } });
  play(proposal);
  expect(engine.businesses(proposal).cases[0]?.acquisition?.cases[1]?.bankAssets).toBe(0);
  expect(proposal.entityBooks?.services).toBeUndefined();
  const s = start();
  sign(s, {
    business: {
      action: 'convert',
      id: 1,
      month: s.meta.monthIndex,
      counterparty: 'outside',
      bankShare: 0.35,
      setupCents: 500000,
      wealth: network,
    },
  });
  play(s);
  expect(s.businesses.cases[0]?.status).toBe('runoff');
  expect(close(s).billed).toBe(0);
  expect(s.businesses.cases[1]?.terms.line).toBe('networking');
  expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
});
it('reports every discrete crossing and stress case with sustained payback', () => {
  const study = wealthStudy(c.config);
  expect(study.crossings).toBeGreaterThan(0);
  expect(study.unattainable).toBeGreaterThan(0);
  for (const p of study.paths)
    for (const r of p.curves) {
      for (const x of r.crossings) expect(x.before < 0).not.toBe(x.after < 0);
      expect(r.cases.length).toBe(3);
    }
});
it('limits portable wins to the one surviving lift-out and books genuine introductions and CAC', () => {
  const s = openWealth('privateBanking', undefined, {
    mode: 'liftout',
    producers: 2,
    rampMonths: 2,
    signingCents: 1000000,
    guaranteesCents: 1000000,
    portableClients: 10,
    disputeRisk: 0.2,
    attrition: 0.25,
  });
  play(s, 12);
  const rows = desk(s).history;
  expect(rows.filter((h) => h.moved > 0)).toHaveLength(1);
  expect(rows.reduce((n, h) => n + (h.wealth?.portable ?? 0), 0)).toBeLessThanOrEqual(6);
  expect(
    rows.some(
      (h) =>
        h.wealth?.acquisition &&
        h.wealth.attorney &&
        h.wealth.cpa &&
        h.wealth.marketingWins &&
        h.wealth.cross,
    ),
  ).toBe(true);
  expect(close(s).ltv).not.toBeNull();
});
it('bills a half month and never marks a new $6M award twice', () => {
  const s = start(),
    h = last(s);
  const x = {
    ...close(s).inputs,
    media: 0,
    mediaWins: 0,
    incident: false,
    departure: false,
    yieldStart: 0,
    yieldEnd: 0,
    equityReturn: 0.1,
  };
  const input = {
    ...h,
    opening: 0,
    won: 24,
    served: 24,
    stock: 24,
    referrals: 0,
    cross: 0,
    moved: 0,
    lost: 0,
  };
  const w = wealthStatement(c.config, input, { ...advice, large: 1 }, 1, desk(s).paid, undefined, x);
  expect(w).toMatchObject({
    total: 600000000,
    accounts: 1,
    returns: 0,
    billed: 187500,
    immediate: 183750,
    claim: 3750,
    payout: 56250,
  });
  const second = wealthStatement(
    c.config,
    { ...input, opening: 24, won: 0 },
    { ...advice, large: 1 },
    1,
    desk(s).paid,
    w,
    x,
  );
  expect(second).toMatchObject({ due: 3750, reversal: 38, collected: 3712 });
  expect(second.rows[0]).toMatchObject({
    contribution: 1250000,
    distribution: 2008333,
    withdrawal: 600000,
    stock: 35918500,
    bond: 0,
    ending: 634560167,
  });
});
it('requires parent evidence, declines unsupported partners and never opens a disallowed product', () => {
  const s = engine.newGame(setup);
  play(s);
  const launch = (terms: BusinessTerms) =>
    engine.submitDecisions(s, { business: { action: 'launch', id: 1, month: 1, terms } }).ok;
  expect(launch({ line: 'ria', route: team, wealth: advice })).toBe(false);
  expect(launch({ line: 'networking', route: team, wealth: network })).toBe(false);
  expect(
    launch({
      line: 'networking',
      route: partner,
      wealth: { ...network, network: { ...need(network.network), accepted: false } },
    }),
  ).toBe(true);
  play(s, 8);
  expect(s.businesses.cases[0]?.status).toBe('refused');
  expect(s.entityBooks?.services).toBeUndefined();
});
