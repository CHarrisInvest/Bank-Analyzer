import { describe, expect, it, vi } from 'vitest';
import { bankConfig, type BusinessTerms, type EntityOrder, type ServiceEdits } from '@denovo/config';
import type { DecisionPatch, Engine, GameState } from '../src/index';
import { engine as abl, opening as openAbl } from '../bin/abl';
import { mandate as agencyTerms, openAgency } from '../bin/agency';
import { bid, opening as openBaas } from '../bin/baas';
import { example as brokerage, openBroker } from '../bin/brokerage';
import { bench as banker, bounds as dealing } from '../bin/capital-markets';
import { launchCards } from '../bin/cards';
import { bench as communities, bounds as lending } from '../bin/community';
import { companyBench, lineOf } from '../bin/company-lines';
import { engine as correspondent, opening as openCorrespondent } from '../bin/correspondent';
import { engine as derivatives, openDesk as openSwaps, swap, tickets } from '../bin/customer-derivatives';
import { bench as processors } from '../bin/data-services';
import { openDealer } from '../bin/dealer';
import { engine as leasing, openLease } from '../bin/equipment';
import { insurerBench } from '../bin/insurer';
import { launchIssuing } from '../bin/issuing';
import { engine as acquirer, install, quote } from '../bin/merchant';
import { engine as funds, opening as openFunds } from '../bin/ndfi';
import { engine as sbaEngine, launch as openSba } from '../bin/sba';
import { arranger, openDesk as openTrusts, ticket } from '../bin/securitization';
import { engine as mortgages, funded } from '../bin/servicing';
import { engine as syndicate, mandate as panel, openDesk as openSyndications } from '../bin/syndications';
import { engine, launch as openTreasury, terms as clientTerms } from '../bin/treasury';
import { openTrust } from '../bin/trust';
import { engine as warehouse, opening as openWarehouse } from '../bin/warehouse';
import { openWealth } from '../bin/wealth';
import { everyWithdrawal, nameOf, refOf, type Outcome } from './withdraw-fixture';

// Every pair of a line's orders is signed, saved, taken back and played.
vi.setConfig({ testTimeout: 90_000 });

function need<T>(v: T | undefined | null): T {
  if (v === undefined || v === null) throw Error('Missing evidence');
  return v;
}
type Orders = Readonly<Record<string, (s: GameState) => DecisionPatch>>;
const month = (s: GameState) => s.meta.monthIndex;
const deskOf = (s: GameState, id = 1) => need(s.entityBooks?.services?.desks.find((d) => d.id === id));
const act = (action: 'runoff' | 'restart' | 'renew' | 'cancel', id = 1) => (s: GameState): DecisionPatch => ({ business: { id, month: month(s), action } });
const offer = (id = 1) => (s: GameState): DecisionPatch => ({ business: { id, month: month(s), action: 'offer', share: 0.5, askingCents: 1_000_000 } });
const launch = (terms: BusinessTerms) => (s: GameState): DecisionPatch => ({ business: { id: s.businesses.next, month: month(s), action: 'launch', terms } });
const convert = (more: object = {}, id = 1) => (s: GameState): DecisionPatch => ({ business: { id, month: month(s), action: 'convert', counterparty: 'lead', bankShare: 0.4, setupCents: 1_000_000, ...more } as never });
const money = (...orders: [number, EntityOrder['action'], number][]) => (s: GameState): DecisionPatch => ({ entityOrders: orders.map(([id, action, amount]) => ({ id, month: month(s), action, amount })) });
const service = (row: Partial<ServiceEdits['lines'][number]> = {}, id = 1) => (s: GameState): DecisionPatch => ({ service: { month: month(s), lines: [{ id, policy: deskOf(s, id).policy, ...row }] } });
const grown = (growth: number, id = 1) => (s: GameState): DecisionPatch => ({ service: { month: month(s), lines: [{ id, policy: { ...deskOf(s, id).policy, growth } }] } });
const transfer = (key: 'agencyTransfer' | 'trustTransfer' | 'wealthTransfer') => (s: GameState): DecisionPatch => ({
  [key]: { action: 'transfer', id: 1, month: month(s), counterparty: 'successor', cost: 0, clientConsent: true, successorQualified: true },
});
const sign = (e: Engine, s: GameState, ...makes: ((s: GameState) => DecisionPatch)[]) => {
  for (const make of makes) expect(e.submitDecisions(s, make(s)), JSON.stringify(make(s))).toMatchObject({ ok: true });
};
const play = (e: Engine, s: GameState, months = 1) => (e.advance(s, { target: { months }, stopOn: [] }), s);
const staffing = (mode: 'manual' | 'policy' | 'delegated') => (): DecisionPatch => ({ modes: { staffing: mode } });

