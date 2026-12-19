import { createLoanPlan } from '../src/bank/demand';
import { intake, place } from '../src/businesses/sba';
import { createClosings } from '../src/bank/loan-book';
import { APPROVAL } from '../src/game/programs';
import { bankConfig, ENFORCEMENT_ACTIONS, sbaSchema, sbaOrder } from '@denovo/config';
import fc from 'fast-check';
import { it, expect, beforeAll } from 'vitest';
import { engine, launch, play, sign, sbaExample } from '../bin/sba';
import { setup } from '../bin/servicing';
import type { GameState } from '../src/index';
import { terms, quote, sweep, seven } from '../src/businesses/sba-economics';
import { lockSba } from '../src/businesses/sba';
import { recheck } from '../src/businesses/lifecycle';
import { periodRecord } from '../src/accounting/ledger';
import { participatedOut } from '../src/bank/material';

const c = engine.catalog,
  p = seven(c),
  q = c.config.sba;
function need<T>(x: T | null | undefined) {
  if (x === null || x === undefined) throw Error('Missing evidence');
  return x;
}
const desk = (s: GameState) => need(s.entityBooks?.sba?.[0]);
const last = (s: GameState) => need(desk(s).history.at(-1));
let ready: ReturnType<typeof engine.save>;
beforeAll(() => {
  const s = launch();
  play(s, 6);
  ready = engine.save(s);
});
function start() {
  return engine.load(ready);
}
it.each([
  [5000000, 4250000, 0.065, 0.02],
  [5000001, 4250001, 0.06, 0.02],
  [15000000, 12750000, 0.06, 0.02],
  [15000001, 11250001, 0.06, 0.03],
  [25000000, 18750000, 0.06, 0.03],
  [25000001, 18750001, 0.045, 0.03],
  [35000000, 26250000, 0.045, 0.03],
  [35000001, 26250001, 0.03, 0.03],
  [70000000, 52500000, 0.03, 0.03],
  [70000001, 52500001, 0.03, 0.035],
  [500000000, 375000000, 0.03, 0.035],
  [500000001, 375000000, 0.03, 0.035],
] as const)('7(a) file of %i cents', (gross, covered, cap, fee) => {
  expect(terms(c, gross)).toEqual({ covered, cap, annual: 0.0055, upfront: Math.round(covered * fee) });
});
it('keeps aggregate calibration, the CDC first and separate government products', () => {
  expect(terms(c, 10000000, false).covered).toBe(7500000);
  expect(c.loans[p]?.credit).toMatchObject({ ttcNco: 0.0045, severeNco: 0.012, lgd: 0.15 });
  const first = need(c.loans.find((x) => x.id === 'sba_504_first'));
  expect(first.credit).toMatchObject({ ttcNco: 0.0015, severeNco: 0.012 });
  expect(first.guarantee).toBeUndefined();
  expect(q.first + q.debenture).toBe(0.9);
  expect(['usda_bi', 'fsa_farm'].map((id) => c.loans.find((x) => x.id === id)?.guarantee?.share)).toEqual([
    0.8, 0.9,
  ]);
  expect(bankConfig.sales.participations.servicingFee).toBe(0.0025);
  expect(sbaSchema.safeParse({ ...q, extra: true }).success).toBe(false);
  expect(sbaSchema.safeParse({ ...q, minimum: 0.0099 }).success).toBe(false);
  expect(
    sbaOrder.safeParse({ id: 1, month: 1, policy: { share: 1, fee: 0.0099, utilization: 1 } }).success,
  ).toBe(false);
});
it('allocates the $200k cost against $162750 cash and $50k residual fair value', () => {
  const sale = quote(c, 20000000, 15000000, 1, 0.01, 0.0275, 120);
  expect(sale).toMatchObject({
    sold: 15000000,
    held: 5000000,
    proceeds: 16275000,
    right: 0,
    basis: 15299647,
    discount: 299647,
    gain: 975353,
  });
  expect(quote(c, 20000000, 15000000, 1, 0.01, 0.0275, 60).rate).toBeLessThan(sale.rate);
  expect(quote(c, 20000000, 15000000, 1, 0.0125, 0.0275, 120).right).toBeGreaterThan(0);
  expect(() => quote(c, 20000000, 15000000, 1, 0.009, 0.0275, 120)).toThrow();
});
it('neither sells uncovered cents nor duplicates premium or recovery', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 10000, max: 900000000 }),
      fc.integer({ min: 0, max: 100 }),
      fc.integer({ min: 100, max: 150 }),
      fc.integer({ min: 1, max: 300 }),
      (n, a, b, m) => {
        const g = terms(c, n);
        const x = quote(c, n, g.covered, a / 100, b / 10000, g.cap, m);
        expect(x.rate).toBeGreaterThanOrEqual(0.05);
        expect(x.rate).toBeLessThanOrEqual(0.12);
        expect(x.held - (g.covered - x.sold)).toBe(n - g.covered);
        expect(x.proceeds + x.right - x.basis).toBe(x.gain);
        expect(x.discount + x.gain).toBe(x.premium + x.right);
      },
    ),
  );
});
it('brackets step costs and every crossing without forcing scale', () => {
  const paths = sweep(c);
  expect(paths).toHaveLength(36);
  const base = need(paths[16]);
  expect(base.crossings).toEqual([{ n: 21, before: -415620, after: 763599 }]);
  expect(base.capacity).toBe(60);
  expect(base.cases.map((x) => x.payback)).toEqual([null, 15, 6]);
  expect(21).toBeGreaterThanOrEqual(q.band[0]);
  expect(21).toBeLessThanOrEqual(q.band[1]);
  expect(base.cases[2]?.payback).toBeLessThanOrEqual(q.payback);
  expect(paths[1]).toMatchObject({ capacity: 30, crossings: [] });
  for (const x of paths) for (const y of x.crossings) expect(y.before < 0).not.toBe(y.after < 0);
});
it('keeps the bank dormant without a funded mandate', () => {
  const s = engine.newGame(setup);
  play(s);
  expect(s.entityBooks?.sba).toBeUndefined();
  expect(s.bank.loans.sba).toBeUndefined();
  expect(engine.submitDecisions(s, { sba: { id: 1, month: 1, transfer: true } }).ok).toBe(false);
});
it('locks on actual prior closings below the advisory twenty and separates approval, PLP and sale', () => {
  const s = start();
  expect(last(s)).toMatchObject({ plp: false, lender: true, sold: 0 });
  expect(desk(s).history[0]?.reason).toBe('Awaiting team');
  play(s);
  const h = last(s);
  expect(h).toMatchObject({
    month: 18,
    track: 7,
    plp: true,
    secondary: true,
    gross: 231893852,
    sold: 174322000,
    basis: 177075053,
    created: 1125510,
    proceeds: 184863942,
    gain: 8914399,
  });
  expect(h.applications).toBeGreaterThan(h.approved);
  expect(h.queue).toBeGreaterThan(0);
  const l = s.bank.loans;
  expect(l.flows.originated[p]).toBe(h.retained);
  expect(l.sales.month.guaranteeFees[p]).toBe(Math.round(((h.insured + h.stock) * 0.0055) / 12));
  expect(participatedOut(l.material, new Float64Array(c.loans.length))[p]).toBe(0);
  expect(l.sales.month.servicingFees[p]).toBe(0);
  const activity = periodRecord(s.bank.ledger, 18).activity;
  expect(-Number(activity[need(c.chart.leafByCode.get('7130'))])).toBeGreaterThanOrEqual(h.gain);
  expect(-Number(activity[need(c.chart.leafByCode.get('7160'))])).toBe(h.servicing - h.amortization);
  const rwa = need(s.bank.capital?.items.find((x) => x.id === 'loan:sba_7a'));
  expect(rwa.weight).toBeGreaterThan(0.4);
  expect(engine.submitDecisions(s, { poolSales: [{ product: 'sba_7a', kind: 'paying', share: 1 }] }).ok).toBe(
    false,
  );
});
it('keeps credit and the lender charge after sale, allocating gross expected loss just once', () => {
  const kept = start(),
    sold = start();
  sign(kept, { sba: { id: 1, month: 18, policy: { share: 0, fee: 0.01, utilization: 1 } } });
  play(kept);
  play(sold);
  const k = last(kept),
    a = last(sold);
  expect(k.gross).toBe(a.gross);
  expect(k.annualFee).toBe(a.annualFee);
  expect(k.held - a.held).toBe(a.sold);
  expect(k.insured - a.insured).toBe(a.sold);
  expect(k.held - k.insured).toBe(a.held - a.insured);
  const stats = (s: GameState) =>
    need(engine.profitability(s, { span: 'month' }).health.find((x) => x.name === 'sba'));
  expect(stats(sold).expected).toBe(stats(kept).expected);
  expect(stats(sold).originations).toBe(a.gross);
  expect(stats(sold).ftp).toBeGreaterThan(stats(kept).ftp);
  expect(stats(sold).provision).toBe(a.allowance - need(desk(sold).history.at(-2)).allowance + a.chargeOff);
});
it('isolates signed drafts and bounded worker forecasts including servicing and decisions', () => {
  const s = start();
  play(s, 9);
  const hash = engine.hash(s),
    order = { month: 27, id: 1, policy: { share: 0, fee: 0.01, utilization: 1 } };
  const draft = engine.previewSba(s, order, { months: 2 });
  expect(draft.result.ok).toBe(true);
  expect(engine.hash(s)).toBe(hash);
  sign(s, { sba: order });
  expect(engine.submitDecisions(s, { sba: order }).ok).toBe(false);
  const packet = engine.loadForecast(engine.forecastPacket(s));
  expect(desk(packet).history).toHaveLength(12);
  expect(engine.forecast(packet, { months: 2 })).toEqual(engine.forecast(s, { months: 2 }));
  const copy = engine.load(engine.save(s));
  play(copy);
  play(s);
  expect(engine.hash(copy)).toBe(engine.hash(s));
  last(copy).stock++;
  expect(() => engine.load(engine.save(copy))).toThrow();
});
it.each(['policy', 'delegated'] as const)('honors signed bounds in %s mode', (mode) => {
  const s = start();
  sign(s, {
    modes: { loanPricing: mode },
    sba: { month: 18, id: 1, policy: { share: 0.4, fee: 0.01, utilization: 1 } },
  });
  play(s);
  expect(last(s).share).toBeLessThanOrEqual(0.4);
  expect(engine.businesses(s).digest.some((x) => x.mode === mode && x.control === 'business.sba.1')).toBe(
    true,
  );
});
it('halts sales on approval loss, weak capital or illiquidity and keeps existing work', () => {
  for (const reason of ['approval', 'capital', 'cash']) {
    const s = start();
    play(s);
    if (reason === 'cash') s.bank.ledger.balances[need(c.chart.leafByCode.get(c.roles.cash))] = 0;
    if (reason === 'capital') s.bank.capital = { ...need(s.bank.capital), wellCapitalized: false };
    if (reason === 'approval') s.programs.approvals.status.fill(0);
    lockSba(c, s);
    expect(last(s)).toMatchObject({ secondary: false, share: 0, plp: false });
    expect(last(s).opening).toBeGreaterThan(0);
  }
});
it('keeps duties during suspension and requires an explicit restart', () => {
  const s = start();
  play(s);
  s.enforcement.action = ENFORCEMENT_ACTIONS.indexOf('formal');
  recheck(c, null, s);
  expect(s.businesses.cases[0]?.status).toBe('suspended');
  expect(engine.submitDecisions(s, { business: { action: 'restart', month: 19, id: 1 } }).ok).toBe(false);
  s.enforcement.action = 0;
  play(s);
  expect(last(s).gross).toBe(0);
  expect(last(s).remitted).toBeGreaterThan(0);
  sign(s, { business: { action: 'restart', month: 20, id: 1 } });
  play(s);
  expect(s.businesses.cases[0]?.status).toBe('effective');
});
it('keeps unsigned exits off the books and rejects surrender of delinquent files', () => {
  const s = start();
  play(s, 8);
  expect(engine.submitDecisions(s, { sba: { id: 1, month: 26, transfer: true } }).ok).toBe(false);
  sign(s, { business: { action: 'offer', month: 26, id: 1, share: 1, askingCents: 1000000 } });
  expect(engine.businesses(s).cases[0]?.sbaQuote?.proceeds).toBe(0);
  play(s);
  sign(s, { business: { action: 'runoff', id: 1, month: 27 } });
  play(s);
  expect(last(s).late).toBeGreaterThan(0);
  expect(engine.submitDecisions(s, { sba: { id: 1, month: 28, transfer: true } }).ok).toBe(false);
});
it('discharges investor cash, rights and retained credit to zero and reconciles every statement', () => {
  const trace = sbaExample(),
    history = need(trace.history);
  const end = need(history.at(-1));
  expect(end).toMatchObject({ held: 0, stock: 0, claim: 0, right: 0, allowance: 0, seats: 0 });
  const total = (
    k:
      | 'sold'
      | 'prepaid'
      | 'scheduled'
      | 'defaulted'
      | 'reimbursed'
      | 'amortization'
      | 'created'
      | 'collections'
      | 'servicing'
      | 'remitted'
      | 'chargeOff',
  ) => history.reduce((v, h) => v + h[k], 0);
  expect(total('sold')).toBe(total('prepaid') + total('scheduled') + total('defaulted'));
  expect(total('chargeOff')).toBeGreaterThan(0);
  expect(total('defaulted')).toBeGreaterThan(0);
  expect(total('defaulted')).toBe(total('reimbursed'));
  expect(total('collections') + total('reimbursed')).toBe(total('servicing') + total('remitted'));
  expect(total('created')).toBe(total('amortization'));
  expect(trace.lifetime.every((x) => x.net === x.statement)).toBe(true);
  expect(trace.company).toMatchObject({ net: trace.statement.netIncome, ftp: 0, allocated: 0, overhead: 0 });
}, 60000);
it('settles a partner once, shares premium and cannot sign a second commitment', () => {
  const s = launch({ mode: 'partner', counterparty: 'processor', bankShare: 0.65, setupCents: 10000 });
  play(s, 10);
  expect(desk(s).history.some((x) => x.gain > 0)).toBe(true);
  for (const x of desk(s).history) expect(x.partner).toBe(Math.round((x.gain + x.servicing) * 0.35));
  expect(
    engine.submitDecisions(s, { entityOrders: [{ id: 1, action: 'commit', month: 22, amount: 10000 }] }).ok,
  ).toBe(false);
});
it('converts only through separate review after lift-out, keeping old work', () => {
  const s = launch({
    mode: 'liftout',
    producers: 1,
    rampMonths: 2,
    portableClients: 5,
    attrition: 0.2,
    disputeRisk: 0.25,
    guaranteesCents: 5000,
    signingCents: 5000,
  });
  play(s, 8);
  expect(desk(s).history.reduce((v, h) => v + h.portable, 0)).toBe(3);
  sign(s, {
    business: { action: 'convert', id: 1, month: 20, counterparty: 'vendor', bankShare: 0.5, setupCents: 0 },
  });
  play(s);
  expect(last(s).gross).toBe(0);
  expect(s.businesses.cases[1]?.converts).toBe(1);
  expect(s.entityBooks?.sba).toHaveLength(1);
  engine.load(engine.save(s));
});
it('marks Buy sensitivities without buying a book or creating deposits', () => {
  const s = engine.newGame(setup);
  play(s);
  sign(s, {
    business: {
      action: 'launch',
      id: 1,
      month: 1,
      terms: {
        line: 'sba',
        route: {
          mode: 'buy',
          priceCents: 5000,
          incomingBookCents: 4000,
          integrationCents: 200,
          integrationRisk: 0.2,
          seller: 'seller',
        },
      },
    },
  });
  play(s, 10);
  expect(engine.businesses(s).cases[0]?.acquisition).toBeTruthy();
  expect(s.entityBooks?.sba).toBeUndefined();
  expect(
    engine.submitDecisions(s, { entityOrders: [{ action: 'commit', month: 11, id: 1, amount: 5200 }] }).ok,
  ).toBe(false);
});
it('limits the three awarded programs together, with no sale authority on first liens or USDA', () => {
  const s = start();
  lockSba(c, s);
  const plan = createLoanPlan(c),
    first = c.loans.findIndex((x) => x.id === 'sba_504_first'),
    rural = c.loans.findIndex((x) => x.id === 'usda_bi');
  const offered = [...need(s.decisions).loanOffered];
  for (const i of [first, rural]) {
    offered[i] = true;
    plan.volume[i * c.tiers] = 100000000;
  }
  s.decisions = { ...need(s.decisions), loanOffered: offered };
  expect(intake(c, s, plan)).toBe(p);
  expect(plan.volume[rural * c.tiers]).toBe(0);
  s.programs.approvals.status[Number(c.loanApproval[rural])] = APPROVAL.held;
  plan.volume[rural * c.tiers] = 100000000;
  intake(c, s, plan);
  const closing = createClosings(c);
  closing.volume.set(plan.volume);
  place(c, s, closing, [], true);
  expect(last(s)).toMatchObject({ first: 50000000, usda: 50000000, sold: 0, gain: 0 });
});
it('surrenders performing servicing for zero while the bank retains credit and payments to the guarantor', () => {
  const s = start();
  play(s);
  // Invent a prior runoff election at a clean close, before the first arrears.
  const b = need(s.businesses.cases[0]);
  b.status = 'runoff';
  desk(s).exit = 18;
  sign(s, { sba: { id: 1, month: 19, transfer: true } });
  play(s);
  expect(last(s)).toMatchObject({ stock: 0, right: 0, gross: 0, proceeds: 0 });
  expect(last(s).transferred).toBeGreaterThan(0);
  expect(last(s).amortization).toBe(1125510);
  play(s);
  expect(last(s)).toMatchObject({ remitted: 0, servicing: 0 });
  expect(last(s).held).toBeGreaterThan(0);
  expect(last(s).annualFee).toBeGreaterThan(0);
  expect(engine.submitDecisions(s, { sba: { id: 1, month: 21, transfer: true } }).ok).toBe(false);
});
