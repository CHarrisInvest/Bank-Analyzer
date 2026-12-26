import { bankConfig, syndicationsUi, syndicationsUiFrom, type BankConfig, type SyndicationOrder } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import type { DecisionPatch, GameState, SyndicationsView } from '../src/index';
import { buyer } from './loan-live-fixture';
import { ask, desk, engine, last, need, openDesk, play, sign } from './syndication-fixture';

/** What the screens of loans led with other banks, and of loans bought from them, read (Stage 35, E9). */
const viewOf = (s: GameState) => need(engine.familyView(s, 1)) as SyndicationsView;
const why = (s: GameState, order: Omit<SyndicationOrder, 'id' | 'month'>) => { const { ok, issues } = engine.submitDecisions({ ...s }, { syndications: { id: 1, month: s.meta.monthIndex, ...order } } as DecisionPatch); return ok ? null : need(need(issues[0]).reason); };
const clone = (s: GameState) => engine.load(engine.save(s));
const opened = openDesk();
const manual = { mode: 'manual', lead: true, hold: 0.5, fee: 0.005 } as const, rule = { amount: 0.5, grade: 3, diligence: 'none', concentration: 0.5 } as const;

/** A bank by hand that has led a loan of four times what it may lend one borrower. */
function leading() {
  const s = clone(opened);
  sign(s, { modes: { staffing: 'manual' } });
  for (let k = 0; k < 9 && !viewOf(s).credits.length; k++) {
    if (k === 0) sign(s, { syndications: { id: 1, month: s.meta.monthIndex, policy: manual } });
    ask(s, 'ci_term', 4 * viewOf(s).legal);
    play(s);
  }
  return s;
}
const led = leading();

describe('a desk that leads loans', () => {
  it('is told by its own record, and agrees with the accounts', () => {
    const s = clone(led), hash = engine.hash(s);
    viewOf(s);
    expect(engine.hash(s)).toBe(hash);
    for (let k = 0; k < 3; k++) {
      const view = viewOf(s), h = last(s), m = need(view.months.at(-1)), row = need(engine.profitability(s, { span: 'month' }).health.find((one) => one.name === 'syndications'));
      expect(view.credits.map((loan) => [loan.asked, loan.kept, loan.held])).toEqual(h.book.credits.map((loan) => [loan.asked, loan.balance, h.stock]));
      expect(need(view.credits[0])).toMatchObject({ stage: 'paying', placed: need(h.book.credits[0]).placed });
      expect(Math.abs(row.fees - (m.fee - m.partner + m.servicing))).toBeLessThanOrEqual(2);
      expect(Math.abs(row.direct - (m.people + m.running))).toBeLessThanOrEqual(2);
      play(s);
    }
  });
  it('keeps what the page says it keeps', () => {
    const s = clone(led), before = viewOf(s);
    ask(s, 'ci_term', 4 * before.legal);
    play(s);
    expect(last(s).led).toMatchObject([{ retained: before.keeps }]);
  });
  it('is said to stand still for the reason the month then finds, and by hand too where the bank is not well capitalized', () => {
    const cases: readonly [string, (s: GameState) => void][] = [
      ['', () => undefined],
      ['Paused', (s) => sign(s, { syndications: { id: 1, month: s.meta.monthIndex, policy: { ...manual, lead: false } } })],
      ['suspended', (s) => { s.compliance.strength.fill(0); }],
      ['runoff', (s) => { sign(s, { business: { id: 1, month: s.meta.monthIndex, action: 'runoff' } }); play(s); }],
      ['Capital', (s) => { s.bank.capital = { ...need(s.bank.capital), wellCapitalized: false }; }],
    ];
    for (const [reason, change] of cases) {
      const s = clone(led);
      change(s);
      const view = viewOf(s);
      expect(view.standstill, reason).toBe(reason);
      expect(view.policy.mode).toBe('manual');
      play(s);
      expect(last(s).reason).toBe(reason);
      expect(last(s).led).toEqual([]);
    }
  });
  it('is stopped, and its rule with it, by that name and not as an order outside the rule', () => {
    const s = clone(led);
    s.compliance.strength.fill(0);
    play(s);
    expect(viewOf(s)).toMatchObject({ standstill: 'suspended', rule: { shut: 'suspended' } });
  });
  it('is refused each order with its reason', () => {
    expect(why(led, { renew: { panel: 'another', expires: 200, accepted: true } })).toMatch(/^It is renewed with the banks it has/);
    expect(why(led, { rule: { ...rule, grade: 9 } })).toMatch(/a grade or a look there is not\.$/);
    expect(why(led, { rule })).toBeNull();
    const s = clone(led);
    sign(s, { syndications: { id: 1, month: s.meta.monthIndex, rule } });
    expect(viewOf(s).rule.own).toEqual(rule);
    expect(why(s, { policy: manual })).toBe(viewOf(s).closed);
    const x = clone(led);
    sign(x, { business: { id: 1, month: x.meta.monthIndex, action: 'runoff' } }); play(x);
    expect(why(x, { rule })).toBe(viewOf(x).ruleClosed);
    expect(viewOf(x).termsClosed).toMatch(/^It is winding down: it leads no new loans/);
    expect(desk(x).exit).toBeDefined();
  });
});

