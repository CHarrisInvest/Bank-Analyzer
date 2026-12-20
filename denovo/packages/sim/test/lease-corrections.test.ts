import { it, expect } from 'vitest';
import { equipmentConfig as q } from '@denovo/config';
import { engine as e, lease, route, play, sign, openLease } from '../bin/equipment';
import { allocatedStudy, compareBudget } from '../bin/lease-check';
import { setup } from '../bin/servicing';
import { collectLease, flows, vintage } from '../src/businesses/lease-book';
import { leaseCurves, leaseStudy } from '../src/businesses/lease-economics';
import { cashMovements } from '../src/corporate/history';
import { supervisedPrograms } from '../src/game/compliance';
import { closingMatch } from '../src/businesses/transfer';
import type { GameState } from '../src';

function need<T>(v: T | null | undefined) {
  if (v === null || v === undefined) throw Error('Missing lease');
  return v;
}
const desk = (s: GameState) => need(s.entityBooks?.leases?.[0]);
const last = (s: GameState) => need(desk(s).history.at(-1));
const partner = { mode: 'partner', counterparty: 'dealer', bankShare: 0.8, setupCents: 10000 } as const;

it('keeps two signed $120 balloons through a penultimate default and partial cure', () => {
  const x = vintage({ ...lease, ticket: 120000 }, 0, 0, 240000, 0, 0, 0, 1);
  for (let i = 1; i <= 35; i++) collectLease(q, x, flows(), i === 35 ? 0.375 : 0, 0.4, 0, false);
  expect(x).toMatchObject({ investment: 33000, residual: 24000, late: [18000, 0, 0] });
  const f = flows();
  collectLease(q, x, f, 0, 0.4, 0, false);
  expect(f).toMatchObject({ cured: 4500, rents: 4500, principal: 4500, returned: 15000, late: 13500 });
  expect(x).toMatchObject({ residual: 9000, units: 0.75 });
  for (let i = 0; i < 2; i++) collectLease(q, x, f, 0, 0.4, 0, false);
  expect(f).toMatchObject({ chargeOff: 13500, repo: 8100, returned: 15000 });
  expect(x.investment).toBe(0);
});

it('settles a past-due cure outside the one authorized extension', () => {
  const x = vintage({ ...lease, ticket: 120000, option: 'renew' }, 0, 0, 240000, 0, 0, 0, 1);
  const h = flows();
  for (let i = 1; i <= 36; i++) collectLease(q, x, h, i === 36 ? 0.375 : 0, 0.4, 0, false);
  expect(h.renewed).toBe(12000);
  const f = flows();
  collectLease(q, x, f, 0, 0.4, 0, false);
  expect(f).toMatchObject({ cured: 3750, rents: 1750, returned: 3000, renewed: 0, late: 11250 });
  for (let i = 0; i < 11; i++) collectLease(q, x, f, 0, 0.4, 0, false);
  expect(f).toMatchObject({ rents: 12750, returned: 3000, chargeOff: 11250, repo: 6750 });
  expect(x.investment).toBe(0);
});

it('rejects unsupported collateral, schedules, authority and credit changes on reload', () => {
  const s = openLease();
  play(s, 12);
  const saved = e.save(s);
  const edit = (change: (a: GameState) => void) => {
    const v = e.load(saved);
    change(v);
    expect(() => e.load(e.save(v))).toThrow();
  };
  expect(last(s).chargeOff).toBeGreaterThan(last(s).repo);
  edit((a) => (last(a).repo = last(a).chargeOff));
  edit((a) => (last(a).successor = 'new'));
  edit((a) => (need(desk(a).cohorts[0]).rent = 100000000));
  edit((a) => need(desk(a).cohorts[0]).units++);
  edit((a) => (need(desk(a).cohorts[0]).severity = 0));
  edit((a) => desk(a).seats++);
  edit((a) => need(desk(a).cohorts[0]).risk++);
  const b = e.load(saved);
  play(b);
  expect(last(b).recovered).toBe(last(s).repo);
});

it('classifies investment, principal, provision and the company financing fee once', () => {
  const s = openLease({ line: 'leasing', lease, route });
  sign(s, { entityOrders: [{ month: s.meta.monthIndex, id: 1, action: 'advance', amount: 2000000 }] });
  play(s, 4);
  const child = need(s.entityBooks?.children[0]);
  const cf = cashMovements(e.catalog, child.ledger, 16);
  expect(last(s)).toMatchObject({ opened: 15303959, fees: 76519, provision: 42484 });
  expect(cf.investing.loans).toBe(-15227440);
  expect(cf.adjustments).toMatchObject({ provision: 42484, other: 0 });
  const quote = need(e.businesses(s).cases[0]?.equipment);
  expect(quote.financing.fees).toBe(11250);
  for (const x of quote.methods) expect(x.inputs.funding).toBe((11250 * 12) / 15227440);
  play(s, 6);
  const f = last(s);
  expect(f.principal).toBeGreaterThan(0);
  const flow = cashMovements(e.catalog, child.ledger, f.month);
  expect(flow.investing.loans).toBe(
    f.fees - f.opened + f.principal + f.purchase + f.early + f.proceeds + f.recovered,
  );
  expect(flow.adjustments.provision).toBe(f.provision);
});

