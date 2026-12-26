import { lockServicing } from '../src/businesses/servicing';
import { createEngine } from '../src/index';
import { ENFORCEMENT_ACTIONS } from '@denovo/config';
import { recheck } from '../src/businesses/lifecycle';
import { it, expect } from 'vitest';
import fc from 'fast-check';
import { servicingConfig as q, servicingSchema, servicingRow, bankConfig } from '@denovo/config';
import { funded, play, engine, exit, sign, setup } from '../bin/servicing';
import { newPool, strip, collect, loanCost, servicingQuote } from '../src/businesses/servicing-economics';
import { regulatoryBase } from '../src/bank/capital';
import type { GameState } from '../src/index';

const c = engine.catalog,
  p = c.loans.findIndex((x) => x.id === 'res_1st_fixed30');
function need<T>(x: T | undefined): T {
  if (x === undefined) throw Error('Missing fixture');
  return x;
}
const book = (s: GameState) => need(s.entityBooks?.servicing?.[0]);
const last = (s: GameState) => need(book(s).history.at(-1));
const pool = () => newPool(c, 0, p, 'retail', false, 0.06, 20000000);
it('holds the independent price, cost, capacity and ramp brackets', () => {
  expect(servicingSchema.safeParse({ ...q, delay: 0 }).success).toBe(false);
  expect(servicingSchema.safeParse({ ...q, bonus: 1 }).success).toBe(false);
  expect(loanCost(q, 12, 0)).toBe(9000);
  expect(loanCost(q, 12, 1)).toBe(120000);
  const curves = servicingQuote(q);
  expect(curves.map((x) => x.crossings.map((y) => y.n))).toEqual([[], [], [1237], [], [524], [854]]);
  const base = need(curves[2]);
  expect(base.crossings[0]?.n).toBeGreaterThanOrEqual(q.band[0]);
  expect(base.crossings[0]?.n).toBeLessThanOrEqual(q.band[1]);
  // Annual $487.50 + $12 - $117.75 - $110 = $271.75. Fixed $28k + $3k after 3000.
  expect(base.crossings[0]).toEqual({ n: 1237, before: -975, after: 1290 });
  expect(base.cases[2]).toEqual({ files: 4000, contribution: 5958333, payback: 6 });
  expect(base.cases[2]?.payback).toBeLessThanOrEqual(q.payback);
  expect(curves[1]?.cases[2]?.payback).toBeNull();
});
it('values the last payment and separates the custody and revenue waterfalls', () => {
  const x = pool(),
    h = servicingRow(360);
  x.escrow = 240000;
  const v = strip(c, x, 359, 0.06, 0.04);
  // $487.50 fees + $48 float + $12 ancillary - $117.75 servicing
  // less $5000 * .072 * (.05 + .04 * 2/12) = $20.40 on arrears
  expect(v.value).toBe(Math.round(40935 / 12 / (1 + 0.1 / 12)));
  x.basis = x.right = v.value;
  collect(c, x, h, 0.06, 0.04, 1, false);
  expect(h).toMatchObject({
    fees: 4167,
    float: 400,
    ancillary: 100,
    variable: 750,
    collections: 20100000,
    remitted: 20095833,
    escrowOut: 260000,
    amortization: v.value,
  });
  expect(x.par).toBe(0);
});
it('accelerates runoff, impairs cost and marks both directions on the fair election', () => {
  const value = strip(c, pool(), 0, 0.06, 0.04).value;
  function move(market: number, fair: boolean) {
    const x = pool(),
      h = servicingRow(1);
    x.basis = x.right = value;
    collect(c, x, h, market, 0.04, 1, fair);
    return { x, h };
  }
  const down = move(0.03, false),
    up = move(0.09, false);
  expect(down.h.prepaid).toBeGreaterThan(up.h.prepaid);
  expect(down.h.impairment).toBeGreaterThan(0);
  expect(up.h.impairment).toBe(0);
  expect(up.x.value).toBeGreaterThan(up.x.right);
  expect(move(0.03, true).h.mark).toBeLessThan(0);
  expect(move(0.09, true).h.mark).toBeGreaterThan(0);
});
it('keeps one insured principal purchase separate from P&I advances', () => {
  const i = c.loans.findIndex((x) => x.id === 'res_fha_va');
  const x = newPool(c, 0, i, 'direct', true, 0.06, 20000000);
  x.ninety = 10000000;
  const h = servicingRow(4);
  collect(c, x, h, 0.06, 0.04, 2, false);
  // 2026-12-25, Stage 34, unit U5: was 3667, the fee on what pays alone. A borrower who catches up now pays the fee of the month it missed too.
  expect(h.fees).toBe(3667 + Math.round((h.cured * 0.0044) / 12));
  expect(h.advanced).toBe(60000);
  expect(h.buyout).toBeGreaterThan(0);
  expect(h.buyout).toEqual(h.defaults);
  expect(h.liquidated).toEqual(0);
  expect(h.loss).toBe(Math.round(h.buyout * 0.05));
  expect(h.claim + h.loss).toBe(h.buyout);
  expect(h.cured).toBeGreaterThan(0);
});
it('conserves principal, custody and advances across arbitrary rate and credit paths', () => {
  fc.assert(
    fc.property(fc.array(fc.integer({ min: 1, max: 1500 }), { minLength: 1, maxLength: 15 }), (rates) => {
      const x = pool();
      for (const [i, r] of rates.entries()) {
        const h = servicingRow(i + 1),
          before = x.par,
          escrow = x.escrow;
        collect(c, x, h, r / 10000, 0.04, 1 + r / 100, true);
        expect(x.par + h.scheduled + h.prepaid + h.liquidated).toBe(before);
        expect(h.collections + h.advanced - h.fees).toBe(h.remitted);
        expect(x.escrow + h.escrowOut).toBe(escrow + h.escrowIn);
        expect(x.right).toBeGreaterThanOrEqual(0);
      }
    }),
    { numRuns: 20 },
  );
});
it('re-tests the gross right at each scope and leaves only the kept portion at 250%', () => {
  const at = (
    equity: number,
    items = [{ id: 'mortgageServicingRights', exposure: 30000, grossInvestment: 30000, weight: 2.5 }],
  ) => regulatoryBase(bankConfig.capital, equity, { lossCarryforward: 10000, timing: 0 }, 0, () => items);
  const bank = at(110000);
  expect(bank).toMatchObject({ cet1: 95000, deducted: 15000, riskWeightedAssets: 62500 });
  const group = at(130000, [
    { id: 'mortgageServicingRights', exposure: 25000, grossInvestment: 30000, weight: 2.5 },
  ]);
  expect(group).toMatchObject({ cet1: 120000, deducted: 10000, riskWeightedAssets: 75000 });
  expect(at(129999).deducted).toBe(10001);
});
it('reconciles a live delivery, advance recovery, transfer, and full discharge to company statements', () => {
  const s = funded();
  expect(book(s).history).toEqual([]);
  play(s, 9);
  const sale = need(s.mortgages?.[0]?.history.find((h) => h.msr));
  expect(sale).toMatchObject({
    delivered: 54296375,
    msr: 659987,
    carrying: 53889152,
    interest: 140242,
    forwardCost: 67870,
    cash: 54296804,
    srp: 0,
    gain: 927397,
  });
  const h = need(book(s).history.find((h) => h.month === 18));
  expect(h).toMatchObject({
    fees: 11312,
    ancillary: 271,
    float: 985,
    collections: 379402,
    remitted: 368090,
    escrow: 1342648,
  });
  expect(s.bank.capital?.items.find((i) => i.id === 'mortgageServicingRights')?.exposure).toEqual(
    last(s).right,
  );
  expect(engine.submitDecisions(s, { servicing: { id: 2, month: 22, transfer: true } }).ok).toBe(false);
  exit(s);
  expect(last(s)).toMatchObject({ stock: 0, right: 0, advances: 0, escrow: 0, cost: 0, unpaid: 0 });
  const rows = book(s).history;
  expect(rows.reduce((v, h) => v + h.advanced - h.recovered - h.writtenOff, 0)).toBe(0);
  expect(rows.reduce((v, h) => v + h.initial - h.amortization - h.impairment, 0)).toBe(0);
  expect(rows.some((h) => h.transferred && h.advances)).toBe(true);
  for (const method of ['revenue', 'rwa'] as const)
    for (const span of ['month', 'quarter', 'ytd', 'trailing'] as const) {
      const report = engine.profitability(s, { span, method });
      expect(report.totals).toMatchObject({
        allocated: 0,
        ftp: 0,
        overhead: 0,
        net: report.statement.income.totals.netIncome,
      });
    }
});
it('round trips dated orders, rejects corrupt balances, isolates forecasts and matches bounded workers', () => {
  const s = funded(true);
  play(s, 13);
  const order = {
    id: 2,
    month: s.meta.monthIndex,
    policy: { retain: false, limit: 100000000, utilization: 0.8 },
  };
  const hash = engine.hash(s);
  expect(engine.previewServicing(s, order, { months: 2 }).result.ok).toBe(true);
  expect(engine.hash(s)).toBe(hash);
  sign(s, { servicing: order });
  expect(engine.submitDecisions(s, { servicing: order }).ok).toBe(false);
  const copy = engine.load(engine.save(s));
  const packet = engine.loadForecast(engine.forecastPacket(s));
  expect(engine.forecast(packet, { months: 3 })).toEqual(engine.forecast(s, { months: 3 }));
  play(s);
  play(copy);
  expect(engine.hash(copy)).toBe(engine.hash(s));
  expect(last(s).added).toBe(0);
  last(copy).stock++;
  expect(() => engine.load(engine.save(copy))).toThrow();
});
it('limits an outside contract to operating room without giving the operator a right or advances', () => {
  const s = funded();
  play(s, 4);
  const policy = { retain: false, limit: 100000000000, utilization: 0.001 };
  sign(s, { servicing: { id: 2, month: 17, policy, contract: policy.limit } });
  play(s);
  expect(last(s).external).toBe(80000000);
  play(s, 3);
  expect(last(s)).toMatchObject({ right: 0, fees: 0, advances: 0, room: 0 });
  expect(last(s).contractFees).toBeGreaterThan(0);
  expect(need(s.mortgages?.[0]?.history.at(-1)).srp).toBeGreaterThan(0);
});
it('remains absent without a funded scope', () => {
  const s = engine.newGame(setup);
  play(s);
  expect(s.entityBooks?.servicing).toBeUndefined();
  expect(s.bank.msr).toBeUndefined();
  expect(engine.submitDecisions(s, { servicing: { id: 1, month: 1, contract: 1 } }).ok).toBe(false);
});
it('keeps licensed outside servicing fees, expenses, tax and arrears on the BHC subsidiary', () => {
  const s = engine.newGame({ ...setup, charter: 'national' });
  expect(engine.submitDecisions(s, { filings: { bhc: true } }).ok).toBe(true);
  play(s, 4);
  const price = need(engine.common(s).prices.find((x) => x.action === 'placement')?.quote ?? undefined).price;
  expect(
    engine.submitDecisions(s, {
      common: {
        authorized: true,
        action: 'placement',
        issuer: 2,
        minimum: 1,
        shares: 300000,
        price,
        settle: 6,
      },
    }).ok,
  ).toBe(true);
  play(s, 4);
  s.supervision.ratings.fill(1);
  s.supervision.nextExam = 99;
  s.supervision.reportDue = -1;
  const terms = {
    line: 'servicingOffice',
    servicing: { fairValue: false, government: false },
    route: {
      mode: 'liftout',
      producers: 1,
      rampMonths: 1,
      signingCents: 10000,
      guaranteesCents: 10000,
      portableClients: 50,
      attrition: 0.2,
      disputeRisk: 0.25,
    },
  } as const;
  sign(s, { business: { month: 8, id: 1, action: 'launch', terms } });
  play(s, 10);
  const b = need(s.businesses.cases[0]);
  expect(b.reviews.map((x) => x.kind)).toEqual(['plan', 'notice', 'license', 'servicer']);
  expect(b.status).toBe('expired');
  sign(s, { business: { month: 18, id: 1, action: 'renew' } });
  play(s);
  for (const action of ['capitalize', 'commit'] as const) {
    sign(s, {
      entityOrders: [
        { action, id: 1, month: s.meta.monthIndex, amount: action === 'capitalize' ? 10000000 : 20000 },
      ],
    });
    play(s);
  }
  play(s, 3);
  const policy = { retain: false, utilization: 1, limit: 200000000 };
  expect(
    engine.submitDecisions(s, { servicing: { month: 24, id: 1, policy: { ...policy, retain: true } } }).ok,
  ).toBe(false);
  sign(s, { servicing: { month: 24, id: 1, policy, contract: 200000000 } });
  play(s, 2);
  expect(last(s)).toMatchObject({ contractFees: 15000, right: 0, advances: 0, fees: 0 });
  const child = need(s.entityBooks?.children[0]);
  expect(child.ledger.periods.at(-1)?.netIncome).toBe(15000 - last(s).cost);
  expect(engine.profitability(s).totals.net).toBe(engine.profitability(s).statement.income.totals.netIncome);
  play(s, 4);
  expect(last(s).unpaid).toBeGreaterThan(0);
  expect(engine.load(engine.save(s)).entityBooks?.servicing).toEqual(s.entityBooks?.servicing);
});
it('accepts separately approved Ginnie rights and settles insurance once through runoff', () => {
  const loans = { ...bankConfig.standin.loans, annualDemandShareOfDeposits: { res_fha_va: 0.1 } };
  const e = createEngine(
    { ...bankConfig, standin: { ...bankConfig.standin, loans } },
    { checkInvariants: true },
  );
  const s = e.newGame(setup);
  const advance = (months = 1) => e.advance(s, { target: { months }, stopOn: [] });
  expect(e.submitDecisions(s, { approvals: ['fhaVaLender'] }).ok).toBe(true);
  advance(5);
  const terms = {
    line: 'mortgage',
    route: { mode: 'build', producers: 2, rampMonths: 1, platformCents: 0 },
    mortgage: { product: 'res_fha_va', agency: 'ginnie', rural: false },
  } as const;
  expect(
    e.submitDecisions(s, {
      loanOffered: { res_fha_va: true },
      business: { id: 1, month: 5, action: 'launch', terms },
      modes: { mortgageSales: 'manual' },
    }),
  ).toMatchObject({ ok: true });
  advance();
  const servicing = {
    line: 'servicing',
    servicing: { government: true, fairValue: false },
    route: terms.route,
  };
  expect(e.submitDecisions(s, { business: { id: 2, action: 'launch', month: 6, terms: servicing } }).ok).toBe(
    true,
  );
  advance(10);
  expect(s.businesses.cases[0]?.status).toBe('expired');
  expect(e.submitDecisions(s, { business: { id: 1, month: 16, action: 'renew' } }).ok).toBe(true);
  advance();
  expect(
    e.submitDecisions(s, {
      business: { month: 17, id: 2, action: 'renew' },
      entityOrders: [{ month: 17, id: 1, action: 'commit', amount: 0 }],
      loanSales: { mortgageShare: { res_fha_va: 1 } },
    }).ok,
  ).toBe(true);
  advance();
  expect(
    e.submitDecisions(s, {
      entityOrders: [{ month: 18, id: 2, action: 'commit', amount: 0 }],
      mortgage: {
        id: 1,
        month: 18,
        policy: { channel: 'retail', hedge: 1, limit: 640000000, processors: 2, execution: 'ginnie' },
      },
    }).ok,
  ).toBe(true);
  advance();
  expect(
    e.submitDecisions(s, {
      servicing: { month: 19, id: 2, policy: { retain: true, limit: 640000000, utilization: 1 } },
    }).ok,
  ).toBe(true);
  advance(11);
  const sales = need(s.mortgages?.[0]);
  expect(sales.history.some((h) => h.msr > 0)).toBe(true);
  expect(sales.history.every((h) => !h.buyout && !h.exposure)).toBe(true);
  expect(book(s).history.some((h) => h.buyout > 0)).toBe(true);
  expect(e.submitDecisions(s, { business: { id: 2, month: 30, action: 'runoff' } }).ok).toBe(true);
  advance();
  expect(e.submitDecisions(s, { servicing: { id: 2, month: 31, transfer: true } }).ok).toBe(false);
  advance();
  expect(e.submitDecisions(s, { servicing: { id: 2, month: 32, transfer: true } }).ok).toBe(true);
  advance(4);
  expect(book(s).history.reduce((v, h) => v + h.claim - h.insurance, 0)).toBe(0);
  expect(last(s)).toMatchObject({ advances: 0, stock: 0, right: 0, claim: 0 });
  expect(e.load(e.save(s)).entityBooks?.servicing).toEqual(s.entityBooks?.servicing);
});
it('honors old fees and escrow on suspension, requires explicit restart and keeps a refused exit', () => {
  const s = funded();
  play(s, 8);
  s.enforcement.action = ENFORCEMENT_ACTIONS.indexOf('formal');
  recheck(c, null, s);
  expect(engine.submitDecisions(s, { business: { id: 2, action: 'restart', month: 21 } }).ok).toBe(false);
  s.enforcement.action = 0;
  play(s);
  expect(last(s).added).toBe(0);
  expect(last(s).fees).toBeGreaterThan(0);
  sign(s, { business: { id: 1, action: 'restart', month: 22 } });
  play(s);
  sign(s, { business: { id: 2, action: 'restart', month: 23 } });
  play(s);
  sign(s, { business: { id: 2, action: 'offer', askingCents: 10000000, share: 0.5, month: 24 } });
  play(s);
  expect(engine.businesses(s).cases[1]?.servicingQuote?.proceeds).toBe(0);
  expect(last(s).added).toBeGreaterThan(0);
  sign(s, {
    business: {
      action: 'convert',
      id: 2,
      month: 25,
      counterparty: 'operator',
      bankShare: 0.55,
      setupCents: 5000,
    },
  });
  play(s);
  expect(last(s).stock).toBeGreaterThan(0);
  expect(last(s).added).toBe(0);
  expect(engine.load(engine.save(s)).businesses.cases).toEqual(s.businesses.cases);
});
it('locks policy and delegated intake within the last signed ceiling and refuses automatic contracts', () => {
  const s = funded();
  play(s, 6);
  for (const mode of ['policy', 'delegated', 'manual'] as const) {
    sign(s, {
      modes: { mortgageSales: mode },
      servicing: { id: 2, month: s.meta.monthIndex, policy: { limit: 1, retain: true, utilization: 0.5 } },
    });
    play(s);
    expect(last(s)).toMatchObject({ added: 0, external: 0 });
    expect(
      engine.businesses(s).digest.some((x) => x.mode === mode && x.control === 'business.servicing.2'),
    ).toBe(true);
  }
});
it('reclassifies the right once and reverses impairment tax timing on surrender', () => {
  const s = funded();
  play(s, 7);
  const report = engine.statements(s);
  expect(report.schedules?.lines.find((x) => x.line === 'RC 10.b')?.amount).toBe(last(s).right);
  expect(report.schedules?.servicing.weighted).toBe(last(s).right * 2.5);
  s.rates = { ...s.rates, mortgage30y: 0.025 };
  play(s);
  expect(last(s).impairment).toBeGreaterThan(0);
  expect(s.bank.msrReserve).toBe(last(s).reserve);
  expect(s.bank.tax.allowanceForLoansAtLastStep).toBeGreaterThanOrEqual(last(s).reserve);
  exit(s);
  expect(s.bank.msrReserve).toBe(0);
});
it('keeps credit work on overload, reserves liquidity and stops new intake at binding capital', () => {
  const s = funded();
  play(s, 8);
  const d = book(s);
  const cash = need(c.chart.leafByCode.get(c.roles.cash));
  const balances = s.bank.ledger.balances;
  const low = engine.load(engine.save(s));
  low.bank.ledger.balances[cash] = 0;
  lockServicing(c, low);
  expect(last(low)).toMatchObject({ room: 0, reason: 'Advance liquidity' });
  expect(balances[cash]).toBeGreaterThan(0);
  const cap = engine.load(engine.save(s));
  cap.bank.capital = { ...need(cap.bank.capital ?? undefined), wellCapitalized: false };
  lockServicing(c, cap);
  expect(last(cap)).toMatchObject({ room: 0, reason: 'Capital or run' });
  const a = need(d.history.at(-1));
  a.files = 4000;
  lockServicing(c, s);
  expect(last(s).queue).toBeGreaterThan(0);
  expect(last(s).room).toBe(0);
});
it('pays the contracted operator while the owner retains the strip and advance tail', () => {
  const s = funded(false, true);
  play(s, 8);
  const h = last(s);
  expect(h.right).toBeGreaterThan(0);
  expect(h.advanced).toBeGreaterThan(0);
  expect(h.partner).toBe(Math.round((h.fees + h.ancillary + h.float) * 0.4));
  expect(h.cost).toBe(h.partner + h.variable);
  expect(h.contractFees).toBe(0);
  exit(s);
  expect(last(s)).toMatchObject({ stock: 0, advances: 0, right: 0 });
});
