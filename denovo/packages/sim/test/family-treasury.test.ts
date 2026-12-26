import { bankConfig, treasuryModules, treasuryUi, treasuryUiFrom, type BankConfig, type TreasuryOrder } from '@denovo/config';
import { beforeAll, describe, expect, it } from 'vitest';
import { engine, launch, openTreasury, play, sign, terms } from '../bin/treasury';
import type { DecisionPatch, GameState, TreasuryView } from '../src/index';

/** What the screens of treasury management and of the safe boxes read (Stage 35, E1). */
const need = <T>(value: T | null | undefined): T => { if (value === null || value === undefined) throw new Error('missing'); return value; };
let bytes: Uint8Array;
beforeAll(() => { const s = launch(); play(s, 6); bytes = engine.save(s); });
const game = () => engine.load(bytes);
const viewOf = (s: GameState, id = 1) => need(engine.familyView(s, id)) as TreasuryView;
const deskOf = (s: GameState) => need(s.entityBooks?.services?.desks[0]);
const last = (s: GameState) => need(deskOf(s).history.at(-1));
type Undated<T> = T extends { month: number } ? Omit<T, 'month'> : never;
const order = (s: GameState, o: Undated<TreasuryOrder>): DecisionPatch => ({ treasury: { month: s.meta.monthIndex, ...o } as TreasuryOrder });
const whyNot = (s: GameState, patch: DecisionPatch) => { const { ok, issues } = engine.submitDecisions({ ...s }, patch); return ok ? null : need(issues[0]); };

describe('the view of treasury management', () => {
  it('is the desk’s own record and price list, and moves nothing', () => {
    const s = game();
    sign(s, order(s, { action: 'terms', id: 1, terms }));
    play(s, 4);
    const hash = engine.hash(s), view = viewOf(s), h = last(s), t = need(h.treasury), month = need(view.months.at(-1));
    expect(engine.hash(s)).toBe(hash);
    expect(view).toMatchObject({ id: 1, service: null, winding: false, sweeps: true, termsClosed: null, customers: h.stock, terms, automatic: true });
    expect(h.stock).toBeGreaterThan(50);
    for (const row of view.services) {
      const use = t.uses.find((x) => x.name === row.name);
      if (row.name === 'integratedPayables') { expect(row).toMatchObject({ business: null, stands: 'none', waits: 'businessCards', last: null }); continue; }
      expect(row).toMatchObject({ stands: 'working', waits: null, last: { items: need(use).units, charged: need(use).charge, cost: need(use).cost } });
      // The price told is what the items were charged at.
      expect(row.price * need(use).units).toBeCloseTo(need(use).charge, -1);
    }
    expect(view.services).toHaveLength(treasuryModules.length + 1);
    expect(month).toMatchObject({ customers: h.stock, fees: h.gross, partner: h.gross - h.revenue, repo: t.repo, interest: t.interest, balances: t.retained, paying: t.clients });
    expect(month.repo).toBeGreaterThan(0);
  });
  it('adds its costs up to what the bank paid for the desk in the month', () => {
    const s = game(), before = last(s).month;
    play(s);
    const month = need(viewOf(s).months.at(-1)), row = need(engine.profitability(s, { span: 'month' }).health.find((x) => x.name === 'treasury'));
    expect(month.month).toBe(before + 1);
    // Its own costs in the accounts are its people, its systems and its items, and what the outside company keeps of the fees.
    expect(Math.abs(row.direct - (month.partner + month.payroll + month.payout + month.running))).toBeLessThanOrEqual(2);
  });
  it('says of a service on its own page where it is part of, and what it lacks', () => {
    const s = game(), id = need(s.businesses.cases.find((b) => b.terms.line === 'remoteCapture')).id;
    expect(viewOf(s, id)).toMatchObject({ id: 1, service: 'remoteCapture' });
    sign(s, { features: { remoteDeposit: false } });
    const row = () => need(viewOf(s, id).services.find((x) => x.name === 'remoteCapture'));
    expect(row().waits).toBe('remoteDeposit');
    play(s);
    expect(row().last).toMatchObject({ items: 0, charged: 0 });
    const plain = openTreasury();
    expect(viewOf(plain).services.every((x) => x.stands === 'none')).toBe(true);
    expect(viewOf(plain).termsClosed).toBe('It offers none of its services yet. Its terms for clients can be set once one is at work.');
  });
  it('tells how a rule holds sweeps back, by what the month ran on', () => {
    const s = game();
    sign(s, order(s, { action: 'terms', id: 1, terms }));
    play(s);
    expect(viewOf(s).ran).toEqual(terms);
    sign(s, { features: { remoteDeposit: false } });
    play(s);
    expect(viewOf(s)).toMatchObject({ terms, ran: { fraction: 0 }, automatic: true });
  });
});

