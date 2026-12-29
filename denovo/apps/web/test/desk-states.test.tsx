import { agencyUi, bankConfig, clientsUi, communityUi, communityUiFrom, lendingUi, processingUi, trustUi, wealthUi, type BankConfig } from '@denovo/config';
import type { AgencyView, CommunityDeskView, GameState, MonthRef, MortgageView, ProcessingView, ServicingView, TrustView, WealthView } from '@denovo/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { mandate, openAgency } from '../../../packages/sim/bin/agency';
import { example, openBroker } from '../../../packages/sim/bin/brokerage';
import { ask, bench as communityBench, company, take, terms as communityDesk } from '../../../packages/sim/bin/community';
import { ask as askProcessor, bench as processingBench } from '../../../packages/sim/bin/data-services';
import { openDealer } from '../../../packages/sim/bin/dealer';
import * as homes from '../../../packages/sim/bin/servicing';
import { engine, play, sign } from '../../../packages/sim/bin/treasury';
import { openTrust } from '../../../packages/sim/bin/trust';
import { advice, network, openWealth, partner, team } from '../../../packages/sim/bin/wealth';
import { endedIn } from '../../../packages/sim/src/businesses/companies';
import { Policies } from '../src/screens/businesses/family/agency';
import { noneText } from '../src/screens/businesses/family/agency-words';
import { monthRows, short } from '../src/screens/businesses/family/clients-words';
import { evenText, peopleText as deskPeople, teamText } from '../src/screens/businesses/family/community-words';
import { comesText, deliveryOrder } from '../src/screens/businesses/family/dealer-words';
import { Serviced } from '../src/screens/businesses/family/lending';
import * as say from '../src/screens/businesses/family/lending-words';
import { countText, largestText, nobodyText, NOTHING, signingText, volumeRows } from '../src/screens/businesses/family/processing-words';
import { Clients as TrustClients } from '../src/screens/businesses/family/trust';
import { officerText } from '../src/screens/businesses/family/trust-words';
import { Clients as WealthClients, Services } from '../src/screens/businesses/family/wealth';
import { howOf } from '../src/screens/businesses/family/wealth-words';

/** What the pages of my families say of a business that is stopped, closing or over (Stage 35, part E, correction round 1): each sentence is held to what the game then does. */
const need = <T,>(value: T | null | undefined): T => { if (value === null || value === undefined) throw new Error('missing'); return value; };
const textOf = (html: string) => html.replace(/<[^>]*>/g, ' ').replaceAll('&#x27;', '’').replace(/\s+/g, ' ');
const nowOf = (s: GameState): MonthRef => ({ year: 2026 + Math.floor((6 + s.meta.monthIndex) / 12), monthOfYear: ((6 + s.meta.monthIndex) % 12) + 1, period: s.meta.monthIndex });
const statusOf = (s: GameState, id = 1) => need(s.businesses.cases.find((b) => b.id === id)).status;
const close = (s: GameState, id = 1) => ({ business: { action: 'runoff' as const, id, month: s.meta.monthIndex } });

