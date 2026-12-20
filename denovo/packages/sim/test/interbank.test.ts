import { post, debit, credit } from '../src/accounting/ledger';
import { cents } from '../src/core/money';
import { expect, it } from 'vitest';
import fc from 'fast-check';
import { type GameState } from '../src/index';
import { type Instructions } from '@denovo/config';
import { engine, opening, desk, play, notices, row, sign } from '../bin/correspondent';
import { fundedPath, corrections } from '../bin/correspondent-corrections';
import { clearBanks, product } from '../src/businesses/correspondent';
import { mismatched, journalMismatch } from '../src/businesses/reciprocal';

const c = engine.catalog;
function need<T>(x: T | undefined) { if (x === undefined) throw Error('Missing close'); return x; }
const current = (s: GameState) => need(row(s)?.interbank);
const first = (s: GameState) => need(current(s).banks.find(x => x.id === 1));
const quality = (s: GameState) => need(engine.creditQuality(s).products.find(x => x.id === product));
function open() {
  const s = opening(); play(s, 4); return s;
}
function notice(s: GameState, status: Instructions['notices'][number]['status'], recall = false) {
  notices(s, { recall, notices: [{ id: 1, status }] });
}
function waiting() {
  const s = open();
  notice(s, 'blocked');
  notice(s, 'draw');
  return s;
}
it('reconstructs the two-bank example, operational exposure and interrupted estate to cents', () => {
  const v = corrections();
  expect(v.pairedErrorDetected).toBe(true);
  expect(v.opening).toMatchObject({ settled: 32354450, interest: 25866, earned: 28584, accrued: 48542 });
  expect(v.held.r).toMatchObject({ drawn: 4000000, late: 0, loanDue: 12933, placementDue: 14292 });
  expect(v.pending.r).toMatchObject({ limit: 10000000, pending: 6000000, drawn: 4000000, loanDue: 25866 });
  expect(v.pending.weights.map(w => w.exposure * w.weight)).toEqual([4000000, 3200000, 960000]);
  expect(v.cure.r).toMatchObject({ drawn: 10000000, pending: 0, loanDue: 0 });
  expect(v.cure.draw).toBe(6000000);
  expect(v.unpaid).toMatchObject({ settled: 0, withdrawn: 0, paidExpense: 0, estate: 25072813, charged: 4000000, written: 5000000 });
  expect(v.paid).toMatchObject({ withdrawn: 25000000, paidExpense: 145625, estate: 24271 });
  expect(v.watch.r).toMatchObject({ dueTo: 25000000, dueFrom: 5000000, drawn: 4000000, recall: false });
  expect(v.request.r?.recall).toBe(true);
  expect(v.success.returned).toBe(5000000);
  expect(v.failure).toMatchObject({ returned: 0, written: 5000000, charged: 4000000, earned: -28584 });
});
it('retains a single pending draw across saved orders, bounded forecasts, staffing and maturity', () => {
  const s = waiting();
  expect(() => notice(s, 'draw')).toThrow();
  const policy = { ...need(desk(s)).policy, mode: 'manual' as const, producers: 0 };
  sign(s, { service: { month: s.meta.monthIndex, lines: [{ id: 1, policy }] } });
  const copy = engine.load(engine.save(s));
  const hash = engine.hash(s);
  expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)), { months: 3 })).toEqual(engine.forecast(s, { months: 3 }));
  expect(engine.hash(s)).toBe(hash);
  for (const v of [copy, s]) {
    play(v, 10);
    expect(first(v)).toMatchObject({ expires: 27, drawn: 4000000, pending: 6000000, limit: 10000000, late: 0 });
    notice(v, 'released');
    expect(first(v)).toMatchObject({ drawn: 6000000, pending: 0, limit: 6000000 });
    expect(need(current(v).tape.find(t => t.id === 1))).toMatchObject({ credit: 6000000, repayment: 4000000 });
    play(v);
    expect(current(v).banks.find(x => x.id === 1)?.limit ?? 0).toBe(0);
  }
  expect(engine.hash(s)).toBe(engine.hash(copy));
});
it('keeps failed-name commitments frozen through refused and accepted handoff until express discharge', () => {
  const s = waiting();
  notice(s, 'failed');
  expect(first(s)).toMatchObject({ pending: 6000000, limit: 6000000, claim: 4000000, dueTo: 25000000 });
  sign(s, { business: { action: 'runoff', month: s.meta.monthIndex, id: 1 } });
  play(s);
  for (const accepted of [false, true]) {
    notices(s, { notices: [], recall: true, successor: { name: 'outside', accepted } });
    expect(current(s).transfer).toBe(accepted);
    expect(first(s).pending).toBe(6000000);
  }
  notice(s, 'released');
  expect(current(s).withdrawn).toBe(25000000);
  expect(current(s).pending).toBe(6000000);
  notices(s, { recall: false, notices: [{ id: 1, status: 'discharge', verified: true, chargedMonth: 18 }] });
  expect(current(s)).toMatchObject({ discharged: 6000000, pending: 0, estate: 0, draw: 0 });
  expect(() => notice(s, 'discharge')).toThrow();
  play(s, 20);
  expect(desk(s)?.completed).toBeDefined();
  engine.load(engine.save(s));
});
it('retains both gross withdrawals during a common outage and settles once without restart', () => {
  const s = open();
  s.incidents.tail = 1;
  notices(s, { recall: true, notices: [{ id: 1, status: 'failed' }, { id: 2, status: 'withdraw' }] });
  expect(current(s)).toMatchObject({ payable: 50000000, withdrawn: 0, settled: 0, paidExpense: 0, returned: 0 });
  s.incidents.tail = 0;
  play(s);
  expect(current(s)).toMatchObject({ payable: 0, withdrawn: 50000000, returned: 5000000 });
  play(s);
  expect(current(s)).toMatchObject({ estate: 0, withdrawn: 0, returned: 0 });
});
it('holds a watch recall across a separate hold, accepts a partial receipt and loses only the rest', () => {
  const s = open();
  notice(s, 'watch');
  notice(s, 'blocked', true);
  play(s, 3);
  notice(s, 'released');
  expect(first(s)).toMatchObject({ watch: true, blocked: false, recall: true, dueFrom: 5000000 });
  notices(s, { recall: false, notices: [{ id: 1, status: 'returned', returned: 2000000 }] });
  expect(first(s).dueFrom).toBe(3000000);
  notice(s, 'failed');
  expect(current(s).written).toBe(3000000);
});
it('separates watch, cure, missed coupon, 90 days and independent nonaccrual', () => {
  const s = open();
  notice(s, 'watch');
  notice(s, 'current');
  expect(first(s).dueFrom).toBe(5000000);
  notice(s, 'missed');
  expect(quality(s)).toMatchObject({ days30: 40000, nonaccrual: 0 });
  play(s);
  expect(quality(s).days60).toBe(40000);
  play(s);
  expect(quality(s)).toMatchObject({ days90: 0, nonaccrual: 40000 });
  expect(first(s).loanDue).toBe(0);
  expect(s.bank.capital?.items).toContainEqual({ id: 'pastDue:' + product, exposure: 4000000, weight: 1.5 });
  notice(s, 'current');
  expect(quality(s).nonaccrual).toBe(0);
  notice(s, 'nonaccrual');
  expect(first(s)).toMatchObject({ late: 0, nonaccrual: true });
  expect(quality(s).nonaccrual).toBe(40000);
});
it('keeps the unfunded remainder and principal payable under competing partial settlement', () => {
  const s = open(), h = need(row(s)), b = need(s.businesses.cases[0]), x = current(s);
  fc.assert(fc.property(fc.integer({ min: 0, max: 6000000 }), n => {
    const v = clearBanks(c, b, { ...h, month: 16, opening: 2 }, x.banks, {
      ...x.input, renew: false, settlement: 24271 + n,
      orders: { recall: false, notices: [{ id: 1, status: 'draw' }, { id: 2, status: 'withdraw' }] }
    });
    expect(v.draw).toBe(n);
    expect(v.pending).toBe(6000000 - n);
    expect(v.unused).toBe(12000000 - n);
    expect(v.payable).toBe(25000000);
    expect(v.shortfall).toBe(31024271 - n);
    expect(mismatched(v, 16)).toBe(false);
  }));
});
it.each(['opening', 'omitted', 'duplicated', 'limit', 'mirror', 'reserves'] as const)('rejects independent %s corruption', kind => {
  const s = open(), h = need(row(s)), x = current(s), t = need(x.tape[0]);
  if (kind === 'opening') t.opening.dueTo++;
  if (kind === 'omitted') t.credit = 0;
  if (kind === 'limit') first(s).limit++;
  if (kind === 'mirror') { x.net++; x.mirror.cash--; expect(mismatched(x, 15)).toBe(true); }
  if (kind === 'reserves') need(h.reserves).provision++;
  if (kind === 'duplicated') {
    const j = s.bank.ledger.journal;
    j.push(need(j.find(e => e.period === 15 && e.source === 'correspondent.placement')));
    expect(journalMismatch(c, s.bank.ledger, 1, h)).toBe(true);
  }
  expect(() => engine.load(engine.save(s))).toThrow();
});
it('separates cumulative contribution from surviving an independently cash-funded ramp', () => {
  const month = { cash: 60000, pretax: 80000, reserve: 10000, free: 100000, capitalGap: 0, suspended: false };
  const path = [month, month, { ...month, cash: -40000 }, month];
  expect(fundedPath(100000, path)).toMatchObject({ payback: 4, peak: 100000 });
  expect(fundedPath(100000, [{ ...month, free: -1 }, ...path]).payback).toBeNull();
  expect(fundedPath(100000, [{ ...month, capitalGap: 1 }, ...path]).payback).toBeNull();
});
it.each([true, false])('freezes gross estate obligations on player insolvency, transmission unavailable = %s', outage => {
  const s = open();
  s.incidents.tail = 1;
  notice(s, 'failed');
  s.incidents.tail = outage ? 1 : 0;
  // A separate, deliberately catastrophic loss consumes even the
  // undrawn emergency sources before the next transmission window.
  const amount = cents(100000000000);
  post(c.chart, s.bank.ledger, {
    period: s.meta.monthIndex, phase: 'opex', source: 'test.loss',
    lines: [debit('8390', amount), credit(c.roles.cash, amount)]
  });
  play(s);
  expect(s.status).toBe('failed');
  expect(first(s).dueTo).toBe(25000000);
  expect(current(s).shortfall > 0).toBe(!outage);
  expect(engine.postMortem(s)?.correspondent?.estate).toBeGreaterThan(250000);
  engine.load(engine.save(s));
});
it('keeps a conversion from cancelling a blocked instruction', () => {
  const s = waiting();
  sign(s, { business: { action: 'convert', id: 1, month: s.meta.monthIndex, counterparty: 'outside', bankShare: 0.7, setupCents: 10000 } });
  play(s);
  expect(first(s).pending).toBe(6000000);
  notice(s, 'released');
  expect(first(s)).toMatchObject({ pending: 0, drawn: 10000000 });
});
it('carries withdrawal through a subsequent outage and can cure without a recall', () => {
  const s = open();
  notice(s, 'blocked');
  notice(s, 'withdraw');
  expect(first(s).dueTo).toBe(25000000);
  s.incidents.tail = 1;
  notice(s, 'released');
  expect(first(s)).toMatchObject({ dueTo: 25000000, hold: false, blocked: true });
  s.incidents.tail = 0;
  play(s);
  expect(first(s).dueTo).toBe(0);
  expect(current(s).returned).toBe(5000000);
});
it('allows one dated placement recovery separately from charged credit', () => {
  const s = open();
  notice(s, 'failed');
  const receipt = { id: 1, status: 'placementReceipt' as const, verified: true as const, chargedMonth: 16, receipt: 70000 };
  expect(() => notices(s, { recall: false, notices: [{ ...receipt, receipt: 5000001 }] })).toThrow();
  notices(s, { recall: false, notices: [receipt] });
  expect(first(s)).toMatchObject({ placementClaim: 4930000, claim: 4000000 });
  expect(current(s)).toMatchObject({ placementRecovered: 70000, recovered: 0 });
  expect(() => notices(s, { recall: false, notices: [receipt] })).toThrow();
  engine.load(engine.save(s));
});
it('honors a named block even when a stochastic default supersedes the credit notice', () => {
  const s = open(), h = need(row(s)), x = current(s);
  const v = clearBanks(c, need(s.businesses.cases[0]), { ...h, month: 16, opening: 2 }, x.banks,
    { ...x.input, defaults: [1], orders: { recall: true, notices: [{ id: 1, status: 'blocked' }] } });
  expect(v).toMatchObject({ withdrawn: 0, payable: 25000000, written: 5000000, charged: 4000000 });
  expect(mismatched(v, 16)).toBe(false);
});
it.each([[-0.2, 1160], [0.5, 2175]] as const)('applies the %s overlay only to performing unused risk after default', (overlay, expected) => {
  const s = waiting();
  sign(s, { modes: { allowance: 'manual' }, allowance: { overlay } });
  notice(s, 'failed');
  // Other respondents have $14.50 of modeled exposure. The failed bank
  // has a separate $60,000 accepted obligation with no recovery evidence.
  expect(current(s).reserve).toBeCloseTo(6001450, 6);
  expect(row(s)?.reserves).toMatchObject({ overlay, unused: 6000000 + expected });
  expect(s.bank.loans.grid.interbank?.frozen).toBe(6000000);
  const copy = engine.load(engine.save(s));
  notices(copy, { recall: false, notices: [{ id: 1, status: 'discharge', verified: true, chargedMonth: 18 }] });
  expect(copy.bank.loans.grid.interbank?.frozen).toBe(0);
  expect(need(row(copy)?.reserves).unused).toBe(Math.round(current(copy).reserve * (1 + overlay)));
});
it('rejects a missing opening contract and fictitious availability independently of a balanced mirror', () => {
  const s = open(), prior = current(s).banks;
  notice(s, 'blocked');
  const x = structuredClone(current(s));
  expect(mismatched(x, 16, prior)).toBe(false);
  expect(mismatched(x, 16, prior.slice(1))).toBe(true);
  x.available += 5000000;
  expect(mismatched(x, 16, prior)).toBe(true);
  expect(x.net + x.mirror.cash).toBe(0);
});
