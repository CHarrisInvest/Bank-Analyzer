import { COST_PARTS } from '../src/game/operations';
import { fixtureAssets } from './macro-fixture';
import {
  bankConfig,
  serviceConfig,
  serviceSchema,
  servicePolicy,
  servicePools,
  ENFORCEMENT_ACTIONS,
  CRA_RATINGS,
  PLATFORMS,
  PLATFORM_TIERS,
  type ServicePolicy,
  type BusinessTerms,
} from '@denovo/config';
import { expect, it } from 'vitest';
import fc from 'fast-check';
import { createEngine, money, type GameState, delegationDigest, periodRecord } from '../src/index';
import { leafOf } from '../src/accounting/coa';
import {
  clearPool,
  filingEvidence,
  replaceYield,
  distribute,
  nationalAdvisers,
  replacements,
  countyPools,
} from '../src/businesses/demand';
import { deskCash, serviceCosts, shift, capacity, emptyTeam, type Desk } from '../src/businesses/service';
import { recheck } from '../src/businesses/lifecycle';
import { industryFixture } from './industry-fixture';
import { marketsFixture } from './markets-fixture';

const pool = { tam: 100, ai: 50, outside: 40, unserved: 0, rate: 0.1, aiWeight: 1, outsideWeight: 1 };
const bid = { id: 1, stock: 10, churn: 0.2, weight: 2, room: 3, cross: 2, referrals: 1, portable: 0 };
it('retains 45, 36 and 8, awards four open and three directed, but fits only three', () => {
  const r = clearPool(pool, [bid], 0);
  expect(r).toMatchObject({
    motion: 11,
    ai: 47,
    outside: 38,
    unserved: 4,
    awards: [{ opening: 10, lost: 2, asked: 7, won: 3, stock: 11, refused: 4 }],
  });
  expect(r.awards[0]?.cross).toBeCloseTo(6 / 7);
  expect(r.awards[0]?.referrals).toBeCloseTo(3 / 7);
});
it('re-offers refused flow and accounts for a shrinking market and no bidders', () => {
  const r = clearPool(
    { ...pool, aiWeight: 0, outsideWeight: 0 },
    [{ ...bid, weight: 0, cross: 0, referrals: 0 }],
    -0.5,
  );
  expect(r.unserved).toBeCloseTo(5.5);
  expect(
    clearPool({ ...pool, ...r, rate: 0 }, [{ ...bid, stock: 4, churn: 0, room: 20, cross: 0, referrals: 0 }], 0)
      .awards[0]?.won,
  ).toBeCloseTo(2.75);
});
it('conserves stock and channels even when two competing books exhaust switches', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: -100, max: 100 }),
      fc.nat(100),
      fc.nat(100),
      fc.nat(100),
      (growth, room, cross, portable) => {
        const r = clearPool(
          pool,
          [
            { ...bid, room, cross, stock: 5 },
            { ...bid, id: 2, portable, stock: 5 },
          ],
          growth / 100,
        );
        expect(r.ai + r.outside + r.unserved + r.awards.reduce((a, b) => a + b.stock, 0)).toBeCloseTo(100 + growth);
        for (const a of r.awards) {
          expect(a.stock + a.lost).toBeCloseTo(a.opening + a.won);
          expect(a.won).toBeCloseTo(a.competitive + a.portable + a.cross + a.referrals);
          expect(a.asked).toBeCloseTo(a.won + a.refused);
        }
      },
    ),
  );
});
it('leaves $40 income unassigned, replaces just the identified $20 by $50 volume without a ceiling', () => {
  const f = filingEvidence({
    count: 2,
    types: {},
    columns: { fiduciaryAssets: Float64Array.of(0, 10), incFiduciary: Float64Array.of(40, 20) },
  });
  expect(f).toMatchObject({ missingBalance: null, positiveWithoutBalance: 1, unmatchedIncome: 40, assets: 10 });
  expect(replaceYield(60, 100, 0.2, 50)).toBe(90);
});
it('clears ten old tasks, serves ninety, defers twenty, pays ten percent and one step', () => {
  expect(serviceCosts(serviceConfig, serviceConfig.pools.treasury, 110, 10, 100, 1, 'standard', 1)).toEqual({
    workload: 120,
    done: 100,
    served: 90,
    queue: 20,
    gross: 2250000,
    revenue: 2250000,
    payout: 225000,
    step: 100000,
    unitCost: 150000,
  });
  expect(serviceCosts(serviceConfig, serviceConfig.pools.treasury, 4, 0, 100, 0.25, 'standard', 1)).toMatchObject({
    gross: 100000,
    revenue: 25000,
    payout: 2500,
    unitCost: 6000,
    step: 0,
  });
});
it('preserves workload and pays only for current serviced clients', () => {
  fc.assert(
    fc.property(fc.nat(5000), fc.nat(5000), fc.nat(5000), (stock, q, limit) => {
      const r = serviceCosts(serviceConfig, serviceConfig.pools.insurance, stock, q, limit, 1, 'standard', 1);
      expect(r.queue + r.done).toBe(stock + q);
      expect(r.revenue).toBe(Math.max(0, r.done - q) * 2500);
    }),
  );
});
it('waits two and three closes, binds on support and management, respects freeze and ramp', () => {
  const team = { producers: 2, support: 1, managers: 0.25 };
  const d: Desk = {
    id: 1,
    pool: 'treasury',
    bank: true,
    paid: 1,
    policy: serviceConfig.defaults,
    hires: [],
    history: [],
    team: emptyTeam(),
  };
  const advance = (m: number, freeze = false) => shift(d, team, m, 2, 3, freeze);
  advance(2, true);
  expect(d.hires).toEqual([]);
  advance(3);
  advance(4);
  expect(d.team).toEqual(emptyTeam());
  advance(5);
  expect(d.team).toEqual({ ...team, producers: 0 });
  advance(6);
  expect(d.team).toEqual(team);
  expect(d.hires).toEqual([]);
  const cap = (t: typeof team) => capacity(serviceConfig.pools.treasury, t, 0.5, 1);
  expect(cap(team)).toBe(100);
  expect(cap({ ...team, support: 0.5 })).toBe(50);
  expect(cap({ ...team, managers: 0.0625 })).toBe(25);
});
it.each([{ minimum: 0 }, { managerRatio: 0 }, { producer: 'invented' }, { payout: 2 }, { extra: 1 }])(
  'rejects bad service template %#',
  (patch) => {
    expect(
      serviceSchema.safeParse({
        ...serviceConfig,
        pools: { ...serviceConfig.pools, merchant: { ...serviceConfig.pools.merchant, ...patch } },
      }).success,
    ).toBe(false);
  },
);
const markets = marketsFixture();
const industry = industryFixture();
markets.loanTam.meta.fees = servicePools.map((id) => ({
  id,
  label: id,
  unit: id === 'treasury' ? 'count' : 'dollars',
  poolColumn: id,
  national: 30000 * serviceConfig.pools[id].unit,
  nationalBanks: id === 'wealth' ? 3000 * 250000 : null,
  switchRate: 0.12,
}));
for (const id of servicePools)
  Object.assign(markets.loanTam.table.columns, {
    [id]: new Float64Array(3).fill(10000 * serviceConfig.pools[id].unit),
  });
