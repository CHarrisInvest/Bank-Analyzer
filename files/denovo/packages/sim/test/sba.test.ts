import { createLoanPlan } from '../src/bank/demand';
import {
  intake,
  place,
  beforeCredit,
  serviceSba,
  costSba,
  lockSba,
  releaseDiscount,
} from '../src/businesses/sba';
import { LATE, LATE_SLOTS } from '../src/kernels/loan-grid';
import { createClosings, createLoanBook, originateLoans, accrueLoanInterest } from '../src/bank/loan-book';
import { APPROVAL } from '../src/game/programs';
import { bankConfig, ENFORCEMENT_ACTIONS, sbaSchema, sbaOrder } from '@denovo/config';
import fc from 'fast-check';
import { it, expect, beforeAll } from 'vitest';
import { engine, launch, play, sign, sbaExample } from '../bin/sba';
import { setup } from '../bin/servicing';
import type { GameState } from '../src/index';
import { terms, quote, sweep, seven } from '../src/businesses/sba-economics';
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
      | 'basis'
      | 'accreted'
      | 'discountApplied'
      | 'chargeOff',
  ) => history.reduce((v, h) => v + h[k], 0);
  expect(total('sold')).toBe(total('prepaid') + total('scheduled') + total('defaulted'));
  expect(total('chargeOff')).toBeGreaterThan(0);
  expect(total('defaulted')).toBeGreaterThan(0);
  expect(total('defaulted')).toBe(total('reimbursed'));
  expect(total('collections') + total('reimbursed')).toBe(total('servicing') + total('remitted'));
  expect(total('created')).toBe(total('amortization'));
  expect(total('basis') - total('sold')).toBe(total('accreted') + total('discountApplied'));
  expect(total('discountApplied')).toBeGreaterThan(0);
  expect(end.discount).toBe(0);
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
// 2026-12-25, Stage 33: the loan origination provider fails in this seed's first month: $10,000, and customers put out. Before: 1100496, 171880141.
it('keeps the first sale in service when the signed surrender encounters new arrears', () => {
  const s = start();
  play(s);
  // The former success case invented a clean runoff immediately after
  // delivery. In the next credit pass the small pooled loan misses cash.
  need(s.businesses.cases[0]).status = 'runoff';
  desk(s).exit = 18;
  sign(s, { sba: { id: 1, month: 19, transfer: true } });
  play(s);
  expect(last(s)).toMatchObject({
    transfer: false,
    refusal: 'arrears',
    late: 23806,
    transferred: 0,
    exitCost: 0,
    right: 1100448,
  });
  expect(last(s).stock).toBe(171872733);
  expect(s.changes.some((x) => String(x.to).includes('transfer refused for arrears'))).toBe(true);
  expect(engine.submitDecisions(s, { sba: { id: 1, month: 20, transfer: true } }).ok).toBe(false);
  play(s);
  expect(last(s).remitted).toBeGreaterThan(0);
  expect(last(s).servicing).toBeGreaterThan(0);
});
// 2026-12-25, Stage 33: the loan origination provider fails in this seed's first month: $10,000, and customers put out. Before: 205187, 32047016, 31597490.
it('surrenders performing servicing for zero while the bank retains credit and payments to the guarantor', () => {
  const s = start();
  sign(s, { sba: { id: 1, month: 18, policy: { fee: 0.0125, share: 0, utilization: 1 } } });
  play(s);
  sign(s, { sba: { id: 1, month: 19, policy: { fee: 0.0125, share: 1, utilization: 1 } } });
  play(s);
  sign(s, { business: { id: 1, month: 20, action: 'runoff' } });
  play(s);
  expect(last(s)).toMatchObject({ stock: 32045711, late: 0, claim: 0, right: 205179 });
  sign(s, { sba: { id: 1, month: 21, transfer: true } });
  const copy = engine.load(engine.save(s));
  play(s);
  play(copy);
  expect(engine.hash(copy)).toBe(engine.hash(s));
  expect(last(s)).toMatchObject({
    stock: 0,
    right: 0,
    gross: 0,
    proceeds: 0,
    transfer: true,
    refusal: '',
    exitCost: 50000,
    transferred: 31594988,
    amortization: 205179,
  });
  expect(last(s).discount).toBeGreaterThan(0);
  expect(last(s).remitted).toBeGreaterThan(0);
  play(s);
  // Only the three-month severance charge remains after notice.
  expect(last(s)).toMatchObject({ remitted: 0, servicing: 0, exitCost: 3600000 });
  expect(last(s).held).toBeGreaterThan(0);
  expect(last(s).annualFee).toBeGreaterThan(0);
  expect(last(s).accreted).toBeGreaterThan(0);
  expect(engine.submitDecisions(s, { sba: { id: 1, month: 23, transfer: true } }).ok).toBe(false);
  engine.load(engine.save(s));
});

