import { recheck } from '../src/businesses/lifecycle';
import { incidentOdds } from '../src/game/incidents';
import { ENFORCEMENT_ACTIONS, INCIDENT_KINDS, SECURED_LENDERS } from '@denovo/config';
import { totalDeposits } from '../src/bank/measures';
import { beforeAll, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  treasuryConfig,
  treasurySchema,
  treasuryModules,
  serviceConfig,
  treasuryOrder,
  DECISION_AREAS,
} from '@denovo/config';
import { deskCash } from '../src/businesses/service';
import { engine, openTreasury, launch, sign, play, terms, setup } from '../bin/treasury';
import { leafOf } from '../src/accounting/coa';
import { periodRecord, delegationDigest, type GameState } from '../src/index';
import { sweepAmounts, boxMonth, treasuryEffect, survivingLegacy } from '../src/businesses/treasury';
import { treasuryStudy } from '../src/businesses/treasury-economics';
import { analysisInvoice } from '../src/bank/fees';
import { collateralPosition } from '../src/bank/pledging';
import { shortWholesale } from '../src/bank/liquidity';
import { decidedFeeEffects } from '../src/game/satisfaction';
import { primaryBySegment } from '../src/game/customers';

const c = engine.catalog;
let fixture: ReturnType<typeof engine.save>;
beforeAll(() => {
  fixture = engine.save(launch());
});
const start = () => engine.load(fixture);
function desk(s: GameState) {
  const d = s.entityBooks?.services?.desks[0];
  if (!d) throw Error('Missing treasury desk');
  return d;
}
function last(s: GameState) {
  const h = desk(s).history.at(-1);
  if (!h?.treasury) throw Error('Missing invoice');
  return h.treasury;
}
const order = (s: GameState, t = terms) => ({
  action: 'terms' as const,
  id: 1,
  month: s.meta.monthIndex,
  terms: t,
});
const boxes = { office: 0, capacity: 100, rent: 1000, mode: 'manual' as const };
const activity = (s: GameState, key: string) =>
  periodRecord(s.bank.ledger, s.meta.monthIndex - 1).activity[leafOf(c.chart, key)];
const closing = (s: GameState, key: string) =>
  periodRecord(s.bank.ledger, s.meta.monthIndex - 1).closing[leafOf(c.chart, key)];
it('requires complete, positive monthly tariffs and valid one-shot terms', () => {
  expect(treasurySchema.safeParse(treasuryConfig).success).toBe(true);
  for (const patch of [
    { modules: {} },
    { interface: -1 },
    { collected: 2 },
    { other: 1 },
    { schemaVersion: 2 },
    { middleUnits: 9 },
  ])
    expect(treasurySchema.safeParse({ ...treasuryConfig, ...patch }).success).toBe(false);
  for (const patch of [{ adoption: 2 }, { sweep: 'none' }, { concession: -1 }, { autoLaunch: true }])
    expect(
      treasuryOrder.safeParse({ action: 'terms', id: 1, month: 1, terms: { ...terms, ...patch } }).success,
    ).toBe(false);
});
it('prices 200 ACH, 50 remote items, 100 checks, 3 wires, 50 envelopes, 100 matches and one sweep', () => {
  const defs = Object.values(treasuryConfig.modules);
  expect(defs.map((m) => m.units * m.price)).toEqual([4000, 3500, 2500, 3000, 3500, 4500, 2500, 1500]);
  expect(defs.reduce((n, m) => n + m.units * m.cost, 0)).toBe(1500);
  const study = treasuryStudy(c);
  expect(study).toHaveLength(216);
  for (const r of study) {
    if (!r.rate && !r.middle && !r.stress && r.price === 'standard' && r.destination === 'repo') {
      expect(r.first).toBe(r.partner ? 24 : 88);
      expect(r.unit).toBe(25000);
      expect(r.crossings[0]).toEqual(
        r.partner ? { volume: 24, before: -6750, after: 6000 } : { volume: 88, before: -3500, after: 16000 },
      );
    }
    if (!r.rate && r.middle && r.price === 'standard' && r.destination === 'repo') expect(r.unit).toBe(250000);
    for (const x of r.crossings) expect(x.before < 0).not.toBe(x.after < 0);
    if (!r.first) expect(r.distance).toBeNull();
  }
  expect(study.some((x) => !x.first)).toBe(true);
});
const seg = c.depositSegments.findIndex((x) => x.id === 'commercial'),
  family = Number(c.feeFamilyOf[seg]);