it('counts ordinary and dealer programs against one limit on both owner routes', () => {
  for (const line of ['equipment', 'leasing'] as const) {
    const s = openLease({ line, lease, route: partner });
    expect(e.programs(s).room).toBe(11);
    sign(s, { partners: { development: 'active' } });
    for (let i = 0; i < 30 && e.programs(s).room; i++) {
      const v = e.programs(s);
      if (v.offers.length)
        sign(s, {
          partnerActions: v.offers
            .slice(0, v.room)
            .map((x) => ({ kind: 'accept', offer: x.id, tiers: 1, cap: 1000 })),
        });
      play(s);
    }
    expect(supervisedPrograms(s)).toBe(12);
    expect(e.programs(s).programs).toHaveLength(11);
    const offer = need(e.programs(s).offers[0]);
    expect(e.submitDecisions(s, { partnerActions: [{ kind: 'accept', offer: offer.id, tiers: 1 }] }).ok).toBe(
      false,
    );
    sign(s, { business: { id: 1, month: s.meta.monthIndex, action: 'runoff' } });
    play(s);
    expect(e.programs(s).room).toBe(1);
    expect(e.compliance(s).partners.lentYear).toBeGreaterThan(0);
  }
});

it('refuses expired evidence and permits a fresh mandate after empty runoff', () => {
  for (const expires of [3, 9]) {
    const s = e.newGame(setup);
    play(s);
    sign(s, {
      business: {
        id: 1,
        month: 1,
        action: 'launch',
        terms: {
          line: 'equipment',
          route: partner,
          lease: { ...lease, vendor: { ...lease.vendor, expires } },
        },
      },
    });
    play(s, 12);
    expect(s.businesses.cases[0]?.status).toBe(expires === 3 ? 'refused' : 'runoff');
    expect(s.entityBooks?.leases).toBeUndefined();
    sign(s, { business: { id: 2, month: 13, action: 'launch', terms: { line: 'equipment', lease, route } } });
    play(s, 2);
    e.load(e.save(s));
  }
});

it('matches performing investment and prices a signed extension', () => {
  const s = openLease({ line: 'equipment', lease: { ...lease, option: 'renew' }, route });
  play(s, 12);
  const h = last(s),
    funded = h.stock - h.late - h.returned;
  const positions = need(s.bank.loans.equipment).positions;
  expect(positions.reduce((v, x) => v + x.amount, 0)).toBe(funded);
  const months = positions.reduce((v, x) => v + ((x.amount + x.residual) * x.months) / 2, 0) / funded;
  const expected = Math.round(
    (funded * (closingMatch(e.catalog, s).curve(months) + e.catalog.config.profit.optionLoan)) / 12,
  );
  for (const m of need(e.businesses(s).cases[0]?.equipment).methods) {
    expect(m.actual?.ftp).toBe(-expected);
    expect(m.curves.every((x) => x.disposal === 0 && x.life === 48)).toBe(true);
    compareBudget(e.catalog, m.inputs, m.curves);
  }
});

it('reconciles every pricing, stress and payback point to an independent allocated cash budget', () => {
  const study = leaseStudy(e.catalog);
  const checks = allocatedStudy(e.catalog, study);
  expect(checks.map((x) => [x.crossings, x.misses, x.sustained])).toEqual([
    [45, 2547, 23],
    [46, 2550, 20],
  ]);
  for (const p of study.paths) {
    compareBudget(e.catalog, p.inputs, p.curves);
    for (const x of checks) {
      const inputs = { ...p.inputs, overhead: x.overhead };
      compareBudget(e.catalog, inputs, leaseCurves(e.catalog, inputs));
    }
  }
});

it('reserves the final dealer slot across both orders in one pending decision', () => {
  const s = e.newGame(setup);
  play(s);
  sign(s, {
    partners: { development: 'active' },
    business: { id: 1, month: 1, action: 'launch', terms: { line: 'equipment', lease, route: partner } },
  });
  while (e.programs(s).room > 1 && s.meta.monthIndex < 30) {
    const v = e.programs(s);
    if (v.offers.length)
      sign(s, {
        partnerActions: v.offers
          .slice(0, v.room - 1)
          .map((x) => ({ kind: 'accept', offer: x.id, tiers: 1, cap: 1000 })),
      });
    play(s);
  }
  expect(e.programs(s).room).toBe(1);
  const commit = {
    entityOrders: [{ month: s.meta.monthIndex, id: 1, action: 'commit' as const, amount: 10000 }],
  };
  const accept = {
    partnerActions: [
      { kind: 'accept' as const, offer: need(e.programs(s).offers[0]).id, tiers: 1, cap: 1000 },
    ],
  };
  const copy = e.load(e.save(s));
  sign(s, commit);
  expect(e.submitDecisions(s, accept).ok).toBe(false);
  sign(copy, accept);
  expect(e.submitDecisions(copy, commit).ok).toBe(false);
  play(copy);
  expect(
    e.submitDecisions(copy, {
      entityOrders: [{ ...need(commit.entityOrders[0]), month: copy.meta.monthIndex }],
    }).ok,
  ).toBe(false);
  play(s);
  expect(supervisedPrograms(s)).toBe(12);
});

it('rebuilds the oldest 84-month renewal and subsequent workouts from a bounded packet', () => {
  const s = openLease({
    line: 'equipment',
    route,
    lease: { ...lease, months: 84, option: 'renew', vendor: { ...lease.vendor, expires: 250 } },
  });
  play(s, 146);
  const copy = e.load(e.save(s));
  const worker = e.loadForecast(e.forecastPacket(s));
  expect(desk(worker).evidence.length).toBeLessThan(desk(s).evidence.length);
  expect(e.forecast(worker, { months: 2 })).toEqual(e.forecast(copy, { months: 2 }));
  expect(desk(copy).cohorts.some((x) => x.option === 'purchase')).toBe(true);
});
