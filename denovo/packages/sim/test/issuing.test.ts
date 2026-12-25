import { beforeAll, it, expect } from 'vitest';
import fc from 'fast-check';
import {
  DECISION_AREAS,
  issuingSchema,
  issuePolicy,
  serviceConfig,
  businessCommandSchema,
} from '@denovo/config';
import { launchIssuing, processor, route, issuingExample, feeExit, payablesFixture } from '../bin/issuing';
import { engine, play, sign, openTreasury } from '../bin/treasury';
import { delegationDigest, undrawnByProduct, type GameState } from '../src/index';
import { economics, underwriting } from '../src/businesses/issuing';
import { commercialCards } from '../src/businesses/powers';
import { cardCAC } from '../src/businesses/cards';
const c = engine.catalog;
function need<T>(x: T | undefined) {
  if (!x) throw Error('Missing observation');
  return x;
}
const desk = (s: GameState) => need(s.entityBooks?.services?.desks.find((d) => d.issuing));
const last = (s: GameState) => need(desk(s).history.at(-1));
const row = (s: GameState) => need(last(s).issuing);
let initial: ReturnType<typeof engine.save>;
beforeAll(() => {
  initial = engine.save(launchIssuing());
});
const start = () => engine.load(initial);
it('requires a signed processor, explicit co-brand, strict policy and complete seasonal year', () => {
  for (const patch of [
    { tier: 6 },
    { line: 0 },
    { spread: 1 },
    { annual: -1 },
    { reward: { kind: 'cash', rate: 0.021 } },
    { extra: true },
  ])
    expect(issuePolicy.safeParse({ ...processor.policy, ...patch }).success).toBe(false);
  for (const patch of [{ schemaVersion: 2 }, { mix: [1, 1, 1, 1, 1] }, { season: [1] }, { payment: 0 }])
    expect(issuingSchema.safeParse({ ...c.config.issuing, ...patch }).success).toBe(false);
  for (const issuing of [
    undefined,
    { ...processor, processor: 'other' },
    { ...processor, interchange: 0.023 },
    { ...processor, coBrand: 'brand', policy: { ...processor.policy, reward: { kind: 'none' } } },
  ])
    expect(
      businessCommandSchema.safeParse({
        action: 'launch',
        id: 1,
        month: 1,
        terms: { line: 'ownCards', route, issuing },
      }).success,
    ).toBe(false);
  expect(underwriting(c, { ...processor.policy, tier: 3 }).approval).toBeCloseTo(0.5825, 8);
});
it('prices a million qualifying dollars independently of debit, refunds and the Durbin clock', () => {
  for (const interchange of [0.018, 0.02, 0.022]) {
    const x = economics(c, { ...processor, interchange }, processor.policy, 100000000, 1);
    expect(x.interchange).toBe(Math.round(100000000 * interchange));
    expect(x).toMatchObject({
      rewards: 1000000,
      network: 150000,
      processing: 200000,
      fraud: 100000,
      partner: 0,
    });
  }
  expect(
    economics(
      c,
      { ...processor, coBrand: 'brand' },
      { ...processor.policy, reward: { kind: 'premium' } },
      100000000,
      0.9,
    ),
  ).toMatchObject({ partner: 200000, rewards: 1600000, brand: 200000 });
  fc.assert(
    fc.property(fc.integer({ min: 0, max: 100000000 }), (n) => {
      const x = economics(c, processor, processor.policy, n, 1);
      expect(x.interchange).toBe(Math.round(n * 0.02));
      expect(x.rewards).toBe(Math.round(n * 0.01));
    }),
  );
  expect(cardCAC(c.config.cards, 10000, 0)).toEqual({ cac: null, comparison: 'undefined' });
});
it('ties monthly account, credit, commitment and allowance bridges across vintages', () => {
  const s = start();
  for (let k = 0; k < 15; k++) {
    play(s);
    const h = last(s),
      r = row(s);
    expect(r.active + r.inactive).toBeCloseTo(h.stock, 8);
    expect(r.transactors + r.revolvers).toBeCloseTo(r.active, 8);
    const undrawn = undrawnByProduct(s.bank.loans.grid, 0, new Float64Array(c.loans.length));
    for (const b of r.books) {
      const p = c.loans.findIndex((x) => x.id === b.id);
      expect(b.balance).toBe(b.opening + b.purchases - b.reversals - b.payments - b.chargedOff);
      expect(b.balance).toBeGreaterThan(0);
      expect(b.available).toBe(Math.max(0, b.limit - b.balance));
      expect(undrawn[p]).toBe(b.available);
      expect(s.bank.loans.unfunded[p]).toBe(0);
      expect(b.allowance).toBeGreaterThan(0);
      if (k) expect(b.accrued).toBeGreaterThan(0);
      else expect(b.accrued).toBe(0);
      if (k < 6) expect(b.chargedOff).toBe(0);
      if (k === 6) expect(b.chargedOff).toBeGreaterThan(0);
      if (k >= 12) expect(b.recovered).toBeGreaterThan(0);
    }
    expect(r.books[0]?.apr).toBeCloseTo(s.rates.prime + 0.13);
  }
  for (const method of ['rwa', 'revenue'] as const) {
    const p = engine.profitability(s, { span: 'month', method });
    expect(p.totals.net).toBe(p.statement.income.totals.netIncome);
    const f = need(p.health.find((x) => x.name === 'ownCards'));
    expect(f.rwa).toBeGreaterThan(0);
    expect(f.ftp).toBeLessThan(0);
    expect(f.interestIncome).toBeGreaterThan(0);
  }
});
it('honors prior rewards during disruption and rejects forged saves', () => {
  const s = start();
  play(s);
  const due = row(s).rewards;
  expect(due).toBeGreaterThan(0);
  s.incidents.tail = 500;
  play(s);
  expect(row(s)).toMatchObject({ disrupted: true, settled: 0, payable: due, interchange: 0 });
  s.incidents.tail = 0;
  play(s);
  expect(row(s).settled).toBe(due);
  for (const key of [
    'payable',
    'fraud',
    'interchange',
    'rewards',
    'acquisition',
    'annual',
    'converted',
  ] as const) {
    const copy = engine.load(engine.save(s));
    row(copy)[key]++;
    expect(() => engine.load(engine.save(copy))).toThrow();
  }
});
it('keeps terms in bounds across style changes, isolated drafts, compact workers and continuation', () => {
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
    lines: [
      {
        id: 1,
        policy: {
          ...serviceConfig.defaults,
          pricing: 'premium' as const,
          mode: 'policy' as const,
          growth: 1,
        },
        issuing: { ...processor.policy, annual: 5000, review: 'cut' as const },
      },
    ],
  };
  const p = engine.previewService(s, service, { months: 2 });
  expect(engine.hash(s)).toBe(hash);
  sign(s, { service });
  const copy = engine.load(engine.save(s));
  expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)), { months: 2 })).toEqual(p.forecast);
  play(s);
  expect(row(s).policy.spread).toBeCloseTo(0.15);
  expect(delegationDigest(s).some((x) => x.control === 'business.ownCards.terms')).toBe(true);
  play(s);
  play(copy, 2);
  expect(engine.hash(s)).toBe(engine.hash(copy));
});
it('requires actual commercial adoption and suspends integrated payables with continuing interface duties', () => {
  const s = openTreasury();
  play(s, 5);
  const request = {
    action: 'launch' as const,
    id: 2,
    month: 17,
    terms: { line: 'integratedPayables', route },
  };
  expect(engine.submitDecisions(s, { business: request }).ok).toBe(false);
  sign(s, { business: { ...request, terms: { line: 'ownCards', route, issuing: processor } } });
  play(s, 6);
  sign(s, { entityOrders: [{ action: 'commit', id: 2, amount: route.setupCents, month: 23 }] });
  play(s, 2);
  expect(commercialCards(s)).toBeGreaterThan(0);
  sign(s, { business: { ...request, id: 3, month: 25 } });
  play(s, 6);
  sign(s, { entityOrders: [{ action: 'commit', id: 3, amount: route.setupCents, month: 31 }] });
  play(s, 2);
  const invoice = () => need(s.entityBooks?.services?.desks[0]?.history.at(-1)?.treasury);
  expect(invoice().uses[0]?.charge).toBeGreaterThan(0);
  sign(s, { business: { action: 'runoff', id: 2, month: 33 } });
  play(s);
  expect(invoice().uses[0]).toMatchObject({ blocked: true, charge: 0, cost: 0 });
  expect(invoice().interfaces).toBeGreaterThan(0);
  expect(s.businesses.cases[2]?.status).toBe('suspended');
  expect(
    engine.submitDecisions(s, {
      cardTransfer: { action: 'transfer', id: 2, month: 34, cost: 0, counterparty: 'buyer' },
    }).ok,
  ).toBe(false);
});
it('exchanges only consenting relationships, discharges residual duties and measures durable payback', () => {
  const x = issuingExample(),
    h = need(x.closes?.[0]);
  expect(h.issuing?.converted).toBe(150);
  expect(h.issuing?.incremental).toBe(0);
  expect(h.issuing?.books.every((b) => b.opening === 0)).toBe(true);
  expect(x.closes?.at(-1)?.issuing?.outstanding).toBe(0);
  expect(x.completed).toBeDefined();
  expect(x.study.some((r) => r.first === null)).toBe(true);
  expect(x.study.some((r) => r.first !== null)).toBe(true);
  expect(x.study.every((r) => r.cases.every((p) => p.payback === null || p.pretax >= 0))).toBe(true);
});