describe('the fees of clients who are left', () => {
  const sweep = need(example.sweep), GAMES: Record<string, () => GameState> = {
    trust: () => { const s = openTrust(); play(s, 6); return s; },
    networking: () => { const s = openWealth('networking', undefined, partner, { ...network, expires: 22 }); play(s, 7); return s; },
    program: () => { const s = openWealth('networking', undefined, partner, { ...network, expires: 22, network: { ...need(network.network), brokerage: { supervised: true, policy: example.policy, sweep } } }); play(s, 9); return s; },
    privateBanking: () => { const s = openWealth('privateBanking', undefined, team, { ...advice, expires: 22 }); play(s, 9); return s; },
    brokerDealer: () => { const s = openDealer(); play(s, 8); return s; },
  };
  const view = (s: GameState) => need(engine.familyView(s, 1)) as TrustView | WealthView;
  const page = (v: TrustView | WealthView, now: MonthRef) => textOf(renderToStaticMarkup(v.family === 'trust' ? <TrustClients view={v} now={now} /> : <><WealthClients view={v} now={now} />{v.brokerage ? <Services brokerage={v.brokerage} now={now} /> : null}</>));
  it.each(Object.keys(GAMES))('end with the month the business stops or closes, and the page says so and promises nothing: %s', (name) => {
    const s = need(GAMES[name])(), { idle } = name === 'trust' ? trustUi : wealthUi;
    const paid = () => need(view(s).months.at(-1)).billed;
    expect([paid() > 0, view(s).rests || null, page(view(s), nowOf(s)).includes(idle)]).toEqual([true, null, false]);
    // Where its agreement runs out it is stopped first, and closed after.
    const runs = 'networking,program,privateBanking'.includes(name);
    while (runs && statusOf(s) === 'effective') play(s, 1);
    if (!runs) { sign(s, close(s)); play(s, 1); }
    for (let month = 0; month < 6; month++) {
      const v = view(s), now = nowOf(s), shown = page(v, now);
      expect([paid(), need(v.months.at(-1)).clients > 0]).toEqual([0, true]);
      expect(shown).toContain(idle);
      expect(shown).not.toMatch(/ pays? |From [A-Z]/);
      if (v.family === 'wealth' && v.brokerage) {
        for (const one of v.brokerage.services) expect([one.live, one.ready]).toEqual([false, null]);
        expect(shown).toContain(wealthUi.services[statusOf(s) === 'suspended' ? 'stopped' : 'ended']);
      }
      if (month === 2 && statusOf(s) === 'suspended') sign(s, close(s));
      play(s, 1);
    }
    expect(statusOf(s)).toBe('runoff');
  });
  it('are told so of every closing, and of what a handover does', () => {
    for (const points of [trustUi.how.trust, wealthUi.how.network, wealthUi.how.program, wealthUi.how.advice, wealthUi.how.registered, wealthUi.how.dealer]) {
      const says = need(points.find((one) => one.title === 'Closing it')).says;
      expect(says).toMatch(/fees: those who are left|share ends with that month/);
      expect(says).not.toMatch(/go on while|runs out as/);
    }
    expect(clientsUi.topics.handing.affects.join(' ')).not.toMatch(/fees/i);
  });
  it('are told of no service the agreement has not', () => {
    const s = need(GAMES.program)(), titles = howOf(view(s) as WealthView).map((one) => one.title);
    expect(titles).toContain('Cash swept into deposits');
    for (const title of ['Margin', 'Crypto', 'Credit against securities']) expect(titles).not.toContain(title);
  });
  it('are not to come from a department nobody heads any more', () => {
    expect([officerText({ there: false, left: null, joins: null }, { year: 2028, monthOfYear: 1, period: 18 }), officerText({ there: false, left: null, joins: null }, { year: 2028, monthOfYear: 1, period: 18 }, true)]).toEqual(['Nobody is hired yet.', 'Nobody heads it any more.']);
  });
});

describe('an agency', () => {
  const view = (s: GameState) => need(engine.familyView(s, 1)) as AgencyView;
  it('sells until its last insurer’s appointment ends, the month the page names', () => {
    for (const [first, second] of [[27, 32], [31, 28]] as const) {
      const s = openAgency({ ...mandate, appointmentEnd: first, alternate: { carrier: 'second', share: 0.4, end: second } } as typeof mandate), until = view(s).expires;
      expect(until).toBe(Math.max(first, second));
      while (statusOf(s) === 'effective') { play(s, 1); if (s.meta.monthIndex > 40) throw new Error('it never stopped'); }
      // The month of that name is the first it takes nothing in.
      expect(s.meta.monthIndex).toBe(until + 1);
      const months = view(s).months.filter((m) => m.won > 0);
      expect(need(months.at(-1)).month).toBe(until - 1);
    }
  });
  it('counts policies sold and gone as it counts those in force', () => {
    const s = openAgency(), rows = () => Object.fromEntries(monthRows(view(s).months, agencyUi.figures).map((row) => [row.id, row.last]));
    expect(noneText(view(s))).toBe(agencyUi.none);
    play(s, 15);
    sign(s, close(s));
    play(s, 2);
    const { handing } = view(s), before = need(view(s).months.at(-1)).clients;
    expect(handing.why).toBeNull();
    sign(s, { agencyTransfer: { action: 'transfer', id: 1, month: s.meta.monthIndex, counterparty: 'Another agency', cost: handing.cost, clientConsent: true, successorQualified: true } });
    play(s, 1);
    let held = 0;
    for (const m of view(s).months) { expect(m.clients).toBeCloseTo(held + m.won - m.lost, 6); held = m.clients; }
    expect(need(view(s).months.at(-1)).lost).toBeCloseTo(before, 6);
    expect(rows().clients).toBe('0');
    // It has sold policies, and none is left: "yet" is said no more.
    expect(textOf(renderToStaticMarkup(<Policies view={view(s)} />))).toContain(agencyUi.gone);
    expect(noneText(view(s))).not.toMatch(/yet/);
  });
});

