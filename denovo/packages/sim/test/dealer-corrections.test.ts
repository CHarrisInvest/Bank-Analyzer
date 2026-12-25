import { dealerCapital, dealerRoom, dealerStanding } from '../src/businesses/dealer';
import { positiveDealer } from '../bin/dealer-corrections';
import { fundedRamp } from '../src/businesses/dealer-funding';
import { expect, it } from 'vitest';
import { engine, sign, play } from '../bin/treasury';
import { openDealer } from '../bin/dealer';
import { openBroker, example } from '../bin/brokerage';
import { consensusPath, type GameState } from '../src/index';
import { dealerStudy } from '../src/businesses/dealer-economics';
const c = engine.catalog;
function need<T>(v: T | undefined | null) {
  if (v === undefined || v === null) throw Error('Missing dealer observation');
  return v;
}
const last = (s: GameState, i = 0) => need(s.entityBooks?.services?.desks[i]?.history.at(-1));
function shock(s: GameState, r: number) {
  const path = consensusPath(need(s.macro).outlook),
    values = path.values.slice(),
    l = c.macro.layout;
  values[(s.meta.monthIndex - path.start) * l.count + l.at.equityReturn] = r;
  engine.playAlong(s, { ...path, values }, 1);
}
function order(s: GameState, accepted: boolean, portable: number, existing?: number | null) {
  sign(s, {
    service: {
      month: s.meta.monthIndex,
      lines: [
        {
          id: 1,
          policy: { ...last(s).policy, mode: 'manual', growth: 100 },
          ...(existing !== undefined ? { linkedDeposits: 0 } : {}),
          delivery: {
            source: 2,
            provider: 'outside',
            authorized: true,
            release: true,
            consent: 0.5,
            portable,
            disputed: 0.25,
            accepted,
          },
        },
        ...(existing !== undefined ? [{ id: 2, policy: last(s, 1).policy, linkedDeposits: existing }] : []),
      ],
    },
  });
}
function prepared() {
  const s = openDealer();
  openBroker({ supervised: true, policy: example.policy, sweep: need(example.sweep) }, s);
  play(s, 7);
  order(s, false, 0.8);
  play(s);
  order(s, true, 0.8);
  play(s);
  return engine.save(s);
}
it('marks delivered securities exactly once and keeps elections separate', () => {
  const saved = prepared();
  const result = (portable: number, r: number) => {
    const s = engine.load(saved);
    order(s, true, portable);
    shock(s, r);
    const a = last(s),
      b = last(s, 1);
    if (portable) expect(a.movement).toBeDefined();
    return need(a.wealth).total + need(b.wealth).total;
  };
  const gap = (r: number) => result(0.8, r) - result(0, r);
  const flat = gap(0);
  expect(Math.abs(flat)).toBeLessThanOrEqual(2);
  expect(gap(-0.3)).toBe(flat);
  expect(gap(0.3)).toBe(flat);
});
it('settles exiting and continuing liens against their own marked proceeds', () => {
  const s = openDealer();
  play(s, 14);
  const prior = need(last(s).dealer);
  sign(s, { business: { action: 'runoff', id: 1, month: s.meta.monthIndex } });
  shock(s, -1);
  expect(last(s).dealer).toMatchObject({ paid: 0, charged: prior.margin, liquidated: 0, margin: 0 });
});
it('separates conditional economic payback from funding exhaustion', () => {
  const { paths } = dealerStudy(c.config, [8011546, 7862471]);
  const a = need(
    paths.find((p) => p.owned && p.quoted === 200 && p.capital === 50000000 && p.capacity === 200),
  );
  const funding = need(a.cases[2]?.funding);
  expect(funding.additionalEquity).toBeGreaterThan(0);
  expect(need(funding.shortfall).month).toBeLessThan(12);
  expect(funding.payback).toBeNull();
  expect(funding.conditionalPayback).toBeNull();
  const positive = positiveDealer([8011546, 7862471]);
  const standard = need(positive.find((p) => p.method === 'revenue' && p.price === 'standard'));
  expect(standard.crossings).toEqual([{ volume: 1459, before: -30451, after: 4077 }]);
  expect(standard.cases.at(-1)).toMatchObject({
    payback: 20,
    funding: { additionalEquity: 0, shortfall: null },
  });
  expect(positive.every((p) => p.cases.at(-1)?.payback === 20)).toBe(true);
});

