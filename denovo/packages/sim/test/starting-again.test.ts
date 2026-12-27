import { authority, handoverOf } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import type { GameState } from '../src/index';
import { discharged, openingPaid } from '../src/businesses/companies';
import { exposure, isParent, profile } from '../src/businesses/powers';
import { companyBench, need } from '../bin/company-lines';
import * as issuing from '../bin/issuing';
import * as guaranteed from '../bin/sba';
import * as lending from '../bin/servicing';
import * as desks from '../bin/treasury';
import { inventory } from '../src/businesses/trust-inventory';

/**
 * Every line had twice (12 §§1, 8; before Stage 36, item 123): opened, closed, over by its own books, and opened again, on one invented bank with every
 * invariant on. Sums are read from the ledgers and the cases as signed, never from a view. What two lives with customers do to one another is in
 * `apps/web/test/two-lives.test.ts`, on data whose counties have some.
 */
const b = companyBench(), { engine, c } = b, start = engine.save(b.opening());
const at = (s: GameState) => s.meta.monthIndex;
const reloaded = (s: GameState) => { const t = engine.load(engine.save(s)); expect(engine.hash(t)).toBe(engine.hash(s)); engine.loadForecast(engine.forecastPacket(s)); return t; };
const wayOf = (line: string) => (need(authority.profiles.find((p) => p.id === line)).modes.includes('build') ? 'build' : 'partner');
/** Launched on the terms proposed, approved and set up. */
function open(s: GameState, line: string): number {
  const drawn = need(engine.launchProposal(s, line, wayOf(line))), id = s.businesses.next;
  b.sign(s, { business: { action: 'launch', id, month: at(s), terms: drawn.terms } });
  for (let k = 0; b.caseOf(s, id).status !== 'effective'; k++) {
    if (k > 20 || ['refused', 'cancelled'].includes(b.caseOf(s, id).status)) throw Error(`${line} never approved: ${b.caseOf(s, id).status}`);
    b.play(s);
    if (b.caseOf(s, id).status === 'expired') b.sign(s, b.act(s, 'renew', id));
  }
  if (profile(c, line).entity !== 'bank') b.form(s, id, need(drawn.capital));
  b.sign(s, b.batch(s, [id, 'commit', exposure(drawn.terms.route)]));
  b.play(s);
  if (!openingPaid(s, b.caseOf(s, id))) throw Error(`${line} never set up`);
  return id;
}
function closed(s: GameState, id: number): GameState {
  b.sign(s, b.act(s, 'runoff', id));
  b.play(s);
  for (let k = 0; !discharged(s, b.caseOf(s, id), at(s)); k++) { if (k > 8) throw Error('never over'); b.play(s); }
  return s;
}
/** What was signed of a business and what became of its desk; the months the desk goes on closing, with nothing in them, are left out. */
function recordOf(s: GameState, id: number) {
  const desk = (b.deskAt(s, id) ?? s.mortgages?.find((d) => d.id === id)) as object | undefined;
  return JSON.stringify({ item: b.caseOf(s, id), desk: desk && { ...desk, history: 0, wealthBasis: 0, trustBasis: 0 } });
}
const LINES = ['treasury', 'agentCards', 'ownCards', 'merchant', 'mortgage', 'mortgageOffice', 'servicing', 'servicingOffice', 'sba', 'baas_sponsor', 'prepaid_payroll', 'hsa_custodian', 'fund_finance', 'abl', 'protection', 'agency', 'networking', 'privateBanking', 'ria', 'advisory', 'brokerDealer', 'trust'];

