import { describe, expect, it, vi } from 'vitest';
import { bankConfig, type ServiceEdits } from '@denovo/config';
import type { DecisionPatch, Engine, GameState } from '../src/index';
import { engine as abl, opening as openAbl } from '../bin/abl';
import { mandate as agencyTerms, openAgency } from '../bin/agency';
import { bid, opening as openBaas } from '../bin/baas';
import { example as brokerage, openBroker } from '../bin/brokerage';
import { launchCards } from '../bin/cards';
import { companyBench, lineOf } from '../bin/company-lines';
import { engine as correspondent, opening as openCorrespondent } from '../bin/correspondent';
import { engine as derivatives, openDesk as openSwaps, swap, tickets } from '../bin/customer-derivatives';
import { openDealer } from '../bin/dealer';
import { launchIssuing } from '../bin/issuing';
import { engine as acquirer, install } from '../bin/merchant';
import { engine as funds, opening as openFunds } from '../bin/ndfi';
import { engine, launch as openTreasury, terms as clientTerms } from '../bin/treasury';
import { openTrust } from '../bin/trust';
import { engine as warehouse, opening as openWarehouse } from '../bin/warehouse';
import { openWealth } from '../bin/wealth';
import { act, allBack, convert, deskOf, eachAndEveryPair, everyWithdrawal, grown, launch, money, month, need, offer, play, refOf, service, sign, staffing, transfer } from './withdraw-fixture';

// Every pair of a line's orders is signed, saved, taken back and played.
vi.setConfig({ testTimeout: 90_000 });

