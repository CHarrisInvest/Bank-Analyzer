import { expect, it } from 'vitest';
import fc from 'fast-check';
import { ablOrders, bankConfig, type AblOrders } from '@denovo/config';
import { contract, desk, engine, notices, opening, play, row, sign } from '../bin/abl';
import { corrections } from '../bin/abl-corrections';
import { afterHaircut, basis, borrowingBase, clearAbl } from '../src/businesses/abl';
import { debit, credit, entriesBetween, post } from '../src/accounting/ledger';
import { leafOf } from '../src/accounting/coa';
import { postMortemView } from '../src/game/failure-views';
import { cents } from '../src/core/money';
import type { GameState } from '../src/index';

type Notice = AblOrders['notices'][number];
function need<T>(value: T | undefined) {
  if (value === undefined) throw Error('Missing ABL fixture');
  return value;
}
const send = (s: GameState, n: Notice) => notices(s, { notices: [n] });
const statement = (s: GameState) => need(row(s)?.abl);
const file = (s: GameState) => need(statement(s).book.lines.find(f => f.id === 1));
const tender = { id: 1, failedAt: 27, verified: true, status: 'liquidate', proceeds: 56971104 } as const;
const repair = { id: 1, failedAt: 27, verified: true, status: 'review', collateral: 'verified' } as const;
const discharge = { id: 1, failedAt: 27, verified: true, status: 'discharge' } as const;
let current: ReturnType<typeof engine.save> | undefined;
let failed: ReturnType<typeof engine.save> | undefined;
function active() {
  if (!current) {
    const s = opening();
    // A month sooner since the review of Phase 9 (2.5): held inside its board's floor the bank opens its first line in month 20, not 21. The file is the
    // same to the cent a month earlier, so every month in these tests is one less and no amount has changed.
    play(s, 15);
    current = engine.save(s);
  }
  return engine.load(current);
}
function junior() {
  if (!failed) {
    const s = active();
    send(s, { id: 1, status: 'failed', collateral: 'junior' });
    failed = engine.save(s);
  }
  return engine.load(failed);
}
function refuse(s: GameState, n: Notice) {
  const hash = engine.hash(s);
  const service = { month: s.meta.monthIndex, lines: [{ id: 1, policy: need(desk(s)).policy, abl: { notices: [n] } }] };
  expect(engine.submitDecisions(s, { service }).ok).toBe(false);
  expect(engine.hash(s)).toBe(hash);
}

it('reconciles immediate, interrupted and repriced verified sales with real cash, ACL and principal', () => {
  const { failure, paths, repriced } = corrections();
  expect(failure).toMatchObject({ claim: 56971104, charged: 56971104, cash: 0, frozen: 73028896 });
  expect(paths[0]?.tender).toMatchObject({ month: 28, cash: 56971104, entries: 1, allowance: -56971104 });
  expect(paths[1]?.tender).toMatchObject({ claim: 56971104, proceedsAt: 28, verificationAt: 28, audit: false, entries: 0 });
  expect(paths[1]?.next).toMatchObject({ month: 29, cash: 56971104, audit: true, allowance: -56971104, claim: 0, entries: 1 });
  expect(paths[1]?.final).toMatchObject({ discharged: 73028896, entries: 0 });
  expect(repriced).toMatchObject({ marked: 60000072, eligible: 55200066, available: 26772032, recovery: 46920056,
    settled: { month: 30, cash: 46920056, allowance: -46920056 }, after: { cash: 0 } });
});

it.each(['junior', 'unowned', 'disputed', 'auditFailed'] as const)('preserves claims until a dated review clears %s', collateral => {
  const s = active();
  send(s, { id: 1, status: 'failed', collateral });
  send(s, tender);
  play(s);
  expect(file(s)).toMatchObject({ estate: tender.proceeds, defect: collateral, proceedsAt: 28 });
  expect(statement(s).recovered).toBe(0);
  send(s, discharge);
  expect(statement(s)).toMatchObject({ discharged: 73028896, frozen: 0, recovered: 0, estate: tender.proceeds });
  send(s, repair);
  expect(statement(s)).toMatchObject({ recovered: tender.proceeds, estate: 0 });
  expect(statement(s).book.lines.some(f => f.id === 1)).toBe(false);
  engine.load(engine.save(s));
});

