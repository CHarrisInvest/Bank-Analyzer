import { bankConfig, bidFor, businessesUi, declineProgram, partnershipsUi, renewAgreement, renewProgram, type BusinessCase } from '@denovo/config';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { AgreementRow, createEngine, GameState, MonthIndex, PartnershipsView } from '../src/index';
import { endsIn } from '../src/businesses/agreement';
import { terminated } from '../src/businesses/agency';
import { withdrawn } from '../src/businesses/equipment';
import * as terms_ from '../src/businesses/desk-terms';
import * as stand from '../src/businesses/standing';
import { wouldStop } from '../src/businesses/intake';
import { asksRestart, barsNow } from '../src/businesses/lifecycle';
import { exposure, profile } from '../src/businesses/powers';
import { companiesOf, ON_NOBODY } from '../src/shocks/companies';
import { mandate as agency } from '../bin/agency';
import { bid, opening as sponsor, order as answer } from '../bin/baas';
import { companyBench, lineOf, LINES, need } from '../bin/company-lines';
import { DESKS } from '../bin/every-line';
import { marketBench, stormAssets } from '../bin/insurer-market';
import { failedDealer, oneSwap } from '../bin/swap-corrections';
import { engine as broker } from '../bin/treasury';
import { reviewedBook } from '../bin/wealth-corrections';

/** Businesses > Partnerships (Stage 35, C2): every agreement with an outside company in one shape, for every family, and nothing of a game changed by asking. */
type Engine = ReturnType<typeof createEngine>;
const b = companyBench(bankConfig, true, stormAssets(0.02, 0.01));
const strong = b.opening();
const real = stand.standing;
const copy = (s: GameState) => structuredClone(s);
const stamp = (s: GameState, orders: object) => Object.fromEntries(Object.entries(orders).map(([key, order]) => [key, { ...(order as object), month: s.meta.monthIndex }]));
const familyOf = (line: string) => need(businessesUi.families.find((family) => family.lines.includes(line))).id;
const of = (view: PartnershipsView, id: number) => view.agreements.filter((row) => row.business === id);
/** A line signed on the terms the game proposes for one way into it, with nothing played. */
function signedOn(line: string, mode: 'partner' | 'build' | 'liftout') {
  const s = copy(strong), id = s.businesses.next, terms = need(b.engine.launchProposal(s, line, mode)).terms;
  s.businesses = { ...s.businesses, next: id + 1, cases: [...s.businesses.cases, { id, terms, jurisdiction: s.setup.homeState, vote: false, signed: s.meta.monthIndex, consent: s.meta.monthIndex, filed: null, earliest: null, effective: null, reviews: [], extended: false, status: 'queued', pending: null }] };
  return { s, id, terms, rows: of(b.engine.partnerships(s), id) };
}
const lines = bankConfig.authority.profiles;

describe('one row shape for every family', () => {
  const ways = lines.flatMap((line) => line.modes.flatMap((mode) => (mode === 'buy' ? [] : [[line.id, mode] as const])));
  const found = new Map<string, AgreementRow[]>();
  it.each(ways)('names every outside company %s signs with, entered by way of %s', (line, mode) => {
    const { s, id, terms, rows } = signedOn(line, mode);
    found.set(familyOf(line), [...(found.get(familyOf(line)) ?? []), ...rows]);
    expect(new Set(rows.map((row) => row.key)).size).toBe(rows.length);
    const named = new Set(rows.flatMap((row) => row.companies));
    // What the game itself takes for the companies the line relies on is among them, and a partner always is.
    for (const name of companiesOf(s, need(s.businesses.cases.at(-1)), s.meta.monthIndex)) expect(named).toContain(name);
    if (terms.route.mode === 'partner') expect(named).toContain(terms.route.counterparty);
    if (mode !== 'partner' && ON_NOBODY[line]) expect(rows).toEqual([]);
    for (const row of rows) {
      expect(row).toMatchObject({ business: id, line, stage: 'coming', earned: null, back: null, failed: false, restarts: asksRestart(need(s.businesses.cases.at(-1))) });
      expect(row.companies.length).toBeGreaterThan(0);
      expect(row.atEnd === null).toBe(row.until === null);
      if (row.until !== null) expect(row.until).toBeGreaterThan(s.meta.monthIndex);
      expect(row.renewal.how === 'order').toBe(row.renewal.agreement !== null);
      if (row.share) expect(row.share.part).toBeGreaterThan(0);
      expect(partnershipsUi.kinds[row.kind].name).toBeTruthy();
    }
  });
  it('has a row for each of the 23 families', () => {
    expect(found.size).toBe(businessesUi.families.length);
    expect([...found].filter(([, rows]) => rows.length === 0)).toEqual([]);
    const kinds = Object.fromEntries([...found].map(([family, rows]) => [family, [...new Set(rows.map((row) => row.kind))].sort()]));
    expect(kinds).toEqual({
      treasury: ['partner'], cards: ['cardIssuer', 'cardProcessor'], merchant: ['merchantProcessor'], programs: ['partner'], correspondent: ['partner'], mortgage: ['partner'], servicing: ['partner'], sba: ['partner'],
      secured: ['partner'], leasing: ['vendor'], securitization: ['partner', 'poolCompanies'], trust: ['partner'], wealth: ['broker'], brokerDealer: ['clearing'], insuranceAgency: ['carrier', 'partner'],
      swaps: ['partner', 'swapDealer'], syndications: ['panel', 'partner'], municipal: ['clearing', 'partner'], investmentBank: ['clearing', 'partner'], insurer: ['partner'], community: ['communitySource', 'partner'],
      title: ['partner', 'titleInsurer'], processing: ['licensor'],
    });
  });
});