describe('withdrawn, alone and beside another, an order leaves the game that never signed it:', () => {
  it('a service desk’s price and growth, a price asked for it, its closing, its first boxes, and the way overhead is shared', () => {
    const s = openTreasury();
    sign(engine, s, staffing('policy'));
    play(engine, s, 2);
    allBack(eachAndEveryPair(engine, s, {
      service: grown(40), offer: offer(), runoff: act('runoff'),
      boxes: (x) => ({ treasury: { action: 'boxes', month: month(x), terms: { office: 0, capacity: 100, rent: 1000, mode: 'manual' } } }),
      allocation: (x) => ({ allocation: { month: month(x), method: 'rwa' } }),
    }), 'service.order', 'business.offer', 'business.runoff', 'treasury.boxes', 'allocation.order');
  });
  it('the agent’s cards: their customers handed over once the desk is closing', () => {
    const s = launchCards();
    sign(engine, s, staffing('manual'));
    play(engine, s, 6);
    sign(engine, s, act('runoff'));
    play(engine, s);
    const handed = (x: GameState): DecisionPatch => ({ cardTransfer: { action: 'transfer', id: 1, month: month(x), counterparty: 'issuer', cost: 100_000_000_000 } });
    allBack(eachAndEveryPair(engine, s, { handed, offer: offer(), service: grown(5) }), 'cardTransfer.transfer', 'service.order');
    // One the successor refused is in the log, and the next is taken back to the month of it.
    sign(engine, s, handed);
    play(engine, s);
    expect(deskOf(s).changed).toBe(month(s) - 1);
    expect(everyWithdrawal(engine, engine.save(s), [handed(s)])).toMatchObject([{ why: null }]);
  });
  it('a trust department’s clients handed over', () => {
    const s = play(engine, openTrust(), 8);
    sign(engine, s, act('runoff'));
    play(engine, s);
    allBack(eachAndEveryPair(engine, s, { handed: transfer('trustTransfer'), offer: offer() }), 'trustTransfer.transfer');
  });
  it('an agency’s clients handed over', () => {
    const s = play(engine, openAgency(), 6);
    sign(engine, s, act('runoff'));
    play(engine, s);
    allBack(eachAndEveryPair(engine, s, { handed: transfer('agencyTransfer'), offer: offer() }), 'agencyTransfer.transfer');
  });
  it('an advisory desk’s clients handed over', () => {
    const s = play(engine, openWealth(), 6);
    sign(engine, s, act('runoff'));
    play(engine, s);
    allBack(eachAndEveryPair(engine, s, { handed: transfer('wealthTransfer'), offer: offer() }), 'wealthTransfer.transfer');
  });
  it.each<[string, Engine, () => GameState, number, Partial<ServiceEdits['lines'][number]>]>([
    ['asset-based lending', abl, openAbl, 12, { abl: { notices: [{ id: 1, status: 'normal', hold: true }] } }],
    ['fund finance', funds, openFunds, 9, { ndfi: { notices: [{ id: 1, status: 'normal', hold: true }] } }],
    ['warehouse lending', warehouse, openWarehouse, 9, { warehouse: { notices: [{ id: 1, status: 'delay' }] } }],
    ['correspondent banking', correspondent, openCorrespondent, 6, { interbank: { notices: [], recall: true } }],
    ['merchant services', acquirer, () => install('own'), 3, { merchant: { action: 'renew', expires: 300, processor: 'atlas', verified: true } }],
  ])('orders for the files and clients of %s', (_, e, open, months, row) => {
    allBack(eachAndEveryPair(e, play(e, open(), months), { files: service(row), grown: grown(3), offer: offer(), runoff: act('runoff') }), 'service.order', 'business.runoff');
  });
  it('a bid for an outside program, and what it spends to find more', () => {
    const s = play(funds, openBaas(), 4), id = need(deskOf(s).history.at(-1)?.program?.book.offer).id;
    allBack(eachAndEveryPair(funds, s, { bid: service({ program: bid(id) }), runoff: act('runoff'), offer: offer() }), 'service.order', 'business.runoff');
    // A first sum for a search goes back to none.
    expect(everyWithdrawal(funds, funds.save(s), [service({ digital: 45_000, program: bid(id) })(s)])).toMatchObject([{ why: null }]);
    // And a second sum to the first.
    sign(funds, s, service({ program: bid(id), digital: 45_000 }));
    play(funds, s, 3);
    expect(deskOf(s).history.at(-1)?.program?.input.digital).toBe(45_000);
    expect(everyWithdrawal(funds, funds.save(s), [service({ digital: 90_000 })(s)])).toMatchObject([{ why: null }]);
    sign(funds, s, service({ digital: 90_000 }));
    expect(funds.withdraw(s, refOf(need(funds.signedOrders(s)[0]))).ok).toBe(true);
    expect(deskOf(s).digital).toBe(45_000);
  });
  it('the terms of the bank’s own cards and of a brokerage, and what its clients hold elsewhere, where the player set them by hand', () => {
    const cards = launchIssuing();
    sign(engine, cards, staffing('manual'));
    play(engine, cards, 3);
    const issuing = need(deskOf(cards).issuing);
    allBack(eachAndEveryPair(engine, cards, { terms: service({ issuing: { ...issuing, annual: 6000, review: 'cut' } }), grown: grown(3), offer: offer() }), 'service.order');
    const broker = openBroker();
    sign(engine, broker, staffing('manual'));
    play(engine, broker, 3);
    const own = need(deskOf(broker).brokerage);
    allBack(eachAndEveryPair(engine, broker, { terms: service({ brokerage: { ...own, ltv: 0.5 } }), linked: service({ linkedDeposits: 24_000_000 }), runoff: act('runoff') }), 'service.order');
  });
  it('accounts delivered to the bank’s own broker-dealer', () => {
    const s = openDealer();
    sign(engine, s, staffing('manual'));
    openBroker({ supervised: true, policy: brokerage.policy, sweep: need(brokerage.sweep) }, s);
    play(engine, s, 7);
    const delivery = { source: 2, provider: 'outside', authorized: true, release: true, consent: 0.5, portable: 0.8, disputed: 0.25, accepted: true } as const;
    allBack(eachAndEveryPair(engine, s, { delivery: service({ delivery }), offer: offer() }), 'service.order');
  });
  it('swaps: a ticket, a policy or a renewal, a restart, a hand to a partner that carries the renewal, and money', () => {
    const s = openSwaps(), sold = tickets(s).slice(0, 1);
    sign(derivatives, s, (x) => ({ swaps: { id: 1, month: month(x), tickets: sold } }));
    play(derivatives, s);
    const order = (o: object) => (x: GameState): DecisionPatch => ({ swaps: { id: 1, month: month(x), ...o } as never });
    const orders = { tickets: order({ tickets: tickets(s).slice(0, 1) }), renew: order({ renew: { dealer: swap.dealer, expires: 300, accepted: true } }), convert: convert(), offer: offer(), runoff: act('runoff') };
    expect(tickets(s).length).toBeGreaterThan(0);
    const of = eachAndEveryPair(derivatives, s, orders);
    // The partner’s agreement was drawn up on the new date.
    expect(of('swaps.order').firsts).toEqual(['business.convert']);
    allBack(of, 'business.convert', 'business.offer', 'business.runoff');
  });
  it('a restart that stands on the terms signed before it: the terms are taken back after it', () => {
    const b = companyBench(), s = b.opening(), [id = 0] = b.authorize(s, lineOf('settlement'));
    b.form(s, id);
    b.open(s, id);
    play(b.engine, s, 3);
    allBack(eachAndEveryPair(b.engine, s, { money: money([id, 'capitalize', 1_000_000]), convert: convert({ counterparty: 'closer' }, id), runoff: act('runoff', id) }), 'entityOrders.capitalize', 'business.convert', 'business.runoff');
    sign(b.engine, s, staffing('manual'));
    const policy = (review: boolean) => (x: GameState): DecisionPatch => ({ titleCompany: { id, month: month(x), policy: { ...need(x.entityBooks?.titleCompanies?.[0]).policy, review } } });
    sign(b.engine, s, policy(false));
    b.play(s);
    expect(b.caseOf(s, id).status).toBe('suspended');
    const both = [policy(true)(s), act('restart', id)(s)];
    expect(everyWithdrawal(b.engine, b.engine.save(s), both)).toMatchObject([{ why: expect.stringMatching(/^Another order/) as string, first: 'business.restart' }, { why: null }]);
    allBack(eachAndEveryPair(b.engine, s, { policy: policy(true), runoff: act('runoff', id) }), 'titleCompany.order', 'business.runoff');
  });
  it('proposals of a month, by their numbers: the last goes first, and its board’s minute with it', () => {
    const b = companyBench(), s = b.opening(), take = (line: string) => launch(lineOf(line).terms);
    const e = b.engine, bytes = e.save(s);
    const one = take('swapOffice')(s), two = { business: { ...need(take('settlement')(s).business), id: s.businesses.next + 1 } } as DecisionPatch;
    expect(everyWithdrawal(e, bytes, [one])).toMatchObject([{ why: null }]);
    expect(everyWithdrawal(e, bytes, [one, two])).toMatchObject([{ why: expect.stringMatching(/^Another order/) as string, first: 'business.launch' }, { why: null }]);
    sign(e, s, () => one, () => two);
    const minutes = s.governance.minutes.length;
    for (const order of [...e.signedOrders(s)].reverse()) expect(e.withdraw(s, refOf(order))).toEqual({ ok: true, issues: [] });
    expect([e.hash(s), s.businesses.next, s.governance.minutes.length]).toEqual([e.hash(e.load(bytes)), 1, minutes - 2]);
    // Withdrawn at the door, the number is free again for another.
    sign(e, s, take('cdcCompany'));
    expect(s.businesses.cases.map((c) => [c.id, c.terms.line])).toEqual([[1, 'cdcCompany']]);
  });
  it('a proposal stopped or renewed after the month it was signed in, and the money that forms its company', () => {
    const b = companyBench(), s = b.opening(), e = b.engine;
    sign(e, s, launch(lineOf('swapOffice').terms));
    play(e, s);
    const caseOf = () => need(s.businesses.cases[0]);
    allBack(eachAndEveryPair(e, s, { cancel: act('cancel'), next: launch(lineOf('settlement').terms) }), 'business.cancel', 'business.launch');
    for (let k = 0; caseOf().status !== 'expired' && k < 24; k++) play(e, s);
    expect(caseOf().status).toBe('expired');
    allBack(eachAndEveryPair(e, s, { renew: act('renew') }), 'business.renew');
  });
  it('one order of a batch of the group’s money, or all of it, and the books it opened', () => {
    const b = companyBench(), s = b.opening(), e = b.engine, [one = 0, two = 0] = b.authorize(s, lineOf('swapOffice'), lineOf('settlement'));
    expect(s.entityBooks).toBeUndefined();
    const batch = money([one, 'capitalize', 20_000_000], [two, 'capitalize', 60_000_000]);
    const boxes = (x: GameState): DecisionPatch => ({ treasury: { action: 'boxes', month: month(x), terms: { office: 0, capacity: 100, rent: 1000, mode: 'manual' } } });
    allBack(eachAndEveryPair(e, s, { batch, boxes, runoff: act('runoff', one) }), 'entityOrders.capitalize', 'treasury.boxes');
    const bytes = e.save(s);
    sign(e, s, batch);
    for (const order of e.signedOrders(s)) expect(e.withdraw(s, refOf(order)).ok).toBe(true);
    expect([e.hash(s), 'entityBooks' in s]).toEqual([e.hash(e.load(bytes)), false]);
    b.form(s, one);
    b.form(s, two);
    allBack(eachAndEveryPair(e, s, { commit: money([one, 'commit', 1_000_000]), advance: money([two, 'advance', 1_000_000]), offer: launch(lineOf('cdcCompany').terms) }), 'entityOrders.commit', 'entityOrders.advance');
  });
});