function bill(eligible: number, extra: number, policy = 0.06) {
  const schedule = c.config.fees.families[family]?.presets[1];
  if (!schedule) throw Error('No basic fee');
  return analysisInvoice(c, seg, family, schedule, policy, eligible, 1, extra);
}
it('nets $32 basic and $170 analysis once, never against $80 hard charges', () => {
  expect(bill(10000000, 17000, -0.01)).toMatchObject({
    credit: 0,
    basic: 3200,
    basicNet: 3200,
    increment: 17000,
    offset: 0,
  });
  expect(bill(10000000, 17000)).toMatchObject({ credit: 25000, basic: 3200, rate: 0.03 });
  expect(bill(0, 0)).toMatchObject({ credit: 0, offset: 0, increment: 0 });
});
it('respects both credit and analysis ceilings over collected balances and arbitrary usage', () => {
  fc.assert(
    fc.property(fc.integer({ min: 0, max: 1e9 }), fc.integer({ min: 0, max: 1e6 }), (balance, extra) => {
      const h = bill(balance, extra);
      expect(h.offset + h.basicNet + h.increment).toBe(h.basic + extra);
      expect(h.offset).toBeLessThanOrEqual(Math.min(h.credit, h.basic + extra));
      expect(h.increment).toBeLessThanOrEqual(extra);
    }),
  );
});
it('caps a $60,000 request at $49,000 after haircut, leaves a fund external and floors negative yield', () => {
  expect(sweepAmounts(10000000, 0.6, 'repo', 4900000, 0.03)).toMatchObject({
    requested: 6000000,
    repo: 4900000,
    interest: 12250,
    fund: 0,
  });
  expect(sweepAmounts(10000000, 0.6, 'mmf', 0, 0.04)).toMatchObject({
    repo: 0,
    fund: 6000000,
    interest: 0,
    externalYield: 20000,
  });
  expect(sweepAmounts(10000000, 1, 'repo', 0, -0.01)).toMatchObject({ repo: 0, fund: 0, interest: 0 });
});
it('starts after review, signature and H4, limits collections to paid attachment and reconciles statements', () => {
  const s = start();
  expect(desk(s).modules?.map((x) => x.name)).toEqual(treasuryModules);
  expect(desk(s).history.at(-1)?.stock).toBe(0);
  expect(desk(s).history.at(-1)?.treasury).toBeUndefined();
  expect(
    s.businesses.cases.slice(1).every((b) => b.earliest !== null && b.filed !== null && b.earliest >= b.filed + 3),
  ).toBe(true);
  expect(engine.businesses(s).treasury.recommended).toBe(false);
  expect(engine.submitDecisions(s, { depositOffered: { commercial_sweep: true } }).ok).toBe(false);
  expect(
    engine.submitDecisions(s, { entityOrders: [{ month: 19, id: 2, action: 'commit', amount: 10000 }] }).ok,
  ).toBe(false);
  sign(s, { treasury: order(s) });
  expect(engine.submitDecisions(s, { treasury: order(s) }).ok).toBe(false);
  play(s);
  const r = last(s),
    h = desk(s).history.at(-1);
  expect(r.clients).toBeGreaterThan(0);
  expect(r.clients).toBeLessThan(Number(h?.served));
  expect(r.legacy).toBe(0);
  expect(r.uses).toHaveLength(8);
  expect(r.collected).toBe(r.analysis + r.basic - r.offset - r.basicNet + r.hard);
  expect(h?.revenue).toBe(Math.round(r.collected * 0.7));
  expect(activity(s, '7190')).toBe(-r.hard);
  expect(activity(s, c.roles.serviceCharges)).toBe(-s.bank.fees.serviceCharges.reduce((a, b) => a + b, 0));
  expect(closing(s, '2215')).toBe(-r.repo);
  expect(totalDeposits(c, s.bank.ledger.balances)).toBe(s.bank.deposits.balance.reduce((a, b) => a + b, 0));
  expect(activity(s, '5215')).toBe(r.interest);
  expect(r.repo).toBeGreaterThan(0);
  expect(r.pledge).toBeGreaterThanOrEqual(r.repo);
  const pledged = collateralPosition(c, s.bank, s.rates);
  expect(pledged.pledged.repurchase).toBeGreaterThanOrEqual(r.pledge);
  expect(shortWholesale(c, s.bank)).toBeGreaterThanOrEqual(r.repo);
  for (const method of ['rwa', 'revenue'] as const) {
    const report = engine.profitability(s, { method, span: 'month' });
    expect(report.totals.ftp).toBe(0);
    expect(report.totals.net).toBe(report.statement.income.totals.netIncome);
    const line = report.health.find((l) => l.name === 'treasury');
    expect(line?.fees).toBe(r.collected);
    expect(line?.ftp).toBeGreaterThan(0);
    expect(line?.interestExpense).toBe(r.interest);
    expect(line?.operational).toBeGreaterThan(0);
  }
  sign(s, { treasury: order(s, { ...terms, sweep: 'mmf' }) });
  play(s);
  const fund = last(s);
  expect(fund.returned).toBe(r.repo);
  expect(fund.fund).toBeGreaterThan(0);
  expect(fund.externalYield).toBeGreaterThan(0);
  expect(closing(s, '2215')).toBe(0);
  expect(activity(s, '5215')).toBe(0);
  sign(s, { treasury: order(s, { ...terms, sweep: 'none', fraction: 0 }) });
  play(s);
  expect(last(s)).toMatchObject({ returned: fund.fund, fund: 0, repo: 0 });
});
it('uses a prior close for primary, commercial appeal and attrition without a retail subsidy', () => {
  const s = start();
  const effect = () => decidedFeeEffects(c, s, s.settings, primaryBySegment(c, s.customers));
  sign(s, { treasury: order(s) });
  play(s);
  expect(treasuryEffect(s)).toBeGreaterThan(0);
  const a = effect();
  const row = desk(s).history.at(-1);
  if (row) row.authority = false;
  const b = effect();
  expect(a.appeal[seg]).toBeGreaterThan(Number(b.appeal[seg]));
  expect(a.attrition[seg]).toBeLessThan(Number(b.attrition[seg]));
  expect(a.appeal[0]).toBe(b.appeal[0]);
});
it('rents eight of 100, charges for space and releases on reduction and closure', () => {
  const h = boxMonth(c, boxes, 0, 19, true);
  expect(h).toMatchObject({ income: 8000, cost: 11600, occupied: 8 });
  expect(boxMonth(c, boxes, 8, 20, false)).toMatchObject({ income: 0, cost: 20000, released: 8 });
  const s = start();
  sign(s, { treasury: { month: 19, action: 'boxes', terms: boxes } });
  play(s);
  expect(s.entityBooks?.boxes?.[0]?.history.at(-1)).toEqual(h);
  const office = engine.network(s)?.offices.find((o) => o.id === 0);
  if (!office) throw Error('Missing branch');
  // The vault loses $36 per month at any deposit balance.
  const variable = (office.margin + office.fees - 960 - (office.accountCosts - 1392)) / office.deposits;
  expect(office.breakEven).toBeCloseTo((office.staff + office.occupancy + 432) / variable, 2);
  expect(office.contribution).toBeCloseTo(variable * office.deposits - office.staff - office.occupancy - 432, 2);
  sign(s, { treasury: { month: 20, action: 'boxes', terms: { ...boxes, capacity: 0 } } });
  play(s);
  expect(engine.profitability(s, { span: 'month' }).rentals[0]?.cost).toBe(20000);
});
it('keeps explicit orders private in a draft and identical on worker, recovery and continuation', () => {
  const s = start(),
    hash = engine.hash(s);
  const p = engine.previewTreasury(s, order(s), { months: 3 });
  expect(engine.hash(s)).toBe(hash);
  sign(s, { treasury: order(s) });
  const saved = engine.load(engine.save(s));
  expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)), { months: 3 })).toEqual(p.forecast);
  play(s);
  expect(delegationDigest(s).some((x) => x.control === 'business.treasury.modules')).toBe(true);
  play(s, 2);
  play(saved, 3);
  expect(engine.hash(s)).toBe(engine.hash(saved));
  last(s).offset++;
  expect(() => engine.load(engine.save(s))).toThrow();
});
it('switches style and set-all bounds, curbs incident exposure and queues overload', () => {
  const s = start();
  sign(s, { style: 'handsOn' });
  expect(desk(s).policy.mode).toBe('manual');
  sign(s, { modes: Object.fromEntries(DECISION_AREAS.map((k) => [k, 'policy'])) });
  expect(desk(s).policy.mode).toBe('policy');
  sign(s, { style: 'chair', treasury: order(s, { ...terms, middle: 1 }) });
  s.incidents.tail = 1000;
  play(s);
  expect(last(s).terms.fraction).toBe(0);
  expect(desk(s).history.at(-1)?.limit).toBe(serviceConfig.partnerCapacity / 20);
  expect(s.businesses.cases).toHaveLength(9);
  play(s, 3);
  expect(desk(s).history.at(-1)?.won).toBeLessThanOrEqual(serviceConfig.partnerCapacity / 10);
});
it('refuses a live transfer, unwinds at runoff and discharges clean work once', () => {
  const s = start();
  sign(s, { treasury: order(s) });
  play(s);
  const transfer = () => ({
    action: 'transfer' as const,
    id: 1,
    month: s.meta.monthIndex,
    counterparty: 'replacement',
    cost: 12000,
  });
  expect(engine.submitDecisions(s, { treasury: transfer() }).ok).toBe(false);
  sign(s, { business: { id: 1, month: 20, action: 'runoff' } });
  play(s);
  expect(last(s).repo).toBe(0);
  expect(desk(s).history.at(-1)?.won).toBe(0);
  sign(s, { treasury: transfer() });
  play(s, 2);
  expect(desk(s).completed).toBeDefined();
  expect(desk(s).history.at(-2)?.handoff?.cost).toBe(12000);
  expect(last(s).collected).toBe(0);
});
it('does not sell advanced capture without the basic scanner, then resumes after restoration', () => {
  const s = start();
  sign(s, { features: { remoteDeposit: false }, treasury: order(s) });
  play(s);
  expect(desk(s).history.at(-1)).toMatchObject({ operational: false, won: 0 });
  expect(last(s).collected).toBe(0);
  sign(s, { features: { remoteDeposit: true } });
  play(s);
  expect(last(s).clients).toBeGreaterThan(0);

  // Restoring a scanner does not cure a separate legal suspension.
  const principal = last(s).repo;
  expect(principal).toBeGreaterThan(0);
  s.enforcement.action = ENFORCEMENT_ACTIONS.indexOf('formal');
  recheck(c, null, s);
  s.enforcement.action = 0;
  play(s);
  expect(last(s)).toMatchObject({ returned: principal, repo: 0 });
  expect(desk(s).history.at(-1)).toMatchObject({ won: 0, authority: false });
  const restart = (id: number) => sign(s, { business: { id, action: 'restart', month: s.meta.monthIndex } });
  restart(1);
  play(s);
  expect(desk(s).history.at(-1)).toMatchObject({ won: 0, authority: true, operational: false });
  expect(last(s).uses).toHaveLength(8);
  expect(last(s).collected).toBeGreaterThan(0);
  expect(last(s).repo).toBe(0);
  for (const b of s.businesses.cases.slice(1)) restart(b.id);
  play(s);
  expect(desk(s).history.at(-1)?.won).toBeGreaterThan(0);
  expect(last(s).repo).toBeGreaterThan(0);
});
it('honors an existing run, repays secured money and never makes the fund an insured balance', () => {
  const s = start();
  sign(s, { treasury: order(s) });
  play(s);
  const r = last(s);
  Object.assign(s.runs.player, { months: 1, severity: 0.5, score: c.config.runs.score.certain });
  const hash = engine.hash(s);
  const f = engine.forecast(s, { months: 2 });
  expect(engine.hash(s)).toBe(hash);
  expect(f.businesses[0]?.[0]?.service?.treasury?.withdrawn).toBe(r.repo);
  play(s);
  expect(last(s)).toMatchObject({ withdrawn: r.repo, returned: 0, repo: 0, fund: 0 });
  expect(closing(s, '2215')).toBe(0);
});
it('rejects an unfunded handoff at execution and consumes the request', () => {
  const s = start();
  sign(s, { treasury: order(s) });
  play(s);
  sign(s, { business: { id: 1, month: 20, action: 'runoff' } });
  play(s);
  sign(s, {
    treasury: { action: 'transfer', id: 1, month: 21, counterparty: 'provider', cost: 100000000000 },
  });
  play(s, 2);
  expect(desk(s).transfer).toBeUndefined();
  expect(desk(s).history.at(-1)?.stock).toBeGreaterThan(0);
  expect(s.businesses.events.some((e) => e.message.includes('Transfer refused'))).toBe(true);
});
it('preserves long history outside the packet and refuses corrupt customer repo and box evidence', () => {
  const s = start();
  sign(s, { treasury: { action: 'boxes', month: 19, terms: boxes } });
  sign(s, { treasury: order(s) });
  play(s, 40);
  const copy = engine.load(engine.save(s));
  const worker = engine.loadForecast(engine.forecastPacket(copy));
  expect(desk(worker).history.length).toBeLessThan(desk(copy).history.length);
  expect(engine.forecast(worker, { months: 2 })).toEqual(engine.forecast(copy, { months: 2 }));
  copy.bank.borrowings.customerRepo = 1;
  expect(() => engine.load(engine.save(copy))).toThrow();
  const b = s.entityBooks?.boxes?.[0];
  if (b) b.occupied++;
  expect(() => engine.load(engine.save(s))).toThrow();
});
it('honors vault rent without treasury authority and recovers a signed order before billing', () => {
  const s = engine.newGame(setup);
  play(s);
  sign(s, { treasury: { action: 'boxes', month: 1, terms: boxes } });
  const copy = engine.load(engine.save(s));
  play(s);
  play(copy);
  expect(engine.hash(copy)).toEqual(engine.hash(s));
  expect(activity(s, '7190')).toBe(-8000);
  expect(s.businesses.cases).toHaveLength(0);
  expect(engine.profitability(s, { span: 'month' }).health.find((h) => h.name === 'boxes')?.direct).toBe(11600);
});
it('leaves excess with the customer when repo collateral is unavailable', () => {
  const s = start();
  const rates = c.securityLendable[SECURED_LENDERS.indexOf('repurchase')];
  if (!rates) throw Error('Missing haircuts');
  const original = rates.slice();
  try {
    rates.fill(0);
    sign(s, { treasury: order(s) });
    play(s);
    expect(last(s).requested).toBeGreaterThan(0);
    expect(last(s).repo).toBe(0);
    expect(last(s).uses.find((m) => m.name === 'sweep')?.charge).toBe(0);
    expect(s.alerts.some((x) => x.policy?.includes('limited by collateral'))).toBe(true);
  } finally {
    rates.set(original);
  }
});
it('changes the existing wire fraud draw and pays one notice when a module closes', () => {
  const s = start();
  sign(s, { treasury: order(s) });
  play(s);
  const d = s.decisions;
  if (!d) throw Error('No policies');
  const odds = () => Number(incidentOdds(c, s, d).annual[INCIDENT_KINDS.indexOf('wireFraud')]);
  const wired = odds(),
    uses = last(s).uses;
  last(s).uses = [];
  expect(wired).toBeCloseTo(odds() * 1.25, 10);
  last(s).uses = uses;
  sign(s, { business: { id: 9, action: 'runoff', month: 20 } });
  play(s);
  expect(last(s).notice).toBe(10000);
  expect(last(s).fund + last(s).repo).toBe(0);
  expect(engine.submitDecisions(s, { treasury: order(s) }).ok).toBe(false);
  play(s);
  expect(last(s).notice).toBe(0);
});

