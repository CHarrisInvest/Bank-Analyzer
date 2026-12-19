import { beforeAll, expect, it } from 'vitest';
import { serviceConfig, type BrokerageContract } from '@denovo/config';
import { engine, play, sign } from '../bin/treasury';
import { example, openBroker, shockBroker } from '../bin/brokerage';
import { network } from '../bin/wealth';
import { brokerMonth } from '../src/businesses/brokerage';
import { brokerAvailable, requestLine, closeLine, realize } from '../src/businesses/brokerage-books';
import { brokerageStudy } from '../src/businesses/brokerage-economics';
import { wealthCurves, incrementalBroker } from '../src/businesses/wealth-economics';
import { createLedger, openPeriod } from '../src/accounting/ledger';
import {
  createClosings,
  createLoanBook,
  loanParams,
  originateLoans,
  beginLoanMonth,
  runOffLoans,
  chargeOffLoans,
  provideForLoans,
} from '../src/bank/loan-book';
import { cashBalance } from '../src/bank/bank';
import { LATE, LATE_SLOTS } from '../src/kernels/loan-grid';
import type { GameState } from '../src/game/state';

function need<T>(value: T | null | undefined) {
  if (value === undefined || value === null) throw Error('Missing observation');
  return value;
}
const c = engine.catalog;
const i = c.loans.findIndex((x) => x.id === 'securities_based');
const desk = (s: GameState) => need(s.entityBooks?.services?.desks[0]);
const last = (s: GameState) => need(desk(s).history.at(-1));
let saved: ReturnType<typeof engine.save>;
beforeAll(() => {
  const s = openBroker();
  play(s, 14);
  saved = engine.save(s);
});
const start = () => engine.load(saved);
const terms = (b: BrokerageContract) => ({
  ...network,
  large: 0,
  network: { ...need(network.network), brokerage: b },
});
const prior = {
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
};
const ordinary = {
  opening: 25000000,
  invested: 25000000,
  additions: 0,
  accounts: 1,
  billable: 1,
  price: 1,
  loss: 0,
};
const small = {
  supervised: true,
  policy: example.policy,
  robo: need(example.robo),
  research: need(example.research),
} as const;
function program(s: GameState, b = example) {
  const h = last(s);
  const x = { ...need(h.wealth?.inputs.broker), policy: example.policy, debt: 0, paying: 0 };
  return {
    x,
    h: { ...h, prices: 1 },
    mark: brokerMonth(c.config, terms(b), { ...h, prices: 1 }, 11, x, 0, 0, 1, 0, 0, 1).mark,
  };
}