// 2026-12-25, Stage 33: the loan origination provider fails in this seed's first month: $10,000, and customers put out. Before: 3287012, 5589147.
it('reserves the worse current file once and carries only the basic and sweep mandates', () => {
  const saved = prepared();
  const insured = ([null, 24000000, 0] as const).map((existing) => {
    const s = engine.load(saved);
    order(s, true, 0.8, existing);
    shock(s, -0.3);
    const a = last(s),
      b = last(s, 1);
    const positions = need(a.wealth).rows.filter((r) => r.inheritedLinks !== undefined);
    expect(positions.length).toBe(2);
    expect(positions.reduce((n, r) => n + r.additions, 0)).toBe(
      need(b.wealth).rows.reduce((n, r) => n + r.transfer, 0),
    );
    expect(positions.reduce((n, r) => n + r.stock, 0)).toBe(-33754736);
    const dep = s.bank.deposits;
    const id = c.deposits.findIndex((p) => p.id === 'sweep_brokerage');
    expect(dep.balance[id]).toBe(need(a.dealer).sweep + need(b.custody).sweep);
    expect(dep.sweepUninsured).toBe(need(a.wealth?.broker).uninsured + need(b.wealth?.broker).uninsured);
    expect(dep.interest[id]).toBe(need(a.dealerExpense) + need(b.custody).expense);
    const value = positions.reduce((n, r) => n + need(r.lot).insured, 0);
    const other = engine.load(engine.save(s));
    play(s);
    play(other);
    expect(engine.hash(s)).toBe(engine.hash(other));
    for (const h of [a, last(s)]) {
      for (const r of need(h.wealth).rows.filter((r) => r.inheritedLinks !== undefined)) {
        expect(r.lot).toMatchObject({
          crypto: 0,
          robo: 0,
          premium: 0,
          annuity: 0,
          margin: 0,
          options: 0,
          research: 0,
          data: 0,
        });
      }
    }
    expect(last(s).wealth?.inputs.broker?.existing).toBeNull();
    return value;
  });
<<<<<<< 9803f736c6099098c28fbc0dd4240c76cffa085e
  // 2026-12-25, Stage 34, repairs 1 and 2 (the reserve on loans one payment behind, all the interest a borrower owes): was 3287012, 5589147; with repair 1
  // alone 3287008, 5589145.
  expect(insured).toEqual([3287019, 5589150, 8142792]);
=======
  expect(insured).toEqual([3350518, 5622545, 8142792]);
>>>>>>> 25fecacddf65d208aa7c8a1c01c9ee5af72bc36b
});

it('funds sales out of proprietary resources net of obligations and catches a forged capital lock', () => {
  const s = openDealer();
  play(s, 10);
  const h = last(s),
    w = need(h.wealth),
    funds = need(w.inputs.broker?.owned);
  const r = dealerRoom(c.config, h, w);
  expect(need(h.dealer).draw).toBeGreaterThan(0);
  expect(need(funds.liquid) - need(h.dealer).draw - r.obligations).toBeGreaterThanOrEqual(
    c.config.dealer.minimum,
  );
  expect(r.obligations).toBe(
    h.fixed +
      h.shared +
      h.payroll +
      h.severance +
      h.termination +
      h.unitCost +
      h.step +
      w.payout +
      w.oversight +
      w.referrals,
  );
  const margin = need(h.dealer).margin;
  const eq = need(funds.equity) - r.obligations - w.reversal;
  expect(dealerCapital(c.config, eq, margin, w.claim, need(h.dealer).pending).excess).toBeGreaterThanOrEqual(
    0,
  );
  funds.liquid = r.obligations + c.config.dealer.minimum + 1;
  expect(dealerRoom(c.config, h, w).cash).toBe(1);
  funds.equity = c.config.dealer.minimum + r.obligations + w.reversal + w.claim + need(h.dealer).pending - 1;
  expect(dealerRoom(c.config, h, w)).toMatchObject({ ready: false, cash: 0 });
  const evidence = need(s.entityBooks?.services?.desks[0]?.wealthBasis?.at(-1)?.broker?.owned);
  Object.assign(evidence, funds);
  expect(() => engine.load(engine.save(s))).toThrow();
});