it('invalidates an earlier correction on new adverse evidence without losing the tender', () => {
  const s = junior();
  send(s, { ...tender, collateral: 'verified', hold: true });
  send(s, { id: 1, status: 'review', failedAt: 27, collateral: 'unowned' });
  expect(file(s).verificationAt).toBeUndefined();
  expect(file(s)).toMatchObject({ defect: 'unowned', estate: 56971104, proceedsAt: 28 });
  play(s);
  expect(statement(s).recovered).toBe(0);
  send(s, repair);
  expect(statement(s).recovered).toBe(56971104);
  refuse(s, tender);
  refuse(s, repair);
});

it('keeps a signed correction over a platform outage, bounded forecast, saved continuation and runoff', () => {
  const s = junior();
  sign(s, { business: { month: 28, id: 1, action: 'runoff' } });
  s.incidents.tail = 1;
  send(s, { ...tender, collateral: 'verified' });
  expect(engine.businesses(s).cases[0]?.abl?.files[0]?.settlement).toMatchObject({ verificationAt: 28, proceedsAt: 28, claim: 56971104 });
  s.incidents.tail = 0;
  const hash = engine.hash(s);
  expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)), { months: 2 })).toEqual(engine.forecast(s, { months: 2 }));
  expect(engine.hash(s)).toBe(hash);
  const copy = engine.load(engine.save(s));
  play(copy); play(s);
  expect(engine.hash(copy)).toBe(engine.hash(s));
  expect(statement(s)).toMatchObject({ won: 0, recovered: tender.proceeds, frozen: 73028896 });
  send(s, discharge);
  expect(statement(s)).toMatchObject({ estate: 0, recovered: 0, frozen: 0 });
});

it('defers both the exam and cash at zero capacity, then performs the exam once', () => {
  const s = junior(), b = need(s.businesses.cases[0]), h = need(row(s)), x = statement(s);
  const pending = clearAbl(engine.catalog, b, { ...h, month: 28, room: 0, limit: 0 }, x.book,
    { ...x.input, flow: 0, defaults: [], orders: { notices: [{ ...tender, collateral: 'verified' }] } });
  expect(pending).toMatchObject({ recovered: 0, estate: 56971104, audits: 0 });
  expect(pending.book.lines[0]).toMatchObject({ verificationAt: 28, proceedsAt: 28 });
  const next = clearAbl(engine.catalog, b, { ...h, month: 29, room: 0 }, pending.book,
    { ...x.input, flow: 0, defaults: [], orders: { notices: [] } });
  expect(next.tape[0]).toMatchObject({ audit: true, liquidated: 56971104 });
  expect(next.book.lines[0]?.verificationAt).toBeUndefined();
});

it('requires fresh evidence for an unsupported positive sale and accepts an explicit final zero only once', () => {
  const s = junior();
  play(s, 2);
  send(s, { ...tender, collateral: 'verified', mark: 0 });
  expect(statement(s)).toMatchObject({ recovered: 0, estate: tender.proceeds });
  expect(statement(s).tape[0]?.refusedReceipt).toBe(true);
  expect(file(s).proceedsAt).toBeUndefined();
  send(s, { ...tender, proceeds: 0, hold: true });
  expect(file(s).proceeds).toBe(0);
  refuse(s, tender);
  play(s);
  expect(statement(s)).toMatchObject({ estate: 0, frozen: 73028896, recovered: 0 });
  refuse(s, { ...tender, proceeds: 0 });
  engine.load(engine.save(s));
});

it('rejects wrong failure dates, duplicate orders, overclaims, invalid percentages and missing evidence atomically', () => {
  const s = junior();
  for (const n of [{ ...repair, failedAt: 26 }, { ...tender, failedAt: 28 }, { ...tender, proceeds: 56971105 },
    { ...tender, proceeds: 0.01 }, { ...tender, proceeds: -1 }, { ...repair, mark: 1.0000001 },
    { ...repair, dilution: -0.0000001 }, { ...repair, mark: NaN }, { ...repair, mark: Infinity }]) refuse(s, n);
  expect(ablOrders.safeParse({ notices: [{ ...repair, verified: false }] }).success).toBe(false);
  expect(ablOrders.safeParse({ notices: [repair, tender] }).success).toBe(false);
  refuse(active(), repair);
  send(s, { ...tender, collateral: 'verified', hold: true });
  refuse(s, tender);
  refuse(s, repair);
  send(s, { ...discharge, hold: true });
  expect(file(s)).toMatchObject({ releaseAt: 29, verificationAt: 28, proceedsAt: 28 });
  play(s);
  expect(statement(s)).toMatchObject({ recovered: 56971104, discharged: 73028896, estate: 0, frozen: 0 });
});

