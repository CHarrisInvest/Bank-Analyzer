import { bankConfig, mortgageSchema, mortgageConfig as q, type DeskPolicy } from '@denovo/config';
import { expect, it } from 'vitest';
import fc from 'fast-check';
import { createEngine, marketRatesFromMacro, money, type GameState, type NewGameSetup } from '../src/index';
import { buyout, executionPrice, response, tba } from '../src/businesses/mortgage';
import { mortgageExample } from '../bin/mortgage';
import { profile, schedule } from '../src/businesses/powers';
import { issuerBars } from '../src/businesses/mortgage';
import { ENFORCEMENT_ACTIONS } from '@denovo/config';
import { recheck } from '../src/businesses/lifecycle';
function need<T>(x: T | undefined): T {
  if (x === undefined) throw Error('Missing mortgage fixture');
  return x;
}
const desk = (s: GameState) => need(s.mortgages?.[0]);
const $ = money.fromDollars;
const rates = marketRatesFromMacro({
  fedFundsEffective: 0.0363,
  interestOnReserves: 0.0365,
  sofr: 0.0363,
  primeRate: 0.0675,
  mortgage30y: 0.0649,
  treasury3m: 0.0381,
  treasury6m: 0.0387,
  treasury1y: 0.0391,
  treasury2y: 0.0411,
  treasury5y: 0.0421,
  treasury10y: 0.0447,
  treasury30y: 0.0495,
});
const setup: NewGameSetup = {
  seed: 'APPLICATIONS-1',
  bankName: 'Test Bank',
  homeState: 'CA',
  countyDeposits: 2_000_000_000,
  commonStock: $(3_000_000),
  surplus: $(27_000_000),
  preOpeningCosts: $(1_500_000),
  rates,
};
const engine = createEngine(bankConfig, { checkInvariants: true });
const { catalog } = engine;
const play = (s: GameState, months = 1) => engine.advance(s, { target: { months }, stopOn: [] });
const product = 'res_1st_fixed30';
const policy: DeskPolicy = {
  channel: 'retail',
  execution: 'aggregator',
  hedge: 1,
  processors: 2,
  limit: 640000000,
};
function open(agency: 'gse' | 'aggregator' = 'aggregator') {
  const s = engine.newGame(setup);
  play(s);
  const terms = {
    line: 'mortgage',
    mortgage: { product, agency, rural: false },
    route: { mode: 'build', producers: 2, rampMonths: 2, platformCents: 10000 },
  } as const;
  expect(
    engine.submitDecisions(s, {
      business: { action: 'launch', month: 1, id: 1, terms },
      modes: { mortgageSales: 'manual' },
      loanSales: { mortgageShare: { [product]: 1 } },
    }).ok,
  ).toBe(true);
  const due = agency === 'gse' ? 11 : 10;
  play(s, due - 1);
  expect(engine.submitDecisions(s, { business: { action: 'renew', month: due, id: 1 } }).ok).toBe(true);
  play(s);
  expect(
    engine.submitDecisions(s, { entityOrders: [{ id: 1, action: 'commit', amount: 10000, month: due + 1 }] })
      .ok,
  ).toBe(true);
  play(s);
  expect(s.mortgages, JSON.stringify(s.businesses.events.at(-1))).toHaveLength(1);
  return s;
}
it('follows inception, closing, delivery, reload and a winding down book', () => {
  const s = open();
  play(s, 6);
  const h = s.mortgages?.[0]?.history.at(-1);
  expect(h?.delivered, JSON.stringify(s.mortgages)).toBeGreaterThan(0);
  expect(h?.forward).toBe(h?.hfs);
  expect(h?.commission).toBe(Math.round(Number(h?.closed) / 100));
  const copy = engine.load(engine.save(s));
  expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)), { months: 3 })).toEqual(
    engine.forecast(copy, { months: 3 }),
  );
  play(s);
  play(copy);
  expect(engine.hash(s)).toBe(engine.hash(copy));
  expect(
    engine.submitDecisions(s, { business: { action: 'runoff', id: 1, month: s.meta.monthIndex } }).ok,
  ).toBe(true);
  play(s, 4);
  expect(s.mortgages?.[0]?.history.at(-1)).toMatchObject({ locked: 0, stock: 0, processors: 0, expense: 0 });
  // Two seats at $10,000 for two notice months, then three months' severance.
  const exit = desk(s).history.slice(-4);
  expect(exit.map((x) => x.processors)).toEqual([2, 2, 0, 0]);
  expect(exit.map((x) => x.severance)).toEqual([0, 0, 6000000, 0]);
});
it('retains authority without production during a freeze and waits for both paid seats', () => {
  const s = open();
  expect(engine.submitDecisions(s, { modes: { staffing: 'manual' }, staffing: { hiringFreeze: true } }).ok).toBe(true);
  play(s, 4);
  expect(s.businesses.cases[0]?.status).toBe('effective');
  expect(desk(s).history.every((h) => !h.processors && !h.locked && !h.hedged)).toBe(true);
  expect(engine.submitDecisions(s, { staffing: { hiringFreeze: false } }).ok).toBe(true);
  play(s, 4);
  const ramp = desk(s).history.slice(-4);
  expect(ramp.map((h) => h.capacity)).toEqual([0, 0, 0, 640000000]);
  expect(ramp.at(-1)?.locked).toBeGreaterThan(0);
});
it('ties production to the ledger and both overhead bases through every reporting span', () => {
  const s = open();
  play(s, 12);
  const h = need(desk(s).history.at(-1));
  const retail = need(engine.profitability(s, { dimension: 'channel', span: 'month' }).health.find((r) => r.name === 'retail'));
  expect(retail).toMatchObject({
    fees: h.gain - h.marked + h.tba,
    interestIncome: h.accrued,
    direct: h.expense + h.commission,
    payout: h.commission,
    averageBalance: h.basis - h.marked,
    originations: h.hfs,
  });
  expect(retail.ftp).toBeLessThan(0);
  expect(retail.pretax).toBe(retail.fees + h.accrued + retail.ftp - retail.direct - retail.allocated - retail.overhead);
  expect(retail.raroc).toBeCloseTo(12 * retail.net / retail.capital, 10);
  for (const span of ['month', 'quarter', 'ytd', 'trailing'] as const) {
    for (const method of ['revenue', 'rwa'] as const) {
      const report = engine.profitability(s, { dimension: 'channel', method, span });
      expect(report.totals).toMatchObject({ ftp: 0, allocated: 0, overhead: 0 });
      expect(report.health.reduce((n, row) => n + row.net, 0)).toBe(report.statement.income.totals.netIncome);
    }
  }
});
it('strict validation and independent 5-year short at ±100 bp, 2.5 bp cost', () => {
  expect(mortgageSchema.safeParse({ ...q, review: { ...q.review, gse: 2 } }).success).toBe(false);
  expect(tba(10000000, 5, 0.01, 0.00025)).toEqual({ fee: 2500, net: 497500 });
  expect(tba(10000000, 5, -0.01, 0.00025)).toEqual({ fee: 2500, net: -502500 });
  expect(buyout(q, 10000000, 1, 0.75)).toEqual({ paid: 200000, claim: 190000, loss: 10000 });
  expect(executionPrice(q, 'cash').adjustment).toBeCloseTo(0.001);
  expect(executionPrice(q, 'swap').adjustment).toBeCloseTo(0.002);
});
it('bounds winning shares under both shocks and accelerates refinancing as rates fall', () => {
  fc.assert(
    fc.property(fc.integer({ min: -500, max: 500 }), (bp) => {
      const a = response(q, bp / 10000, 'direct'),
        b = response(q, (bp + 1) / 10000, 'direct');
      expect(a.share).toBeLessThanOrEqual(1);
      expect(b.refi).toBeGreaterThanOrEqual(a.refi);
    }),
  );
});