describe('mortgage banking and servicing', () => {
  const m = (s: GameState) => need(homes.engine.familyView(s, 1)) as MortgageView, v = (s: GameState) => need(homes.engine.familyView(s, 2)) as ServicingView;
  const open = () => { const s = homes.funded(); homes.play(s, 6); return s; }, rowsOf = (s: GameState) => Object.fromEntries(say.mortgageLoans(m(s).months).map((row) => [row.id, row.last]));
  it('buys loans the way its reason tells: the door first, the order a month later', () => {
    const s = open(), at = () => s.meta.monthIndex, buy = () => ({ mortgage: { id: 1, month: at(), purchase: 20_000_000, policy: { ...m(s).policy, channel: 'correspondent' as const } } });
    expect(m(s).buying).toMatch(/Set its loans to come from other lenders first: it can buy the month after\.$/);
    // Waiting changes nothing.
    homes.play(s, 2);
    expect([m(s).buying !== null, homes.engine.submitDecisions({ ...s }, buy()).ok]).toEqual([true, false]);
    homes.sign(s, { mortgage: { id: 1, month: at(), policy: { ...m(s).policy, channel: 'correspondent' } } });
    homes.play(s, 1);
    expect(m(s).buying).toBeNull();
    homes.sign(s, buy());
    homes.play(s, 1);
    expect(need(m(s).months.at(-1)).record.bought).toBeGreaterThan(0);
  });
  it('turns borrowers away for want of room only while its door is open to them', () => {
    const s = open(), at = () => s.meta.monthIndex;
    homes.sign(s, { mortgage: { id: 1, month: at(), policy: { ...m(s).policy, limit: 20_000_000 } } });
    homes.play(s, 1);
    expect([rowsOf(s).lost !== undefined && rowsOf(s).lost !== '$0', rowsOf(s).away ?? '$0']).toEqual([true, '$0']);
    homes.sign(s, { mortgage: { id: 1, month: at(), policy: { ...m(s).policy, limit: 640_000_000, channel: 'correspondent' } } });
    homes.play(s, 1);
    expect([rowsOf(s).lost, /\$\d/.test(need(rowsOf(s).away)) && rowsOf(s).away !== '$0']).toEqual(['$0', true]);
    homes.sign(s, close(s));
    homes.play(s, 14);
    // In its last month nothing of it was for want of room, and the bank makes no such loan: its closing says that. The page tells its last year, and no month after its end.
    expect([rowsOf(s).lost, rowsOf(s).away !== '$0', need(m(s).months.at(-1)).record.locked]).toEqual(['$0', true, 0]);
    expect(need(m(s).months.at(-1)).record.month).toBe(endedIn(s, { id: 1 }));
    expect(need(lendingUi.mortgage.how.find((one) => one.title === 'Closing it')).says).toMatch(/makes no more loans of this kind/);
  });
  it('counts all it turned away while it buys, and nothing less for what it bought', () => {
    const s = open(), at = () => s.meta.monthIndex, turned = () => { const h = need(m(s).months.at(-1)).record; return [rowsOf(s).away, short(h.refiDemand + h.purchaseDemand)]; };
    homes.sign(s, { mortgage: { id: 1, month: at(), policy: { ...m(s).policy, channel: 'correspondent' } } });
    homes.play(s, 1);
    const [idle, wanted] = turned();
    expect([idle, idle !== '$0']).toEqual([wanted, true]);
    homes.sign(s, { mortgage: { id: 1, month: at(), purchase: 20_000_000 } });
    homes.play(s, 1);
    const h = need(m(s).months.at(-1)).record;
    expect(turned()[0]).toBe(turned()[1]);
    // What the desk's record calls lost is less by the purchase, and is no loan of the bank's borrowers.
    expect(h.refiDemand + h.purchaseDemand - h.capacityLost).toBe(20_000_000);
  });
  it('says that buyers leave the weakest loans, and who is left as it winds down', () => {
    const s = open(), view = m(s), kept = view.months.reduce((n, one) => n + one.record.hfi, 0);
    expect([view.sold, view.leaves, kept > 0]).toEqual([1, true, true]);
    expect(say.salesText(view)).toMatch(/^Buyers do not take the weakest of these loans, which the bank keeps\. Of the others 100% are sold/);
    expect(say.peopleText({ seats: 0, wanted: 1, joins: null, partner: false, winding: false }, nowOf(s))).toBe('1 is asked for.');
    for (const id of [1, 2]) homes.sign(s, close(s, id));
    const said = new Set<string>();
    for (let month = 0; month < 6; month++) { homes.play(s, 1); for (const one of [m(s), v(s)]) { const text = say.peopleText(one, nowOf(s)); said.add(text); expect(text).toBe(lendingUi.leaving[one.seats > 0 ? 'there' : 'gone']); } }
    expect(said.size).toBe(2);
  });
  it('services no loans yet before the first, and none any more after the last', () => {
    const s = homes.funded(), page = () => textOf(renderToStaticMarkup(<Serviced view={v(s)} />));
    expect(page()).toContain('It services no loans yet');
    homes.play(s, 8);
    homes.exit(s);
    expect([v(s).groups.length, page().includes(lendingUi.servicing.gone), page().includes('yet')]).toEqual([0, true, false]);
  });
});