const engine = createEngine(bankConfig, { assets: { ...fixtureAssets(), industry, markets }, checkInvariants: true });
const $ = money.fromDollars;
const setup = {
  seed: 'APPLICATIONS-1',
  bankName: 'Example',
  homeState: 'CA',
  homeCounty: 0,
  countyDeposits: 2e9,
  commonStock: $(3e6),
  surplus: $(27e6),
  preOpeningCosts: $(1.5e6),
};
const play = (s: GameState, months = 1) => engine.advance(s, { target: { months }, stopOn: [] });
const partner = { mode: 'partner', counterparty: 'vendor', bankShare: 0.25, setupCents: 10000 } as const;
const build = { mode: 'build', producers: 1, rampMonths: 2, platformCents: 10000 } as const;
function open(route: BusinessTerms['route'] = partner, line = 'treasury') {
  const s = engine.newGame(setup);
  play(s);
  expect(
    engine.submitDecisions(s, { business: { id: 1, month: 1, action: 'launch', terms: { line, route } } }).ok,
  ).toBe(true);
  play(s, route.mode === 'partner' ? 6 : 9);
  if (route.mode !== 'partner') {
    expect(engine.submitDecisions(s, { business: { month: 10, id: 1, action: 'renew' } }).ok).toBe(true);
    play(s);
  }
  expect(s.businesses.cases[0]?.status).toBe('effective');
  expect(s.entityBooks?.services).toBeUndefined();
  if (route.mode === 'partner') {
    expect(engine.submitDecisions(s, { entityOrders: [{ month: 7, id: 1, action: 'commit', amount: 10000 }] }).ok).toBe(
      true,
    );
    play(s);
    expect(s.businesses.events.at(-1)?.message).toContain('Insufficient free cash');
    expect(s.entityBooks?.services).toBeUndefined();
    play(s, 3);
  }
  const order = { id: 1, month: s.meta.monthIndex, action: 'commit' as const, amount: 10000 };
  expect(engine.submitDecisions(s, { entityOrders: [{ ...order, amount: 9999 }] }).ok).toBe(false);
  expect(engine.submitDecisions(s, { entityOrders: [order] }).ok).toBe(true);
  expect(engine.submitDecisions(s, { entityOrders: [order] }).ok).toBe(false);
  const copy = engine.load(engine.save(s));
  play(copy);
  expect(copy.entityBooks?.services?.desks, JSON.stringify(copy.businesses.events.at(-1))).toHaveLength(1);
  expect(engine.submitDecisions(copy, { entityOrders: [{ ...order, month: copy.meta.monthIndex }] }).ok).toBe(false);
  return copy;
}
function desk(s: GameState) {
  const d = s.entityBooks?.services?.desks[0];
  if (!d) throw Error('Missing desk');
  return d;
}
function row(s: GameState) {
  const r = desk(s).history.at(-1);
  if (!r) throw Error('Missing close');
  return r;
}
function policy(s: GameState, patch: Partial<ServicePolicy>) {
  return { month: s.meta.monthIndex, lines: [{ id: 1, policy: { ...serviceConfig.defaults, ...patch } }] };
}
it('settles a bank commitment once, shares only performed service, and keeps the dedicated payroll separate', () => {
  const s = open(partner, 'merchant');
  play(s);
  const h = row(s);
  expect(h.won).toBeGreaterThan(0);
  expect(h.revenue).toBe(Math.round(h.gross / 4));
  expect(h.shared).toBe(60000);
  expect(h.payroll).toBe(0);
  const activity = (m: number, code: string) =>
    periodRecord(s.bank.ledger, m).activity[leafOf(engine.catalog.chart, code)];
  expect(activity(h.month, '7190')).toBe(-h.revenue);
  expect(engine.businesses(s).markets).toHaveLength(4);
  expect(engine.businesses(s).cases[0]?.constraints.intake).toBe(true);
  const recovered = engine.load(engine.save(s));
  play(s, 2);
  play(recovered, 2);
  expect(engine.hash(s)).toBe(engine.hash(recovered));
});
it('holds intake until the team arrives, then overloads on an override and clears arrears first', () => {
  const s = open(build);
  play(s, 3);
  expect(row(s).won).toBe(0);
  play(s);
  expect(row(s).limit).toBe(50);
  expect(row(s).won).toBeGreaterThan(0);
  expect(engine.submitDecisions(s, { service: policy(s, { producers: 0 }) }).ok).toBe(true);
  play(s);
  expect(row(s)).toMatchObject({ limit: 0, won: 0, revenue: 0 });
  expect(row(s).queue).toBeGreaterThan(0);
  expect(row(s).severance).toBeGreaterThan(0);
});
it('holds obligations during suspension, needs restart and keeps costs in runoff', () => {
  const s = open(partner, 'merchant');
  play(s);
  s.enforcement.action = ENFORCEMENT_ACTIONS.indexOf('formal');
  recheck(engine.catalog, null, s);
  s.enforcement.action = 0;
  play(s);
  expect(row(s)).toMatchObject({ won: 0, authority: false });
  expect(row(s).revenue).toBeGreaterThan(0);
  expect(engine.submitDecisions(s, { business: { id: 1, month: s.meta.monthIndex, action: 'restart' } }).ok).toBe(true);
  play(s);
  expect(row(s).won).toBeGreaterThan(0);
  expect(engine.submitDecisions(s, { business: { id: 1, month: s.meta.monthIndex, action: 'runoff' } }).ok).toBe(true);
  play(s);
  expect(row(s).won).toBe(0);
  expect(row(s).stock).toBeCloseTo(row(s).opening * 0.9);
  expect(row(s).fixed).toBeGreaterThan(0);
});
it('keeps a policy draft private, reports applied actions, and reproduces a bounded forecast', () => {
  const s = open(partner, 'merchant');
  play(s);
  const hash = engine.hash(s);
  const service = policy(s, { mode: 'policy', pricing: 'discount', growth: 1 });
  const preview = engine.previewService(s, service, { months: 2 });
  expect(preview.forecast?.businesses[0]?.[0]?.service?.won).toBeLessThanOrEqual(1);
  expect(engine.hash(s)).toBe(hash);
  expect(engine.submitDecisions(s, { service }).ok).toBe(true);
  expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)), { months: 2 })).toEqual(preview.forecast);
  play(s);
  expect(delegationDigest(s).some((c) => c.control === 'business.merchant.service')).toBe(true);
  expect(engine.submitDecisions(s, { service }).ok).toBe(false);
  expect(servicePolicy.safeParse({ ...serviceConfig.defaults, mode: 'delegated', producers: 2 }).success).toBe(false);
  row(s).stock++;
  expect(() => engine.load(engine.save(s))).toThrow();
});