describe('a line closed and had again', () => {
  it.each(LINES)('is a new business beside the record of the first, and each has a number, a desk and money of its own: %s', (line) => {
    const s = engine.load(start), first = closed(s, open(s, line)), one = s.businesses.next - 1, record = recordOf(first, one), money = b.caseOf(s, one).terms.route;
    reloaded(s);
    const two = open(s, line), again = b.caseOf(s, two), before = b.caseOf(s, one);
    expect([two, again.id === before.id, again.reviews.length]).toEqual([one + 1, false, before.reviews.length]);
    for (const review of again.reviews) expect(before.reviews.map((x) => x.id)).not.toContain(review.id);
    expect(again.signed).toBeGreaterThan(Math.max(...before.reviews.map((x) => x.due), before.signed));
    expect(recordOf(s, one)).toBe(record);
    // Set up twice, each paid for by the order the board let through for it.
    const paid = s.governance.minutes.filter((m) => m.effective !== null && m.proposal.terms.includes('"entityOrder"') && m.proposal.terms.includes('"commit"')).map((m) => (JSON.parse(m.proposal.terms) as { id: number; entityOrder: { amount: number } }));
    expect(paid.map((m) => [m.id, m.entityOrder.amount])).toEqual([[one, exposure(money)], [two, exposure(again.terms.route)]]);
    if (profile(c, line).entity !== 'bank') {
      const [old, now] = [b.child(s, one), b.child(s, two)];
      expect([old.id === now.id, old.owner, now.owner]).toEqual([false, isParent(profile(c, line)) ? 2 : 1, isParent(profile(c, line)) ? 2 : 1]);
      // What the first still holds goes home by an order of its own, and the second's stays where it is.
      const left = b.cash(s, one) - old.tax.payable, mine = b.cash(s, two);
      expect(left).toBeGreaterThan(0);
      b.sign(s, b.batch(s, [one, 'distribute', left]));
      const without = engine.load(engine.save(s));
      expect(b.settled(b.play(without), one)).toMatchObject({ action: 'distribute', amount: left });
      expect(b.cash(without, one)).toBe(b.child(without, one).tax.payable);
      expect(mine).toBeGreaterThan(0);
    }
    const t = reloaded(s);
    b.play(s, 2); b.play(t, 2);
    expect(engine.hash(t)).toBe(engine.hash(s));
    // And a third, by the same rule.
    closed(s, two);
    expect(engine.businessCatalog(s).lines.find((row) => row.id === line)?.held).toBeNull();
    reloaded(s);
  });
});

describe('what one life asks of another', () => {
  it('a trust department’s service ends with the department, and both are had again: each service is of the department it was opened under', () => {
    const s = engine.load(start), trust = open(s, 'trust'), custody = open(s, 'custody'), held = (line: string) => engine.businessCatalog(s).lines.find((row) => row.id === line)?.held ?? null;
    b.sign(s, b.act(s, 'runoff', custody));
    b.play(s, 2);
    // Its clients stay until the department has none, and so does its share of the department's costs.
    expect([discharged(s, b.caseOf(s, custody), at(s)), held('custody')?.what]).toEqual([false, 'closing']);
    closed(s, trust);
    expect([discharged(s, b.caseOf(s, custody), at(s)), held('custody'), held('trust')]).toEqual([true, null, null]);
    const [department, service] = [open(s, 'trust'), open(s, 'custody')], view = () => engine.businesses(s).cases.map((x) => [x.id, x.standing.host, x.standing.finished]);
    expect(view()).toEqual([[trust, null, true], [custody, trust, true], [department, null, false], [service, department, false]]);
    expect(s.entityBooks?.services?.desks.map((d) => [d.id, d.fiduciary?.map((m) => m.id)])).toEqual([[trust, [custody]], [department, [service]]]);
    reloaded(s);
  });

  it('a private bank is handed to an outside broker though the bank had such a program before', () => {
    const s = engine.load(start);
    closed(s, open(s, 'networking'));
    const own = open(s, 'privateBanking'), terms = need(engine.ordersOpen(s, own)?.handover);
    b.sign(s, { business: { action: 'convert', id: own, month: at(s), ...handoverOf(terms) } });
    b.play(s);
    expect(s.businesses.cases.at(-1)).toMatchObject({ converts: own, terms: { line: 'networking' } });
    reloaded(s);
  });

  it('a save in which the second was signed before the first was over is refused', () => {
    const s = engine.load(start), first = open(s, 'treasury');
    closed(s, first);
    open(s, 'treasury');
    b.play(s, 2);
    const signed = need(s.businesses.cases[1]).signed, late = engine.load(engine.save(s));
    Object.assign(need(late.entityBooks?.services?.desks[0]), { completed: signed });
    expect(() => engine.load(engine.save(late))).toThrow();
    Object.assign(need(late.entityBooks?.services?.desks[0]), { completed: signed - 1 });
    engine.load(engine.save(late));
  });

  it('a handover the board lets no sum go for says that, and not that a smaller one would do (item 147)', () => {
    const s = engine.load(start), id = open(s, 'treasury'), { concern } = c.config.governance, { sentiment } = s.governance;
    const why = (level: number) => { s.governance = { ...s.governance, sentiment: level }; return engine.ordersOpen(s, id)?.acts.find((act) => act.action === 'convert')?.why ?? null; };
    expect([why(sentiment), why(concern), why(concern - 1)]).toEqual([null, 'Board confidence allows no payment', 'Board confidence allows no payment']);
    // The engine's own refusal stays as it was.
    const terms = need(engine.ordersOpen(s, id)?.handover);
    expect(engine.submitDecisions({ ...s }, { business: { action: 'convert', id, month: at(s), ...handoverOf(terms) } }).issues[0]?.reason).toBe('Risk exceeds mandate');
  });
});

