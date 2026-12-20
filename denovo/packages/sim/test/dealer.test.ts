import { dealerStudy } from '../src/businesses/dealer-economics';
import { beforeAll, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  DECISION_AREAS,
  serviceConfig,
  businessCommandSchema,
  dealerConfig,
  dealerSchema,
  serviceEdits,
} from '@denovo/config';
import { engine, play, sign } from '../bin/treasury';
import { openDealer, owned } from '../bin/dealer';
import { example, openBroker } from '../bin/brokerage';
import { team, applyWealth, openWealth } from '../bin/wealth';
import { dealerCapital, dealerStanding } from '../src/businesses/dealer';
import { consensusPath, type GameState } from '../src/index';
import { allocate, unpack } from '../src/businesses/profit';
import { brokerMonth } from '../src/businesses/brokerage';
function need<T>(x: T | undefined | null): T {
  if (x === null || x === undefined) throw Error('Missing observation');
  return x;
}
const c = engine.catalog;
const desk = (s: GameState) => need(s.entityBooks?.services?.desks[0]);
const last = (s: GameState) => need(desk(s).history.at(-1));
let saved: ReturnType<typeof engine.save>;
beforeAll(() => {
  const s = openDealer();
  play(s, 14);
  saved = engine.save(s);
});
const load = () => engine.load(saved);
it('requires licensed control, separate bank credit and matched holding company terms', () => {
  const launch = (wealth: unknown, line = 'brokerDealer') =>
    businessCommandSchema.safeParse({
      action: 'launch',
      month: 1,
      id: 1,
      terms: { wealth, route: team, line },
    }).success;
  expect(launch(owned)).toBe(true);
  expect(launch(owned, 'ria')).toBe(false);
  for (const change of [
    { sec: false },
    { control: false },
    { segregated: false },
    { clearing: '' },
    { brokerage: example },
    { bypass: true },
  ])
    expect(launch({ ...owned, dealer: { ...owned.dealer, ...change } })).toBe(false);
  expect(dealerSchema.safeParse({ ...dealerConfig, membership: 5 }).success).toBe(false);
  const s = load(),
    b = need(s.businesses.cases[0]);
  expect(b.reviews[1]?.due ?? 0).toBeGreaterThan(0);
  expect(b.reviews.filter((r) => r.kind === 'finra')[0]?.due).toBe(need(b.filed) + 6);
  expect(b.effective).toBe(need(b.filed) + 12);
  expect(b.consent).toBeGreaterThan(b.signed);
  expect(desk(s).history[0]?.won).toBe(0);
  expect(engine.businesses(s).cases[0]?.wealth?.recommended).toBe(false);
});
it('reconciles liquid capital, alternative debit floor and single cent deficiencies', () => {
  expect(dealerCapital(c.config, 25150299, 1000000, 200, 100).excess).toBe(-1);
  expect(dealerCapital(c.config, 0, 2000000000, 0, 0).required).toBe(40000000);
  fc.assert(
    fc.property(fc.integer({ min: 1, max: 1000000000 }), (v) => {
      const a = dealerCapital(c.config, v, v, 1, 0),
        b = dealerCapital(c.config, v, v, 2, 0);
      expect(a.excess - b.excess).toBe(1);
      expect(a.net + a.deductions).toBe(v);
    }),
  );
});
it('retains the entire earned invoice, segregates customers and ties both signed allocations', () => {
  const s = load(),
    h = last(s),
    w = need(h.wealth),
    f = need(h.dealer);
  expect(f.margin).toBeGreaterThan(0);
  expect(f.sweep).toBeGreaterThan(0);
  expect(w.total).toBe(f.custody + f.segregated + f.external + f.pending + f.sweep);
  expect(w.billed).toBe(w.gross);
  expect(w.provider).toBe(0);
  expect(s.bank.loans.grid.securedLine).toBeUndefined();
  expect(need(dealerStanding(c, s, 1)).cash).toBeLessThan(f.sweep);
  for (const method of ['revenue', 'rwa'] as const) {
    const rows = allocate(unpack(c, need(s.management.history.at(-1))), method);
    expect(rows.reduce((n, r) => n + r.allocated + r.overhead, 0)).toBe(0);
    expect(rows.reduce((n, r) => n + r.ftp, 0)).toBe(0);
    expect(rows.find((r) => r.line === 'brokerDealer' && r.entity > 2)?.interestIncome).toBe(f.interest);
    expect(
      rows.find((r) => r.line === 'brokerDealer' && r.entity === 1 && r.product === 'sweep_brokerage')
        ?.balance,
    ).toBe(f.sweep);
  }
  f.margin++;
  expect(() => engine.load(engine.save(s))).toThrow();
});
it('caps advances at funded cents and liquidates each pledged lot independently', () => {
  const h = last(load());
  const x = { ...need(h.wealth?.inputs.broker), owned: { cash: 100 }, operating: 9, sofr: 0.08 };
  const quote = brokerMonth(c.config, owned, h, 0, x, 0, 0, 1, 0, 0, 2);
  const flow = { accounts: 1, price: 1, loss: 0, opening: 0, invested: 0, additions: 1000000, billable: 1 };
  expect(quote.mark(flow).margin).toBe(100);
  expect(quote.mark(flow).margin).toBe(0);
  const margin = brokerMonth(c.config, owned, h, 0, x, -0.75, 0, 1, 0, 0, 2);
  const before = {
    ending: 10000,
    cash: 0,
    pending: 0,
    crypto: 0,
    sweep: 0,
    insured: 0,
    bankPledge: 0,
    dealerPledge: 10000,
    margin: 4000,
    annuity: 0,
    robo: 0,
  };
  for (let i = 0; i < 2; i++)
    expect(margin.mark({ ...flow, before, opening: 10000, invested: 10000, additions: 0 })).toMatchObject({
      dealerSale: 2500,
      dealerLoss: 1500,
      margin: 0,
      marginInterest: 0,
    });
  expect(margin.finish()).toMatchObject({ dealerCalls: 2, dealerLoss: 3000 });
});
it('books losses, refuses unsupported recovery and requires equity plus restart after breach', () => {
  const s = load();
  const path = consensusPath(need(s.macro).outlook),
    values = path.values.slice(),
    layout = c.macro.layout;
  values[(s.meta.monthIndex - path.start) * layout.count + layout.at.equityReturn] = -1;
  engine.playAlong(s, { ...path, values }, 1);
  const h = last(s),
    f = need(h.dealer);
  expect(f.charged).toBeGreaterThan(0);
  expect(s.businesses.cases[0]?.status).toBe('suspended');
  const month = s.meta.monthIndex;
  const recover = (recovered: number) => ({
    service: {
      month,
      lines: [
        {
          id: 1,
          policy: h.policy,
          receipt: {
            paid: recovered,
            chargedMonth: month - 1,
            cleared: true as const,
            verified: true as const,
          },
        },
      ],
    },
  });
  expect(engine.submitDecisions(s, recover(f.charged + 1)).ok).toBe(false);
  sign(s, recover(100));
  sign(s, { entityOrders: [{ id: 1, month, action: 'capitalize', amount: 40000000 }] });
  play(s);
  expect(last(s).dealer?.recovered).toBe(100);
  expect(s.businesses.cases[0]?.status).toBe('suspended');
  sign(s, { business: { action: 'restart', id: 1, month: s.meta.monthIndex } });
  play(s);
  expect(s.businesses.cases[0]?.status).toBe('effective');
  expect(() => engine.load(engine.save(s))).not.toThrow();
});
it('requires resubmission after settlement and moves only consenting portable undisputed units', () => {
  const s = openDealer();
  openBroker({ policy: example.policy, supervised: true, sweep: need(example.sweep) }, s);
  play(s, 7);
  const submit = (accepted: boolean) => {
    const month = s.meta.monthIndex;
    const delivery = {
      source: 2,
      provider: 'outside',
      authorized: true,
      release: true,
      consent: 0.5,
      portable: 0.8,
      disputed: 0.25,
      accepted,
    } as const;
    const service = {
      month,
      lines: [{ id: 1, policy: { ...desk(s).policy, mode: 'manual' as const, growth: 100 }, delivery }],
    };
    expect(
      serviceEdits.safeParse({
        ...service,
        lines: [{ ...service.lines[0], delivery: { ...delivery, authorized: false } }],
      }).success,
    ).toBe(false);
    sign(s, { service });
    play(s);
  };
  submit(false);
  expect(last(s).movement).toBeUndefined();
  submit(true);
  expect(last(s).movement).toBeUndefined();
  submit(true);
  const a = need(s.entityBooks?.services?.desks[1]?.history.at(-1));
  expect(last(s).movement, JSON.stringify(s.businesses.events.slice(-4))).toBeDefined();
  expect(a.movement?.units).toBeLessThanOrEqual(a.opening * 0.3);
  expect(a.wealth?.provider).toBeGreaterThan(0);
  expect(last(s).wealth?.provider).toBe(0);
  expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
});
it('retains obligations during runoff, matches bounded forecasts and replays an identical continuation', () => {
  const s = load(),
    other = load();
  const runoff = { business: { month: s.meta.monthIndex, id: 1, action: 'runoff' as const } };
  for (const state of [s, other]) {
    sign(state, runoff);
    play(state, 2);
  }
  expect(engine.hash(s)).toBe(engine.hash(other));
  expect(last(s).won).toBe(0);
  expect(last(s).dealer?.margin).toBe(0);
  expect(desk(s).completed).toBeUndefined();
  play(s, 60);
  const hash = engine.hash(s),
    packet = engine.loadForecast(engine.forecastPacket(s));
  expect(desk(packet).history.length).toBeLessThan(desk(s).history.length);
  expect(engine.forecast(packet, { months: 3 })).toEqual(engine.forecast(s, { months: 3 }));
  expect(engine.hash(s)).toBe(hash);
  expect(engine.hash(engine.load(engine.save(s)))).toBe(hash);
}, 30000);
it('isolates drafts, locks dealer controls to prior data and honors manual staffing overrides', () => {
  const s = load();
  const terms = { rate: 0.03, ltv: 0.5, free: false };
  const edit = {
    month: s.meta.monthIndex,
    lines: [{ id: 1, policy: serviceConfig.defaults, brokerage: terms }],
  };
  const hash = engine.hash(s);
  engine.previewService(s, edit, { months: 2 });
  expect(engine.hash(s)).toBe(hash);
  sign(s, { service: edit });
  play(s);
  expect(last(s).wealth?.broker?.policy).toEqual(terms);
  sign(s, { style: 'chair' });
  play(s);
  expect(last(s).policy.mode).toBe('delegated');
  sign(s, { modes: Object.fromEntries(DECISION_AREAS.map((k) => [k, 'policy'])) });
  play(s);
  expect(last(s).policy.mode).toBe('policy');
  sign(s, {
    service: {
      month: s.meta.monthIndex,
      lines: [{ id: 1, policy: { ...serviceConfig.defaults, producers: 0 } }],
    },
  });
  play(s);
  expect(last(s).queue).toBeGreaterThan(0);
  expect(last(s).wealth?.billed).toBe(0);
  expect(last(s).dealer?.draw).toBe(0);
});
it('keeps the transfer unfunded until a qualified successor receives a clear book', () => {
  const s = load();
  sign(s, { business: { action: 'runoff', month: s.meta.monthIndex, id: 1 } });
  play(s);
  const release = {
    month: s.meta.monthIndex,
    id: 1,
    action: 'transfer',
    counterparty: 'Qualified successor',
    clientConsent: true,
    successorQualified: true,
    cost: 100,
  } as const;
  expect(last(s).dealer?.sweep).toBe(0);
  expect(last(s).dealer?.margin).toBe(0);
  expect(engine.submitDecisions(s, { wealthTransfer: { ...release, clientConsent: false as true } }).ok).toBe(
    false,
  );
  sign(s, { wealthTransfer: { ...release, cost: 1e13 } });
  play(s);
  const original = last(s).wealth?.total;
  expect(original).toBeGreaterThan(0);
  sign(s, { wealthTransfer: { ...release, month: s.meta.monthIndex } });
  play(s);
  expect(last(s).wealth?.rows.reduce((n, r) => n + r.transfer, 0)).toBe(original);
  expect(last(s).wealth?.total).toBe(0);
  expect(last(s).wealth?.billed).toBe(0);
  play(s, 2);
  expect(desk(s).completed).toBeDefined();
  expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
});
it('refuses short capital, affiliated borrowing, clearing refusal and unsigned acquisitions', () => {
  const s = applyWealth('brokerDealer', undefined, team, owned);
  const month = s.meta.monthIndex;
  expect(
    engine.submitDecisions(s, {
      entityOrders: [
        { month, id: 1, action: 'capitalize', amount: dealerConfig.minimum + team.platformCents - 1 },
      ],
    }).ok,
  ).toBe(false);
  expect(s.entityBooks?.children.length ?? 0).toBe(0);
  const refusal = applyWealth('brokerDealer', undefined, team, {
    ...owned,
    dealer: { ...need(owned.dealer), accepted: false },
  });
  expect(refusal.businesses.cases[0]?.status).toBe('refused');
  const buy = applyWealth(
    'brokerDealer',
    undefined,
    {
      mode: 'buy',
      seller: 'member',
      priceCents: 1000000,
      incomingBookCents: 20000000,
      integrationCents: 100000,
      integrationRisk: 0.1,
    },
    owned,
  );
  expect(buy.businesses.cases[0]?.status).toBe('marketplace');
  expect(buy.entityBooks?.services).toBeUndefined();
  const live = load();
  expect(
    engine.submitDecisions(live, {
      entityOrders: [{ month: live.meta.monthIndex, id: 1, action: 'advance', amount: 100000 }],
    }).ok,
  ).toBe(false);
});
it('tenders a lift-out once net of dispute and attrition with signed guarantees', () => {
  const s = openWealth(
    'brokerDealer',
    undefined,
    {
      mode: 'liftout',
      producers: 2,
      rampMonths: 3,
      signingCents: 500000,
      guaranteesCents: 500000,
      portableClients: 10,
      disputeRisk: 0.25,
      attrition: 0.2,
    },
    owned,
  );
  play(s, 8);
  expect(
    desk(s)
      .history.filter((h) => h.portable)
      .map((h) => h.portable),
  ).toEqual([6]);
  expect(desk(s).history.reduce((n, h) => n + (h.wealth?.portable ?? 0), 0)).toBeLessThanOrEqual(6);
});
it('interrupts orders but preserves customer property and clears prior settlement', () => {
  const s = load();
  const prior = need(last(s).dealer);
  s.incidents.tail = 100;
  play(s);
  const h = last(s);
  expect(h.won).toBe(0);
  expect(h.wealth?.billed).toBe(0);
  expect(h.dealer?.settled).toBe(prior.pending);
  expect(h.dealer?.pending).toBe(0);
  expect(h.dealer?.draw).toBe(0);
  expect(h.dealer?.custody).toBeGreaterThan(0);
});

it('walks every bracket and ramp and preserves unattainable quotes under both allocations', () => {
  const s = load();
  const shared = (method: 'rwa' | 'revenue') => {
    const row = need(
      engine.profitability(s, { span: 'month', method }).health.find((x) => x.name === 'brokerDealer'),
    );
    return row.allocated + row.overhead;
  };
  const { paths, summary } = dealerStudy(c.config, [shared('revenue'), shared('rwa')]);
  expect(paths).toHaveLength(2016);
  expect(summary.map((r) => r.miss)).toEqual([144, 144, 864, 864]);
  expect(paths.every((p) => p.distance === null && p.cases.every((x) => x.payback === null))).toBe(true);
  expect(paths.some((p) => p.owned && p.capacity < p.quoted)).toBe(true);
  expect(paths.every((p) => !p.owned || p.atCapacity.debit <= p.capital - c.config.dealer.minimum)).toBe(
    true,
  );
});