// Isolate a single program from all opening loans without changing the
// seeded launch, desk approvals, terms, chart or ledger period.
function singleProgram() {
  const s = start();
  const sample = need(s.bank.loans.material.loans[0]);
  Object.assign(s.bank.loans, createLoanBook(c));
  delete s.bank.loans.sba;
  lockSba(c, s);
  const h = last(s);
  h.fee = 0.01;
  const loan = s.bank.loans;
  const closing = createClosings(c);
  const row = p * c.tiers;
  closing.spread[row] = 0.0275;
  closing.amort[row] = 120;
  closing.severity[row] = 1;
  const cell = row * loan.grid.buckets;
  return { s, loan, h, sample, closing, cell, row };
}

it('keeps the entire new discount deferred at a standalone delivery', () => {
  const { s, loan, h, closing } = singleProgram();
  place(c, s, closing, [{ tier: 0, asked: 20000000, lent: 20000000, id: 0 }], true);
  originateLoans(c, loan, s.bank.ledger, h.month, closing.volume, closing.coupon, closing.spread, closing);
  serviceSba(c, s, beforeCredit(c, s));
  accrueLoanInterest(c, loan, s.bank.ledger, h.month);
  expect(h.gain).toBe(975353);
  expect(loan.deferredFees[p]).toBe(299647);
});

it('charges two forecast files and the annual step at 36 without counting them as actual', () => {
  const { s, h, closing, row } = singleProgram();
  h.share = 0;
  closing.volume[row] = 50000000;
  // Invent 34 prior completions in this game year for the pricing step.
  for (const [i, x] of desk(s).history.slice(0, -1).entries()) x.files = i < 4 ? 6 : 5;
  place(c, s, closing, [], false);
  costSba(c, s);
  expect(h.files).toBe(0);
  expect(h.estimatedFiles).toBe(2);
  expect(h.cost).toBe(1200000 + 400000 + 280000 + 1200000 + 10000);
});

it.each([true, false])(
  'attributes a final collateral payment separately from a guarantee (large loan identified %s)',
  (identified) => {
    const { s, loan, h, closing, cell, sample } = singleProgram();
    h.share = 0;
    place(
      c,
      s,
      closing,
      [identified ? 1 : 0, 2].map((id) => ({ tier: 0, asked: 20000000, lent: 20000000, id })),
      true,
    );
    // A retained $170k liquidation with $150k cover pays $17k.
    // A sold residual liquidates its last $1k in full, all collateral.
    const large = need(loan.sba?.[0]),
      small = need(loan.sba?.[1]);
    for (const [x, n, cover] of [
      [large, 17000000, 15000000],
      [small, 100000, 0],
    ] as const) {
      Object.assign(x, {
        month: 17,
        held: n,
        late: n,
        liquidating: n,
        nonaccrual: n,
        guarantee: cover,
        liquidGuarantee: cover,
      });
      if (x.loan)
        loan.material.loans.push({ ...sample, product: p, id: x.loan, balance: n, stage: LATE.liquidation });
    }
    const grid = loan.grid;
    grid.balance[cell] = 17100000;
    need(grid.late)[cell * LATE_SLOTS + LATE.liquidation] = 17100000;
    const prior = beforeCredit(c, s);
    if (identified) need(loan.material.loans[0]).balance = 15300000;
    loan.material.loans.pop();
    grid.balance[cell] = 15300000;
    need(grid.late)[cell * LATE_SLOTS + LATE.liquidation] = 15300000;
    loan.liquidated[p] = 1800000;
    serviceSba(c, s, prior);
    expect(h.purchase).toBe(1500000);
    expect(h.collateral).toBe(300000);
    expect(h.purchase + h.collateral).toBe(loan.liquidated[p]);
  },
);