/** Each line at work: the bank's own as their worked examples open them, a company formed, paid for and played two months. */
const AT_WORK: Record<string, () => Promise<{ s: GameState; engine: Engine }>> = {
  ...DESKS,
  ...Object.fromEntries(LINES.map(({ id: line }) => [line, () => {
    const s = copy(strong), [id = 0] = b.authorize(s, lineOf(line));
    b.form(s, id);
    b.open(s, id);
    b.play(s, 2);
    return Promise.resolve({ s, engine: b.engine });
  }])),
};
/** The same moment of the game some months on, as the rules of the month would read it: nothing is played. */
const at = (s: GameState, month: number): GameState => ({ ...s, meta: { ...s.meta, monthIndex: month as MonthIndex } });
const down = (s: GameState): GameState => ({ ...s, shocks: { struck: [], suppliers: [{ name: 'Core provider 1', month: s.meta.monthIndex - 1, until: s.meta.monthIndex + 1, cost: 0 }] } });

describe.each(Object.entries(AT_WORK))('at work: %s', (line, open) => {
  // The worked examples sign for longer than the form of a launch lets a player: their agreements can be made longer still, here alone.
  const words = partnershipsUi as { longest: number }, { longest } = words;
  beforeAll(() => {
    words.longest = 300;
  });
  afterAll(() => {
    words.longest = longest;
  });
  it('tells what its end and a failure would do as the rules of its line do, and offers only what the engine takes', async () => {
    const { s, engine } = await open(), item = () => need(s.businesses.cases.find((one) => one.terms.line === line) ?? s.businesses.cases[0]);
    if ((item().terms.merchant ?? endsIn(item())) !== undefined && !s.entityBooks?.services?.desks[0]?.history.length) {
      // A processor's agreement is renewed against its last statement, and a business's own once it has worked: there is neither before the first month has closed.
      const view = engine.partnerships(s);
      expect(need([...of(view, item().id), ...view.own][0]).renewal.why).toBe('It can be renewed once the business has closed its first month.');
      engine.advance(s, { target: { months: 1 }, stopOn: [] });
    }
    tells(s, engine, item());
  }, 90_000);
});
/** What the view says of a business at work, beside the rules of its line and the engine's answers. */
function tells(s: GameState, engine: Engine, item: BusinessCase) {
  const { catalog } = engine;
  const before = engine.hash(s), view = engine.partnerships(s), rows = of(view, item.id), month = s.meta.monthIndex;
  expect(engine.hash(s)).toBe(before);
  const stops = (x: GameState) => wouldStop(catalog, x, item) || barsNow(catalog, null, x, item).length > 0;
  // A company that fails: the lines that ask for a restart are the ones their own rules would stop.
  if (item.status === 'effective' && !stops(s)) expect(stops(down(s)), 'restart').toBe(asksRestart(item));
  for (const row of rows) {
    expect(row.stage).toBe(item.status === 'effective' ? 'running' : 'stopped');
    if (row.until !== null && row.atEnd !== 'leaves' && row.atEnd !== 'uncovered' && item.status === 'effective' && !stops(s)) {
      const [last, ended] = [at(s, row.until - 1), at(s, row.until)], left = (x: GameState) => withdrawn(x, item) || terminated(x, item);
      expect([left(last), left(ended)], row.key).toEqual([false, row.atEnd === 'windsDown']);
      if (row.atEnd === 'stops') expect(stops(ended), row.key).toBe(true);
      if (row.atEnd === 'another') expect(left(ended) || barsNow(catalog, null, ended, item).includes('No appointed carrier'), row.key).toBe(false);
    }
    const { agreement, how, why } = row.renewal;
    if (how !== 'order' || !agreement) continue;
    // The first month and the last it may be made to run to are taken, one outside is not where the rules know it, and it then stands so.
    expect([row.key, why]).toEqual([row.key, null]);
    expect(agreement.least).toBe(need(row.until) + 1);
    for (const until of [agreement.least, agreement.proposed, agreement.most]) {
      const x = { ...s };
      expect(engine.submitDecisions(x, stamp(x, renewAgreement(agreement.order, until))).ok).toBe(true);
      expect(need(of(engine.partnerships(x), item.id).find((one) => one.key === row.key))).toMatchObject({ until, renewal: { signed: until, why: expect.any(String) as unknown } });
    }
    expect(engine.submitDecisions({ ...s }, stamp(s, renewAgreement(agreement.order, need(row.until)))).ok).toBe(false);
    expect(engine.submitDecisions({ ...s }, stamp(s, renewAgreement({ ...agreement.order, company: 'another1' }, agreement.proposed))).ok).toBe(false);
    const x = copy(s);
    engine.submitDecisions(x, stamp(x, renewAgreement(agreement.order, agreement.proposed)));
    engine.advance(x, { target: { months: 1 }, stopOn: [] });
    expect(need(of(engine.partnerships(x), item.id).find((one) => one.key === row.key))).toMatchObject({ until: agreement.proposed, renewal: { signed: null } });
    // Its own page tells the renewed date too, where that is the next one it has (finding L6).
    const next = need(engine.businesses(x).cases.find((one) => one.id === item.id)).standing.next;
    if (next?.what === 'agreement' && row.kind !== 'stormCover') expect([row.key, next.month]).toEqual([row.key, agreement.proposed]);
    expect(engine.hash(engine.load(engine.save(x)))).toBe(engine.hash(x));
  }
  // The provider of the core stops every business at work, and the ones that ask for a restart are named among them.
  const core = need(view.relied.find((one) => one.platform === 'core'));
  const working = s.businesses.cases.filter((one) => ['effective', 'suspended'].includes(one.status) && !profile(catalog, one.terms.line).addonOf && engine.businesses(s).cases.find((x) => x.id === one.id)?.standing.opened);
  expect(core.stops).toEqual(working.map((one) => one.id));
  expect(core.restarts).toEqual(working.filter(asksRestart).map((one) => one.id));
  expect(view.relied.map(({ name, platform, back, failed }) => ({ name, platform, back, ...(failed ? { failed } : {}) }))).toEqual(engine.shocks(s).suppliers.map(({ lines: _, ...one }) => one));
  expect(month).toBe(view.month);
}

