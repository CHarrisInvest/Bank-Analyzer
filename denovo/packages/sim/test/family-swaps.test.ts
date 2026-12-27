import { bankConfig, companyKey, swapsUi, swapsUiFrom, type BankConfig, type SwapOrder } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { engine, openDesk, play, sign, tickets } from '../bin/customer-derivatives';
import { failedDealer, oneSwap } from '../bin/swap-corrections';
import type { DecisionPatch, GameState, SwapsView } from '../src/index';

/** What the screens of customers' swaps read (Stage 35, E9). */
const need = <T>(value: T | null | undefined): T => { if (value === null || value === undefined) throw new Error('missing'); return value; };
const viewOf = (s: GameState) => need(engine.familyView(s, 1)) as SwapsView;
const why = (s: GameState, order: Omit<SwapOrder, 'id' | 'month'>) => { const { ok, issues } = engine.submitDecisions({ ...s }, { swaps: { id: 1, month: s.meta.monthIndex, ...order } } as DecisionPatch); return ok ? null : need(need(issues[0]).reason); };
const last = (s: GameState) => need(s.entityBooks?.swaps?.[0]?.history.at(-1));

describe('the swaps of customers', () => {
  const s = openDesk();
  it('are offered on the loans that can carry one, at the rate of the day', () => {
    const view = viewOf(s), drawn = tickets(s), hash = engine.hash(s);
    expect(engine.hash(s)).toBe(hash);
    expect(view).toMatchObject({ winding: false, dealer: 'clearing', closed: null, signClosed: null, pairs: [], year: 0 });
    expect(view.loans.filter((loan) => loan.left > 1).map((loan) => loan.loan).sort()).toEqual(drawn.map((ticket) => ticket.loan).sort());
    // Signed as long as its loan, each is at the rate the page has.
    const x = engine.load(engine.save(s)), [first] = drawn, loan = need(view.loans.find((one) => one.loan === need(first).loan));
    sign(x, { swaps: { id: 1, month: x.meta.monthIndex, tickets: [need(first)] } }); play(x);
    expect(Math.abs(need(viewOf(x).pairs[0]).fixed - loan.fixed)).toBeLessThan(0.01);
  });
  it('are told by the desk’s own record, and agree with the accounts', () => {
    const x = engine.load(engine.save(s));
    sign(x, { swaps: { id: 1, month: x.meta.monthIndex, tickets: tickets(x).slice(0, 3) } });
    for (let month = 0; month < 3; month++) {
      play(x);
      const view = viewOf(x), h = last(x), m = need(view.months.at(-1)), row = need(engine.profitability(x, { span: 'month' }).health.find((one) => one.name === 'customerSwaps'));
      expect(view.pairs.map((pair) => [pair.loan, pair.notional, pair.posted])).toEqual(h.book.pairs.map((pair) => [pair.ticket.loan, pair.client.notional, pair.posted]));
      expect(m.fees - m.partner - m.execution + m.marks + m.settled).toBe(h.revenue);
      expect(Math.abs(row.fees - h.revenue)).toBeLessThanOrEqual(2);
      expect(Math.abs(row.direct - (m.people + m.running))).toBeLessThanOrEqual(2);
      expect(view.year).toBe(h.screen.total);
    }
  });
  it('are refused each order with its reason', () => {
    const [ticket] = tickets(s), one = need(ticket);
    expect(why(s, { close: { loan: 1, customerConsent: true, dealerConsent: true } })).toBe('It has no such swap.');
    expect(why(s, { renew: { dealer: 'clearing', expires: 100, accepted: true } })).toMatch(/to a later month than it runs to now\.$/);
    expect(why(s, { tickets: [{ ...one, months: 300 }] })).toMatch(/^One of the loans cannot carry a swap/);
    const x = engine.load(engine.save(s));
    sign(x, { swaps: { id: 1, month: x.meta.monthIndex, tickets: [one] } });
    expect(why(x, { tickets: [one] })).toBe(viewOf(x).closed);
    sign(s, { business: { id: 1, month: s.meta.monthIndex, action: 'runoff' } }); play(s);
    expect(viewOf(s)).toMatchObject({ winding: true, termsClosed: 'It is winding down, and signs nothing new.' });
    expect(why(s, { tickets: [one] })).toBe('It is not at work, and signs no swaps.');
  });
  it('stand open once the dealer has failed, until another takes them, and can be ended', () => {
    const x = oneSwap();
    failedDealer.advance(x, { target: { months: 1 }, stopOn: [] });
    const open = viewOf(x), pair = need(open.pairs[0]), dealer = { ...open.mandate, dealer: companyKey('Swap dealer 2'), reset: 1 as const };
    expect(pair).toMatchObject({ dealer: null, hedge: 0, posted: 0 });
    expect(why(x, { replace: { loan: pair.loan, dealer } })).toBeNull();
    // Once the hedge is there again nothing is to be replaced.
    sign(x, { swaps: { id: 1, month: x.meta.monthIndex, replace: { loan: pair.loan, dealer } } }); play(x);
    const again = viewOf(x), refused = last(x).refusals;
    if (refused.length === 0) { expect(need(again.pairs[0]).dealer).toBe(dealer.dealer); expect(why(x, { replace: { loan: pair.loan, dealer } })).toBe('That swap has its dealer still, or is gone.'); }
    sign(x, { swaps: { id: 1, month: x.meta.monthIndex, close: { loan: pair.loan, customerConsent: true, dealerConsent: true } } }); play(x);
    expect(viewOf(x).pairs).toEqual([]);
  });
});

it('their words follow the figures of the config', () => {
  const { swaps } = bankConfig, changed: BankConfig = { ...bankConfig, swaps: { ...swaps, recovery: 0.5, policy: 0.7 } }, [was, now] = [JSON.stringify(swapsUi), JSON.stringify(swapsUiFrom(changed))];
  for (const [before, after] of [['About 40% comes back', 'About 50% comes back'], ['uses 80% of its room', 'uses 70% of its room']] as const) { expect(was).toContain(before); expect(now).toContain(after); expect(now).not.toContain(before); }
  expect(was).not.toMatch(/\{[a-z]+:|·|→|\bcents\b/);
});