import { createLoanGrid, createLoanProductParams, createLoanFlows } from '../src/kernels/loan-grid';
import { runoff } from '../src/kernels/loan-kernels';
it('bills full payers zero and charges only average carried principal, down to the last cent', () => {
  const fixture = (balance: number, grace: number) => {
    const g = createLoanGrid({
      banks: 1,
      products: 1,
      tiers: 1,
      scheme: { kind: 'vintage', quarters: 1 },
      quantized: true,
    });
    g.balance[0] = balance;
    g.coupon[0] = 0.2;
    const card = { interest: 0, unused: 0, payment: 0.3, grace: [grace, 0], d120: [0, 0], d150: [0, 0] };
    g.issuing = { 0: card };
    const flows = createLoanFlows(g);
    runoff(g, createLoanProductParams(1), flows);
    return { paid: Number(flows.scheduled[0]), held: Number(g.balance[0]), interest: card.interest };
  };
  expect(fixture(100000, 100000)).toEqual({ paid: 100000, held: 0, interest: 0 });
  expect(fixture(150000, 50000)).toEqual({ paid: 80000, held: 70000, interest: 1417 });
  fc.assert(
    fc.property(
      fc.integer({ min: 1, max: 1000000 }),
      fc.integer({ min: 0, max: 1000000 }),
      (principal, grace) => {
        const x = fixture(principal + grace, grace);
        expect(x.paid + x.held).toBe(principal + grace);
        expect(x.paid).toBeGreaterThan(grace);
        expect(x.held).toBeGreaterThanOrEqual(0);
      },
    ),
  );
});
it('reviews outstanding lines only on schedule and charges each surviving anniversary once', () => {
  const s = start();
  function change(review: 'raise' | 'cut') {
    sign(s, {
      service: {
        month: s.meta.monthIndex,
        lines: [
          { id: 1, policy: serviceConfig.defaults, issuing: { ...processor.policy, annual: 6000, review } },
        ],
      },
    });
  }
  change('raise');
  play(s);
  const first = row(s);
  expect(first.annual).toBe(Math.round(first.activated * 6000));
  expect(first.books[0]?.tiers[2]?.initial).toBe(Math.round(480000 * last(s).prices));
  play(s, 6);
  expect(need(row(s).books[0]?.tiers[2]).change).toBeGreaterThan(0);
  change('cut');
  play(s, 6);
  expect(need(row(s).books[0]?.tiers[2]).change).toBeLessThan(0);
  expect(row(s).annual).toBeGreaterThan(Math.round(row(s).activated * 6000));
});
it('keeps processor-expired balances and declines credit sale, then permits only a clean runoff handoff', () => {
  const s = launchIssuing(false, { ...processor, expires: 14 });
  play(s, 3);
  expect(last(s)).toMatchObject({ authority: false, won: 0 });
  expect(row(s).books[0]?.balance).toBeGreaterThan(0);
  expect(row(s).interchange).toBe(0);
  expect(
    engine.submitDecisions(s, { poolSales: [{ product: 'credit_card_consumer', kind: 'paying', share: 1 }] })
      .ok,
  ).toBe(false);
  const clean = start();
  play(clean, 24);
  sign(clean, { business: { month: 36, id: 1, action: 'runoff' } });
  play(clean);
  const transfer = () =>
    engine.submitDecisions(clean, {
      cardTransfer: {
        month: clean.meta.monthIndex,
        action: 'transfer',
        id: 1,
        counterparty: 'processor',
        cost: 12000,
      },
    });
  expect(transfer().ok).toBe(false);
  while (row(clean).outstanding && clean.meta.monthIndex < 112) play(clean);
  expect(transfer().ok).toBe(true);
  play(clean, 2);
  expect(desk(clean).completed).toBeDefined();
});
it('records refused review without granting an interface or creating a card book', () => {
  const s = openTreasury();
  sign(s, {
    business: { action: 'launch', id: 2, month: 12, terms: { line: 'ownCards', route, issuing: processor } },
  });
  play(s, 6);
  expect(s.businesses.cases[1]?.status).toBe('refused');
  expect(s.bank.loans.grid.issuing).toBeUndefined();
});