it('separates a conditional recovery from a funded one even when profit later reverses', () => {
  // $1,000 excess. A $1,100 commitment needs $100 more for capital,
  // despite positive group contribution and plenty of cash.
  const flow = (m: number) => ({
    profit: [60000, 60000, -30000, 10000, 10000][m - 1] ?? 0,
    standalone: 0,
    obligations: 110000,
    debit: 0,
    pending: 0,
    claim: 0,
  });
  const result = fundedRamp(
    c.config,
    { liquid: 25100000, equity: 25100000, debit: 0, claim: 0 },
    100000,
    5,
    flow,
  );
  expect(result).toMatchObject({
    additionalEquity: 10000,
    capitalMonth: 1,
    liquidityMonth: null,
    shortfall: { month: 1, liquidity: 0, capital: 10000 },
    firstRecovery: 2,
    conditionalPayback: 4,
    payback: null,
  });
});

// 2026-12-25, Stage 33: the loan origination provider fails in this seed's first month: $10,000, and customers put out. Before: 25216957, 2521695.
it('preserves both stressed lien pools through recovery, reload and a qualified exit', () => {
  const s = openDealer();
  play(s, 14);
  const open = need(last(s).dealer).margin;
  sign(s, { business: { action: 'runoff', month: s.meta.monthIndex, id: 1 } });
  shock(s, -0.95);
  const h = last(s),
    x = need(h.dealer);
<<<<<<< 9803f736c6099098c28fbc0dd4240c76cffa085e
  // 2026-12-25, Stage 34, repairs 1 and 2 (the reserve on loans one payment behind, all the interest a borrower owes): was 25216957 twice and 2521695;
  // with repair 1 alone 25217123 and 2521712.
  expect(x).toMatchObject({ paid: 25216854, charged: 54686328, liquidated: 25216854, interest: 0 });
  expect(x.paid + x.charged).toBe(open);
  expect(need(h.wealth).rows.reduce((n, r) => n + need(r.lot?.exitSale), 0)).toBe(2521685);
=======
  expect(x).toMatchObject({ paid: 25257720, charged: 54686328, liquidated: 25257720, interest: 0 });
  expect(x.paid + x.charged).toBe(open);
  expect(need(h.wealth).rows.reduce((n, r) => n + need(r.lot?.exitSale), 0)).toBe(2525772);
>>>>>>> 25fecacddf65d208aa7c8a1c01c9ee5af72bc36b
  const month = s.meta.monthIndex;
  const release = {
    month,
    action: 'transfer' as const,
    id: 1,
    counterparty: 'Recipient',
    clientConsent: true as const,
    successorQualified: true as const,
    cost: 100,
  };
  expect(engine.submitDecisions(s, { wealthTransfer: release }).ok).toBe(false);
  sign(s, {
    service: {
      month,
      lines: [
        {
          id: 1,
          policy: h.policy,
          receipt: { verified: true, cleared: true, paid: 100, chargedMonth: month - 1 },
        },
      ],
    },
  });
  const copy = engine.load(engine.save(s));
  for (const g of [s, copy]) {
    play(g);
    expect(last(g).dealer?.recovered).toBe(100);
    sign(g, { wealthTransfer: { ...release, month: g.meta.monthIndex } });
    play(g, 3);
    expect(g.entityBooks?.services?.desks[0]?.completed).toBeDefined();
    expect(last(g).wealth?.total).toBe(0);
  }
  expect(engine.hash(s)).toBe(engine.hash(copy));
});

it('preserves stressed delivery across the bounded worker window and the unaided funding stop', () => {
  const s = engine.load(prepared());
  order(s, true, 0.8);
  shock(s, -0.3);
  play(s); // Publish the next stochastic outlook after the forced month.
  const hash = engine.hash(s);
  expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)), { months: 3 })).toEqual(
    engine.forecast(s, { months: 3 }),
  );
  expect(engine.hash(s)).toBe(hash);
  play(s, 48);
  const d = need(s.entityBooks?.services?.desks[0]);
  expect(d.history.some((h) => h.unpaid > 0)).toBe(true);
  expect(need(dealerStanding(c, s, 1)).excess).toBeLessThan(0);
  expect(s.businesses.cases[0]?.status).toBe('suspended');
  expect(last(s).dealer?.draw).toBe(0);
  expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
  const packet = engine.loadForecast(engine.forecastPacket(s));
  expect(need(packet.entityBooks?.services?.desks[0]).history.length).toBeLessThan(d.history.length);
  expect(engine.forecast(packet, { months: 3 })).toEqual(engine.forecast(s, { months: 3 }));
});