it('lets every line be started a second time', () => {
  // A line that is wound down and gone: its place is free.
  for (const line of ['agentCards', 'treasury', 'privateBanking', 'trust', 'mortgage', 'sba', 'syndications', 'customerSwaps', 'abl', 'merchant', 'baas_sponsor', 'agency']) {
    const s = copy(strong), month = s.meta.monthIndex, terms = need(b.engine.launchProposal(s, line, 'build')).terms;
    s.businesses = { ...s.businesses, next: 2, cases: [{ id: 1, terms, jurisdiction: s.setup.homeState, vote: false, signed: 0, consent: 0, filed: 0, earliest: 1, effective: 1, reviews: [], extended: false, status: 'runoff', pending: null }] };
    // Its desk has served its last customer.
    s.entityBooks = { children: [], pending: [], services: { desks: [{ id: 1, completed: month - 1, hires: [], history: [] }], markets: [] } } as unknown as NonNullable<GameState['entityBooks']>;
    expect([line, b.engine.submitDecisions(s, { business: { action: 'launch', id: 2, month, terms } }).ok]).toEqual([line, true]);
  }
});

describe('a sponsor bank’s programs', () => {
  const s = sponsor();
  const { engine } = b, program = (x: GameState) => need(engine.partnerships(x).agreements.find((row) => row.kind === 'program'));
  const play = (x: GameState) => engine.advance(x, { target: { months: 1 }, stopOn: [] });
  while (!engine.partnerships(s).offers.length) play(s);
  const offer = need(engine.partnerships(s).offers[0]), book = need(s.entityBooks?.services?.desks[0]?.history.at(-1)?.program?.book.offer);
  it('tells the offer with the last month it can be answered in, and takes both answers', () => {
    expect(offer).toMatchObject({ kind: 'program', line: 'baas_sponsor', until: book.expires - 1, signed: null, why: null, doubt: null, program: { ceiling: book.ceiling, minimum: book.minimum } });
    const { order, proposed } = need(offer.program);
    expect(proposed.fee).toBeLessThanOrEqual(book.ceiling);
    const [taken, declined] = [{ ...s }, { ...s }];
    expect(engine.submitDecisions(taken, stamp(s, bidFor(order, proposed))).ok).toBe(true);
    expect(engine.submitDecisions(declined, stamp(s, declineProgram(order))).ok).toBe(true);
    expect([taken, declined].map((x) => need(engine.partnerships(x).offers[0]).signed)).toEqual(['taken', 'declined']);
    expect(need(engine.partnerships(taken).offers[0]).why).toContain('signed this month');
    // Never answered, it is gone the month after the last it could be.
    const left = copy(s);
    while (left.meta.monthIndex < offer.until) play(left);
    expect(engine.partnerships(left).offers.map((one) => one.key)).toEqual([offer.key]);
    play(left);
    expect(engine.partnerships(left).offers.some((one) => one.key === offer.key)).toBe(false);
  });
  it('follows a program from its bid to its end, with what it earned and the one month it can be renewed in', () => {
    const x = copy(s), { order, proposed } = need(offer.program);
    engine.submitDecisions(x, stamp(x, bidFor(order, proposed)));
    play(x);
    const first = program(x), end = need(first.until);
    expect(first).toMatchObject({ line: 'baas_sponsor', stage: 'coming', share: { of: 'fees', part: proposed.share }, atEnd: 'leaves', earned: null, failure: 'own', renewal: { how: 'atEnd', why: 'It can be renewed only in the month it ends.' } });
    expect(end).toBe(s.meta.monthIndex + bankConfig.baas.term);
    while (x.meta.monthIndex < end) play(x);
    const row = program(x), desk = need(x.entityBooks?.services?.desks[0]), paid = desk.history.flatMap((h) => h.program?.tape.filter((one) => one.id === order.program) ?? []);
    expect(row.stage).toBe('running');
    expect(row.earned?.last).toBe(need(paid.at(-1)).fees - Math.round(need(paid.at(-1)).fees * proposed.share));
    expect(row.earned?.last).toBeGreaterThan(0);
    expect(row.earned?.year).toBe(paid.slice(-12).reduce((sum, one) => sum + one.fees - Math.round(one.fees * proposed.share), 0));
    // A month in which it was paid nothing at all: last month's is nothing, and the year's is what the others brought.
    const idle = copy(x), last = need(need(need(idle.entityBooks?.services?.desks[0]).history.at(-1)).program);
    last.tape = last.tape.filter((one) => one.id !== order.program);
    expect(program(idle).earned).toMatchObject({ last: 0, year: need(row.earned?.year) - need(row.earned?.last) });
    expect(row.renewal.why).toBeNull();
    const terms = need(row.renewal.program), renewed = copy(x);
    expect(engine.submitDecisions(renewed, stamp(x, renewProgram(terms.order, terms.proposed))).ok).toBe(true);
    expect(program(renewed).renewal).toMatchObject({ signed: end + bankConfig.baas.term });
    play(renewed);
    expect(program(renewed)).toMatchObject({ until: end + bankConfig.baas.term, stage: 'running' });
    play(x);
    expect(program(x)).toMatchObject({ stage: 'ending', renewal: { how: 'none' } });
  }, 60_000);
  it('says where a bid would be turned down whatever its terms', () => {
    const x = copy(s), item = need(x.businesses.cases[0]), desk = need(x.entityBooks?.services?.desks[0]), last = need(need(desk.history.at(-1)).program);
    // The rules of the month are asked: as many programs as its agreement allows, and brokered deposits barred.
    const one = need((() => { const y = copy(s); answer(y, bid(offer.key ? need(offer.program).order.program : 0)); play(y); return y.entityBooks?.services?.desks[0]?.history.at(-1)?.program?.book.programs[0]; })());
    last.book.programs = Array.from({ length: need(item.terms.platform).maximum }, (_, k) => ({ ...one, id: 900 + k }));
    expect(engine.partnerships(x).offers[0]?.doubt).toBe('full');
    last.book.programs = [];
    need(last.book.offer).brokered = true;
    expect(engine.partnerships(x).offers[0]?.doubt).toBeNull();
    x.bank.capital = { ...need(x.bank.capital), wellCapitalized: false, category: 'undercapitalized' };
    expect(engine.partnerships(x).offers[0]?.doubt).toBe('brokered');
  });
});