it('carries the unsatisfied $5,000 from the $25,000 call through principal, cash and allowance', () => {
  const s = start(),
    { x, h } = program(s);
  const call = brokerMonth(
    c.config,
    terms(example),
    h,
    11,
    { ...x, debt: 2500000, paying: 2500000 },
    -0.8,
    0,
    1,
    10000000,
    0,
    1,
  );
  const lot = call.mark({ ...ordinary, before: prior });
  expect(lot).toMatchObject({
    dealerSale: 2000000,
    dealerLoss: 2000000,
    bankSale: 2000000,
    shortfall: 500000,
    ending: 1000000,
  });
  need(last(s).wealth).broker = call.finish();
  const ledger = createLedger(c.chart),
    loans = createLoanBook(c);
  const bank = { ...s.bank, ledger, loans };
  const game = { ...s, bank };
  const params = loanParams(c, s.rates);
  const x0 = createClosings(c),
    row = i * loans.grid.tiers;
  x0.volume[row] = 2500000;
  x0.coupon[row] = 0.06;
  const m = openPeriod(ledger);
  originateLoans(c, loans, ledger, m, x0.volume, x0.coupon, x0.spread);
  beginLoanMonth(c, loans, ledger, m, false, params);
  const cash = cashBalance(c, bank);
  requestLine(c, game, createClosings(c), 0);
  runOffLoans(c, loans, ledger, m, params);
  chargeOffLoans(c, loans, ledger, m);
  closeLine(c, game);
  provideForLoans(c, loans, ledger, m);
  expect(cashBalance(c, bank) - cash).toBe(2000000);
  expect(loans.flows.scheduled[i]).toBe(2000000);
  expect(loans.grid.balance[row * loans.grid.buckets]).toBe(500000);
  expect(loans.allowance[i]).toBe(500000);
  expect(loans.provision[i]).toBe(500000);
  expect(loans.grid.securedLine).toMatchObject({
    qualified: false,
    unused: 0,
    deficiencies: [{ cell: 0, stage: LATE.troubled, amount: 500000 }],
  });
});
it('follows exhausted collateral through a quarter, 90-day risk, full charge-off and replay', () => {
  const s = start();
  const a = shockBroker(s, -0.8);
  expect(a.shortfall).toBeGreaterThan(0);
  expect(a.paid).toBe(a.sale);
  expect(a.allowance).toBeGreaterThanOrEqual(a.shortfall);
  expect(a.risk.find((v) => v.id === 'loan:securities_based')?.weight).toBe(1);
  expect(a.qualified).toBe(false);
  expect(brokerAvailable(s, 'credit')).toBe(false);
  const copy = engine.load(engine.save(s));
  const packet = engine.loadForecast(engine.forecastPacket(s));
  expect(engine.forecast(s, { months: 4, scenario: 'model' })).toEqual(
    engine.forecast(packet, { months: 4, scenario: 'model' }),
  );
  const b = shockBroker(s, 0),
    d = shockBroker(s, 0),
    e = shockBroker(s, 0);
  expect(b.call60).toBe(a.shortfall);
  expect(d.call90).toBe(a.shortfall);
  expect(
    d.risk.find((v) => v.id === 'pastDue:securities_based' && v.weight === 1.5)?.exposure,
  ).toBeGreaterThanOrEqual(a.shortfall);
  expect(e.deficiency).toBe(0);
  expect(e.charged).toBeGreaterThanOrEqual(a.shortfall);
  for (const row of [a, b, d, e]) {
    expect(row).toMatchObject({
      originated: 0,
      unused: 0,
      liquidated: 0,
      pending: 0,
      recovered: 0,
      pledge: 0,
    });
    expect(row.opening).toBe(row.paid + row.debt + row.charged);
  }
  for (const row of [b, d, e]) expect(shockBroker(copy, 0)).toEqual(row);
  expect(engine.hash(s)).toBe(engine.hash(copy));
  play(s);
  expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
});
it('rejects altered call balances and illegal stage changes on recovery', () => {
  for (const key of ['stage', 'amount'] as const) {
    const s = start();
    shockBroker(s, -0.8);
    need(s.bank.loans.grid.securedLine?.deficiencies[0])[key]++;
    expect(() => engine.load(engine.save(s))).toThrow();
  }
});
it('limits a default sale to retained collateral before booking cash, even with new awards', () => {
  const s = start(),
    { x, h } = program(s);
  const p = brokerMonth(c.config, terms(example), h, 11, x, 0, 0, 1, 10000000, 0, 1);
  const lot = p.mark({ ...ordinary, before: prior, loss: 0.99, invested: 250000, additions: 25000000 });
  expect(lot.availableSale).toBe(100000);
  expect(lot.bankPledge).toBeGreaterThan(lot.availableSale);
  const w = need(last(s).wealth);
  w.broker = p.finish();
  need(w.rows[0]).lot = lot;
  w.rows.splice(1);
  const before = w.total;
  expect(() => realize(w, 100001)).toThrow();
  expect(w.total).toBe(before);
  realize(w, 100000);
  expect(w.total).toBe(before - 100000);
  expect(() => realize(w, 1)).toThrow();
  const loans = createLoanBook(c),
    g = loans.grid,
    ledger = createLedger(c.chart);
  const cell = i * g.buckets * g.tiers;
  g.balance[cell] = 1000000;
  need(g.late)[cell * LATE_SLOTS + LATE.days90] = 1000000;
  g.securedLine = {
    product: i,
    limit: 0,
    unused: 0,
    repayment: 0,
    qualified: false,
    availableSale: 100000,
    called: 0,
    holdMaturity: false,
    deficiencies: [],
  };
  const cash = cashBalance(c, { ...s.bank, ledger, loans });
  chargeOffLoans(c, loans, ledger, openPeriod(ledger));
  expect(loans.liquidated[i]).toBe(100000);
  expect(cashBalance(c, { ...s.bank, ledger, loans }) - cash).toBe(100000);
  expect(loans.chargedOff[i]).toBe(1000000 - Number(g.balance[cell]) - 100000);
  expect(loans.recoveries.every((v) => !v)).toBe(true);
});
it('bills only half of new managed principal and counts each signed ticket in its own tiers', () => {
  const s = start();
  const { mark } = program(s, small);
  const first = mark({
    ...ordinary,
    opening: 0,
    invested: 0,
    additions: 25000000,
    billable: 0.5,
    admitted: 1,
  });
  expect(first).toMatchObject({
    robo: 5625000,
    adviceBase: 2812500,
    advice: 1875,
    research: 250,
    data: 75,
    commissions: 500,
  });
  const next = mark({ ...ordinary, before: first });
  expect(next).toMatchObject({ robo: 5625000, adviceBase: 5625000, advice: 3750 });
  const both = mark({
    ...ordinary,
    before: first,
    additions: 25000000,
    admitted: 1,
    accounts: 2,
    billable: 1.5,
  });
  expect(both).toMatchObject({ adviceBase: 8437500, advice: 5625 });
  const { h, x } = program(s);
  const full = terms({ ...small, robo: { ...small.robo, adoption: 1 } });
  const tiered = brokerMonth(c.config, { ...full, schedule: 'tiered' }, h, 11, x, 0, 0, 1, 0, 0, 1);
  const six = tiered.mark({
    ...ordinary,
    opening: 0,
    invested: 0,
    additions: 600000000,
    admitted: 1,
    billable: 0.5,
  });
  // ($500k x 1% + $2M x .75% + $200k x .5%) / 12
  expect(six).toMatchObject({ adviceBase: 270000000, advice: 175000, commissions: 0, trades: 0 });
});
it('uses the same self-directed inventory in the independent study after commissioning', () => {
  const study = brokerageStudy(c.config);
  expect(study).toMatchObject({ crossings: 778, unattainable: 1010, recovered: 622 });
  const paths = study.paths.filter(
    (p) =>
      p.ticket === 1 &&
      !p.cash &&
      !p.use &&
      p.adoption === 1 &&
      p.share === 0.35 &&
      p.rate === 0.02 &&
      !p.seats &&
      p.stress === 1,
  );
  expect(paths).toHaveLength(3);
  for (const p of paths) {
    expect(p.atTarget).toBe(334000);
    expect(p.crossings).toEqual([{ units: 54, before: -3233, after: 1800 }]);
  }
  expect(paths[1]?.recovery).toBe(8);
});
it('prices only incremental tickets and scales data cost for paid and free research', () => {
  const s = start(),
    { h, x } = program(s, small);
  const w = need(h.wealth),
    broker = need(w.broker);
  const t = terms(small);
  const close = {
    ...h,
    opening: 2,
    stock: 2,
    lost: 0,
    backlog: 0,
    unitCost: 1600,
    step: 0,
    policy: { ...serviceConfig.defaults, utilization: 1 },
    wealth: {
      ...w,
      inputs: { ...w.inputs, equityReturn: 0, broker: x },
      broker: { ...broker, gross: 10500, data: 300, insurance: 0 },
      gross: 10500,
      income: 3675,
      billed: 3675,
      reversal: 0,
      referrals: 0,
    },
  };
  // Two signed tickets at discount and premium earn $47.75 + $57.25.
  // At $8 handling + $1.50 data per ticket the bank keeps $17.75.
  const curves = wealthCurves(
    c.config,
    { capacity: 4, current: 2, fixed: 0, share: 0.35, prices: 1, upfront: 0, ramp: 1 },
    {
      close,
      h: close,
      w: close.wealth,
      paid: 11,
      terms: t,
      bank: { ...need(h.custody), net: 0 },
      ftp: 0,
      expense: 1900,
      active: true,
    },
  );
  const normal = curves.filter((v) => v.cost === 1);
  expect(normal.map((v) => v.contribution)).toEqual([1775, 1775, 1775]);
  expect(normal.map((v) => v.cases[0]?.pretax)).toEqual([1775, 1775, 1775]);
  expect(normal.map((v) => v.capacityGap)).toEqual([3218, 3550, 3883]);
  expect(incrementalBroker(c.config, close, t, 11, 1)).toEqual({
    admitted: 2625,
    recurring: 5250,
    firstData: 75,
    recurringData: 150,
  });
  x.policy = { ...x.policy, free: true };
  expect(incrementalBroker(c.config, close, t, 11, 1)).toEqual({
    admitted: 2375,
    recurring: 4750,
    firstData: 75,
    recurringData: 150,
  });
  x.operating = 1;
  expect(incrementalBroker(c.config, close, t, 11, 1)).toEqual({
    admitted: 500,
    recurring: 1000,
    firstData: 0,
    recurringData: 0,
  });
});
it('rechecks linked ownership room on changes, stale files, simultaneous flight and replay', () => {
  const s = start();
  const change = (state: GameState, amount: number | null) => ({
    service: {
      month: state.meta.monthIndex,
      lines: [{ id: 1, policy: desk(state).policy, linkedDeposits: amount }],
    },
  });
  expect(engine.submitDecisions(s, change(s, -1)).ok).toBe(false);
  const compare = (amount: number | null) => {
    const copy = start();
    sign(copy, change(copy, amount));
    const resumed = engine.load(engine.save(copy));
    play(copy);
    play(resumed);
    expect(engine.hash(copy)).toBe(engine.hash(resumed));
    const w = need(last(copy).wealth);
    expect(w.inputs.broker?.existing).toBe(amount);
    expect(desk(copy).ownership).toBeUndefined();
    return need(w.broker);
  };
  const covered = compare(0),
    partial = compare(24000000),
    full = compare(25000000),
    none = compare(null);
  expect(covered.insured).toBeGreaterThan(partial.insured);
  expect(partial.insured).toBeGreaterThan(full.insured);
  expect(none.insured).toBe(full.insured);
  expect(covered.sweep).toBe(full.sweep);
  sign(s, change(s, 0));
  play(s);
  play(s);
  expect(last(s).wealth?.inputs.broker?.existing).toBeNull();
  expect(s.businesses.events.some((x) => x.message.includes('Unverified balances'))).toBe(true);
  const { x, h } = program(s);
  const flight = (existing: number) =>
    brokerMonth(
      c.config,
      terms(example),
      h,
      11,
      { ...x, run: 0.5, existing, eligible: true, sofr: 0.04 },
      0,
      0,
      1,
      0,
      1,
      1,
    ).mark({
      ...ordinary,
      before: { ...prior, sweep: 2500000, insured: 2500000, bankPledge: 0, dealerPledge: 0, margin: 0 },
    });
  expect(flight(25000000).flight).toBe(1250000);
  expect(flight(0).flight).toBe(125000);
});
it('keeps a signed discount and premium side by side and ties both allocation views', () => {
  const s = start();
  for (const pricing of ['discount', 'premium'] as const) {
    sign(s, {
      service: {
        month: s.meta.monthIndex,
        lines: [
          {
            id: 1,
            policy: { ...serviceConfig.defaults, pricing },
            brokerage: example.policy,
            linkedDeposits: 24000000,
          },
        ],
      },
    });
    play(s);
  }
  const h = last(s),
    w = need(h.wealth);
  expect(new Set(w.rows.map((row) => row.price))).toEqual(new Set(['discount', 'standard', 'premium']));
  for (const row of w.rows) {
    const lot = need(row.lot);
    const rate = serviceConfig.pricing[row.price];
    expect(lot.commissions).toBe(Math.round((500 * lot.trades + 100 * lot.options) * rate));
    expect(lot.advice).toBe(Math.round(Math.round(lot.adviceBase * 0.008 * rate) / 12));
    expect(lot.adviceBase).toBeLessThanOrEqual(lot.robo);
  }
  expect(w.billed + w.provider).toBe(w.gross);
  expect(w.cash + w.claim - w.due).toBe(w.income);
  const curves = need(engine.businesses(s).cases[0]?.economics?.curves);
  for (const method of ['revenue', 'rwa'] as const) {
    const l = need(
      engine.profitability(s, { method, span: 'month' }).health.find((v) => v.name === 'networking'),
    );
    expect(l.pretax).toBe(
      w.income +
        l.interestIncome -
        l.interestExpense +
        l.ftp -
        l.provision -
        l.direct -
        l.allocated -
        l.overhead,
    );
    if (method === 'revenue')
      for (const v of curves.filter((r) => r.cost === 1)) expect(v.contribution).toBe(l.pretax);
  }
});
it('keeps an exhausted call separate during runoff and releases the desk once', () => {
  const s = start();
  const shock = shockBroker(s, -1);
  expect(shock.shortfall).toBeGreaterThan(0);
  expect(shock.sale).toBe(0);
  expect(shock.paid).toBe(0);
  sign(s, { business: { month: s.meta.monthIndex, action: 'runoff', id: 1 } });
  play(s, 3);
  expect(last(s).custody?.charged).toBeGreaterThanOrEqual(shock.shortfall);
  expect(last(s).custody?.deficiency).toBe(0);
  play(s, 85);
  expect(desk(s).completed).toBeDefined();
  expect(last(s).custody).toMatchObject({ outstanding: false, debt: 0, pending: 0, unused: 0 });
  expect(desk(s).history.filter((h) => h.termination)).toHaveLength(1);
}, 30000);