describe('what an order replaced is put back, and what was played stays:', () => {
  const reason = (e: Engine, s: GameState, make: (s: GameState) => DecisionPatch) => {
    const [out] = everyWithdrawal(e, e.save(s), [make(s)]);
    return need(out).why;
  };
  it('an order that was played, or never signed', () => {
    const s = play(engine, openTreasury(), 2);
    sign(engine, s, offer());
    const ref = refOf(need(engine.signedOrders(s)[0])), told = 'No such order is signed for the month about to be played. What has been played cannot be withdrawn.';
    play(engine, s);
    const hash = engine.hash(s);
    expect(engine.signedOrders(s)).toEqual([]);
    for (const gone of [ref, { ...ref, id: 99 }, { key: 'swaps' as const, action: 'order', id: 1 }]) expect(engine.withdraw(s, gone).issues[0]?.reason).toBe(told);
    expect(engine.hash(s)).toBe(hash);
    s.status = 'failed';
    expect([engine.signedOrders(s), engine.withdraw(s, ref).issues[0]?.control]).toEqual([[], 'career']);
  });
  it('an order that took the place of one of an earlier month goes back to it', () => {
    const s = play(engine, openTreasury(), 2);
    const boxes = (capacity: number) => (x: GameState): DecisionPatch => ({ treasury: { action: 'boxes', month: month(x), terms: { office: 0, capacity, rent: 1000, mode: 'manual' } } });
    const terms = (adoption: number) => (x: GameState): DecisionPatch => ({ treasury: { action: 'terms', month: month(x), id: 1, terms: { ...clientTerms, adoption } } });
    for (const make of [terms(0.5), boxes(100), offer()]) expect(reason(engine, s, make)).toBeNull();
    sign(engine, s, offer(), boxes(100), terms(0.5));
    play(engine, s);
    for (const make of [terms(0.25), boxes(50), offer()]) expect(reason(engine, s, make)).toBeNull();
    // Beside one another, and each to what stood before the month.
    expect(everyWithdrawal(engine, engine.save(s), [offer(), terms(0.25), boxes(50)].map((make) => make(s))).map((o) => o.why)).toEqual([null, null, null]);
    // A closing treasury desk may be handed over whatever terms its clients have.
    sign(engine, s, act('runoff'));
    play(engine, s);
    expect(reason(engine, s, (x) => ({ treasury: { action: 'transfer', month: month(x), id: 1, counterparty: 'replacement', cost: 12_000 } }))).toBeNull();
  });
  it('terms of a service desk go back to what they were, whoever ran it and with however many people', () => {
    const s = openTreasury();
    const by = (policy: object) => (x: GameState): DecisionPatch => ({ service: { month: month(x), lines: [{ id: 1, policy: { ...bankConfig.service.defaults, mode: s.settings.modes.staffing, ...policy } }] } });
    sign(engine, s, staffing('policy'));
    play(engine, s, 2);
    expect(reason(engine, s, by({ growth: 7 }))).toBeNull();
    sign(engine, s, staffing('manual'), by({ mode: 'manual', producers: 2 }));
    play(engine, s);
    expect(reason(engine, s, by({ mode: 'manual', growth: 7 }))).toBeNull();
    sign(engine, s, by({ mode: 'policy', producers: null }));
    play(engine, s);
    expect(reason(engine, s, by({ mode: 'policy', growth: 7 }))).toBeNull();
  });
  it('terms signed in the month staffing changes hands go back to what the change made of the old ones', () => {
    const s = openTreasury();
    sign(engine, s, staffing('delegated'));
    play(engine, s, 2);
    // The rule ran the bank lean last month, and a hand that takes staffing back keeps the desk so.
    need(s.decisions as { staffingLean: boolean } | null).staffingLean = true;
    const taken = staffing('manual')(), edit = service({ policy: { ...deskOf(s).policy, mode: 'manual', posture: 'generous', growth: 7 } })(s);
    for (const patches of [[taken, edit], [edit, taken]]) expect(everyWithdrawal(engine, engine.save(s), patches)).toMatchObject([{ why: null }]);
    sign(engine, s, () => taken, () => edit);
    expect(engine.withdraw(s, refOf(need(engine.signedOrders(s)[0]))).ok).toBe(true);
    expect(deskOf(s).policy).toMatchObject({ mode: 'manual', posture: 'lean' });
  });
  it('a new license filed for is taken back, and a filing of the first is not touched', () => {
    const s = openAgency({ ...agencyTerms, expires: 31 });
    play(engine, s, 32 - month(s));
    const file = (x: GameState): DecisionPatch => ({ business: { action: 'relicense', id: 1, month: month(x), evidence: { state: 'CA', licenses: agencyTerms.licenses, expires: 100 } } });
    expect(everyWithdrawal(engine, engine.save(s), [file(s)])).toMatchObject([{ why: null, order: { action: 'relicense' } }]);
  });
});