describe('an order for its clients', () => {
  it('is refused with its reason, and said to be closed in the same words', () => {
    const s = game(), hand = (copy: GameState, cost = 0) => order(copy, { action: 'transfer', id: 1, counterparty: 'replacement', cost }), says = (patch: DecisionPatch, copy = s) => need(whyNot(copy, patch)).reason;
    expect(says(hand(s))).toBe(viewOf(s).handoverClosed);
    expect(viewOf(s).handoverClosed).toMatch(/^Its customers are handed over only while it winds down/);
    expect(says({ treasury: { action: 'terms', id: 1, month: 3, terms } })).toBe('The order was made out for another month. Make it out again.');
    expect(says(order(s, { action: 'terms', id: 7, terms }))).toBe('The bank has no such business set up.');
    expect(says({ ...hand(s), cardTransfer: { action: 'transfer', id: 1, month: s.meta.monthIndex, counterparty: 'x', cost: 0 } } as DecisionPatch)).toMatch(/^One order for clients can be signed at a time/);
    const signed = game();
    sign(signed, order(signed, { action: 'terms', id: 1, terms }));
    expect(says(order(signed, { action: 'terms', id: 1, terms }), signed)).toBe(viewOf(signed).termsClosed);
    expect(viewOf(signed).termsClosed).toMatch(/^An order for its clients is signed this month already/);
    // Without the service that sweeps, no cash can be.
    const few = game();
    sign(few, { business: { month: few.meta.monthIndex, id: need(few.businesses.cases.find((b) => b.terms.line === 'sweep')).id, action: 'runoff' } });
    expect(says(order(few, { action: 'terms', id: 1, terms }), few)).toMatch(/^Overnight sweeps are not at work/);
    expect(viewOf(few).sweeps).toBe(false);
  });
  it('hands the customers of a closing desk over, as the coming month says it will', () => {
    const s = game();
    sign(s, { business: { month: s.meta.monthIndex, id: 1, action: 'runoff' } });
    expect(viewOf(s).handoverClosed).toMatch(/^It is to be closed/);
    play(s);
    expect(viewOf(s)).toMatchObject({ winding: true, handoverClosed: null });
    for (const [cost, taken] of [[500_000, true], [9_000_000_000_000, false]] as const) {
      const copy = engine.load(engine.save(s)), patch = order(copy, { action: 'transfer', id: 1, counterparty: 'replacement', cost });
      expect(!!need(need(engine.monthAhead(copy, 1, patch).month).service).handoff).toBe(taken);
      sign(copy, patch); play(copy);
      expect(!!last(copy).handoff).toBe(taken);
    }
  });
});

describe('the safe boxes', () => {
  it('are told branch by branch, with why an order would be refused', () => {
    const s = game(), boxes = (copy: GameState, capacity: number, office = 0) => order(copy, { action: 'boxes', terms: { office, capacity, rent: 1000, mode: 'manual' } });
    expect(engine.boxOffices(s)).toEqual([{ office: 0, closed: null, terms: null, occupied: 0, months: [] }]);
    expect(need(whyNot(s, boxes(s, 0))).reason).toBe('The office has no boxes to give up.');
    expect(need(whyNot(s, boxes(s, 10, 9))).reason).toMatch(/^Boxes are rented out only in a full branch/);
    sign(s, boxes(s, 100));
    expect(need(whyNot(s, boxes(s, 50))).reason).toBe(need(engine.boxOffices(s)[0]).closed);
    play(s, 3);
    const [row] = engine.boxOffices(s), book = need(s.entityBooks?.boxes?.[0]);
    expect(row).toMatchObject({ closed: null, terms: { capacity: 100 }, occupied: book.occupied });
    expect(need(row).months).toEqual(book.history);
  });
});

describe('its words', () => {
  it('follow the figures of the config', () => {
    const { treasury } = bankConfig, changed: BankConfig = { ...bankConfig, treasury: { ...treasury, interface: 20_000, shockCapacity: 0.4, boxes: { ...treasury.boxes, release: 3_000 } } };
    const [was, now] = [JSON.stringify(treasuryUi), JSON.stringify(treasuryUiFrom(changed))];
    for (const [before, after] of [['costs $100 a month to keep connected', 'costs $200 a month to keep connected'], ['serves 50% of what it could', 'serves 40% of what it could'], ['Taking a let box away costs $25', 'Taking a let box away costs $30']] as const) {
      expect(was).toContain(before); expect(now).toContain(after); expect(now).not.toContain(before);
    }
    expect(was).not.toMatch(/\{[a-z]+[:}]|·|→|\bcents\b/);
  });
});