import { setup } from '../bin/treasury';
it('funds Build and Lift-out separately after renewal, with a manual staffing stop and no second lift', () => {
  for (const plan of [
    { mode: 'build', producers: 1, rampMonths: 1, platformCents: 10000 },
    {
      mode: 'liftout',
      producers: 1,
      rampMonths: 1,
      signingCents: 5000,
      guaranteesCents: 5000,
      portableClients: 10,
      attrition: 0.25,
      disputeRisk: 0.2,
    },
  ] as const) {
    const s = engine.newGame(setup);
    play(s);
    sign(s, {
      business: {
        action: 'launch',
        id: 1,
        month: 1,
        terms: { line: 'ownCards', issuing: processor, route: plan },
      },
    });
    play(s, 9);
    expect(s.businesses.cases[0]?.status).toBe('expired');
    sign(s, { business: { action: 'renew', id: 1, month: 10 } });
    play(s);
    sign(s, { entityOrders: [{ month: 11, id: 1, action: 'commit', amount: 10000 }] });
    play(s, 6);
    expect(last(s).stock).toBeGreaterThan(0);
    expect(desk(s).history.reduce((n, h) => n + h.portable, 0)).toBeCloseTo(plan.mode === 'build' ? 0 : 6, 8);
    sign(s, {
      service: { month: 17, lines: [{ id: 1, policy: { ...serviceConfig.defaults, producers: 0 } }] },
    });
    play(s);
    expect(last(s).queue).toBeGreaterThan(0);
    expect(row(s).interchange).toBe(0);
  }
});
it('refuses a processor decline and prices Buy without creating receivables', () => {
  for (const accepted of [false, true]) {
    const s = engine.newGame(setup);
    play(s);
    sign(s, {
      business: {
        action: 'launch',
        id: 1,
        month: 1,
        terms: {
          line: 'ownCards',
          issuing: { ...processor, accepted },
          route: accepted
            ? {
                mode: 'buy',
                seller: 'seller',
                priceCents: 5000,
                incomingBookCents: 4000,
                integrationCents: 200,
                integrationRisk: 0.2,
              }
            : route,
        },
      },
    });
    play(s, 9);
    if (accepted) {
      sign(s, { business: { action: 'renew', month: 10, id: 1 } });
      play(s);
    }
    const b = engine.businesses(s).cases[0];
    expect(b?.status).toBe(accepted ? 'marketplace' : 'refused');
    if (accepted) expect(b?.acquisition?.settled).toBe(0);
    expect(s.bank.loans.grid.issuing).toBeUndefined();
  }
});