it.each(['consumer', 'commercial'] as const)(
  'reads each %s stock once and rejects bypassing all fourteen family switches',
  (businessModel) => {
    const s = engine.newGame({ ...setup, businessModel });
    play(s);
    const hash = engine.hash(s);
    const { products } = engine.businesses(s);
    expect(engine.hash(s)).toBe(hash);
    const deposits = products.deposits.filter((x) => x.through === 'business');
    const loans = products.loans.filter((x) => x.through === 'business');
    expect(deposits).toHaveLength(6);
    expect(loans).toHaveLength(8);
    for (const x of deposits) {
      expect(x.offered).toBe(false);
      expect(engine.submitDecisions(s, { depositOffered: { [x.id]: true } }).ok).toBe(false);
    }
    for (const x of loans) expect(engine.submitDecisions(s, { loanOffered: { [x.id]: true } }).ok).toBe(false);
    expect(products.deposits.reduce((n, x) => n + x.balance, 0)).toBe(s.summaries.at(-1)?.deposits);
    expect(engine.hash(s)).toBe(hash);
  },
);
// 2026-12-25, Stage 33: the loan origination provider fails in this seed's first month: $10,000, and customers put out. Before: 4781.
it('pays staff, steps, platform, payouts and Phase 7 incident losses only once', () => {
  const s = open(build);
  play(s, 4);
  const h = row(s);
  const a = periodRecord(s.bank.ledger, h.month).activity;
  const at = (code: string) => Number(a[leafOf(engine.catalog.chart, code)]);
  expect(at('8395')).toBe(s.incidents.base + s.incidents.tail);
  // $46.48 of existing workout administration also posts to RI 7.a.
  expect(at('8110')).toBe(
    4648 +
      s.staff.month.pay +
      s.staff.month.commission +
      s.staff.month.severance +
      Number(s.operations.month[COST_PARTS.indexOf('turnover')]) +
      h.payroll +
      h.payout +
      h.severance,
  );
  expect(h.payroll).toBeGreaterThan(0);
  expect(h.shared).toBe(60000);
  const total = (source: string, account: string) =>
    s.bank.ledger.journal
      .filter((j) => j.period === h.month && j.source === source)
      .flatMap((j) => j.lines)
      .reduce((n, x) => n + (x.account === leafOf(engine.catalog.chart, account) ? x.amount : 0), 0);
  expect(total('business.treasury', '8310')).toBe(h.shared + h.unitCost + h.step + h.fixed);
  expect(total('business.treasury', engine.catalog.roles.cash)).toBe(
    h.revenue - h.payroll - h.payout - h.fixed - h.shared - h.unitCost - h.step,
  );
});
it('clears portable clients against actual switches once and limits delegated growth', () => {
  const s = open({
    mode: 'liftout',
    producers: 1,
    rampMonths: 1,
    guaranteesCents: 4000,
    signingCents: 6000,
    portableClients: 10,
    attrition: 0.2,
    disputeRisk: 0.25,
  });
  play(s, 3);
  expect(row(s).portable).toBe(6);
  expect(row(s).moved).toBeGreaterThan(0);
  const service = policy(s, { mode: 'delegated', maximum: 1, growth: 2, pricing: 'premium' });
  expect(engine.submitDecisions(s, { service }).ok).toBe(true);
  play(s);
  expect(row(s)).toMatchObject({ price: 'premium', moved: 0, goal: 1 });
  expect(row(s).won).toBeLessThanOrEqual(2);
  expect(engine.submitDecisions(s, { modes: { staffing: 'manual' } }).ok).toBe(true);
  expect(desk(s).policy.mode).toBe('manual');
});
function twoTeams() {
  const s = engine.newGame(setup);
  play(s);
  for (const [i, line] of ['treasury', 'merchant'].entries())
    expect(
      engine.submitDecisions(s, {
        business: { id: i + 1, month: 1, action: 'launch', terms: { line, route: partner } },
      }).ok,
    ).toBe(true);
  play(s, 10);
  expect(
    engine.submitDecisions(s, {
      entityOrders: [1, 2].map((id) => ({ id, month: 11, action: 'commit', amount: 10000 })),
    }).ok,
  ).toBe(true);
  return s;
}
it('keeps the second signed team funded before a treasury transfer can consume the bank cash', () => {
  const s = twoTeams();
  play(s, 2);
  expect(row(s).stock).toBeGreaterThan(0);
  expect(engine.submitDecisions(s, { business: { id: 1, month: s.meta.monthIndex, action: 'runoff' } }).ok).toBe(true);
  play(s);
  const cash = deskCash(engine.catalog, s, desk(s));
  const cost = cash - serviceConfig.sharedCents - Math.round(100000 * s.staff.prices);
  expect(engine.submitDecisions(s, {
    treasury: { month: s.meta.monthIndex, id: 1, action: 'transfer', counterparty: 'replacement', cost },
  }).ok).toBe(true);
  play(s);
  expect(row(s).handoff).toBeUndefined();
  expect(row(s).stock).toBeGreaterThan(0);
  const teams = s.entityBooks?.services?.desks;
  expect(teams?.[1]?.history.at(-1)?.funding).toBe(true);
  expect(teams?.map((d) => d.history.at(-1)?.shared)).toEqual([60000, 0]);
});
it('settles two signed desks together, paying for one bank platform', () => {
  const s = twoTeams();
  const before = engine.hash(s);
  const projection = engine.forecast(s, { months: 2 });
  expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)), { months: 2 })).toEqual(projection);
  expect(engine.hash(s)).toBe(before);
  play(s, 2);
  const desks = s.entityBooks?.services?.desks ?? [];
  expect(desks.map((d) => d.history[0]?.shared)).toEqual([60000, 0]);
  expect(desks.every((d) => Number(d.history[0]?.stock) > 0)).toBe(true);
  expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
});
it('refuses intake below the compliance floor, and respects freeze and risk bounds', () => {
  const s = open(build);
  const edit = policy(s, { mode: 'policy', utilization: 0.1 });
  expect(
    engine.submitDecisions(s, { service: edit, modes: { staffing: 'manual' }, staffing: { hiringFreeze: true } }).ok,
  ).toBe(true);
  play(s);
  expect(desk(s).hires).toEqual([]);
  expect(engine.submitDecisions(s, { staffing: { hiringFreeze: false } }).ok).toBe(true);
  play(s, 3);
  s.compliance.strength.fill(0.5);
  play(s);
  expect(row(s)).toMatchObject({ compliance: false, won: 0, operational: false });
  s.compliance.strength.fill(1);
  play(s);
  expect(row(s).won).toBeLessThanOrEqual(10);
});