it('does not erase, replay or invent dated receipts or repair evidence on import', () => {
  const s = junior();
  send(s, { ...tender, collateral: 'verified', hold: true });
  const snapshot = engine.save(s);
  for (const fields of [{ verificationAt: 27 }, { proceedsAt: 29 }, { proceeds: 56971103 }, { estate: 0 },
    { defect: '' }, { cureAt: 28 }, { releaseAt: 28 }]) {
    const copy = engine.load(snapshot);
    Object.assign(file(copy), fields);
    expect(() => engine.load(engine.save(copy))).toThrow();
  }
  play(s);
  const { chart, roles } = engine.catalog;
  const receipt = need(entriesBetween(s.bank.ledger, 29, 29).find(e => e.source === 'loans.recovered' &&
    e.lines.some(l => l.dims?.product === 'abl')));
  expect(receipt.lines.map(l => [l.account, l.amount])).toEqual([[leafOf(chart, roles.cash), 56971104], [leafOf(chart, roles.allowance), -56971104]]);
  Object.assign(receipt, { source: 'loans.interestCollected' });
  expect(() => engine.load(engine.save(s))).toThrow();
});

it('keeps a pending estate separate from cash on player-bank failure', () => {
  const s = junior(), amount = cents(100000000000);
  post(engine.catalog.chart, s.bank.ledger, { period: 28, phase: 'opex', source: 'test.loss',
    lines: [debit('8390', amount), credit(engine.catalog.roles.cash, amount)] });
  send(s, { ...tender, collateral: 'verified', hold: true });
  expect(s.failure).toBeTruthy();
  expect(postMortemView(engine.catalog, s)?.abl?.estate).toBe(569711.04);
  expect(statement(s).recovered).toBe(0);
});

it('settles an interrupted cure once without resetting arrears before service', () => {
  const s = active();
  send(s, { id: 1, status: 'missed', collateral: 'disputed' });
  send(s, { id: 1, status: 'cure', collateral: 'verified', verified: true, hold: true });
  expect(file(s)).toMatchObject({ cureAt: 28, verificationAt: 28, late: 1, defect: 'disputed' });
  refuse(s, { id: 1, status: 'cure', verified: true });
  const copy = engine.load(engine.save(s));
  play(copy);
  expect(file(copy)).toMatchObject({ late: 0, defect: '', arrears: 0 });
  expect(statement(copy).tape[0]?.coupon).toBeGreaterThan(0);
  expect(file(copy).cureAt).toBeUndefined();
});

it('applies a lower sale receipt at the cent, including the collateral cap and one cent on either side', () => {
  const s = junior();
  play(s, 2);
  const saved = engine.save(s);
  for (const proceeds of [1, 46920055, 46920056, 46920057]) {
    const copy = engine.load(saved);
    send(copy, { ...tender, collateral: 'verified', mark: 0.5000006, proceeds });
    expect(statement(copy).recovered).toBe(Math.min(46920056, proceeds));
    expect(file(copy).estate).toBe(0);
    play(copy);
    expect(statement(copy).recovered).toBe(0);
  }
});

it('uses full decimal marks and exact complements at adjacent cents, endpoints and exponential notation', () => {
  expect(basis(120000000, 0.5000006)).toBe(60000072);
  expect(basis(120000000, 0.49999999999999994)).toBe(59999999);
  expect(basis(120000000, 1e-7)).toBe(12);
  expect(afterHaircut(120000000, 0.5000006)).toBe(59999928);
  expect(afterHaircut(100, 0.8)).toBe(20);
  expect(afterHaircut(120000000, 1e-20)).toBe(119999999);
  expect(basis(120000000, Number.MIN_VALUE)).toBe(0);
  expect(basis(120000000, 1)).toBe(120000000);
  expect(afterHaircut(120000000, 1)).toBe(0);
  expect(afterHaircut(120000000, 0)).toBe(120000000);
  expect(borrowingBase(bankConfig.abl, contract, 0, 120000000, 0.5000006, 0, true).available).toBe(26772032);
});