describe('home loans and the servicing of them, twice', () => {
  it('the second makes, sells and collects its own loans, and the bank’s rights are the second’s alone', () => {
    const { engine: own, funded, play, sign } = lending, s = funded(), of = (id: number) => need(s.businesses.cases.find((x) => x.id === id));
    const over = (id: number) => { for (let k = 0; !discharged(s, of(id), at(s)); k++) { if (k > 12) throw Error('never over'); play(s); } };
    const order = (id: number, action: 'runoff' | 'renew') => ({ business: { id, month: at(s), action } });
    play(s, 8);
    const [desk, servicer] = [need(s.mortgages?.[0]), need(s.entityBooks?.servicing?.[0])];
    expect([desk.history.some((h) => h.closed > 0), servicer.cohorts.length > 0]).toEqual([true, true]);
    sign(s, order(1, 'runoff')); play(s); over(1);
    sign(s, order(2, 'runoff')); play(s);
    expect(discharged(s, of(2), at(s))).toBe(false);
    sign(s, { servicing: { id: 2, month: at(s), transfer: true } }); play(s); over(2);
    expect([s.bank.msr, s.bank.msrReserve]).toEqual([0, 0]);
    const made = JSON.stringify(desk.history.map((h) => h.closed)), lines = [1, 2].map((id) => of(id).terms);
    for (const terms of lines) {
      const id = s.businesses.next, fresh = need(own.launchProposal(s, terms.line, 'build')).terms;
      sign(s, { business: { action: 'launch', id, month: at(s), terms: { ...fresh, route: terms.route, ...(terms.mortgage ? { mortgage: terms.mortgage } : {}) } } });
      for (let k = 0; of(id).status !== 'effective'; k++) { if (k > 16) throw Error('never approved'); play(s); if (of(id).status === 'expired') sign(s, order(id, 'renew')); }
      sign(s, { entityOrders: [{ action: 'commit', id, month: at(s), amount: exposure(terms.route) }] });
      play(s);
    }
    sign(s, { servicing: { id: 4, month: at(s), policy: servicer.policy } });
    play(s, 9);
    const [homes, books] = [need(s.mortgages?.find((d) => d.id === 3)), need(s.entityBooks?.servicing?.find((d) => d.id === 4))], now = need(books.history.at(-1));
    expect([homes.history.some((h) => h.closed > 0), now.stock > 0, s.bank.msr]).toEqual([true, true, now.right]);
    const first = need(s.mortgages?.find((d) => d.id === 1));
    expect(JSON.stringify(first.history.map((h) => h.closed)).startsWith(made.slice(0, -1))).toBe(true);
    expect(first.history.slice(-9).every((h) => h.closed === 0 && h.expense === 0)).toBe(true);
    // What the line earned is told of the second alone, from the month it was set up in.
    const line = need(own.lineResults(s).find((row) => row.line === 'servicing'));
    expect(need(line.months[0]).month).toBeGreaterThan(need(of(2).effective) + 12);
    const t = own.load(own.save(s));
    play(s, 2); play(t, 2);
    expect(own.hash(t)).toBe(own.hash(s));
  }, 60_000);
});