it('keeps retained adviser shares and gives switches to eligible providers only', () => {
  const a = distribute(
    [
      { bank: 0, stock: 30, weight: 1 },
      { bank: 1, stock: 70, weight: 1 },
    ],
    [
      { bank: 0, stock: 0, weight: 0 },
      { bank: 1, stock: 0, weight: 1 },
    ],
    90,
    10,
  );
  expect(a.map((x) => x.stock)).toEqual([27, 73]);
  expect(distribute(a, [{ bank: 1, weight: 1, stock: 0 }], 95, 5)[0]?.stock).toBe(100);
});
it('keeps unknown fiduciary balances out of eligibility and replaces only the covered slice', () => {
  const i = engine.industry;
  const s = engine.newGame(setup);
  if (!i || !s.industry) throw Error();
  const columns = {
    ...i.seeds.columns,
    fiduciaryAssets: Float64Array.of(100, 0, 300, 0),
    incFiduciary: Float64Array.of(20, 30, 6, 0),
    incAverageAssets: new Float64Array(4).fill(1000),
  };
  const a = nationalAdvisers(
    { ...i, established: new Uint8Array(4).fill(1), seeds: { ...i.seeds, columns } },
    s.industry,
  );
  const m = engine.markets;
  if (!m) throw Error();
  const wealth = countyPools(serviceConfig, m, i, s.industry, 0).find((x) => x.pool === 'wealth');
  if (!wealth) throw Error();
  const { map } = replacements(a, [{ ...wealth, base: 100, national: 400, ai: 80, aiWon: 0 }], 1, []);
  expect([...map.keys()]).toEqual([0, 2]);
  expect(map.get(0)).toEqual({ rate: 0.005, income: 4 });
  expect(map.get(2)).toEqual({ rate: 0.0015, income: 1.2 });
});
it('bounds history and preserves service decisions through a worker round trip', () => {
  const s = open();
  play(s, 38);
  const before = engine.hash(s);
  const packet = engine.forecastPacket(s);
  expect(() => engine.load(packet)).toThrow();
  const view = engine.loadForecast(packet);
  expect(desk(view).history.length).toBeLessThan(desk(s).history.length);
  expect(engine.forecast(view, { months: 3 })).toEqual(engine.forecast(s, { months: 3 }));
  expect(engine.hash(s)).toEqual(before);
});
it('cross-sells to existing clients with a 20% lift while preserving customer and product counts', () => {
  const s = twoTeams();
  play(s, 2);
  const edit = policy(s, { growth: 200, utilization: 1 });
  expect(engine.submitDecisions(s, { service: edit }).ok).toBe(true);
  const other = structuredClone(s);
  const isolated = createEngine(
    { ...bankConfig, service: { ...serviceConfig, synergy: 0 } },
    { assets: { ...fixtureAssets(), industry, markets }, checkInvariants: true },
  );
  isolated.advance(other, { target: { months: 1 }, stopOn: [] });
  play(s);
  expect(row(other).cross).toBeGreaterThan(0);
  expect(row(s).cross).toBeCloseTo(row(other).cross * 1.2, 8);
  expect(s.customers.count).toEqual(other.customers.count);
  expect(s.customers.holders).toEqual(other.customers.holders);
  expect(engine.businesses(s).products).toEqual(engine.businesses(other).products);
});
it('gates a financed financial subsidiary on its platform and reconciles external revenue after activation', () => {
  const s = engine.newGame({ ...setup, charter: 'national' });
  play(s);
  s.supervision.ratings.fill(1);
  s.cra.ratings[0] = CRA_RATINGS.indexOf('outstanding') + 1;
  s.supervision.nextExam = 99;
  s.supervision.reportDue = -1;
  const terms = { line: 'advisory', wealth:{qualified:true,schedule:'blended',large:0,equity:0.6,fund:0,model:0,expires:240} as const, route: { ...build, producers: 2 } };
  expect(engine.submitDecisions(s, { business: { action: 'launch', id: 1, month: 1, terms } }).ok).toBe(true);
  play(s, 9);
  expect(engine.submitDecisions(s, { business: { action: 'renew', id: 1, month: 10 } }).ok).toBe(true);
  play(s);
  for (const action of ['capitalize', 'commit'] as const) {
    const amount = action === 'capitalize' ? $(200000) : build.platformCents;
    const order = { id: 1, month: s.meta.monthIndex, action, amount };
    if (action === 'capitalize') {
      expect(engine.submitDecisions(s, { entityOrders: [{ ...order, amount: $(500000) }] }).ok).toBe(false);
    }
    expect(engine.submitDecisions(s, { entityOrders: [order] }).ok).toBe(true);
    play(s);
  }
  play(s, 4);
  expect(row(s)).toMatchObject({ authority: true, funding: true, staffing: true, technology: false, won: 0 });
  s.technology.tiers[PLATFORMS.indexOf('digital')] = PLATFORM_TIERS.indexOf('standard');
  play(s);
  expect(row(s).won, JSON.stringify(row(s))).toBeGreaterThan(0);
  const r = row(s);
  const sub = s.entityBooks?.children[0];
  if (!sub) throw Error('Missing financial subsidiary');
  const revenue = leafOf(engine.catalog.chart, '7190');
  expect(r.revenue).toBe(Math.round(Math.round(r.served * 25000000 * 0.5) * 0.008 / 12));
  expect(periodRecord(sub.ledger, r.month).activity[revenue]).toBe(-r.revenue);
  expect(periodRecord(s.bank.ledger, r.month).activity[revenue]).toBe(-periodRecord(sub.ledger, r.month).netIncome);
  const recovered = engine.load(engine.save(s));
  play(s);
  play(recovered);
  expect(engine.hash(s)).toBe(engine.hash(recovered));
});