it('reconstructs marked, stressed and diluted cents independently across nine-digit rates', () => {
  const rate = fc.integer({ min: 0, max: 1000000000 });
  fc.assert(fc.property(fc.integer({ min: 0, max: 400000000 }), rate, rate, (face, mark, stress) => {
    const scale = 1000000000n;
    const marked = BigInt(face) * BigInt(mark) / scale;
    const value = marked * 92n / 100n * (100n * scale - 45n * BigInt(stress)) / (100n * scale);
    const goods = value / 2n > 70000000n ? 70000000n : value / 2n;
    const pool = borrowingBase(bankConfig.abl, contract, 0, face, mark / 1e9, stress / 1e9, true);
    expect(pool.value).toBe(Number(value));
    expect(pool.available).toBe(Number(goods - (goods * 3n + 50n) / 100n));
    expect(afterHaircut(face, mark / 1e9)).toBe(Number(BigInt(face) * (scale - BigInt(mark)) / scale));
    expect(basis(face, mark / 1e9)).toBe(Number(marked));
  }));
});

it('rechecks a pending draw at the exact high-precision collateral ceiling', () => {
  const s = active(), h = need(row(s)), b = need(s.businesses.cases[0]), x = statement(s);
  // Full dilution leaves only the marked inventory. The old six-place
  // calculation would pay all three tenders, including the overadvance.
  for (const pending of [26772031, 26772032, 26772033]) {
    const opening = { ...x.book, lines: [{ ...file(s), funded: 0, pending }] };
    const next = clearAbl(engine.catalog, b, { ...h, month: 27, room: 0 }, opening, {
      ...x.input, flow: 0, defaults: [], orders: { notices: [{ id: 1, status: 'normal', mark: 0.5000006, dilution: 1 }] }
    });
    expect(next.tape[0]?.pool.available).toBe(26772032);
    expect(next.draw).toBe(pending <= 26772032 ? pending : 0);
    expect(next.blocked).toBe(pending > 26772032 ? pending : 0);
  }
});

it('revalues a held sale downward immediately and requires examination for a later uplift', () => {
  const s = junior();
  send(s, { ...tender, hold: true, mark: 0.1 });
  refuse(s, { id: 1, failedAt: 27, status: 'review', mark: 1 });
  send(s, { ...repair, mark: 0.5000006, hold: true });
  expect(file(s)).toMatchObject({ estate: 56971104, proceedsAt: 28, verificationAt: 29, defect: 'junior' });
  play(s);
  expect(statement(s)).toMatchObject({ recovered: 46920056, estate: 0 });
});

it('posts a single aggregate receipt for concurrent estates while keeping each frozen draw separate', () => {
  const s = active();
  notices(s, { notices: [{ id: 1, status: 'failed' }, { id: 2, status: 'failed', collateral: 'disputed' }] });
  const frozen = statement(s).frozen;
  notices(s, { notices: [{ ...tender, hold: true }, { ...tender, id: 2, proceeds: 12345 }] });
  expect(statement(s).recovered).toBe(0);
  notices(s, { notices: [{ ...repair, id: 2 }, discharge] });
  const x = statement(s);
  expect(x.recovered).toBe(tender.proceeds + 12345);
  expect(x.frozen).toBe(frozen - 73028896);
  expect(x.estate).toBe(0);
  const receipts = entriesBetween(s.bank.ledger, 29, 29).filter(e => e.source === 'loans.recovered' &&
    e.lines.some(l => l.dims?.product === 'abl'));
  expect(receipts).toHaveLength(1);
  expect(receipts[0]?.lines.map(l => l.amount)).toEqual([56983449, -56983449]);
  const copy = engine.load(engine.save(s));
  send(copy, { ...discharge, id: 2 });
  expect(statement(copy)).toMatchObject({ recovered: 0, frozen: 0 });
});