it('clears new mandates without a template bill and never turns prior unpaid stock into a contract', () => {
  const s = openTreasury();
  play(s);
  const h = desk(s).history.at(-1);
  expect(h?.won).toBeGreaterThan(0);
  expect(h).toMatchObject({ gross: 0, revenue: 0, payout: 0 });
  expect(activity(s, '7190')).toBe(0);
  expect(engine.businesses(s).cases[0]?.economics?.curves.every((x) => x.first === null)).toBe(true);
  sign(s, {
    business: {
      id: 2,
      month: 13,
      action: 'launch',
      terms: {
        line: 'domesticWire',
        route: { mode: 'build', producers: 2, rampMonths: 1, platformCents: 10000 },
      },
    },
  });
  play(s, 6);
  sign(s, { entityOrders: [{ id: 2, month: 19, action: 'commit', amount: 10000 }] });
  play(s, 2);
  const t = last(s);
  expect(t.clients).toBeGreaterThan(0);
  expect(t.legacyClients).toBe(0);
  expect(t.collected).toBe(Math.round(t.clients * 2 * 1500));
  expect(activity(s, '7190')).toBe(-t.collected);
  expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
});

it('earns no relationship benefit with eight funded interfaces but no adopted service', () => {
  const s = start();
  sign(s, { treasury: order(s, { ...terms, adoption: 0 }) });
  play(s);
  expect(last(s)).toMatchObject({ clients: 0, collected: 0, repo: 0 });
  expect(treasuryEffect(s)).toBe(0);
  expect(last(s).value).toBe(0);
  expect(last(s).interfaces).toBe(80000);
});