it('refuses a clean instruction if sold credit slips into arrears before surrender', () => {
  const { s, loan, h, closing, cell } = singleProgram();
  h.fee = 0.0125;
  place(c, s, closing, [{ tier: 0, asked: 20000000, lent: 20000000, id: 0 }], true);
  const x = need(loan.sba?.[0]);
  x.month = 17;
  h.transfer = true;
  loan.grid.balance[cell] = x.held;
  const prior = beforeCredit(c, s);
  need(loan.grid.late)[cell * LATE_SLOTS + LATE.missed] = x.held;
  serviceSba(c, s, prior);
  costSba(c, s);
  expect(h.transferred).toBe(0);
  expect(h.exitCost).toBe(0);
  expect(h.refusal).toBe('arrears');
  expect(h.late).toBe(15000000);
  expect(h.right).toBeGreaterThan(0);
  expect(h.servicing).toBeGreaterThan(0);
});

it('keeps new basis out of an older payoff and releases only the retired position', () => {
  const { s, loan, h, closing, cell } = singleProgram();
  place(c, s, closing, [{ tier: 0, asked: 20000000, lent: 20000000, id: 0 }], true);
  const fresh = need(loan.sba?.[0]);
  const old = { ...fresh, month: 17, quarter: fresh.quarter - 1, discount: 120000, remaining: 12 };
  need(loan.sba).push(old);
  loan.deferredFees[p] = 299647 + 120000;
  loan.flows.prepaid[p] = 5000000;
  loan.grid.balance[cell] = fresh.held;
  loan.flows.originated[p] = fresh.held;
  serviceSba(c, s, beforeCredit(c, s));
  expect(h.accreted).toBe(120000);
  expect(h.discount).toBe(299647);
  accrueLoanInterest(c, loan, s.bank.ledger, h.month, h.accreted);
  expect(loan.deferredFees[p]).toBe(299647);
});

it('accretes one month on paying basis, speeds up on prepayment, and stops on arrears', () => {
  const x = { discount: 120000, held: 5000000, remaining: 12 };
  expect(releaseDiscount(x, 4950000, 4950000, 0, 0, 0, 0)).toEqual({ accreted: 10000, loss: 0 });
  // $300 on early principal plus one twelfth of $900.
  expect(releaseDiscount(x, 3750000, 3750000, 0, 0, 0, 1)).toEqual({ accreted: 37500, loss: 0 });
  expect(releaseDiscount(x, 5000000, 5000000, 5000000, 0, 0, 0)).toEqual({ accreted: 0, loss: 0 });
  expect(releaseDiscount(x, 0, 0, 0, 0, 0, 1)).toEqual({ accreted: 120000, loss: 0 });
});

it('writes the discounted residual down to collateral without accruing default income or surrendering the claim', () => {
  const { s, loan, h, closing, cell } = singleProgram();
  place(c, s, closing, [{ tier: 0, asked: 20000000, lent: 20000000, id: 0 }], true);
  const x = need(loan.sba?.[0]);
  Object.assign(x, { month: 17, late: x.held, nonaccrual: x.held });
  const late = need(loan.grid.late);
  h.transfer = true;
  loan.grid.balance[cell] = x.held;
  late[cell * LATE_SLOTS + LATE.days90] = x.held;
  const prior = beforeCredit(c, s);
  late[cell * LATE_SLOTS + LATE.days90] = 0;
  late[cell * LATE_SLOTS + LATE.liquidation] = 2000000;
  loan.grid.balance[cell] = 2000000;
  loan.chargedOff[p] = 3000000;
  loan.allowance[p] = -2700000;
  serviceSba(c, s, prior);
  expect(h).toMatchObject({
    discountApplied: 299647,
    accreted: 0,
    discount: 0,
    chargeOff: 2700353,
    claim: 15000000,
    refusal: 'claim',
    transfer: false,
    transferred: 0,
    held: 2000000,
    servicing: 0,
    purchase: 0,
    collateral: 0,
  });
  expect(loan.deferredFees[p]).toBe(0);
  expect(loan.allowance[p]).toBe(-2400353);
  expect(loan.chargedOff[p]).toBe(2700353);
  s.meta.monthIndex++;
  lockSba(c, s);
  loan.chargedOff[p] = 0;
  serviceSba(c, s, beforeCredit(c, s));
  expect(last(s)).toMatchObject({
    reimbursed: 15000000,
    remitted: 15000000,
    claim: 0,
    servicing: 0,
    discountApplied: 0,
  });
  s.meta.monthIndex++;
  lockSba(c, s);
  serviceSba(c, s, beforeCredit(c, s));
  expect(last(s)).toMatchObject({ reimbursed: 0, remitted: 0, claim: 0 });
});