it('checks a $43k platform, $9k variable, $600 hedging and 4 month ramp against $100k setup', () => {
  const x = mortgageExample();
  expect(x.perFile).toBe(1168750);
  expect(x.curves[2]?.cases[2]).toEqual({
    files: 16,
    allIn: 18700000,
    contribution: -8460000,
    payback: null,
  });
  expect(x.curves[4]?.crossings).toEqual([{ n: 13, before: -220000, after: 120000 }]);
  expect(x.curves[4]?.cases[2]?.payback).toBe(16);
  expect(x.curves[5]?.crossings).toEqual([]);
});
it('requires the lender program, issuer equity, license and separate USDA review', () => {
  const s = engine.newGame(setup);
  play(s);
  const terms = {
    line: 'mortgageOffice',
    route: { mode: 'build', producers: 2, rampMonths: 3, platformCents: 0 },
    mortgage: { product: 'res_fha_va', agency: 'ginnie', rural: true },
  } as const;
  expect(engine.submitDecisions(s, { business: { id: 1, month: 1, action: 'launch', terms } }).ok).toBe(
    false,
  );
  const plan = schedule(catalog, profile(catalog, terms.line), terms, 1, false);
  expect(plan.filings.map((x) => [x.kind, x.due])).toEqual([
    ['plan', 3],
    ['notice', 3],
    ['license', 4],
    ['ginnie', 5],
    ['usda', 4],
  ]);
  const b = { ...need(open().businesses.cases[0]), terms };
  expect(issuerBars(catalog, s, b)).toContain('Product approval required');
  const thin = { ...catalog, config: { ...bankConfig, mortgage: { ...q, issuerBase: 10000000000 } } };
  expect(issuerBars(thin, s, b)).toContain('Issuer net worth');
});
it('locks the channel, buys only on fresh player authority and never treats purchases as borrower locks', () => {
  const s = open();
  const order = { id: 1, month: s.meta.monthIndex, policy: { ...policy, channel: 'correspondent' as const } };
  expect(engine.submitDecisions(s, { mortgage: order }).ok).toBe(true);
  expect(engine.submitDecisions(s, { mortgage: order }).ok).toBe(false);
  play(s, 5);
  const d = desk(s);
  expect(d.history.at(-1)?.bought).toBe(0);
  expect(
    engine.submitDecisions(s, { mortgage: { id: 1, month: s.meta.monthIndex, purchase: 10000000 } }).ok,
  ).toBe(true);
  play(s);
  const h = need(d.history.at(-1));
  expect(h.bought).toBeGreaterThan(0);
  expect(h.bought).toBeLessThanOrEqual(10000000);
  expect(h).toMatchObject({
    locked: 0,
    hedged: 0,
    commission: 0,
    hfi: 0,
    closed: 0,
    hfs: h.bought,
    basis: h.bought + Math.round(h.bought * 0.004),
  });
  play(s);
  expect(d.history.at(-1)).toMatchObject({ bought: 0, delivered: h.bought });
  expect(
    engine.profitability(s, { dimension: 'channel' }).health.some((x) => x.name === 'correspondent'),
  ).toBe(true);
});
it('keeps agency access separate, supports cash and exchanges uncovered par into real AFS pools', () => {
  const s = open('gse');
  expect(s.businesses.cases[0]?.reviews.find((x) => x.kind === 'gse')?.due).toBe(4);
  const p = { ...policy, execution: 'swap' as const, channel: 'direct' as const };
  expect(
    engine.submitDecisions(s, {
      mortgage: { month: s.meta.monthIndex, id: 1, policy: p },
      mortgageForwardShare: 0.5,
    }).ok,
  ).toBe(true);
  play(s, 6);
  const d = desk(s),
    last = need(d.history.at(-2));
  expect(last.forward).toBe(Math.floor(last.hfs * 0.5));
  const h = need(d.history.at(-1));
  expect(h.security).toBeGreaterThan(0);
  expect(h.security + last.forward).toBe(h.delivered);
  expect(h.cash + h.security).toBe(h.carrying + h.gain + h.interest);
  expect(h.srp).toBe(Math.round(h.delivered * 0.005));
  expect(
    engine.submitDecisions(s, {
      mortgage: { month: s.meta.monthIndex, id: 1, policy: { ...p, execution: 'cash' } },
    }).ok,
  ).toBe(true);
  play(s, 3);
  expect(d.history.at(-1)).toMatchObject({ delivery: 'cash', security: 0 });
  expect(engine.load(engine.save(s)).mortgages).toEqual(s.mortgages);
});
it('previews without mutation, refuses stale terms and binds policy hedge and delegated closing coverage', () => {
  const s = open();
  play(s, 5);
  const before = engine.hash(s);
  const mortgage = {
    month: s.meta.monthIndex,
    id: 1,
    policy: { ...policy, hedge: 0.45, channel: 'broker' as const, limit: 10000 },
  };
  expect(engine.submitDecisions(s, { mortgage: { ...mortgage, month: 0 } }).ok).toBe(false);
  expect(
    engine.submitDecisions(s, { mortgage: { ...mortgage, policy: { ...policy, execution: 'swap' } } }).ok,
  ).toBe(false);
  const preview = engine.previewMortgage(s, mortgage, { months: 3 });
  expect(preview.forecast).not.toEqual(preview.baseline);
  expect(engine.hash(s)).toBe(before);
  expect(
    engine.submitDecisions(s, { mortgage, modes: { mortgageSales: 'policy' }, mortgageForwardShare: 0.23 })
      .ok,
  ).toBe(true);
  const saved = engine.load(engine.save(s));
  play(saved);
  const row = need(desk(saved).history.at(-1));
  expect(row).toMatchObject({ forwardShare: 0.23, hedge: 0.45, channel: 'broker' });
  expect(row.locked).toBeLessThanOrEqual(10000);
  expect(engine.submitDecisions(saved, { modes: { mortgageSales: 'delegated' } }).ok).toBe(true);
  play(saved);
  expect(desk(saved).history.at(-1)).toMatchObject({ forwardShare: 1, hedge: 1 });
  row.hedged++;
  expect(() => engine.load(engine.save(saved))).toThrow();
});
it('runs off government production through delivery, mandatory buyout and collection', () => {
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
  advance(11);
  expect(s.businesses.cases[0]?.status).toBe('expired');
  expect(e.submitDecisions(s, { business: { id: 1, month: 16, action: 'renew' } }).ok).toBe(true);
  advance();
  expect(
    e.submitDecisions(s, {
      entityOrders: [{ month: 17, id: 1, action: 'commit', amount: 0 }],
      loanSales: { mortgageShare: { res_fha_va: 1 } },
    }).ok,
  ).toBe(true);
  advance();
  expect(
    e.submitDecisions(s, { mortgage: { id: 1, month: 18, policy: { ...policy, execution: 'ginnie' } } }).ok,
  ).toBe(true);
  advance(6);
  expect(desk(s).history.at(-1)?.exposure).toBeGreaterThan(0);
  expect(e.submitDecisions(s, { business: { id: 1, action: 'runoff', month: 24 } }).ok).toBe(true);
  advance(8);
  const records = desk(s).history;
  const claims = records.reduce((n, h) => n + h.claim, 0);
  expect(claims).toBeGreaterThan(0);
  expect(records.reduce((n, h) => n + h.recovered, 0)).toBe(claims);
  expect(records.at(-1)).toMatchObject({ stock: 0, claim: 0, exposure: 0 });
  expect(e.load(e.save(s)).mortgages).toEqual(s.mortgages);
});
it('counts a failed sale as no proceeds and keeps the original book on conversion', () => {
  const s = open();
  play(s, 6);
  expect(
    engine.submitDecisions(s, {
      business: { action: 'offer', month: 18, id: 1, askingCents: 50000000, share: 0.5 },
    }).ok,
  ).toBe(true);
  play(s);
  expect(engine.businesses(s).cases[0]?.mortgageQuote?.proceeds).toBe(0);
  expect(
    engine.submitDecisions(s, {
      business: {
        action: 'convert',
        month: 19,
        id: 1,
        counterparty: 'provider',
        bankShare: 0.5,
        setupCents: 100,
      },
    }).ok,
  ).toBe(true);
  play(s, 3);
  expect(s.businesses.cases[0]?.status).toBe('runoff');
  expect(desk(s).history.at(-1)?.stock).toBe(0);
  expect(engine.load(engine.save(s)).businesses.cases).toEqual(s.businesses.cases);
});
it('suspension honors locks, settlement and delivery and demands a separate restart', () => {
  const s = open();
  play(s, 6);
  const d = desk(s),
    last = need(d.history.at(-1));
  s.enforcement.action = ENFORCEMENT_ACTIONS.indexOf('formal');
  recheck(catalog, null, s);
  expect(engine.submitDecisions(s, { business: { action: 'restart', id: 1, month: 18 } }).ok).toBe(false);
  s.enforcement.action = 0;
  play(s);
  expect(d.history.at(-1)).toMatchObject({
    locked: 0,
    settled: last.hedged,
    due: last.locked,
    delivered: last.hfs,
  });
  expect(engine.submitDecisions(s, { business: { action: 'restart', id: 1, month: 19 } }).ok).toBe(true);
  play(s);
  expect(d.history.at(-1)?.locked).toBeGreaterThan(0);
});
it('locks $100,000, pulls $85,000 and bridges basis, spot and forward without double booking', () => {
  const s = open();
  play(s, 5);
  const d = desk(s),
    p = catalog.loans.findIndex((x) => x.id === product);
  const row = p * catalog.tiers;
  const a = need(d.history.at(-1));
  // A single invented lock at par coupon, no other applicants or stale tier terms.
  const pipe = s.bank.loans.pipeline;
  for (let t = 0; t < catalog.tiers; t++) pipe.volume[(row + t) * catalog.pipelineSlots + 1] = 0;
  const at = row * catalog.pipelineSlots + 1;
  pipe.volume[at] = 10000000;
  pipe.coupon[at] = rates.mortgage30y + Number(bankConfig.tiers.consumer.rateAdd[0]);
  a.locked = 10000000;
  a.eligible = 10000000;
  a.hedged = 8500000;
  play(s);
  expect(d.history.at(-1)).toMatchObject({
    due: 10000000,
    closed: 8500000,
    fallout: 1500000,
    commission: 85000,
    basis: 8436250,
    hfs: 8500000,
    fee: 63750,
    settled: 8500000,
    tba: -2125,
    forward: 8500000,
  });
  play(s);
  expect(d.history.at(-1)).toMatchObject({
    delivered: 8500000,
    forwardCost: 10625,
    forwardGain: -10625,
    gain: 138125,
    srp: 42500,
    guarantee: 46750,
  });
});
it.each([0.01, -0.01])(
  'settles only the prior hedge, then marks and releases the basis once for a move of %s',
  (move) => {
    const s = open();
    play(s, 6);
    const d = desk(s),
      last = need(d.history.at(-1));
    expect(last.hedged).toBeGreaterThan(0);
    s.rates = { ...s.rates, mortgage30y: rates.mortgage30y + move };
    play(s);
    const h = need(d.history.at(-1));
    expect(h.tba).toBe(Math.sign(move) * Math.round(last.hedged * 0.05) - Math.round(last.hedged * 0.00025));
    expect(h.settled).toBe(last.hedged);
    if (move < 0) {
      expect(h.overhedged).toBeGreaterThan(0);
      expect(h.fallout).toBeGreaterThan(last.locked * 0.8);
    } else expect(h.marked).toBeGreaterThan(0);
    play(s);
    const next = need(d.history.at(-1));
    expect(next.carrying).toBe(h.basis - h.marked);
    expect(next.cash - next.interest - h.basis).toBe(next.gain - h.marked);
  },
);
it('holds excess intake outside the bank, carries broker credit risk and keeps HFI commission', () => {
  const s = open();
  play(s, 5);
  const request = {
    id: 1,
    month: s.meta.monthIndex,
    policy: { ...policy, channel: 'broker' as const, limit: 1000000 },
  };
  expect(
    engine.submitDecisions(s, { mortgage: request, loanSales: { mortgageShare: { [product]: 0 } } }).ok,
  ).toBe(true);
  play(s);
  const d = desk(s),
    a = need(d.history.at(-1));
  const p = catalog.loans.findIndex((l) => l.id === product);
  expect(a.capacityLost).toBeGreaterThan(0);
  expect(a.locked).toBeLessThan(1000000);
  expect(a.hedged).toBe(0);
  expect(s.bank.loans.pipeline.risk[p * catalog.tiers * catalog.pipelineSlots + 1]).toBeGreaterThan(0.25);
  play(s);
  const b = need(d.history.at(-1));
  expect(b.hfi).toBeGreaterThan(0);
  expect(b.hfs).toBe(0);
  expect(b.commission).toBe(Math.round(b.hfi * 0.01));
});
it('funds a licensed BHC office separately, preserving the bank as lender and risk owner', () => {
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
    line: 'mortgageOffice',
    mortgage: { product, agency: 'aggregator', rural: false },
    route: {
      mode: 'liftout',
      producers: 1,
      rampMonths: 1,
      signingCents: 10000,
      guaranteesCents: 10000,
      portableClients: 1,
      disputeRisk: 0.1,
      attrition: 0.2,
    },
  } as const;
  expect(
    engine.submitDecisions(s, {
      business: { month: 8, id: 1, action: 'launch', terms },
      modes: { mortgageSales: 'manual' },
      loanSales: { mortgageShare: { [product]: 1 } },
    }),
  ).toMatchObject({ ok: true });
  play(s, 10);
  const b = need(s.businesses.cases[0]);
  expect(b.reviews.map((x) => x.kind)).toEqual(['plan', 'notice', 'license']);
  expect(b.status).toBe('expired');
  expect(engine.submitDecisions(s, { business: { month: 18, id: 1, action: 'renew' } }).ok).toBe(true);
  play(s);
  for (const action of ['capitalize', 'commit'] as const) {
    const o = { month: s.meta.monthIndex, id: 1, action, amount: action === 'capitalize' ? 10000000 : 20000 };
    expect(engine.submitDecisions(s, { entityOrders: [o] }).ok).toBe(true);
    play(s);
  }
  play(s, 6);
  expect(desk(s).portableUsed).toBe(true);
  expect(need(desk(s).history.at(-1)).delivered).toBeGreaterThan(0);
  expect(engine.load(engine.save(s)).mortgages).toEqual(s.mortgages);
  expect(engine.profitability(s).totals.net).toEqual(
    engine.profitability(s, { dimension: 'channel' }).totals.net,
  );
});
it('pays the contracted partner on positive realized margin once, without a second officer fee', () => {
  const s = engine.newGame(setup);
  play(s);
  const terms = {
    line: 'mortgage',
    mortgage: { product, agency: 'aggregator', rural: false },
    route: { mode: 'partner', counterparty: 'seller', bankShare: 0.6, setupCents: 0 },
  } as const;
  expect(
    engine.submitDecisions(s, {
      business: { month: 1, id: 1, action: 'launch', terms },
      modes: { mortgageSales: 'manual' },
      loanSales: { mortgageShare: { [product]: 1 } },
    }).ok,
  ).toBe(true);
  play(s, 10);
  expect(
    engine.submitDecisions(s, { entityOrders: [{ id: 1, month: 11, action: 'commit', amount: 0 }] }).ok,
  ).toBe(true);
  play(s, 6);
  const a = need(desk(s).history.at(-1));
  expect(a.partner).toBeGreaterThan(0);
  expect(a.partner).toBe(Math.round(0.4 * a.gain));
  expect(a.commission).toBe(Math.round(a.closed * 0.01));
});