it('stops foreign processing and charges on domestic runoff while keeping other contracts', () => {
  const s = start();
  sign(s, { treasury: order(s) });
  play(s);
  expect(last(s).uses.find((u) => u.name === 'internationalWire')?.charge).toBeGreaterThan(0);
  sign(s, { business: { id: 5, action: 'runoff', month: 20 } });
  play(s);
  expect(desk(s).history.at(-1)).toMatchObject({ operational: false, won: 0 });
  const t = last(s);
  expect(t.uses.find((u) => u.name === 'internationalWire')).toMatchObject({ units: 0, charge: 0, cost: 0 });
  expect(t.uses.find((u) => u.name === 'achOrigin')?.units).toBeGreaterThan(0);
  expect(t.uses.find((u) => u.name === 'internationalWire')?.blocked).toBe(true);
  expect(t.interfaces).toBe(70000);
  expect(t.notice).toBe(10000);
  expect(t.hard).toBe(0);
  expect(t.returned).toBeGreaterThan(0);
  expect(t.repo).toBe(0);
  expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
});

it('reserves all eight interfaces before accepting the price of an exit', () => {
  const s = start();
  sign(s, { treasury: order(s) });
  play(s);
  sign(s, { business: { id: 1, action: 'runoff', month: 20 } });
  play(s);
  const cash = deskCash(c, s, desk(s));
  const fixed = Math.round(100000 * s.staff.prices);
  const ceiling = cash - 60000 - fixed - 80000;
  expect(ceiling).toBeGreaterThan(0);
  for (const extra of [80000, 1, 0]) {
    const copy = engine.load(engine.save(s));
    const cost = ceiling + extra;
    sign(copy, { treasury: { month: 21, id: 1, action: 'transfer', counterparty: 'replacement', cost } });
    play(copy);
    const h = desk(copy).history.at(-1);
    expect(h?.handoff?.cost).toBe(extra ? undefined : cost);
    expect(desk(copy).transfer).toBeUndefined();
    expect(h?.stock === 0).toBe(!extra);
    if (extra) {
      expect(copy.businesses.events.some((e) => e.message.includes('Transfer refused'))).toBe(true);
      expect(last(copy).clients).toBeGreaterThan(0);
    } else {
      expect(cost + fixed + Number(h?.shared) + last(copy).interfaces).toBe(cash);
    }
  }
});

