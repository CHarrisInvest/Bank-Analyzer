import { bankConfig, CUSTOMER_KINDS, HOLDINGS, SATISFACTION_DRIVERS, withService, type BusinessTerms } from '@denovo/config';
import type { GameState } from '@denovo/sim';
import { describe, expect, it } from 'vitest';
import { mandate } from '../../../packages/sim/bin/agency';
import { companyBench, need } from '../../../packages/sim/bin/company-lines';
import { discharged, openingPaid } from '../../../packages/sim/src/businesses/companies';
import { commercialCards, exposure, profile } from '../../../packages/sim/src/businesses/powers';
import { inventory } from '../../../packages/sim/src/businesses/trust-inventory';
import { marketAssets } from './business-games';

/**
 * Two businesses of one line, one after the other, on counties that have customers for both (before Stage 36, item 123): the second wins its own as if
 * the first had never been, and nothing of either is counted with the other. Every invariant is on. What a figure must be is read from the ledger, the
 * desks' own months or the counts of customers, never from the view that is asked.
 */
const assets = await marketAssets(true), b = companyBench(bankConfig, true, assets), { engine, c } = b;
const at = (s: GameState) => s.meta.monthIndex, desk = (s: GameState, id: number) => need(s.entityBooks?.services?.desks.find((d) => d.id === id)), last = (s: GameState, id: number) => need(desk(s, id).history.at(-1));
const reloaded = (s: GameState) => { const t = engine.load(engine.save(s)); expect(engine.hash(t)).toBe(engine.hash(s)); engine.loadForecast(engine.forecastPacket(s)); return t; };
function open(s: GameState, line: string, mode: 'build' | 'partner' = 'build', edit = (t: BusinessTerms): BusinessTerms => t): number {
  const drawn = need(engine.launchProposal(s, line, mode)), id = s.businesses.next, terms = edit(drawn.terms);
  b.sign(s, { business: { action: 'launch', id, month: at(s), terms } });
  for (let k = 0; b.caseOf(s, id).status !== 'effective'; k++) {
    if (k > 20 || ['refused', 'cancelled'].includes(b.caseOf(s, id).status)) throw Error(`${line} never approved: ${b.caseOf(s, id).status}`);
    b.play(s);
    if (b.caseOf(s, id).status === 'expired') b.sign(s, b.act(s, 'renew', id));
  }
  if (profile(c, line).entity !== 'bank') b.form(s, id, 400_000_000);
  b.sign(s, b.batch(s, [id, 'commit', exposure(terms.route)]));
  b.play(s);
  if (!openingPaid(s, b.caseOf(s, id))) throw Error(`${line} never set up`);
  return id;
}
/** Closed, its customers handed to a successor where its line has such an order, and played until nothing is left. */
function closed(s: GameState, id: number) {
  b.sign(s, b.act(s, 'runoff', id));
  b.play(s);
  for (let k = 0; !discharged(s, b.caseOf(s, id), at(s)); k++) {
    if (k > 20) throw Error('never over');
    const { cards, wealth } = b.caseOf(s, id).terms, order = { action: 'transfer' as const, id, month: at(s), counterparty: cards?.issuer ?? 'successor 1', cost: 100_000 };
    if (desk(s, id).history.at(-1)?.stock) engine.submitDecisions(s, cards ? { cardTransfer: order } : wealth ? { wealthTransfer: { ...order, clientConsent: true, successorQualified: true } } : { treasury: order });
    b.play(s);
  }
}
/** What the performance of a line's own row leads to, over a span. */
const leadsTo = (s: GameState, line: string, span: 'month' | 'trailing') => { const view = engine.performance(s, { cut: 'line', span, books: 'company' }); if (view.why !== null) throw Error(view.why); return need(view.rows.find((row) => row.key === line)).business; };
const holders = (s: GameState, kind: (typeof CUSTOMER_KINDS)[number]) => Number(s.customers.holders[CUSTOMER_KINDS.indexOf(kind) * HOLDINGS.length + HOLDINGS.indexOf('agentCard')]);
const sold = (s: GameState) => Number(s.customers.sold[HOLDINGS.indexOf('agentCard')]);