describe('guaranteed lending', () => {
  it('is over once the last loan it made is repaid, the part the bank kept as well, and not while one is left', () => {
    const s = guaranteed.launch(), { engine: own, play, sign } = guaranteed, of = (id: number) => need(s.businesses.cases.find((x) => x.id === id)), left = () => s.bank.loans.sba?.filter((x) => x.desk === 1).length ?? 0;
    play(s, 6);
    expect(left()).toBeGreaterThan(0);
    sign(s, { business: { id: 1, month: at(s), action: 'runoff' } });
    play(s, 4);
    let months = 0;
    for (; left() > 0; months++) {
      if (months > 260) throw Error('never repaid');
      if (months % 12 === 0) expect([discharged(s, of(1), at(s)), own.businesses(s).cases[0]?.standing.finished, own.businessCatalog(s).lines.find((row) => row.id === 'sba')?.held?.what]).toEqual([false, false, 'closing']);
      play(s);
    }
    play(s);
    expect([discharged(s, of(1), at(s)), own.businesses(s).cases[0]?.standing.finished, own.businessCatalog(s).lines.find((row) => row.id === 'sba')?.held]).toEqual([true, true, null]);
    expect(months).toBeGreaterThan(24);
  }, 60_000);
});

describe('cards handed to their processor for a sum', () => {
  it('leave a save that opens: the sum is among the costs their month is checked by', () => {
    const s = issuing.launchIssuing(), { engine: own, play, sign } = desks, last = () => need(s.entityBooks?.services?.desks[0]?.history.at(-1));
    const arranger = { trustee: 'trustee', rater: 'rater', accepted: true, expires: 180, servicer: 'vendor', approved: true } as const;
    play(s);
    sign(s, { business: { month: at(s), id: 2, action: 'launch', terms: { line: 'securitization', arranger, route: { mode: 'partner', bankShare: 0.8, setupCents: 1_000_000, counterparty: 'firm' } } } });
    play(s, 7);
    sign(s, { entityOrders: [{ id: 2, action: 'commit', month: at(s), amount: 1_000_000 }] });
    play(s, 7);
    // What cardholders owe is sold into a pool, so that a day comes on which cards are out and nothing is owed to the bank.
    const picks = inventory(own.catalog, s, 'credit_card_consumer').lots.filter((x) => x.eligible > 1000 && x.tier < 2).map((x) => ({ tier: x.tier, vintage: x.vintage, amount: Math.floor(x.eligible / 4) })).slice(0, 1);
    sign(s, { securitization: { month: at(s), id: 2, issue: { product: 'credit_card_consumer', senior: 0.8, mezzanine: 0.1, retain: 0.05, limit: 0.15, isolated: true, exchange: true, control: false, fundInstead: false, bid: 1e11, trustee: 'trustee', rating: 'A', servicing: 'retained', picks } } });
    play(s);
    sign(s, { business: { id: 1, month: at(s), action: 'runoff' } });
    play(s);
    for (let k = 0; !last().handoff; k++) {
      if (k > 90 || !last().stock) throw Error('never handed on');
      if (!last().issuing?.outstanding) own.submitDecisions(s, { cardTransfer: { action: 'transfer', id: 1, month: at(s), counterparty: 'processor', cost: 100_000 } });
      play(s);
    }
    expect(last().handoff?.cost).toBe(100_000);
    expect(own.hash(own.load(own.save(s)))).toBe(own.hash(s));
  }, 60_000);
});