it('limits the flat fee to surviving signed work after conversions, churn and queues', () => {
  expect(survivingLegacy(100, 20, 80, 30, 0)).toBe(0);
  expect(survivingLegacy(100, 20, 80, 30, 50)).toBe(40);
  expect(survivingLegacy(100, 20, 50, 30, 50)).toBe(20);
  expect(survivingLegacy(100, 20, 50, 50, 50)).toBe(0);
  fc.assert(
    fc.property(fc.integer({ min: 0, max: 100 }), fc.integer({ min: 0, max: 100 }), (adopted, prior) => {
      const old = survivingLegacy(100, 0, 100, adopted, prior);
      expect(old).toBeLessThanOrEqual(prior);
      expect(old + adopted).toBeLessThanOrEqual(100);
      expect(old).toBeGreaterThanOrEqual(0);
    }),
  );
});

it('scales the commercial benefit by delivered coverage, attachment and effective price', () => {
  const read = (adoption: number, concession: number) => {
    const s = start();
    sign(s, { treasury: order(s, { ...terms, adoption, concession, sweep: 'none', fraction: 0 }) });
    play(s);
    const t = last(s);
    const served = Number(desk(s).history.at(-1)?.served);
    // Seven active item schedules with a $235 list per small equivalent.
    const list = (t.clients + t.middle * 9) * 23500;
    const expected = list ? (7 / 8) * t.quality * (t.clients / served) * (2 - t.collected / list) : 0;
    expect(t.value).toBeCloseTo(expected, 12);
    const effects = decidedFeeEffects(c, s, s.settings, primaryBySegment(c, s.customers));
    return { value: t.value, appeal: Number(effects.appeal[seg]), attrition: Number(effects.attrition[seg]) };
  };
  const none = read(0, 0),
    few = read(0.01, 0),
    all = read(1, 0),
    waived = read(1, 1);
  expect(few.value).toBeGreaterThan(none.value);
  expect(all.value).toBeGreaterThan(few.value);
  expect(waived.value).toBeGreaterThan(all.value);
  expect(all.appeal).toBeGreaterThan(none.appeal);
  expect(all.attrition).toBeLessThan(none.attrition);
});

