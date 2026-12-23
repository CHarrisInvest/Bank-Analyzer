import { expect, it } from 'vitest';
import fc from 'fast-check';
import {
  bankConfig as cfg,
  businessCommandSchema,
  correspondentSchema,
  DECISION_AREAS,
  serviceConfig,
  type BusinessTerms,
} from '@denovo/config';
import { engine, sign, play, opening, desk, row, terms, notices, line, example } from '../bin/correspondent';
import { clearBanks, deposit, product } from '../src/businesses/correspondent';
import { lateShares } from '../src/game/policy';
import { bankInputs } from '../src/corporate/ratings';
import { segmentUninsured } from '../src/bank/deposit-book';
import { leafOf } from '../src/accounting/coa';
import { periodRecord } from '../src/accounting/ledger';
import { setup } from '../bin/servicing';
import { delegationDigest, type GameState } from '../src/index';

const c = engine.catalog;
const i = c.loans.findIndex((p) => p.id === product),
  j = c.deposits.findIndex((p) => p.id === deposit);
const get = <T>(x: T | undefined | null) => {
  if (x === null || x === undefined) throw Error('Missing domestic file');
  return x;
};
const statement = (s: GameState) => get(row(s)?.interbank);
function start(n = 4, t = terms) {
  const s = opening(t);
  play(s, n);
  return s;
}
const mandate = get(terms.correspondent);
it('requires explicit domestic terms and registration, keeps five billion advisory, activation unfunded', () => {
  expect(correspondentSchema.safeParse({ ...cfg.correspondent, weight: 0 }).success).toBe(false);
  expect(correspondentSchema.safeParse({ ...cfg.correspondent, extra: 0 }).success).toBe(false);
  const launch = { month: 1, id: 1, action: 'launch' as const, terms };
  expect(
    businessCommandSchema.safeParse({
      ...launch,
      terms: { ...terms, correspondent: { ...mandate, domestic: false } },
    }).success,
  ).toBe(false);
  const s = engine.newGame(setup);
  play(s);
  sign(s, { business: launch });
  play(s, 9);
  const b = get(s.businesses.cases[0]);
  expect(b.earliest).toBe(Math.max(...b.reviews.map((r) => r.due), Number(b.filed)) + 6);
  expect(b.status).toBe('expired');
  sign(s, { business: { action: 'renew', month: 10, id: 1 } });
  play(s);
  expect(s.businesses.cases[0]?.status).toBe('effective');
  expect(engine.businesses(s).cases[0]?.correspondent?.recommended).toBe(false);
  expect(desk(s)).toBeUndefined();
  expect(s.bank.deposits.balance[j]).toBe(0);
  expect(s.bank.loans.grid.interbank).toBeUndefined();
});
it('rejects a declined contract, pending Buy creates neither principal nor income', () => {
  const refused = opening({ ...terms, correspondent: { ...mandate, accepted: false } });
  expect(refused.businesses.cases[0]?.status).toBe('refused');
  engine.load(engine.save(refused));
  const buy = opening({
    ...terms,
    route: {
      mode: 'buy',
      priceCents: 100000,
      incomingBookCents: 5000000,
      integrationCents: 5000,
      integrationRisk: 0.1,
      seller: 'other',
    },
  });
  expect(buy.businesses.cases[0]?.status).toBe('marketplace');
  expect(desk(buy)).toBeUndefined();
});
it('ties each bank, gross cash, service, floating rates, reserves and risk weights by hand', () => {
  const s = start(),
    x = statement(s);
  expect(x).toMatchObject({
    won: 2,
    dueTo: 50000000,
    dueFrom: 10000000,
    drawn: 8000000,
    unused: 12000000,
    rate: 0.0233,
    interest: 25866,
    earned: 28584,
    transactions: 400,
    cost: 40000,
    net: 32054450,
    settled: 32354450,
  });
  expect(row(s)).toMatchObject({ revenue: 300000, payout: 15000, unitCost: 20000 });
  const r = periodRecord(s.bank.ledger, 15);
  for (const [code, value] of Object.entries({ '2175': -50000000, '1130': 10000000, '1475': 8000000 })) {
    expect(r.closing[leafOf(c.chart, code)]).toBe(value);
  }
  expect(r.activity[leafOf(c.chart, '5165')]).toBe(48542);
  expect(r.activity[leafOf(c.chart, '4215')]).toBe(-28584);
  expect(s.bank.loans.allowance[i]).toBe(800);
  expect(s.bank.loans.unfunded[i]).toBe(1200);
  expect(s.bank.loans.provision[i]).toBe(2000);
  expect(s.bank.capital?.items).toEqual(
    expect.arrayContaining([
      { id: 'dueFrom', exposure: 10000000, weight: 0.2 },
      { id: 'loan:' + product, exposure: 8000000, weight: 0.2 },
      { id: 'commitment:' + product, exposure: 2400000, weight: 0.2, offBalance: true },
    ]),
  );
  expect(segmentUninsured(c, s.bank.deposits, c.wholesaleSegment)).toBeGreaterThanOrEqual(x.dueTo);
  expect(x.mirror).toMatchObject({
    asset: x.dueTo,
    deposit: x.dueFrom,
    borrowing: x.drawn,
    commitment: x.unused,
    cash: -x.net,
  });
});
it('blocks settlement, honors concurrent draws and withdrawals, charges off both claims without netting and rejects excess receipts', () => {
  const s = start();
  notices(s, {
    recall: true,
    notices: [
      { id: 1, status: 'blocked' },
      { id: 2, status: 'draw' },
    ],
  });
  expect(statement(s)).toMatchObject({ available: 0, dueFrom: 5000000, returned: 5000000, blocked: 9000000, impaired:0 });
  const grid = s.bank.loans.grid;
  const byFamily = new Map<string, number>();
  c.loans.forEach((p, ix) => {
    const size = grid.tiers * grid.buckets;
    const amount = grid.balance.slice(size * ix, size * (ix + 1)).reduce((a, b) => a + b, 0);
    if (amount) byFamily.set(p.family, (byFamily.get(p.family) ?? 0) + amount);
  });
  const peers = byFamily.get('specialty') ?? 0;
  byFamily.set('specialty', peers + statement(s).drawn);
  const ratings = bankInputs(c, s);
  expect(ratings.businesses).toBe(byFamily.size);
  expect(ratings.concentration).toBe(Math.max(...byFamily.values()) / get(s.summaries.at(-1)).loans);
  const family = Number(c.loanFamily[i]);
  const prior = structuredClone(s);
  delete prior.bank.loans.grid.interbank;
  const late = Number(lateShares(c, prior).byFamily[family]) * peers;
  expect(lateShares(c, s).byFamily[family]).toBeCloseTo(late / (peers + statement(s).drawn), 10);
  notices(s, {
    recall: false,
    notices: [
      { id: 1, status: 'failed' },
      { id: 2, status: 'withdraw' },
    ],
  });
  expect(statement(s)).toMatchObject({
    charged: 4000000,
    written: 5000000,
    withdrawn: 25000000,
    payable:25000000,
    returned: 0,
    recovered: 0,
  });
  expect(s.bank.loans.chargedOff[i]).toBe(4000000);
  expect(() =>
    notices(s, {
      recall: false,
      notices: [{ id: 1, status: 'receipt', chargedMonth: 17, verified: true, receipt: 4000001 }],
    }),
  ).toThrow();
  notices(s, {
    recall: false,
    notices: [{ id: 1, status: 'receipt', chargedMonth: 17, verified: true, receipt: 70000 }],
  });
  expect(s.bank.loans.recovered[i]).toBe(70000);
  expect(statement(s).banks.find((x) => x.id === 1)?.claim).toBe(3930000);
  expect(() =>
    notices(s, {
      recall: false,
      notices: [{ id: 1, status: 'receipt', chargedMonth: 17, verified: true, receipt: 70000 }],
    }),
  ).toThrow();
  play(s);
  expect(s.bank.loans.recovered[i]).toBe(0);
});
it('conserves principal, limits and gross settlements through a stressed run and competing capacity', () => {
  const s = start(),
    b = get(s.businesses.cases[0]),
    h = get(row(s)),
    old = statement(s);
  fc.assert(
    fc.property(fc.integer({ min: 0, max: 50000000 }), fc.boolean(), fc.boolean(), (capacity, run, blocked) => {
      const x = clearBanks(c, b, { ...h, month: 16, opening: 2 }, old.banks, {
        ...old.input,
        capacity,
        run,
        stress: 0.4,
        orders: { recall: true, notices: blocked ? [{ id: 1, status: 'blocked' }] : [] },
      });
      expect(x.dueTo).toBe(old.dueTo + x.received - x.withdrawn);
      expect(x.dueFrom).toBe(old.dueFrom + x.placed - x.returned);
      expect(x.drawn).toBe(old.drawn + x.draw - x.paid);
      expect(x.unused + x.drawn).toBe(x.banks.reduce((n, r) => n + r.limit, 0));
      expect(x.received).toBeLessThanOrEqual(capacity);
      if (run && !blocked)
        expect(x).toMatchObject({
          dueTo: 0,
          withdrawn: 50000000,
          draw: 12000000,
          unused: 0,
          returned: 10000000,
        });
    }),
  );
});
it('interrupts intake on prior watch, lets verified cures settle and stops on missing review', () => {
  const s = start();
  notices(s, { recall: false, notices: [{ id: 1, status: 'watch' }] });
  expect(statement(s).impaired).toBe(9000000);
  expect(Number(s.bank.loans.allowance[i])).toBeGreaterThan(360000);
  notices(s, { recall: false, notices: [{ id: 1, status: 'current' }] });
  expect(statement(s)).toMatchObject({ won: 0, impaired: 0 });
  expect(statement(start(5, { ...terms, correspondent: { ...mandate, reviewed: false } })).stock).toBe(0);
});
it.each<BusinessTerms['route']>([
  { mode: 'partner', counterparty: 'domestic', bankShare: 0.7, setupCents: 10000 },
  {
    mode: 'liftout',
    producers: 1,
    rampMonths: 2,
    signingCents: 10000,
    guaranteesCents: 20000,
    portableClients: 10,
    attrition: 0.2,
    disputeRisk: 0.25,
  },
])('requires own controls and pays one share or one portable tender on $mode', (route) => {
  const s = start(7, { ...terms, route }),
    h = get(row(s));
  expect(h.team.producers).toBeGreaterThan(0);
  expect(h.stock).toBeGreaterThan(0);
  if (route.mode === 'partner') expect(h.revenue).toBe(Math.round(h.gross * 0.7));
  else expect(desk(s)?.history.reduce((n, r) => n + r.moved, 0)).toBe(6);
});
it('isolates styles, set-all, manual override and interrupted forecast packets', () => {
  const s = start(8);
  sign(s, { style: 'chair' });
  play(s);
  expect(row(s)?.policy.mode).toBe('delegated');
  sign(s, { modes: Object.fromEntries(DECISION_AREAS.map((k) => [k, 'policy'])) });
  play(s);
  expect(row(s)?.policy.mode).toBe('policy');
  const service = {
    month: s.meta.monthIndex,
    lines: [
      { id: 1, policy: { ...serviceConfig.defaults, producers: 0 }, interbank: { notices: [], recall: true } },
    ],
  };
  const hash = engine.hash(s),
    preview = engine.previewService(s, service, { months: 2 });
  expect(engine.hash(s)).toBe(hash);
  sign(s, { service });
  expect(engine.submitDecisions(s, { service }).ok).toBe(false);
  const copy = engine.load(engine.save(s));
  expect(engine.forecast(engine.loadForecast(engine.forecastPacket(copy)), { months: 2 })).toEqual(
    preview.forecast,
  );
  play(s);
  play(copy);
  expect(engine.hash(copy)).toBe(engine.hash(s));
  expect(row(s)?.queue).toBeGreaterThan(0);
  expect(row(s)?.revenue).toBe(0);
  expect(statement(s).dueFrom).toBe(0);
  expect(s.changes.some((x) => x.control === 'business.correspondent_banking.service')).toBe(true);
  sign(s, { style: 'chair' });
  play(s);
  expect(delegationDigest(s).some((x) => x.control === 'business.correspondent_banking.service')).toBe(true);
});
it('retains credit after accepted service transfer, discharges after maturity and protects bounded continuation', () => {
  const s = start(12);
  sign(s, { business: { id: 1, action: 'runoff', month: 24 } });
  play(s);
  notices(s, { recall: true, notices: [], successor: { name: 'survivor', accepted: true } });
  expect(statement(s).stock).toBe(0);
  expect(statement(s).unused).toBeGreaterThan(0);
  expect(desk(s)?.completed).toBeUndefined();
  play(s, 32);
  expect(desk(s)?.completed).toBeDefined();
  const packet = engine.loadForecast(engine.forecastPacket(s));
  expect(get(desk(packet)).history.length).toBeLessThan(get(desk(s)).history.length);
  expect(engine.forecast(packet, { months: 2 })).toEqual(engine.forecast(s, { months: 2 }));
  const copy = engine.load(engine.save(s));
  play(copy, 2);
  play(s, 2);
  expect(engine.hash(copy)).toBe(engine.hash(s));
  statement(s).mirror.cash++;
  expect(() => engine.load(engine.save(s))).toThrow();
});
it('keeps a discharged desk in step with the policy rate, posting nothing', () => {
  const s = start(12);
  sign(s, { business: { id: 1, action: 'runoff', month: 24 } });
  play(s);
  notices(s, { recall: true, notices: [], successor: { name: 'survivor', accepted: true } });
  play(s, 32);
  expect(desk(s)?.completed).toBeLessThan(s.meta.monthIndex);
  for (const target of [0.02, 0.055]) {
    const before = statement(s).lending,
      cash = s.bank.ledger.balances[leafOf(c.chart, cfg.correspondent.asset)];
    // This economy is frozen, so the rates stay where the test puts them.
    s.rates = { ...s.rates, fedFunds: target };
    play(s, 2);
    const x = statement(s);
    expect(Math.sign(x.lending - before)).toBe(Math.sign(target - 0.0363));
    expect(s.bank.loans.grid.interbank).toMatchObject({ rate: x.lending, placement: x.placement, balance: 0, unused: 0, dueFrom: 0 });
    expect(s.bank.ledger.balances[leafOf(c.chart, cfg.correspondent.asset)]).toBe(cash);
    expect(s.bank.deposits.balance[j]).toBe(0);
    expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
  }
});
it('compares actual overhead, four reporting windows and independent sustained paybacks through every price', () => {
  const x = example();
  expect(x.reports).toHaveLength(2);
  expect(x.evidence.every((r) => r.line?.name === line)).toBe(true);
  expect(x.grid.count).toBe(1152);
  expect(x.grid.misses).toBeGreaterThan(0);
  expect(x.grid.sustained).toBeGreaterThan(0);
  expect(x.methods.every((m) => m.curves?.every((x) => x.first === null))).toBe(true);
});
it('suspends during settlement failure and requires explicit fresh consent after recovery', () => {
  const s = start();
  s.incidents.tail = 1;
  play(s);
  expect(s.businesses.cases[0]?.status).toBe('suspended');
  expect(row(s)?.revenue).toBe(0);
  expect(statement(s).available).toBe(0);
  expect(statement(s).cost).toBe(50000);
  s.incidents.tail = 0;
  play(s);
  expect(s.businesses.cases[0]?.status).toBe('suspended');
  sign(s, { business: { action: 'restart', id: 1, month: s.meta.monthIndex } });
  notices(s, {
    recall: true,
    notices: [
      { id: 1, status: 'current' },
      { id: 2, status: 'current' },
    ],
  });
  expect(s.businesses.cases[0]?.status).toBe('effective');
  expect(statement(s).returned).toBe(10000000);
});
it('reviews conversion independently and refuses double funding while the old book is open', () => {
  const s = start(8);
  sign(s, {
    business: {
      action: 'convert',
      month: 20,
      id: 1,
      counterparty: 'provider',
      bankShare: 0.7,
      setupCents: 10000,
    },
  });
  play(s);
  expect(s.businesses.cases[0]?.status).toBe('runoff');
  expect(row(s)?.won).toBe(0);
  expect(engine.businesses(s).cases[0]?.economics?.sale.availableProceeds).toBe(0);
  expect(s.businesses.cases[1]?.terms.correspondent).toEqual(mandate);
  const lead = get(s.businesses.cases[1]?.earliest);
  expect(lead).toBeGreaterThanOrEqual(23);
  play(s, lead - 20);
  expect(
    engine.submitDecisions(s, {
      entityOrders: [{ month: s.meta.monthIndex, id: 2, action: 'commit', amount: 10000 }],
    }).ok,
  ).toBe(false);
  engine.load(engine.save(s));
});
it('preserves active long history across bounded packets and a signed recall after recovery', () => {
  const s = start(47);
  expect(statement(s).drawn).toBeGreaterThan(0);
  sign(s, {
    service: {
      month: s.meta.monthIndex,
      lines: [{ id: 1, policy: get(desk(s)).policy, interbank: { recall: true, notices: [] } }],
    },
  });
  const bounded = engine.loadForecast(engine.forecastPacket(s));
  expect(get(desk(bounded)).history.length).toBeLessThan(get(desk(s)).history.length);
  expect(engine.forecast(bounded, { months: 3 })).toEqual(engine.forecast(s, { months: 3 }));
  const copy = engine.load(engine.save(s));
  play(copy, 3);
  play(s, 3);
  expect(engine.hash(copy)).toBe(engine.hash(s));
});