it.each(['consumer', 'commercial'] as const)(
  'ties %s at four horizons, switches overhead at lock, preserves the branch view',
  (businessModel) => {
    const s = engine.newGame({ ...setup, businessModel });
    play(s, 14);
    const hash = engine.hash(s);
    const before = engine.network(s);
    for (const span of ['month', 'quarter', 'ytd', 'trailing'] as const) {
      const a = engine.profitability(s, { span });
      const b = engine.profitability(s, { span, method: 'rwa', dimension: 'product' });
      const statement = engine.statements(s, { span });
      expect(a.totals).toEqual(b.totals);
      expect(a.totals).toMatchObject({
        pretax: statement.income.totals.pretaxIncome,
        net: statement.income.totals.netIncome,
        cash: statement.cashFlow.closing - statement.cashFlow.opening,
        ftp: 0,
        allocated: 0,
        overhead: 0,
      });
      expect(a.health.some((r) => r.byRevenue !== r.byRwa)).toBe(true);
      if (span === 'month') {
        const bridge = a.branches;
        expect(bridge?.offices).toEqual(before?.offices);
        if (!bridge) throw Error();
        const deposits = a.health
          .filter((r) => ['consumerDeposits', 'businessDeposits'].includes(r.name))
          .reduce((v, r) => v + r.net, 0);
        for (const places of [bridge.byOffice, bridge.counties])
          expect(places.reduce((v, r) => v + r.net, bridge.unlocated?.net ?? 0)).toBe(deposits);
        expect(bridge.office + bridge.pricing + bridge.charges + bridge.expenses).toBeCloseTo(bridge.loaded, 6);
      }
    }
    const allocation = { month: 14, method: 'rwa' as const };
    const p = engine.previewAllocation(s, allocation, { months: 2 });
    expect(p.result.ok).toBe(true);
    expect(p.forecast?.reports).toEqual(p.baseline?.reports);
    expect(p.forecast?.profitability).not.toEqual(p.baseline?.profitability);
    expect(engine.hash(s)).toBe(hash);
    expect(engine.submitDecisions(s, { allocation: { ...allocation, month: 13 } }).ok).toBe(false);
    expect(engine.submitDecisions(s, { allocation }).ok).toBe(true);
    expect(engine.submitDecisions(s, { allocation }).ok).toBe(false);
    const bounded = engine.loadForecast(engine.forecastPacket(s));
    expect(bounded.management.history).toEqual([]);
    expect(engine.forecast(bounded, { months: 2 })).toEqual(p.forecast);
    const copy = engine.load(engine.save(s));
    play(copy);
    play(s);
    expect(s.management.method).toBe('rwa');
    expect(engine.hash(copy)).toBe(engine.hash(s));
    const { statement } = engine.profitability(s);
    expect('filed' in statement && statement.filed).toBeTruthy();
    const damaged = copy.management.history[0];
    if (!damaged) throw Error();
    damaged.data[0] = -1;
    expect(() => engine.load(engine.save(copy))).toThrow();
  },
);
it.each([4, 5])('runs off the original book through a reviewed conversion after %i months', (months) => {
  const s = open(build);
  play(s, months);
  const month = s.meta.monthIndex;
  const business = {
    id: 1,
    month,
    action: 'convert' as const,
    counterparty: 'vendor',
    bankShare: 0.7,
    setupCents: 10000,
  };
  const preview = engine.previewBusiness(s, business, { months: 2 });
  expect(preview.result.ok).toBe(true);
  expect(engine.submitDecisions(s, { business }).ok).toBe(true);
  expect(engine.submitDecisions(s, { business }).ok).toBe(false);
  const copy = engine.load(engine.save(s));
  expect(engine.forecast(engine.loadForecast(engine.forecastPacket(copy)), { months: 2 })).toEqual(preview.forecast);
  play(s);
  const exit = row(s);
  expect(exit.won).toBe(0);
  expect(exit.lost).toBeCloseTo(exit.opening / 10);
  expect(exit.termination).toBe(Math.round(500000 * exit.prices));
  expect(engine.businesses(s).cases[0]?.economics?.sale).toMatchObject({
    buyer: null,
    availableProceeds: 0,
    transferred: 0,
    retained: exit.stock,
  });
  const next = s.businesses.cases[1];
  expect(next?.earliest).toBeGreaterThanOrEqual(month + 3);
  play(s, Number(next?.earliest) - month);
  if (months === 4) {
    expect(s.businesses.cases[1]?.status).toBe('refused');
    expect(s.entityBooks?.services?.desks).toHaveLength(1);
    expect(row(s).won).toBe(0);
    return;
  }
  expect(s.businesses.cases[1]?.status).toBe('effective');
  expect(
    engine.submitDecisions(s, { entityOrders: [{ month: s.meta.monthIndex, id: 2, action: 'commit', amount: 10000 }] })
      .ok,
  ).toBe(true);
  play(s, 2);
  // A reviewed conversion alone grants no paid interface. Keep the positive
  // referral check on work actually delivered by the successor.
  expect(engine.businesses(s).cases[1]?.economics?.referral?.received).toBe(0);
  expect(engine.submitDecisions(s, {
    business: { month: s.meta.monthIndex, id: 3, action: 'launch', terms: { line: 'domesticWire', route: build } },
  }).ok).toBe(true);
  play(s, 6);
  expect(engine.submitDecisions(s, {
    entityOrders: [{ month: s.meta.monthIndex, id: 3, action: 'commit', amount: 10000 }],
  }).ok).toBe(true);
  play(s, 2);
  const partnerClose = engine.businesses(s).cases[1];
  const invoice = partnerClose?.desk?.history.at(-1)?.treasury;
  if (!invoice) throw Error('Missing successor service invoice');
  const fees = engine.profitability(s).partners[0]?.fees;
  expect(fees).toBe(invoice.collected);
  expect(Number(fees) - invoice.partner).toBe(partnerClose?.economics?.referral?.received);
  expect(invoice.partner).toBeGreaterThan(0);
  expect(partnerClose?.economics?.referral?.received).toBeGreaterThan(0);
  expect(partnerClose?.economics?.referral?.received).toBe(
    Math.round(Number(partnerClose?.desk?.history.at(-1)?.gross) * 0.7),
  );
  play(s, 40);
  const d = desk(s);
  expect(d.history.filter((x) => x.termination)).toHaveLength(1);
  expect(d.history.filter((x) => x.severance)).toHaveLength(1);
  expect(d.completed).toBeDefined();
  expect(row(s)).toMatchObject({ stock: 0, queue: 0, unpaid: 0, revenue: 0, payroll: 0, fixed: 0 });
  expect(engine.profitability(s, { span: 'trailing' }).totals.net).toBe(
    engine.statements(s, { span: 'trailing' }).income.totals.netIncome,
  );
  expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
});
it('quotes half the last book without moving a single client, payable or cent on an unsuccessful sale', () => {
  const s = open(build);
  play(s, 5);
  const prior = row(s),
    month = s.meta.monthIndex;
  const business = { action: 'offer' as const, month, id: 1, askingCents: 100000, share: 0.5 };
  const control = engine.load(engine.save(s));
  expect(engine.submitDecisions(s, { business: { ...business, share: 1.01 } }).ok).toBe(false);
  expect(engine.submitDecisions(s, { business }).ok).toBe(true);
  expect(engine.submitDecisions(s, { business }).ok).toBe(false);
  const saved = engine.load(engine.save(s));
  expect(engine.forecast(engine.loadForecast(engine.forecastPacket(saved)), { months: 2 })).toEqual(
    engine.forecast(saved, { months: 2 }),
  );
  play(s);
  play(control);
  play(saved);
  expect(engine.hash(s)).toEqual(engine.hash(saved));
  const sale = engine.businesses(s).cases[0]?.economics?.sale;
  expect(sale).toMatchObject({
    buyer: null,
    availableProceeds: 0,
    transferred: 0,
    released: 0,
    retained: row(control).stock,
    proposal: {
      offered: prior.stock / 2,
      excluded: prior.stock / 2,
      through: month - 1,
      unpaid: prior.unpaid,
      queue: prior.queue,
      status: 'no buyer',
    },
  });
  expect(row(s)).toEqual(row(control));
  expect(engine.statements(s)).toEqual(engine.statements(control));
  expect(engine.businesses(s).digest.some((x) => String(x.to).includes('no buyer'))).toBe(true);
});