it('rejects unavailable capture items on existing work and resumes current volume only', () => {
  const s = start();
  sign(s, { treasury: order(s) });
  play(s);
  sign(s, { features: { remoteDeposit: false } });
  play(s);
  const t = last(s);
  expect(t.clients).toBeGreaterThan(0);
  expect(t.uses.find((u) => u.name === 'remoteCapture')).toMatchObject({
    blocked: true,
    units: 0,
    cost: 0,
    charge: 0,
  });
  expect(t.uses.find((u) => u.name === 'domesticWire')?.charge).toBeGreaterThan(0);
  expect(t.interfaces).toBe(80000);
  expect(t.value).toBe(0);
  expect(t.returned).toBeGreaterThan(0);
  expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)), { months: 2 })).toEqual(
    engine.forecast(s, { months: 2 }),
  );
  const copy = engine.load(engine.save(s));
  sign(copy, { features: { remoteDeposit: true } });
  play(copy);
  const next = last(copy);
  expect(next.uses.find((u) => u.name === 'remoteCapture')?.units).toBe((next.clients + 9 * next.middle) * 50);
  const item = t.uses.find((u) => u.name === 'remoteCapture');
  if (!item) throw Error('Lost access obligation');
  item.blocked = false;
  expect(() => engine.load(engine.save(s))).toThrow();
});

