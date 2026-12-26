import { bankConfig, businessCommandSchema, cardsUi, cardsUiFrom, type BankConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { launchCards } from '../bin/cards';
import { launchIssuing } from '../bin/issuing';
import { install, quote } from '../bin/merchant';
import { engine as merchants } from '../bin/ndfi';
import { engine as cards, play, sign } from '../bin/treasury';
import type { CardsView, DecisionPatch, Engine, GameState, MerchantView } from '../src/index';

/** What the screens of the card programs and of merchant services read (Stage 35, E2). */
const need = <T>(value: T | null | undefined): T => { if (value === null || value === undefined) throw new Error('missing'); return value; };
const cardsOf = (s: GameState, id = 1) => need(cards.familyView(s, id)) as CardsView;
const shopsOf = (s: GameState, id = 1) => need(merchants.familyView(s, id)) as MerchantView;
const last = (s: GameState, id = 1) => need(s.entityBooks?.services?.desks.find((d) => d.id === id)?.history.at(-1));
const why = (engine: Engine, s: GameState, patch: DecisionPatch) => { const { ok, issues } = engine.submitDecisions({ ...s }, patch); return ok ? null : need(need(issues[0]).reason); };
const direct = (engine: Engine, s: GameState, line: string) => need(engine.profitability(s, { span: 'month' }).health.find((row) => row.name === line)).direct;

describe('cards sold for an issuer', () => {
  const s = launchCards();
  play(s, 6);
  it('are told by the desk’s own record, and move nothing', () => {
    const hash = cards.hash(s), view = cardsOf(s), h = last(s), a = need(h.cards), m = need(view.months.at(-1));
    expect(cards.hash(s)).toBe(hash);
    expect(view).toMatchObject({ own: false, winding: false, company: 'issuer', brand: null, expires: 120, customers: h.stock, outstanding: a.receivable, termsClosed: null, tiers: [] });
    expect(m).toMatchObject({ customers: h.stock, active: a.active, spend: a.qualifying, share: a.share, bounty: a.bounty, own: null });
    expect(h.stock).toBeGreaterThan(20);
    // Every cost of the line in the accounts is in one of the page's lines, and none twice.
    expect(Math.abs(direct(cards, s, 'agentCards') - (m.payroll + m.payout + m.running))).toBeLessThanOrEqual(2);
  });
  it('are handed to their issuer alone, once the program closes', () => {
    const x = cards.load(cards.save(s)), hand = (counterparty: string) => ({ cardTransfer: { action: 'transfer' as const, id: 1, month: x.meta.monthIndex, counterparty, cost: 100_000 } });
    expect(why(cards, x, hand('issuer'))).toBe(cardsOf(x).handoverClosed);
    sign(x, { business: { id: 1, month: x.meta.monthIndex, action: 'runoff' } }); play(x);
    expect(cardsOf(x)).toMatchObject({ winding: true, handoverClosed: null });
    expect(why(cards, x, hand('another'))).toBe('Its cards can be handed only to the company that issues them.');
    expect(why(cards, x, hand('issuer'))).toBeNull();
  });
});

describe('the bank’s own cards', () => {
  const s = launchIssuing();
  play(s, 8);
  it('are told with what they lend, lose and pay, tier by tier', () => {
    const view = cardsOf(s), h = last(s), r = need(h.issuing), m = need(view.months.at(-1)), own = need(m.own), sum = (f: (b: (typeof r.books)[number]) => number) => r.books.reduce((n, b) => n + f(b), 0);
    expect(view).toMatchObject({ own: true, company: 'processor', expires: 120, termsClosed: null, outstanding: r.outstanding });
    expect(own).toMatchObject({ interchange: r.interchange, yearly: 0, rewards: r.rewards, interest: sum((b) => b.interest), provision: sum((b) => b.provision), balances: sum((b) => b.balance), limits: sum((b) => b.limit) });
    expect(own.balances).toBeGreaterThan(0);
    expect(m.partner).toBe(r.partner);
    expect(view.tiers.map((x) => x.accepted)).toEqual([true, true, true, true, false]);
    expect(view.tiers.reduce((n, x) => n + x.limit, 0)).toBe(own.limits);
    expect(Math.abs(direct(cards, s, 'ownCards') - (m.partner + m.payroll + m.payout + m.running + own.rewards))).toBeLessThanOrEqual(2);
  });
  it('run on the terms set, or on what a rule made of them', () => {
    const x = cards.load(cards.save(s)), desk = need(x.entityBooks?.services?.desks[0]), issuing = { ...need(desk.issuing), tier: 3, reward: { kind: 'none' as const } };
    sign(x, { service: { month: x.meta.monthIndex, lines: [{ id: 1, policy: { ...desk.policy, mode: 'policy', pricing: 'premium' }, issuing }] } });
    expect(cardsOf(x).terms.issuing?.policy).toEqual(issuing);
    play(x);
    expect(cardsOf(x).ran).toMatchObject({ tier: 3, reward: { kind: 'none' }, spread: issuing.spread + bankConfig.issuing.premiumPrice });
    expect(cardsOf(x).terms.issuing?.policy).toEqual(issuing);
  });
});

describe('merchant services', () => {
  it.each(['referral', 'iso', 'own'] as const)('are told by the desk’s own record: %s', (model) => {
    const s = install(model);
    merchants.advance(s, { target: { months: 6 }, stopOn: [] });
    const view = shopsOf(s), h = last(s), x = need(h.merchant), m = need(view.months.at(-1));
    expect(view).toMatchObject({ model, processor: 'atlas', merchants: h.stock, statement: { held: false, sum: x.restricted }, reserve: x.reserve, settlement: x.carry.settlement });
    // What shops paid is what is passed on and what is left, and what is left is the bank's part and the processor's.
    expect(m.passed + m.kept).toBe(x.charges);
    expect(m.partner).toBe(x.partner);
    expect(m.residual + m.bounty + m.partner).toBe(h.gross);
    expect(m.sales).toBeGreaterThan(0);
    expect(view.due.reduce((n, lot) => n + lot.withheld, 0)).toBe(x.reserve);
    expect(Math.abs(direct(merchants, s, 'merchant') - (m.payroll + m.payout + m.running - m.recovered))).toBeLessThanOrEqual(2);
    // The next step is one the schema takes, for the business it is raised from.
    if (model === 'own') expect(view.raise).toBeNull();
    else {
      const { model: next, terms } = need(view.raise);
      expect(next).toBe(model === 'referral' ? 'iso' : 'own');
      expect(terms.merchant).toMatchObject({ model: next, processor: 'atlas', upgradeFrom: 1 });
      expect(businessCommandSchema.safeParse({ action: 'launch', id: 2, month: 1, terms }).success).toBe(true);
    }
  });
  it('are refused each order with its reason, and closed in the same words', () => {
    const s = install('iso');
    merchants.advance(s, { target: { months: 4 }, stopOn: [] });
    const { policy } = need(s.entityBooks?.services?.desks[0]), month = () => s.meta.monthIndex;
    const ask = (merchant: object, x = s) => why(merchants, x, { service: { month: month(), lines: [{ id: 1, policy, merchant }] } } as DecisionPatch);
    const { sum } = shopsOf(s).statement;
    expect(ask({ action: 'reconcile', held: sum, processor: 'atlas', verified: true })).toBe(shopsOf(s).settleClosed);
    expect(shopsOf(s).settleClosed).toMatch(/there is nothing to put right/);
    expect(ask({ action: 'transfer', counterparty: 'another', cost: 100 })).toBe(shopsOf(s).handoverClosed);
    expect(shopsOf(s).handoverClosed).toBe('Its merchants are handed over only while it winds down. Close it first.');
    expect(ask({ action: 'renew', expires: 400, processor: 'other', verified: true })).toMatch(/with no other\.$/);
    expect(ask({ action: 'renew', expires: 100, processor: 'atlas', verified: true })).toBe('The agreement has to run longer than it does now.');
    // A statement held by the game's own incident is settled on the bank's records, and on no other sum.
    const x = merchants.load(merchants.save(s));
    need(last(x).merchant).carry.held = true;
    expect(shopsOf(x)).toMatchObject({ settleClosed: null, statement: { held: true, sum } });
    expect(ask({ action: 'reconcile', held: sum + 1, processor: 'atlas', verified: true }, x)).toBe('The sum does not agree with what the bank’s own records say is held.');
    expect(ask({ action: 'reconcile', held: sum, processor: 'atlas', verified: true }, x)).toBeNull();
    expect(quote('iso').merchant?.processor).toBe('atlas');
  });
});

describe('their words', () => {
  it('follow the figures of the config', () => {
    const { merchant, issuing } = bankConfig, changed: BankConfig = { ...bankConfig, merchant: { ...merchant, isoRisk: 0.4 }, issuing: { ...issuing, premiumPrice: 0.03 } }, [was, now] = [JSON.stringify(cardsUi), JSON.stringify(cardsUiFrom(changed))];
    for (const [before, after] of [['bears 35% of the losses', 'bears 40% of the losses'], ['by 2%. Lines are cut', 'by 3%. Lines are cut']] as const) { expect(was).toContain(before); expect(now).toContain(after); expect(now).not.toContain(before); }
    expect(was).not.toMatch(/\{[a-z]+:|·|→|\bcents\b/);
  });
});