it('keeps respondents out of county service awards while sharing a live bank platform',()=>{
  const s=open(build);
  play(s); // The month-12 application was refused in this invented path.
  const month=()=>s.meta.monthIndex;
  const launch={action:'launch' as const,id:2,month:month(),terms:{
    line:'correspondent_banking',route:build,
    correspondent:{domestic:true as const,accepted:true,reviewed:true,expires:120,placement:5000000,limit:10000000}
  }};
  expect(engine.submitDecisions(s,{business:launch}).ok).toBe(true);
  play(s,9);
  if(s.businesses.cases[1]?.status==='expired'){
    expect(engine.submitDecisions(s,{business:{action:'renew',id:2,month:month()}}).ok).toBe(true);
    play(s);
  }
  expect(engine.submitDecisions(s,{entityOrders:[{action:'commit',month:month(),id:2,amount:10000}]}).ok,JSON.stringify(s.businesses.cases[1])).toBe(true);
  play(s,12);
  const book=s.entityBooks?.services;
  expect(book?.desks[1]?.history.at(-1)?.interbank?.stock).toBeGreaterThan(0);
  expect(book?.markets.some(m=>m.awards.some(a=>a.id===2))).toBe(false);
  expect(book?.desks.filter(d=>d.history.at(-1)?.shared)).toHaveLength(1);
  const copy=engine.load(engine.save(s));play(s,2);play(copy,2);
  expect(engine.hash(s)).toBe(engine.hash(copy));
});
