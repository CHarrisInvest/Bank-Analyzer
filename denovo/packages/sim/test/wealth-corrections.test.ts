import { expect, it } from 'vitest';
import { wealthContract } from '@denovo/config';
import { engine, play, sign } from '../bin/treasury';
import { network, partner, openWealth } from '../bin/wealth';
import { portableBook, reviewedBook, commissionQuotes } from '../bin/wealth-corrections';
import { openTrust, attach } from '../bin/trust';
import { providerWithdraws } from '../src/businesses/wealth';

function need<T>(v: T | undefined | null) {
  if (v === null || v === undefined) throw Error('Missing close');
  return v;
}
// 2026-12-25, Stage 33: the loan origination provider fails in this seed's first month: $10,000, and customers put out. Before: 21.42427337, 0.02827078.
it.each([0, 0.5, 1])('denominates six portable clients in households with large dollar share %s', (large) => {
  const s = portableBook(large, true);
  const d = need(s.entityBooks?.services?.desks[0]);
  const moved = d.history.filter((h) => h.moved > 0);
  expect(moved).toHaveLength(1);
  const h = need(moved[0]),
    w = need(h.wealth);
  expect(w.portable).toBeCloseTo(6, 8);
  const density = 1 - large + large / 24;
  expect(h.moved).toBeCloseTo(6 / density, 8);
  expect(w.cross).toBeCloseTo(h.cross * density, 8);
  // Identical household sources in each uncapped contest.
<<<<<<< 9803f736c6099098c28fbc0dd4240c76cffa085e
  // 2026-12-25, Stage 34, repairs 1 and 2 (the reserve on loans one payment behind, all the interest a borrower owes): was 21.42427337, 0.02827078; with
  // repair 1 alone 21.42425997, 0.02826952.
  expect(w.cross).toBeCloseTo(21.42421944, 6);
  expect(w.marketingWins).toBeCloseTo(0.02826955, 6);
=======
  expect(w.cross).toBeCloseTo(20.75205005, 6);
  expect(w.marketingWins).toBeCloseTo(0.02799626, 6);
>>>>>>> 25fecacddf65d208aa7c8a1c01c9ee5af72bc36b
  expect(w.attorney + w.cpa).toBeCloseTo(0.16201877, 6);
  expect(w.attorney + w.cpa + w.marketingWins).toBeCloseTo(h.referrals * density, 8);
  expect(w.newClients).toBeCloseTo(h.won * density, 8);
  expect(
    Math.abs(w.rows.reduce((sum, r) => sum + r.additions, 0) - Math.round(h.won * 25000000)),
  ).toBeLessThanOrEqual(1);
  expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
});
it('ends payback at the last authorized service month', () => {
  const s = openWealth('networking', undefined, partner, { ...network, expires: 18 });
  play(s, 5);
  const economics = need(engine.businesses(s).cases[0]?.economics);
  const r = need(economics.curves.find((x) => x.price === 'standard' && x.cost === 1));
  expect(r.cases.map((x) => x.payback)).toEqual([null, null, null]);
  expect(r).toMatchObject({ available: true, paybackMonths: 1 });
  play(s);
  for (const curve of need(engine.businesses(s).cases[0]?.economics).curves)
    expect(curve).toMatchObject({ available: false, paybackMonths: 0, attainable: false });
  play(s);
  expect(s.businesses.cases[0]?.status).toBe('suspended');
});
it('excludes early fund charges and keeps pre-commissioning awards in advice only', () => {
  const q = commissionQuotes();
  expect(q.early).toMatchObject({ fundReady: false, capacityGap: 786667 });
  expect(q.ready).toMatchObject({ fundReady: true, capacityGap: 903333 });
  expect(q.early?.cases).toEqual(q.advice?.cases);
  expect(q.early?.cases.map((x) => x.payback)).toEqual([11, 6, 4]);
  expect(q.ready?.cases.map((x) => x.payback)).toEqual([9, 5, 4]);
});
it('shares finite switches between referrals, portable clients and competitive awards', () => {
  const s = portableBook(1, false);
  const h = need(s.entityBooks?.services?.desks[0]?.history.find((x) => x.moved));
  const w = need(h.wealth);
  expect(h.portable).toBe(6);
  expect(w.portable).toBeGreaterThan(0);
  expect(w.portable).toBeLessThan(6);
  expect(w.portable * 24).toBeCloseTo(h.moved, 8);
  expect(h.won).toBeLessThanOrEqual(h.room + 1e-8);
  expect(w.cross + w.portable + w.marketingWins + w.attorney + w.cpa).toBeLessThanOrEqual(
    w.newClients + 1e-8,
  );
});
it('lets the outside provider terminate at review before stated expiry without a bank instruction', () => {
  const s = reviewedBook(10000000000);
  expect(s.businesses.cases[0]?.status).toBe('effective');
  const d = need(s.entityBooks?.services?.desks[0]);
  const due = need(d.history.at(-1)?.wealth);
  expect(due.claim).toBe(10212);
  const view = need(engine.businesses(s).cases[0]);
  expect(view.wealth?.providerWithdrawal).toBe(true);
  expect(view.constraints.intake).toBe(false);
  expect(view.economics?.curves[0]).toMatchObject({ available: false, attainable: false });
  const copy = engine.load(engine.save(s));
  const packet = engine.loadForecast(engine.forecastPacket(s));
  expect(engine.forecast(packet, { months: 2 })).toEqual(engine.forecast(s, { months: 2 }));
  play(s);
  play(copy);
  expect(engine.hash(s)).toBe(engine.hash(copy));
  expect(s.businesses.cases[0]?.status).toBe('runoff');
  expect(d.exit).toBe(16);
  const h = need(d.history.at(-1)),
    w = need(h.wealth);
  expect(h).toMatchObject({ won: 0, termination: 167838, payout: 0, authority: false });
  expect(w).toMatchObject({
    providerTerminated: true,
    providerAssets: 2348109136,
    managed: 0,
    billed: 0,
    income: -102,
    claim: 0,
    cash: 10110,
    due: due.claim,
  });
  expect(w.rows.reduce((n, r) => n + r.opening, 0)).toBe(due.providerAssets);
  expect(
    engine.statements(s, { span: 'month' }).schedules?.lines.find((l) => l.line === 'RI 5.d.(1)')?.amount,
  ).toBe(-102);
  expect(s.businesses.events.filter((e) => e.message.includes('terminated networking'))).toHaveLength(1);
  expect(
    engine.submitDecisions(s, { business: { action: 'restart', month: s.meta.monthIndex, id: 1 } }).ok,
  ).toBe(false);
  play(s, 57);
  expect(d.history.filter((x) => x.termination)).toHaveLength(1);
  expect(d.history.filter((x) => x.wealth?.providerTerminated)).toHaveLength(1);
  expect(d.completed).toBe(61);
  expect(d.history.at(-1)?.wealth?.total).toBe(0);
  expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
  const corrupt = engine.load(engine.save(s));
  need(corrupt.entityBooks?.services?.desks[0]?.history[4]?.wealth).providerTerminated = false;
  expect(() => engine.load(engine.save(corrupt))).toThrow();
});
it('binds review terms to the signed minimum and delays review until the prior close', () => {
  const review = { afterMonths: 4, minimumAssets: 2571072566 };
  const t = { ...network, network: { ...need(network.network), review } };
  expect(wealthContract.safeParse(t).success).toBe(true);
  for (const bad of [
    { ...review, minimumAssets: 0 },
    { ...review, minimumAssets: 1.1 },
    { ...review, afterMonths: 0 },
    { ...review, extra: 1 },
  ])
    expect(wealthContract.safeParse({ ...t, network: { ...t.network, review: bad } }).success).toBe(false);
  expect(providerWithdraws(t, 11, 15, 0)).toBe(false);
  expect(providerWithdraws(t, 11, 16, review.minimumAssets - 1)).toBe(true);
  expect(providerWithdraws(t, 11, 16, review.minimumAssets)).toBe(false);
  expect(providerWithdraws(t, 11, 17, 0)).toBe(false);
  const s = reviewedBook(review.minimumAssets);
  play(s, 3);
  expect(s.businesses.cases[0]?.status).toBe('effective');
  expect(need(s.entityBooks?.services?.desks[0]?.history.at(-1)?.wealth).billed).toBeGreaterThan(0);
  const corrupt = engine.load(engine.save(s));
  need(corrupt.businesses.cases[0]?.terms.wealth?.network?.review).minimumAssets++;
  expect(() => engine.load(engine.save(corrupt))).toThrow();
});
it('settles a concurrent bank exit once and reverses the residual claim on disruption', () => {
  const s = reviewedBook(10000000000);
  sign(s, { business: { action: 'runoff', month: s.meta.monthIndex, id: 1 } });
  s.incidents.tail = 2;
  play(s, 4);
  const d = need(s.entityBooks?.services?.desks[0]);
  expect(d.history.filter((x) => x.termination)).toHaveLength(1);
  expect(d.history[4]?.wealth).toMatchObject({
    providerTerminated: true,
    reversal: 10212,
    income: -10212,
    cash: 0,
    managed: 0,
  });
});
it('preserves shared households, separate vehicles and claims through a provider withdrawal and consented successor', () => {
  const s = openTrust();
  attach(s, 'collective');
  openWealth('privateBanking', s);
  openWealth('networking', s, partner, {
    ...network,
    network: { ...need(network.network), review: { afterMonths: 6, minimumAssets: 100000000000 } },
  });
  play(s, 6);
  const desks = need(s.entityBooks?.services).desks;
  const trust = need(desks[0]),
    privateBank = need(desks[1]),
    provider = need(desks[2]);
  const t = () => need(trust.history.at(-1)?.trust);
  const bank = () => need(privateBank.history.at(-1)?.wealth);
  const outside = () => need(provider.history.at(-1)?.wealth);
  expect(t().collective).toBeGreaterThan(0);
  expect(outside().providerAssets).toBeGreaterThan(0);
  expect(bank().managed).toBeGreaterThan(0);
  const segment = need(engine.customers(s).kinds.find((x) => x.id === 'wealth'));
  expect(segment.wealth?.accounts).toBe(bank().accounts);
  expect(segment.trust?.accounts).toBe(t().accounts);
  expect(segment.wealth?.linked).toBe(bank().linked);
  expect(bank().linked).toBeGreaterThan(0);
  expect(outside().linked).toBeGreaterThan(0);
  const pool = need(s.entityBooks?.services?.markets.find((p) => p.pool === 'wealth'));
  expect(pool.awards).toHaveLength(3);
  expect(pool.ai + pool.outside + pool.unserved + pool.awards.reduce((n, r) => n + r.stock, 0)).toBeCloseTo(
    pool.tam,
    7,
  );
  const report = engine.statements(s, { span: 'month' }).schedules;
  expect(report?.wealth).toMatchObject({
    managed: bank().managed,
    providerAssets: outside().providerAssets,
    claim: outside().claim + bank().claim,
  });
  expect(report?.rcT?.managed).toBe(t().managed);
  const before = outside().providerAssets;
  s.incidents.tail = 2;
  const copy = engine.load(engine.save(s));
  play(s, 3);
  play(copy, 3);
  expect(engine.hash(copy)).toBe(engine.hash(s));
  expect(provider.exit).toBeDefined();
  expect(provider.history[6]?.wealth?.rows.reduce((n, r) => n + r.opening, 0)).toBe(before);
  expect(provider.history[6]?.wealth?.providerTerminated).toBe(true);
  expect(privateBank.history.at(-3)?.wealth?.billed).toBe(0);
  expect(trust.history.at(-3)?.trust?.billed).toBe(0);
  sign(s, { business: { action: 'runoff', month: s.meta.monthIndex, id: privateBank.id } });
  play(s);
  const transfer = {
    id: privateBank.id,
    month: s.meta.monthIndex,
    action: 'transfer',
    counterparty: 'successor',
    cost: 0,
    clientConsent: true,
    successorQualified: true,
  } as const;
  expect(engine.submitDecisions(s, { wealthTransfer: { ...transfer, id: provider.id } }).ok).toBe(false);
  const prior = bank().total;
  expect(prior).toBeGreaterThan(0);
  sign(s, { wealthTransfer: transfer });
  const continuing = engine.load(engine.save(s));
  play(s);
  play(continuing);
  expect(engine.hash(continuing)).toBe(engine.hash(s));
  expect(bank().rows.reduce((n, r) => n + r.transfer, 0)).toBe(prior);
  expect(bank().managed).toBe(0);
  expect(t().collective).toBeGreaterThan(0);
  expect(outside().providerAssets).toBeGreaterThan(0);
  expect(outside().billed).toBe(0);
});
it('limits the quote to the unresolved provider review and carries it through a bounded packet', () => {
  const s = reviewedBook(100000000000, 50);
  const d = need(s.entityBooks?.services?.desks[0]);
  const packet = engine.loadForecast(engine.forecastPacket(s));
  expect(need(packet.entityBooks?.services?.desks[0]).history.length).toBeLessThan(d.history.length);
  expect(engine.forecast(packet, { months: 3 })).toEqual(engine.forecast(s, { months: 3 }));
  const copy = engine.load(engine.save(s));
  play(s);
  play(copy);
  expect(d.exit).toBe(d.paid + 51);
  expect(engine.hash(s)).toBe(engine.hash(copy));
  const pending = openWealth('networking', undefined, partner, {
    ...network,
    network: { ...need(network.network), review: { afterMonths: 6, minimumAssets: 1 } },
  });
  play(pending, 4);
  const before = need(engine.businesses(pending).cases[0]?.economics);
  expect(before.curves[0]).toMatchObject({ paybackMonths: 2 });
  expect(before.curves.flatMap((r) => r.cases).every((x) => x.payback === null || x.payback <= 2)).toBe(true);
  play(pending, 2);
  expect(engine.businesses(pending).cases[0]?.economics?.curves[0]).toMatchObject({ paybackMonths: 120 });
});