it('rejects a saved relationship benefit or legacy invoice without support', () => {
  const s = start();
  sign(s, { treasury: order(s, { ...terms, adoption: 0 }) });
  play(s);
  last(s).value = 1;
  expect(() => engine.load(engine.save(s))).toThrow();
  last(s).value = 0;
  last(s).legacyClients = 1;
  expect(() => engine.load(engine.save(s))).toThrow();
});

it('honors domestic cancellation during desk runoff without a second notice or continuing foreign items', () => {
  const s = start();
  sign(s, { treasury: order(s) });
  play(s);
  sign(s, { business: { id: 1, action: 'runoff', month: 20 } });
  play(s);
  expect(last(s).notice).toBe(80000);
  expect(last(s).uses.find((u) => u.name === 'internationalWire')?.charge).toBeGreaterThan(0);
  sign(s, { business: { id: 5, action: 'runoff', month: 21 } });
  play(s);
  const t = last(s);
  expect(t.notice).toBe(0);
  expect(t.interfaces).toBe(70000);
  expect(t.uses.some((u) => u.name === 'domesticWire')).toBe(false);
  expect(t.uses.find((u) => u.name === 'internationalWire')).toMatchObject({
    blocked: true, units: 0, charge: 0, cost: 0,
  });
  expect(t.uses.find((u) => u.name === 'remoteCapture')?.charge).toBeGreaterThan(0);
  expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
});