describe('cards, another company’s and the bank’s own, one after the other', () => {
  it('each wins its own cardholders once the one before it is over, and the counts are those of the desk at work', () => {
    const s = b.opening();
    b.sign(s, { modes: { staffing: 'manual' } });
    const first = open(s, 'agentCards', 'partner');
    b.play(s, 3);
    expect(last(s, first).stock).toBeGreaterThan(0);
    closed(s, first);
    const own = open(s, 'ownCards', 'partner');
    // Nothing is owed on a card yet: it is over with the month it closes in, and its desk stays in the books beside the next.
    closed(s, own);
    const kept = JSON.stringify(desk(s, first).history), second = open(s, 'agentCards', 'partner');
    b.play(s, 3);
    // The program that came after the bank's own cards is not replaced by them.
    expect(last(s, second).won).toBeGreaterThan(0);
    expect(engine.businesses(s).cases.find((x) => x.id === second)?.standing.holds).toEqual([]);
    expect(engine.familyView(s, second)).toMatchObject({ family: 'cards', replaced: false, customers: last(s, second).stock });
    expect([holders(s, 'households'), holders(s, 'smallBusinesses')]).toEqual([last(s, second).stock, 0]);
    expect(sold(s)).toBe(last(s, second).cross);
    expect(desk(s, second).history.reduce((n, h) => n + (h.cards?.bounty ?? 0), 0)).toBeGreaterThan(0);
    expect(JSON.stringify(desk(s, first).history.slice(0, (JSON.parse(kept) as unknown[]).length))).toBe(kept);
    for (const h of desk(s, first).history.slice((JSON.parse(kept) as unknown[]).length)) expect([h.stock, h.won, h.revenue, h.cards?.applications, h.cards?.acquisition]).toEqual([0, 0, 0, 0, 0]);
    // The bank's own again, beside it: the program wins nobody, and the loans on the books are the new desk's.
    const again = open(s, 'ownCards', 'partner');
    b.play(s, 3);
    const cards = last(s, again), books = need(cards.issuing).books;
    expect([cards.won > 0, last(s, second).won]).toEqual([true, 0]);
    expect(engine.businesses(s).cases.find((x) => x.id === second)?.standing.holds).toEqual(['ownCards']);
    books.forEach((book) => {
      const p = c.loans.findIndex((x) => x.id === book.id);
      expect(book.balance).toBeGreaterThan(0);
      expect(book.balance).toBe(b.balance(s.bank.ledger, need(c.loans[p]).ledger.balance));
    });
    for (const book of need(last(s, own).issuing).books) expect([book.balance, book.qualifying, book.interest, book.accounts]).toEqual([0, 0, 0, 0]);
    expect(holders(s, 'smallBusinesses')).toBeCloseTo(need(books[1]).accounts, 9);
    const t = reloaded(s);
    b.play(s, 2); b.play(t, 2);
    expect(engine.hash(t)).toBe(engine.hash(s));
    // Interest that comes in late is the new desk's, once: what a card product brought in cash is what its own statement says.
    const p = c.loans.findIndex((x) => x.id === 'credit_card_consumer'), cured = () => Number(s.bank.loans.curedInterest[p]);
    for (let k = 0; cured() === 0; k++) { if (k > 24) throw Error('nobody ever paid late'); b.play(s); }
    const [was, now] = desk(s, again).history.slice(-2).map((h) => need(need(h.issuing).books[0])), view = engine.performance(s, { cut: 'product', span: 'month', books: 'company' });
    if (!was || !now || view.why !== null) throw Error('no statement');
    expect(need(view.rows.find((row) => row.key === 'credit_card_consumer')).figures.cash).toBe(now.payments + now.recovered + cured() + was.accrued - now.qualifying);
  }, 90_000);
});