// 2026-12-25, Stage 33: the loan origination provider fails in this seed's first month: $10,000, and customers put out. Before: 135252, 145688, 74457.
it.each([true, false])('ends renewals, keeps earned fees and pays prior rewards (expiry %s)', (expiry) => {
  const s = feeExit(expiry);
  const history = desk(s).history;
  expect(history.slice(0, 2).map((h) => h.issuing?.annual)).toEqual([131698, 141750]);
  expect(history[2]?.issuing?.settled).toBe(72449);
  expect(s.businesses.cases[0]?.status).toBe(expiry ? 'suspended' : 'runoff');
  for (const h of history.slice(2)) {
    expect(h.authority).toBe(false);
    expect(h.issuing?.annual).toBe(0);
    expect(h.revenue).toBe(0);
    expect(h.issuing?.books.every((b) => !b.available && !b.purchases)).toBe(true);
  }
  expect(need(row(s).anniversaries[1])).toBeGreaterThan(0);
  const report = engine.profitability(s, { span: 'trailing' });
  expect(report.health.find((x) => x.name === 'ownCards')?.fees).toBe(0);
  expect(report.totals.net).toBe(report.statement.income.totals.netIncome);
  const copy = engine.load(engine.save(s));
  play(copy);
  play(s);
  expect(engine.hash(copy)).toBe(engine.hash(s));
});

