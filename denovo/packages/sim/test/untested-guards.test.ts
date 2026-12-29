/** Guards that were right and that no test held (STATUS, item 37): each is asked for the one thing it refuses, beside the same order without that fault. */
import { bankConfig, capitalMarketsSchema, type SwapOrder } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import * as cards from '../bin/merchant';
import { engine, openDesk, play, sign, swap, tickets } from '../bin/customer-derivatives';
import { badOrder } from '../src/businesses/merchant';
import { registerUnderwriters } from '../src/businesses/catalog';
import type { GameState } from '../src/index';

const need = <T>(x: T | null | undefined): T => { if (x === null || x === undefined) throw Error('Missing fixture'); return x; };

describe('a swap desk', () => {
  const opened = engine.save(openDesk()), taken = (s: GameState, o: Omit<SwapOrder, 'id' | 'month'>) => engine.submitDecisions({ ...s }, { swaps: { id: 1, month: s.meta.monthIndex, ...o } as SwapOrder }).ok;
  it('takes no ticket on a loan that may not be swapped, whose borrower, size and months are all in order', () => {
    const s = engine.load(opened), ticket = need(tickets(s)[0]), loan = need(s.bank.loans.material.loans.find((x) => x.id === ticket.loan));
    expect(taken(s, { tickets: [ticket] })).toBe(true);
    loan.watch = true;
    expect(taken(s, { tickets: [ticket] })).toBe(false);
    loan.watch = false;
    expect(taken(s, { tickets: [ticket] })).toBe(true);
  });
  it('replaces a hedge that is gone, and none that is there', () => {
    const s = engine.load(opened), ticket = need(tickets(s)[0]);
    sign(s, { swaps: { id: 1, month: s.meta.monthIndex, tickets: [ticket] } }); play(s);
    const replace = { replace: { loan: ticket.loan, dealer: { ...swap, dealer: 'reserve' } } }, pair = need(s.entityBooks?.swaps?.[0]?.book.pairs[0]);
    expect(pair.hedge).toBeTruthy();
    expect(taken(s, replace)).toBe(false);
    const hedge = pair.hedge;
    (pair as { hedge: unknown }).hedge = null;
    expect(taken(s, replace)).toBe(true);
    (pair as { hedge: unknown }).hedge = hedge;
  });
  it('that has been discharged takes no order, though its last one is still in order', () => {
    const s = engine.load(opened);
    const review = { policy: { ...need(s.entityBooks?.swaps?.[0]).policy, review: true } };
    sign(s, { business: { id: 1, month: s.meta.monthIndex, action: 'runoff' } }); play(s, 4);
    const desk = need(s.entityBooks?.swaps?.[0]);
    expect(desk.completed).toBeDefined();
    // A review asked for by hand is the order a desk that winds down may still be given.
    desk.policy = { ...desk.policy, review: false };
    expect(taken(s, review)).toBe(false);
    delete desk.completed;
    expect(taken(s, review)).toBe(true);
  });
});

it('a processor is not renewed while its desk runs off, nor while a settlement is held', () => {
  const s = cards.install('own'); cards.play(s, 9);
  const b = need(s.businesses.cases[0]), d = need(cards.desk(s)), x = need(d.history.at(-1)?.merchant), month = s.meta.monthIndex;
  const renew = { action: 'renew', processor: need(b.terms.merchant).processor, expires: x.carry.expires + 24, verified: true } as const;
  expect(badOrder(b, d, renew, month)).toBe(false);
  expect(badOrder(b, { ...d, exit: month - 1 }, renew, month)).toBe(true);
  const held = structuredClone(d); need(held.history.at(-1)?.merchant).carry.held = true;
  expect(badOrder(b, held, renew, month)).toBe(true);
  expect(badOrder(b, d, { ...renew, expires: x.carry.expires }, month)).toBe(true);
  // As the player meets it: the desk signs its runoff, plays a month of it, and is refused.
  cards.sign(s, { business: { id: 1, month, action: 'runoff' } }); cards.play(s);
  expect(() => cards.order(s, renew)).toThrow();
});

it('a town’s own promise is never likelier to fail than a project’s', () => {
  const q = bankConfig.capitalMarkets, at = (go: number, revenue: number) => capitalMarketsSchema.safeParse({ ...q, failure: { ...q.failure, go, revenue } }).success;
  expect([at(0.001, 0.002), at(0.002, 0.002), at(0.0021, 0.002)]).toEqual([true, true, false]);
});

it('a desk that sells bonds for clients is registered only on accounts the reports show as its own', () => {
  const { chart } = engine.catalog;
  const as = (code: string, line: string) => () => registerUnderwriters({ ...bankConfig, coa: { ...bankConfig.coa, accounts: bankConfig.coa.accounts.map((a) => (a.code === code ? { ...a, callReport: { ...a.callReport, line } } : a)) } } as typeof bankConfig, chart);
  expect(registerUnderwriters(bankConfig, chart).length).toBeGreaterThan(1);
  expect(as('7188', 'RI 5.l')).toThrow('Expected RI 5.d.(2) and RC 5');
  expect(as('1350', 'RC 11')).toThrow('Expected RI 5.d.(2) and RC 5');
  expect(as('4228', 'RI 1.d')).toThrow('Expected RI 5.d.(2) and RI 1.e');
});