describe('what an agreement earned last month', () => {
  it('is nothing where the last month it has a figure of is an older one, whatever that figure is', () => {
    const { s, id, terms } = signedOn('muniDealer', 'partner'), month = s.meta.monthIndex;
    // At work, with a close of its own: what it earned is then the line's, as Active businesses has it.
    const stood = vi.spyOn(stand, 'standing').mockImplementation((...args) => ({ ...real(...args), opened: true, close: { month: month - 1, reason: '', people: 1, unpaid: 0, systems: null, compliance: null } }));
    const told = vi.spyOn(terms_, 'lineResults');
    const earned = (...months: { month: number; net: number }[]) => {
      told.mockReturnValue([{ line: terms.line, net: 700, months }]);
      return need(of(b.engine.partnerships(s), id)[0]).earned;
    };
    expect(earned({ month: month - 2, net: 300 }, { month: month - 1, net: 400 })).toEqual({ basis: 'business', last: 400, year: 700, total: null });
    expect(earned({ month: month - 3, net: 300 }, { month: month - 2, net: 400 })).toEqual({ basis: 'business', last: 0, year: 700, total: null });
    stood.mockRestore();
    told.mockRestore();
  });
});

describe('what else an agreement may be', () => {
  it('tells a second carrier apart, and which of the two goes on alone', () => {
    const s = copy(strong), terms = { line: 'agency', route: { mode: 'build', producers: 2, rampMonths: 3, platformCents: 1_000_000 } as const, agency: { ...agency, appointmentEnd: 100, alternate: { carrier: 'second', share: 0.25, end: 140 } } };
    b.sign(s, b.launch(s, terms));
    const rows = of(b.engine.partnerships(s), need(s.businesses.cases.at(-1)).id);
    expect(rows.map(({ kind, until, atEnd, share }) => ({ kind, until, atEnd, share }))).toEqual([
      { kind: 'carrier', until: 100, atEnd: 'another', share: null },
      { kind: 'secondCarrier', until: 140, atEnd: 'stops', share: { of: 'policies', part: 0.25 } },
    ]);
  });
  it('tells a partner who sends loans, and one who asks to', () => {
    const s = copy(strong), offer = { id: 7, type: 0, name: 'Harbor Auto', product: need(b.c.partnerProduct[0]), volume: 90_000_000, mix: [0.2, 0.2, 0.2, 0.2, 0.2], premium: 0.01, fee: 0.02, history: 1, quality: 0, exclusive: false, expires: s.meta.monthIndex + 1, risk: 0.5 };
    s.programs = { ...s.programs, partners: { ...s.programs.partners, offers: [offer, { ...offer, id: 8, expires: s.meta.monthIndex - 1 }], programs: [{ ...offer, id: 5, opens: 1, started: 0, tiers: 5, cap: 0, lent: 300, lastMonth: 100, seen: 0 } as never] } };
    const view = b.engine.partnerships(s);
    expect(view.agreements).toMatchObject([{ key: 'l5', kind: 'lender', business: null, companies: ['Harbor Auto'], stage: 'running', until: null, share: { of: 'loans', part: 0.02 }, earned: { basis: 'lent', last: 100, year: null, total: 300 }, renewal: { how: 'none' } }]);
    expect(view.offers).toMatchObject([{ key: 'a7', kind: 'lender', company: 'Harbor Auto', until: s.meta.monthIndex + 1, signed: null, loans: { volume: 90_000_000, fee: 0.02 } }]);
    // What an offer hides stays hidden.
    expect(JSON.stringify(view)).not.toContain('risk');
  });
  it('has nothing wait for a company that works, where the business is stopped for something else (finding N11)', () => {
    const s = copy(strong), { terms } = need(b.engine.launchProposal(s, 'syndications', 'partner')), [id = 0] = b.authorize(s, { id: 'syndications', capital: 0, terms });
    b.sign(s, b.batch(s, [id, 'commit', exposure(terms.route)]));
    b.play(s);
    const waits = () => b.engine.partnerships(s).relied.filter((row) => row.waiting.includes(id)).map((row) => row.back);
    s.businesses.cases = s.businesses.cases.map((one) => (one.id === id ? { ...one, status: 'suspended' as const } : one));
    // Nothing else in its way: it waits for the player's order, and every company it relies on says so.
    expect(waits().length).toBeGreaterThan(0);
    need(s.entityBooks?.syndications?.find((desk) => desk.id === id)).expires = s.meta.monthIndex;
    expect(waits()).toEqual([]);
  });
  it('tells a company that is down, until when, and what waits to be started again once it is back', () => {
    const s = copy(strong), [id = 0] = b.authorize(s, lineOf('swapOffice'));
    b.form(s, id);
    b.open(s, id);
    b.play(s, 2);
    const core = (x: GameState) => need(b.engine.partnerships(x).relied.find((one) => one.platform === 'core'));
    expect(core(s)).toMatchObject({ back: null, stops: [id], restarts: [id], waiting: [] });
    expect(core(s).cost).toBeGreaterThanOrEqual(1_000_000);
    s.shocks = { struck: [], suppliers: [{ name: core(s).name, month: s.meta.monthIndex - 1, until: s.meta.monthIndex + 1, cost: 0 }] };
    expect(core(s).back).toBe(s.meta.monthIndex + 1);
    b.play(s);
    expect(core(s)).toMatchObject({ back: null, waiting: [id] });
    expect(need(of(b.engine.partnerships(s), id)[0]).stage).toBe('stopped');
    // Its agreement runs longer than one can be made to run from here: there is nothing to renew yet, and it says so.
    expect(of(b.engine.partnerships(s), id)[0]?.renewal).toMatchObject({ how: 'order', why: 'It runs as long as an agreement can be made to run already.' });
  }, 60_000);
  it('tells an insurer’s cover against storms, which nobody renews', () => {
    const m = marketBench(), s = m.writer();
    m.play(s, 12);
    const id = need(s.entityBooks?.insurers?.[0]).id, [offer] = m.engine.insurerCover(s, id, { retention: 200_000_000, limit: 500_000_000 });
    expect(of(m.engine.partnerships(s), id).map((row) => row.kind)).not.toContain('stormCover');
    m.sign(s, { insurer: { id, month: s.meta.monthIndex, cover: need(offer) } });
    const from = s.meta.monthIndex, cover = () => of(m.engine.partnerships(s), id).find((row) => row.kind === 'stormCover');
    m.play(s);
    expect(cover()).toMatchObject({ until: from + 12, atEnd: 'uncovered', renewal: { how: 'newCover', agreement: null }, earned: null, failure: 'own', cover: { retention: 200_000_000, limit: 500_000_000, premium: need(offer).premium } });
    expect(cover()?.companies[0]).toMatch(/^Reinsurer \d+$/);
  }, 60_000);
  it('says that a swap dealer has failed for good', () => {
    const s = oneSwap();
    expect(need(of(failedDealer.partnerships(s), 1)[0])).toMatchObject({ kind: 'swapDealer', failed: false, failure: 'own', back: null });
    failedDealer.advance(s, { target: { months: 1 }, stopOn: [] });
    expect(need(of(failedDealer.partnerships(s), 1)[0])).toMatchObject({ failed: true, back: null });
  }, 60_000);
  it('dates the one review by which an outside broker may leave, beside what clients hold', () => {
    const s = reviewedBook(100, 4), row = () => need(of(broker.partnerships(s), need(s.businesses.cases[0]).id)[0]), desk = need(s.entityBooks?.services?.desks[0]);
    expect(row()).toMatchObject({ kind: 'broker', review: { month: desk.paid + 5, least: 100, now: desk.history.at(-1)?.wealth?.providerAssets } });
    while (s.meta.monthIndex <= desk.paid + 5) broker.advance(s, { target: { months: 1 }, stopOn: [] });
    expect(row()).toMatchObject({ review: null, stage: 'running' });
  }, 60_000);
});