it('conserves each retained discount across performing, overdue and paid principal', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 1, max: 10000000 }),
      fc.integer({ min: 0, max: 100 }),
      fc.integer({ min: 0, max: 100 }),
      fc.integer({ min: 1, max: 240 }),
      (held, paid, missed, remaining) => {
        const discount = Math.round(held * 0.08);
        const closing = held - Math.round((held * paid) / 100);
        const late = Math.round((closing * missed) / 100);
        const { accreted, loss } = releaseDiscount(
          { held, discount, remaining },
          closing,
          closing,
          late,
          0,
          0,
          0.5,
        );
        expect(loss).toBe(0);
        expect(accreted).toBeGreaterThanOrEqual(0);
        expect(discount - accreted).toBeGreaterThanOrEqual(0);
        expect(discount - accreted).toBeLessThanOrEqual(closing);
      },
    ),
  );
});

it('sustains only prior PLP with estimated completions over the rolling window', () => {
  const s = start();
  for (let i = 0; i < 15; i++) {
    lockSba(c, s, true);
    const h = last(s);
    expect(h.plp).toBe(true);
    const row = p * c.tiers;
    const closing = createClosings(c);
    closing.volume[row] = 25000000;
    closing.volume[row + 1] = 25000000;
    h.share = 0;
    place(c, s, closing, [], false);
    expect(h).toMatchObject({ estimatedFiles: 2, files: 0, gross: 50000000 });
    s.meta.monthIndex++;
  }
  expect(last(s).track).toBe(24);
  const branch = structuredClone(s);
  // No projected history can create live authority or restore lost authority.
  lockSba(c, s);
  expect(last(s)).toMatchObject({ track: 0, plp: false, secondary: false });
  last(branch).plp = false;
  lockSba(c, branch, true);
  expect(last(branch).plp).toBe(false);
});

it('preserves a signed sale and the complete projection through a long worker forecast without mutating live history', () => {
  const s = start();
  play(s);
  const before = engine.hash(s);
  const copy = engine.loadForecast(engine.forecastPacket(s));
  const f = engine.forecast(s, { months: 24 });
  expect(f.simulatedMonths).toBe(24);
  const rows = f.businesses.map((cases) => need(cases[0]?.sba));
  expect(rows[0]).toMatchObject({ estimatedFiles: 4, files: 0, cost: 2430000 });
  expect(rows[13]).toMatchObject({
    month: 32,
    estimatedFiles: 4,
    files: 0,
    track: 48,
    plp: true,
    cost: 4930000,
  });
  expect(rows.at(-1)).toMatchObject({ track: 48, plp: true });
  expect(engine.forecast(copy, { months: 24 })).toEqual(f);
  expect(engine.hash(s)).toBe(before);
  expect(desk(s).history.every((h) => !h.estimatedFiles)).toBe(true);
  const x = need(s.bank.loans.sba?.find((x) => x.discount > 0));
  x.discount++;
  expect(() => engine.load(engine.save(s))).toThrow();
}, 30000);

it('lets repayment finish without charging for an empty transfer', () => {
  const { s, loan, h, closing } = singleProgram();
  h.fee = 0.0125;
  place(c, s, closing, [{ tier: 0, asked: 20000000, lent: 20000000, id: 0 }], true);
  const position = need(loan.sba?.[0]);
  position.month = 17;
  h.transfer = true;
  loan.flows.prepaid[p] = 5000000;
  serviceSba(c, s, beforeCredit(c, s));
  costSba(c, s);
  expect(h).toMatchObject({
    transfer: false,
    refusal: 'repaid',
    stock: 0,
    transferred: 0,
    exitCost: 0,
    prepaid: 15000000,
    accreted: h.basis - h.sold,
    amortization: h.created,
    discount: 0,
    right: 0,
  });
});