describe('cards of the bank’s own, twice, with what other desks read of them', () => {
  it('business customers’ payables, satisfaction and pools of card loans go by the cards at work, never by those that are over', () => {
    const s = b.opening();
    b.sign(s, { modes: { staffing: 'manual' } });
    const first = open(s, 'ownCards', 'partner');
    // Closed before anybody owes on a card.
    closed(s, first);
    const features = () => CUSTOMER_KINDS.map((_, kind) => Number(s.satisfaction.drivers[kind * SATISFACTION_DRIVERS.length + SATISFACTION_DRIVERS.indexOf('features')])), before = features();
    const cards = open(s, 'ownCards', 'partner'), books = () => need(last(s, cards).issuing).books;
    b.play(s, 3);
    // What the cards add for households, by hand: their part of all households, times what the reward is worth.
    const { points } = c.config.issuing, { policy } = need(last(s, cards).issuing), worth = Number(policy.reward.kind !== 'none') - Number(policy.annual > 0);
    expect(worth).not.toBe(0);
    expect(Math.sign(need(features()[0]) - need(before[0]))).toBe(Math.sign(worth));
    expect(Math.abs(need(features()[0]) - need(before[0]))).toBeLessThanOrEqual(points);
    const active = need(books()[1]).active;
    expect([active > 0, need(need(last(s, first).issuing).books[1]).active, commercialCards(s)]).toEqual([true, 0, active]);
    const treasury = open(s, 'treasury');
    b.play(s);
    open(s, 'integratedPayables');
    b.play(s, 2);
    expect(need(last(s, treasury).treasury).uses.map((use) => [use.name, use.blocked, use.units > 0])).toEqual([['integratedPayables', false, true]]);
    expect(last(s, treasury).commercialCards).toBe(need(need(desk(s, cards).history.at(-2)?.issuing).books[1]).active);
    reloaded(s);
    const pools = open(s, 'securitization', 'partner'), product = 'credit_card_consumer' as const;
    for (let k = 0; !s.entityBooks?.trusts?.[0]?.deals.length; k++) {
      if (k > 24) throw Error('no pool');
      const picks = inventory(c, s, product).lots.filter((lot) => lot.eligible > 1000 && lot.tier < 2).map((lot) => ({ tier: lot.tier, vintage: lot.vintage, amount: Math.floor(lot.eligible / 4) })).slice(0, 1);
      if (picks.length) engine.submitDecisions(s, { securitization: { month: at(s), id: pools, issue: { product, senior: 0.8, mezzanine: 0.1, retain: 0.05, limit: 0.15, isolated: true, exchange: true, control: false, fundInstead: false, bid: 1e11, trustee: need(b.caseOf(s, pools).terms.arranger).trustee, rating: 'A', servicing: 'retained', picks } } });
      b.play(s);
    }
    const pooled = need(s.entityBooks?.trusts?.[0]).deals.reduce((n, deal) => n + deal.pool.stock, 0);
    expect([pooled > 0, need(books()[0]).pooled, need(need(last(s, first).issuing).books[0]).pooled]).toEqual([true, pooled, undefined]);
    reloaded(s);
  }, 120_000);
});

describe('treasury management and its services', () => {
  it('a service is had again on the same desk, and all of them with a second desk: each page tells its own', () => {
    const s = b.opening();
    b.sign(s, { modes: { staffing: 'manual' } });
    const lives = [0, 1].map((life) => {
      const ended = at(s) - 1, host = open(s, 'treasury');
      b.play(s);
      // What the line earned is told of the one at work, though another ended within the year; a year in which both earned is no one's, a month leads to its own.
      const line = need(engine.lineResults(s).find((row) => row.line === 'treasury'));
      expect([need(line.months[0]).month >= b.caseOf(s, host).signed, line.net]).toEqual([true, line.months.reduce((n, one) => n + one.net, 0)]);
      if (life > 0) expect([at(s) - ended < 12, leadsTo(s, 'treasury', 'month'), leadsTo(s, 'treasury', 'trailing')]).toEqual([true, host, null]);
      const box = open(s, 'lockbox');
      b.sign(s, b.act(s, 'runoff', box));
      b.play(s);
      const boxes = open(s, 'lockbox'), ach = open(s, 'achOrigin');
      b.play(s, 2);
      expect(last(s, host).treasury?.uses.map((use) => [use.name, use.units > 0])).toEqual([['lockbox', true], ['achOrigin', true]]);
      // Its desk gone, a service cannot start again, on any desk: it is closed by an order of its own, and the line waits for that.
      b.sign(s, b.act(s, 'runoff', host));
      b.play(s);
      for (let k = 0; !discharged(s, b.caseOf(s, host), at(s)); k++) { if (k > 6) throw Error('never over'); engine.submitDecisions(s, { treasury: { action: 'transfer', id: host, month: at(s), counterparty: 'successor 1', cost: 100_000 } }); b.play(s); }
      expect(engine.submitDecisions({ ...s }, b.act(s, 'restart', ach)).issues[0]?.reason).toBe('Worked through a closed treasury');
      expect(engine.businesses(s).cases.find((x) => x.id === ach)?.standing).toMatchObject({ bars: ['Worked through a closed treasury'], restart: { open: false, stands: [{ what: 'other', why: 'Worked through a closed treasury' }] } });
      const held = () => engine.businessCatalog(s).lines.find((row) => row.id === 'treasury')?.held;
      expect(held()).toMatchObject({ what: 'closing', line: 'lockbox', business: boxes });
      for (const id of [boxes, ach]) b.sign(s, b.act(s, 'runoff', id));
      b.play(s);
      expect(held()).toBeNull();
      return { host, box, boxes, ach };
    });
    const [one, two] = [need(lives[0]), need(lives[1])], rows = (id: number) => { const view = engine.familyView(s, id); return view?.family === 'treasury' ? view.services.flatMap((row) => (row.business === null ? [] : [row.business])) : []; };
    expect([rows(one.host).sort((x, y) => x - y), rows(two.host).sort((x, y) => x - y)]).toEqual([[one.boxes, one.ach], [two.boxes, two.ach]]);
    expect(engine.businesses(s).cases.map((x) => [x.id, x.standing.host, x.standing.finished])).toEqual([one, two].flatMap(({ host, box, boxes, ach }) => [[host, null, true], [box, host, true], [boxes, host, true], [ach, host, true]]));
    reloaded(s);
  }, 90_000);
});