describe('community development', () => {
  const c = communityBench(), view = (s: GameState) => need(c.engine.familyView(s, need(s.entityBooks?.communities?.[0]).id)) as CommunityDeskView;
  it('counts its people once, on the page and at its head, and says that they leave', () => {
    const s = c.working(communityDesk), [loan] = ask(s, [{ kind: 'loan', amount: 25_000_000 }]);
    c.send(s, { takes: [take(need(loan))] });
    const { officers, analysts } = view(s).team;
    expect(officers + analysts).toBeGreaterThan(1);
    expect(need(need(c.engine.businesses(s).cases[0]).standing.close).people).toBe(officers + analysts);
    expect(evenText(view(s))).toMatch(/its costs of \$/);
    c.sign(s, c.act(s, 'runoff'));
    for (let month = 0; month < 5; month++) {
      c.play(s);
      const v = view(s), all = v.team.officers + v.team.analysts;
      expect(deskPeople(v, nowOf(s))).toBe(communityUi.people[all > 0 ? 'leaving' : 'gone']);
      expect(teamText(v.team)).not.toMatch(/yet/);
      // Nothing would cover the costs of a desk whose people are gone: no amount is told.
      expect(evenText(v)).toBeNull();
    }
    expect(view(s).team.officers).toBe(0);
  });
  it('says of a young desk that the coming month has room where the last had none', () => {
    const s = c.open({ ...company, route: { ...company.route, rampMonths: 12 } } as typeof company, 250_000_000), said = new Set<string>();
    for (let month = 0; month < 9; month++) {
      c.play(s);
      const v = view(s), slots = need(v.months.at(-1)).record.evidence.slots, text = deskPeople(v, nowOf(s));
      if (v.joins !== null) continue;
      const key = v.places > 0 && slots === 0 ? 'early' : 'team';
      expect(text).toBe(communityUi.people[key].replace('{places}', String(v.places)));
      said.add(key);
    }
    expect([...said].sort()).toEqual(['early', 'team']);
  });
  it('counts a corporation’s size in loans, for only the bank’s own desk may buy shares of funds', () => {
    const s = c.working(communityDesk), studied = (line: string) => need(c.engine.businessStudies(s, line, need(c.engine.launchProposal(s, line, 'build')).terms)[0]);
    for (const [line, measure] of [['cdc', 'communityLoans'], ['cdcCompany', 'communityLoans'], ['communityDesk', 'communityFunds']] as const) {
      const study = studied(line);
      expect([line, study.measure, need(study.usual.most.cents) > 0]).toEqual([line, measure, true]);
      if (measure === 'communityLoans') expect(study.usual.here).toBeNull();
    }
    const own = c.working(company, 250_000_000);
    expect(need(c.engine.breakEvens(own).find((row) => row.line === 'cdcCompany')).measure).toBe('communityLoans');
  });
  it('gives the bounds of its head in the figures of the config', () => {
    const { community } = bankConfig, other: BankConfig = { ...bankConfig, community: { ...community, house: { ...community.house, share: 0.35, each: 0.07 } } };
    expect(communityUi.modes.delegated).toContain('50% of the limit at most, 10% of it for one');
    expect(communityUiFrom(other).modes.delegated).toContain('35% of the limit at most, 7% of it for one');
  });
});