/** Asks each order alone, and beside every other in both orders of signing: what came of each, by its kind. */
function eachAndEveryPair(e: Engine, s: GameState, orders: Orders) {
  const bytes = e.save(s), base = e.load(bytes), out: Outcome[] = [];
  // Nobody is asked to buy a desk that has no customers yet.
  const given = Object.entries(orders).filter(([name, make]) => name !== 'offer' || e.submitDecisions(e.load(bytes), make(base)).ok).map(([, make]) => make(base));
  for (const [i, a] of given.entries()) {
    const alone = everyWithdrawal(e, bytes, [a]);
    expect(alone.length, JSON.stringify(a)).toBeGreaterThan(0);
    out.push(...alone);
    for (const [j, b] of given.entries()) if (i !== j) out.push(...everyWithdrawal(e, bytes, [a, b], i < j));
  }
  return (kind: string) => {
    const of = out.filter((o) => nameOf(o.order) === kind);
    expect(of.length, kind).toBeGreaterThan(0);
    return { back: of.filter((o) => o.why === null).length, firsts: [...new Set(of.flatMap((o) => o.first ?? []))], whys: [...new Set(of.flatMap((o) => (o.order.why ? [o.order.why] : [])))] };
  };
}
/** Kinds that are taken back whatever stands beside them here. */
const allBack = (of: ReturnType<typeof eachAndEveryPair>, ...kinds: string[]) => {
  for (const kind of kinds) expect([kind, of(kind).firsts, of(kind).whys, of(kind).back > 0]).toEqual([kind, [], [], true]);
};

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
  it('an agency’s clients handed over, and its new license filed for', () => {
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
    // A first sum for a search is not told apart from one signed before and held back: the desk's order beside it is refused.
    expect(everyWithdrawal(funds, funds.save(s), [service({ digital: 45_000, program: bid(id) })(s)])).toMatchObject([{ why: expect.stringMatching(/do not prove/) as string }]);
    // What it spent is then on record, and a second sum is taken back to it.
    sign(funds, s, service({ program: bid(id), digital: 45_000 }));
    play(funds, s, 3);
    expect(deskOf(s).history.at(-1)?.program?.input.digital).toBe(45_000);
    expect(everyWithdrawal(funds, funds.save(s), [service({ digital: 90_000 })(s)])).toMatchObject([{ why: null }]);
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
    while (caseOf().status !== 'expired' && month(s) < 40) {
      if (caseOf().status === 'effective') break;
      play(e, s);
    }
    if (caseOf().status !== 'expired') return;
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

describe('an order of a line’s own, withdrawn alone and beside its closing, its sale and its money:', () => {
  const rest = (id = 1): Orders => ({ offer: offer(id), runoff: act('runoff', id) });
  it('syndications', () => {
    const s = openSyndications(), q = syndicate.catalog.config.syndications;
    const order = (o: object) => (x: GameState): DecisionPatch => ({ syndications: { id: 1, month: month(x), ...o } as never });
    expect(eachAndEveryPair(syndicate, s, { ...rest(), policy: order({ policy: { mode: 'manual', lead: false, hold: q.hold.standard, fee: q.fees[1] } }), renew: order({ renew: { panel: panel.panel, expires: 300, accepted: true } }), convert: convert() })('syndications.order').firsts).toEqual(['business.convert']);
  });
  it('securitization, with a pool of the bank’s loans to be sold', () => {
    const s = openTrusts();
    const order = (o: object) => (x: GameState): DecisionPatch => ({ securitization: { id: 1, month: month(x), ...o } as never });
    allBack(eachAndEveryPair(derivatives, s, { ...rest(), issue: order({ issue: ticket(s) }), renew: order({ renew: { trustee: arranger.trustee, expires: 300, accepted: true } }) }), 'securitization.order');
  });
  it('underwriting and community development', () => {
    const b = banker(), s = b.working();
    allBack(eachAndEveryPair(b.engine, s, { ...rest(), policy: (x) => ({ underwriting: { id: 1, month: month(x), policy: { ...dealing, utilization: 0.5 } } }) }), 'underwriting.order');
    const c = communities(), t = c.working();
    allBack(eachAndEveryPair(c.engine, t, { ...rest(), policy: (x) => c.order(x, { policy: { ...lending, total: 500_000_000 } }) }), 'community.order');
  });
  it('an insurer and its new license, and a processing company', () => {
    const b = insurerBench(), s = b.working();
    allBack(eachAndEveryPair(b.engine, s, { ...rest(), policy: (x) => b.policy(x, { margin: 3 }), money: money([1, 'capitalize', 5_000_000]) }), 'insurer.order', 'entityOrders.capitalize');
    const p = processors(), t = p.working();
    const steps = (x: GameState): DecisionPatch => ({ dataServices: { id: 1, month: month(x), policy: { ...need(x.entityBooks?.dataServices?.[0]).policy, most: 10 } } as never });
    allBack(eachAndEveryPair(p.engine, t, { ...rest(), steps, money: money([1, 'capitalize', 5_000_000]) }), 'dataServices.order');
  });
  it('leasing, guaranteed loans, mortgages and servicing', () => {
    const l = play(leasing, openLease(), 2);
    allBack(eachAndEveryPair(leasing, l, { ...rest(), policy: (x) => ({ lease: { month: month(x), id: 1, policy: { review: true, utilization: 0.5, modify: true } } }) }), 'lease.order');
    const b = play(sbaEngine, openSba(), 2);
    allBack(eachAndEveryPair(sbaEngine, b, { ...rest(), policy: (x) => ({ sba: { month: month(x), id: 1, policy: { share: 0.5, fee: 0.0125, utilization: 1 } } }) }), 'sba.order');
    const m = play(mortgages, funded(), 2);
    allBack(eachAndEveryPair(mortgages, m, {
      ...rest(), policy: (x) => ({ mortgage: { month: month(x), id: 1, policy: { ...need(x.mortgages?.[0]).policy } } }),
      rights: (x) => ({ servicing: { month: month(x), id: 2, policy: { retain: false, limit: 0, utilization: 1 } } }),
    }), 'mortgage.order', 'servicing.order');
  });
  it('a referral raised to the next step, and an agreement with a card processor', () => {
    const s = play(acquirer, install('referral'), 2), iso = quote('iso');
    const upgrade = launch({ ...iso, merchant: { ...need(iso.merchant), upgradeFrom: 1 } });
    allBack(eachAndEveryPair(acquirer, s, { upgrade, offer: offer(), service: grown(3) }), 'business.launch', 'service.order');
    sign(acquirer, s, upgrade);
    // The closing of the first step is part of the raise, and goes with it.
    expect(acquirer.signedOrders(s).map(nameOf)).toEqual(['business.launch']);
  });
});

describe('what cannot be withdrawn is refused with a reason, and nothing moves:', () => {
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
  it('an order that took the place of one of an earlier month, of which no record is kept', () => {
    const s = play(engine, openTreasury(), 2);
    const boxes = (capacity: number) => (x: GameState): DecisionPatch => ({ treasury: { action: 'boxes', month: month(x), terms: { office: 0, capacity, rent: 1000, mode: 'manual' } } });
    const terms = (x: GameState): DecisionPatch => ({ treasury: { action: 'terms', month: month(x), id: 1, terms: clientTerms } });
    expect(reason(engine, s, terms)).toMatch(/replaced the terms before it/);
    expect(reason(engine, s, boxes(100))).toBeNull();
    sign(engine, s, offer(), boxes(100));
    play(engine, s);
    expect(reason(engine, s, offer())).toMatch(/price asked in an earlier month/);
    expect(reason(engine, s, boxes(50))).toMatch(/replaced the terms before it/);
  });
  it('terms of a service desk that no close proves: an exact number of people, or a desk run apart from staffing', () => {
    const s = openTreasury(), told = /do not prove what they were/;
    sign(engine, s, staffing('policy'));
    play(engine, s, 2);
    const by = (policy: object) => (x: GameState): DecisionPatch => ({ service: { month: month(x), lines: [{ id: 1, policy: { ...bankConfig.service.defaults, mode: s.settings.modes.staffing, ...policy } }] } });
    expect(reason(engine, s, by({ growth: 7 }))).toBeNull();
    sign(engine, s, staffing('manual'), by({ mode: 'manual', producers: 2 }));
    play(engine, s);
    expect(reason(engine, s, by({ mode: 'manual', growth: 7 }))).toMatch(told);
    sign(engine, s, by({ mode: 'policy', producers: null }));
    play(engine, s);
    expect(reason(engine, s, by({ mode: 'policy', growth: 7 }))).toMatch(told);
  });
  it('a new license filed for is taken back, and a filing of the first is not touched', () => {
    const s = openAgency({ ...agencyTerms, expires: 31 });
    play(engine, s, 32 - month(s));
    const file = (x: GameState): DecisionPatch => ({ business: { action: 'relicense', id: 1, month: month(x), evidence: { state: 'CA', licenses: agencyTerms.licenses, expires: 100 } } });
    expect(everyWithdrawal(engine, engine.save(s), [file(s)])).toMatchObject([{ why: null, order: { action: 'relicense' } }]);
  });
});