describe('an investment program with an outside broker, and the group’s own broker-dealer', () => {
  const services = (t: BusinessTerms) => (['sweep', 'credit'] as const).reduce((terms, service) => withService(terms, `wealth.network.brokerage.${service}`, true), t);
  it('the second has its clients’ cash and loans on the bank’s books, and the first none', () => {
    const s = b.opening();
    b.sign(s, { modes: { staffing: 'manual' } });
    const sweeps = (t: BusinessTerms) => withService(t, 'wealth.dealer.brokerage.sweep', true), before = [0, 0];
    // The first program works until its clients' cash and loans are on the bank's books; they are gone before its clients are handed on.
    [before[0]] = [open(s, 'networking', 'partner', services)];
    b.play(s, 10);
    expect([need(last(s, before[0] ?? 0).custody).sweep > 0, need(last(s, before[0] ?? 0).custody).debt > 0]).toEqual([true, true]);
    closed(s, before[0] ?? 0);
    [before[1]] = [open(s, 'brokerDealer', 'build', sweeps)];
    closed(s, before[1] ?? 0);
    const [program = 0, dealer = 0] = [open(s, 'networking', 'partner', services), open(s, 'brokerDealer', 'build', sweeps)];
    b.play(s, 12);
    const custody = need(last(s, program).custody), own = need(last(s, dealer).dealer), money = (id: string) => b.balance(s.bank.ledger, need(c.deposits.find((p) => p.id === id)).ledger.balance);
    expect([custody.sweep > 0, custody.debt > 0, own.sweep > 0]).toEqual([true, true, true]);
    expect(custody.sweep + own.sweep).toBe(-money('sweep_brokerage'));
    expect(custody.debt).toBe(b.balance(s.bank.ledger, need(c.loans.find((p) => p.id === 'securities_based')).ledger.balance));
    expect(before.map((id) => [last(s, id).custody?.sweep ?? last(s, id).dealer?.sweep, last(s, id).custody?.expense ?? last(s, id).dealerExpense])).toEqual([[0, 0], [0, 0]]);
    // What each partner's agreement brought is told by its own row, and together they are the whole.
    const report = engine.performance(s, { cut: 'partner', span: 'trailing', books: 'company' });
    if (report.why !== null) throw Error(report.why);
    expect(report.rows.flatMap((row) => (row.business === null ? [] : [row.business]))).toEqual([program]);
    // The second the bank set up in that line is the second, though the first has no row any more.
    expect(report.rows.flatMap((row) => row.rank ?? [])).toEqual([2]);
    expect(report.rows.reduce((n, row) => n + row.figures.net, 0)).toBe(report.statement);
    expect(need(report.rows.find((row) => row.business === program)).figures.averageBalance).toBeGreaterThan(0);
    reloaded(s);
  }, 90_000);

  it('sells an agency’s annuities again once the program that did is over, and the agency’s months name the one that sold them', () => {
    const s = b.opening();
    b.sign(s, { modes: { staffing: 'manual' } });
    const agency = open(s, 'agency', 'build', (t) => ({ ...t, agency: { ...mandate, state: s.setup.homeState } }));
    const sells = (t: BusinessTerms) => { const terms = withService(t, 'wealth.network.brokerage.annuity', true) as { wealth: { network: { brokerage: { annuity: object } } } }; Object.assign(terms.wealth.network.brokerage.annuity, { agencyId: agency, carrier: mandate.carrier, replacement: mandate.alternate?.carrier }); return terms as unknown as BusinessTerms; };
    const first = open(s, 'networking', 'partner', sells);
    expect(engine.submitDecisions({ ...s }, { business: { action: 'launch', id: s.businesses.next, month: at(s), terms: sells(need(engine.launchProposal(s, 'networking', 'partner')).terms) } }).ok).toBe(false);
    closed(s, first);
    const second = open(s, 'networking', 'partner', sells);
    b.play(s, 8);
    expect(last(s, agency).agency?.inputs.annuity).toMatchObject({ source: second });
    expect(last(s, agency).agency?.inputs.annuity?.gross).toBeGreaterThan(0);
    reloaded(s);
  }, 90_000);
});