describe('processing for other banks', () => {
  const p = processingBench(), view = (s: GameState) => need(p.engine.familyView(s, need(s.entityBooks?.dataServices?.[0]).id)) as ProcessingView;
  it('says before it is signed that a contract calls for more people than its terms let it have', () => {
    const s = p.working();
    askProcessor(s, { accounts: 33_600 });
    const v = view(s), few = { ...v.policy, mode: 'manual' as const, people: 1 };
    expect(signingText(v, few, [])).toBeNull();
    expect(need(signingText(v, few, v.requests))).toMatch(/calls for \d+ people, and by its terms it has 1 person at most/);
    expect(signingText(v, { ...few, people: 40 }, v.requests)).toBeNull();
    // By the words of the game itself: with so few it is never served.
    p.sign(s, { dataServices: { id: v.id, month: s.meta.monthIndex, signs: v.requests.map((one) => one.paper), policy: few } });
    p.play(s);
    expect(need(view(s).short).stuck + Number(need(view(s).short).waits !== null)).toBeGreaterThan(0);
    expect(NOTHING.signs).toEqual([]);
  });
  it('serves nobody yet, or nobody any more, and writes no nothing below zero', () => {
    const s = p.working();
    expect([nobodyText(view(s)), largestText(null)]).toEqual([processingUi.clients.none, 'Nobody']);
    expect(nobodyText({ winding: true, months: [] })).toBe(processingUi.clients.over);
    expect([countText(-0), countText(-0.2)]).toEqual(['0', '0']);
    const flows = { opening: 900, arrived: 0, grown: 0, departed: 0 }, month = (departed: number) => ({ record: { volume: { ...flows, departed }, accounts: 900 - departed, queue: 0 } });
    expect(volumeRows([month(25), month(0)] as never).find((row) => row.id === 'departed')).toMatchObject({ last: '0', year: '−25' });
  });
});

describe('accounts brought over to the broker-dealer', () => {
  it('are told of both reasons at once where trades have to settle and no new client is taken', () => {
    const s = openDealer(), months = nowOf(s), { delivery } = wealthUi;
    if (!example.sweep) throw new Error('no sweep');
    openBroker({ supervised: true, policy: example.policy, sweep: example.sweep }, s);
    play(s, 7);
    const id = 1, standing = need(s.entityBooks?.services?.desks.find((d) => d.id === id)).policy, v = need(need(engine.familyView(s, id)) as WealthView).dealer, moves = need(deliveryOrder(need(v).delivery));
    expect(months.period).toBeLessThan(s.meta.monthIndex);
    const told = (growth: number) => need(comesText(engine.monthAhead(s, id, { service: { month: s.meta.monthIndex, lines: [{ id, policy: { ...standing, growth }, delivery: moves }] } } as never), 'trades', nowOf(s)));
    expect(told(0)).toMatchObject({ comes: false, says: expect.stringContaining(delivery.beside.closed) as string });
    expect(told(0).says).toMatch(/settle first/);
  });
});