it('skips a disrupted renewal without later catch-up or losing the prior payable', () => {
  const s = launchIssuing(false, { ...processor, policy: { ...processor.policy, annual: 5000 } });
  play(s, 12);
  const due = row(s).payable;
  expect(due).toBeGreaterThan(0);
  s.incidents.tail = 500;
  play(s);
  expect(row(s)).toMatchObject({ disrupted: true, annual: 0, payable: due, settled: 0 });
  expect(need(row(s).anniversaries[0])).toBeGreaterThan(0);
  s.incidents.tail = 0;
  play(s);
  expect(row(s).settled).toBe(due);
  expect(row(s).annual).toBe(Math.round(need(row(s).anniversaries[1]) * 5000));
});

// 2026-12-25, Stage 33: the loan origination provider fails in this seed's first month: $10,000, and customers put out. Before: 1.48985203175, 2.56383145147, 156036463, 173373848, 214810, 3725, 810, 9530, 9535, 0.001045178955.
it('caps payables-only checking, earnings credit, billing and relationship value at active business cards', () => {
  const s = payablesFixture();
  const h = need(s.entityBooks?.services?.desks[0]?.history.at(-1));
  const t = need(h.treasury);
<<<<<<< 9803f736c6099098c28fbc0dd4240c76cffa085e
  // 2026-12-25, Stage 34, repairs 1 and 2 (the reserve on loans one payment behind, all the interest a borrower owes): was 1.48985203175, 2.56383145147,
  // 173373848, 173373848, 156036463; with repair 1 alone 1.48985211943, 2.56381144629, 173373858, 173373858, 156036472.
  expect(h.commercialCards).toBeCloseTo(1.48985206662, 9);
  expect(t.clients).toBe(h.commercialCards);
  expect(t.payablesBase?.accounts).toBeCloseTo(2.56382812587, 9);
  expect(t.basis).toBe(Math.round((298352665 * t.clients) / 2.563831451472402));
  expect(t).toMatchObject({
    basis: 173373852,
    retained: 173373852,
    eligible: 156036467,
    credit: 214810,
    basic: 9535,
    offset: 9530,
=======
  expect(h.commercialCards).toBeCloseTo(1.48800793624, 9);
  expect(t.clients).toBe(h.commercialCards);
  expect(t.payablesBase?.accounts).toBeCloseTo(2.50334618499, 9);
  expect(t.basis).toBe(Math.round((298352665 * t.clients) / 2.563831451472402));
  expect(t).toMatchObject({
    basis: 173159251,
    retained: 173159251,
    eligible: 155843326,
    credit: 214544,
    basic: 9523,
    offset: 9518,
>>>>>>> 25fecacddf65d208aa7c8a1c01c9ee5af72bc36b
    basicNet: 5,
    collected: 3720,
    processing: 809,
  });
  expect(t.value).toBeCloseTo(0.001044106138, 10);
  expect(t.uses[0]?.units).toBeCloseTo(t.clients * 100, 9);
  const loaded = engine.load(engine.save(s));
  const packet = engine.loadForecast(engine.forecastPacket(loaded));
  expect(engine.forecast(packet, { months: 2 })).toEqual(engine.forecast(s, { months: 2 }));
  t.clients = 2.563831451472402;
  expect(() => engine.load(engine.save(s))).toThrow();
});

// 2026-12-25, Stage 33: the loan origination provider fails in this seed's first month: $10,000, and customers put out. Before: 298352656, 369659, 0.006220099590103659.
it('keeps non-card ACH attachment and weights only the delivered commercial-card share', () => {
  const s = payablesFixture(true);
  const h = need(s.entityBooks?.services?.desks[0]?.history.at(-1));
  const t = need(h.treasury);
  const cards = need(h.commercialCards);
  expect(t.clients).toBeGreaterThan(cards);
  expect(t.uses[0]?.units).toBeCloseTo(cards * 100, 9);
  expect(t.uses[1]?.units).toBeCloseTo(t.clients * 200, 9);
<<<<<<< 9803f736c6099098c28fbc0dd4240c76cffa085e
  // 2026-12-25, Stage 34, repairs 1 and 2 (the reserve on loans one payment behind, all the interest a borrower owes): was 298352656, 369659,
  // 0.006220099590103659; with repair 1 alone 298350327, 369656, 0.006220045407530.
  expect(t.basis).toBe(298352267);
  expect(t.credit).toBe(369658);
  expect(t.value).toBeCloseTo((0.006220090533266 * (1 + cards / t.clients)) / 2, 11);
=======
  expect(t.basis).toBe(291313992);
  expect(t.credit).toBe(360938);
  expect(t.value).toBeCloseTo((0.006058702777991751 * (1 + cards / t.clients)) / 2, 11);
>>>>>>> 25fecacddf65d208aa7c8a1c01c9ee5af72bc36b
  const copy = engine.load(engine.save(s));
  sign(copy, { business: { action: 'runoff', id: 2, month: 33 } });
  play(copy);
  const after = need(copy.entityBooks?.services?.desks[0]?.history.at(-1)?.treasury);
  expect(after.uses[0]).toMatchObject({ blocked: true, units: 0, charge: 0, cost: 0 });
  expect(after.uses[1]?.units).toBeGreaterThan(0);
  expect(after.interfaces).toBe(20000);
});

// 2026-12-25, Stage 33: the loan origination provider fails in this seed's first month: $10,000, and customers put out. Before: 148668, 3770946, 67187, 7540857.
it('rejects erased, shifted or overstated grace in either product and preserves valid payments', () => {
  const s = start();
  play(s, 4);
  const saved = engine.save(s);
  for (const id of ['credit_card_consumer', 'credit_card_business']) {
    for (const change of ['erase', 'shift', 'add']) {
      const copy = engine.load(saved);
      const g = copy.bank.loans.grid;
      const grace = need(g.issuing?.[c.loans.findIndex((p) => p.id === id)]).grace;
      expect(need(grace[0])).toBeGreaterThan(1);
      if (change === 'erase') grace.fill(0);
      if (change === 'shift') {
        grace[0] = need(grace[0]) - 1;
        grace[g.buckets] = need(grace[g.buckets]) + 1;
      }
      if (change === 'add') grace[0] = need(grace[0]) + 1;
      expect(() => engine.load(engine.save(copy))).toThrow();
    }
  }
  const copy = engine.load(saved);
  play(s);
  play(copy);
  expect(engine.hash(copy)).toBe(engine.hash(s));
  // 2026-12-25, Stage 34, repairs 1 and 2 (the reserve on loans one payment behind, all the interest a borrower owes): was 7540857; with repair 1 alone
  // 7540860.
  expect(row(copy).books.map((b) => [b.interest, b.payments])).toEqual([
<<<<<<< 9803f736c6099098c28fbc0dd4240c76cffa085e
    [148668, 7540859],
    [67187, 3770946],
=======
    [144633, 7335938],
    [65365, 3668471],
>>>>>>> 25fecacddf65d208aa7c8a1c01c9ee5af72bc36b
  ]);
});

it('recomputes pricing, approvals, request and gross refunds on historical and current statements', () => {
  const s = start();
  play(s, 5);
  const saved = engine.save(s);
  for (const index of [0, -1]) {
    for (const key of ['apr', 'reversals', 'requested', 'approvals']) {
      const copy = engine.load(saved);
      const r = need(desk(copy).history.at(index)?.issuing);
      const b = need(r.books[0]);
      if (key === 'approvals') r.approvals += 1;
      if (key === 'requested') b.requested++;
      if (key === 'apr') b.apr += 0.0001;
      if (key === 'reversals') {
        b.reversals += 100000;
        b.purchases += 100000;
      }
      expect(() => engine.load(engine.save(copy))).toThrow();
    }
  }
});