describe('the loan market', () => {
  it('prices what the bank bought as investors then pay, and sells it on', () => {
    const { engine: live, s } = buyer({ seed: 'TRADES-1' });
    live.submitDecisions(s, { participationOrders: [] });
    const held = need(live.loanMarket(s)).held, first = need(held[0]);
    expect(held.every((loan) => loan.price !== null)).toBe(true);
    // What investors pay by its grade, as the sale of any single loan of the bank's own.
    const { material, sales } = bankConfig, discount = need(material.actions.sale.discount[need(need(s.industry).matched).rights.find((r) => r.loan.id === first.id)?.loan.listing.lot.tier ?? 0]);
    expect(need(first.price)).toBeLessThanOrEqual(1 - discount + 1e-9); expect(need(first.price)).toBeGreaterThan(1 - Math.min(sales.market.highestDiscount, discount * 2));
    expect(live.submitDecisions(s, { loanActions: [{ loan: 0, action: 'sell', title: first.id }] }).ok).toBe(true);
    // Lending > Material loans sends the queue of its own whole, and keeps this order in it.
    expect(live.materialLoans(s).titleSales).toEqual([{ loan: 0, action: 'sell', title: first.id }]);
    live.advanceMonth(s);
    const row = need(need(live.loanMarket(s)).results.find((one) => one.side === 'sell'));
    expect(row.reason).toBe('filled');
    expect(need(row.price)).toBeGreaterThan(need(first.price) - 0.01);
    expect(need(live.loanMarket(s)).held.find((loan) => loan.id === first.id)?.own ?? 0).toBe(0);
  });
  it('says what the rule makes of each offer, and what the bank can pay', () => {
    const { engine: live, s } = buyer({ seed: 'TRADES-1' }), view = live.participations(s);
    // No desk, no rule.
    expect(view.offers.every((offer) => offer.rule === null && offer.outside === '')).toBe(true);
    expect(need(view.funds).principal).toBeLessThanOrEqual(need(view.funds).cash);
  });
});

it('their words follow the figures of the config', () => {
  const { syndications } = bankConfig, changed: BankConfig = { ...bankConfig, syndications: { ...syndications, capacity: 7, skin: 0.2, fees: [0.003, 0.005, 0.02] } }, [was, now] = [JSON.stringify(syndicationsUi), JSON.stringify(syndicationsUiFrom(changed))];
  for (const [before, after] of [['leads up to four loans', 'leads up to seven loans'], ['at least 10% of each loan', 'at least 20% of each loan'], ['for a fee of 0.25% at least', 'for a fee of 0.3% at least']] as const) { expect(was).toContain(before); expect(now).toContain(after); expect(now).not.toContain(before); }
  expect(was).not.toMatch(/\{[a-z]+:|·|→|\bcents\b/);
});
