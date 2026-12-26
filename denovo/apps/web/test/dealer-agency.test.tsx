import { agencyUi, businessCommandSchema, BROKER_SERVICES, fieldsOf, beyondUsual, serviceEdits, wealthUi, withTerm, type BusinessTerms } from '@denovo/config';
import type { AgencyView, GameState, MonthRef, WealthView } from '@denovo/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { mandate, openAgency } from '../../../packages/sim/bin/agency';
import { example, openBroker } from '../../../packages/sim/bin/brokerage';
import { openDealer } from '../../../packages/sim/bin/dealer';
import { engine, play as advance, sign } from '../../../packages/sim/bin/treasury';
import { changeLine } from '../src/labels';
import { FAMILY_ORDERS, FAMILY_PANELS, FAMILY_TERMS } from '../src/screens/businesses/families';
import { Insurers, Policies } from '../src/screens/businesses/family/agency';
import { agencyTeamTexts, licenseBar, licenseText, licenseTexts, loansText, placeText, premiumRows, scoreText, volumeText } from '../src/screens/businesses/family/agency-words';
import { goesText, monthRows, paysText } from '../src/screens/businesses/family/clients-words';
import { capitalRows, comesText, deliveryBar, deliveryOrder, deliveryTexts, flowTexts, memberText, standingText } from '../src/screens/businesses/family/dealer-words';
import { NetCapital } from '../src/screens/businesses/family/wealth';
import { wealthTeamTexts } from '../src/screens/businesses/family/wealth-words';
import { standStop } from '../src/screens/businesses/restart-words';
import { placeOf } from '../src/screens/businesses/words';
import { drawUp } from '../src/screens/businesses/TermFields';

/** What the screens of the broker-dealer and the insurance agencies say and would sign (Stage 35, E8). */
const need = <T,>(value: T | null | undefined): T => { if (value === null || value === undefined) throw new Error('missing'); return value; };
const textOf = (html: string) => html.replace(/<[^>]*>/g, ' ').replaceAll('&#x27;', '’').replace(/\s+/g, ' ');
const plain = (text: string) => expect(text).not.toMatch(/[·→_{}]|undefined|null|NaN|\bcents\b|\b[a-z]+[A-Z]\w*/);
const monthOf = (s: GameState): MonthRef => ({ year: 2026 + Math.floor((6 + s.meta.monthIndex) / 12), monthOfYear: ((6 + s.meta.monthIndex) % 12) + 1, period: s.meta.monthIndex });
const saves = new Map<string, Uint8Array>();
beforeAll(() => {
  const both = openDealer();
  openBroker({ supervised: true, policy: example.policy, ...(example.sweep ? { sweep: example.sweep } : {}) }, both);
  for (const [name, s] of [['agency', openAgency({ ...mandate, expires: 32 })], ['both', both]] as const) saves.set(name, engine.save(s));
}, 60_000);
const game = (name: string) => engine.load(need(saves.get(name)));
const words = (rows: readonly object[]) => rows.map((row) => Object.values(row).filter((x) => typeof x === 'string').slice(1).join(' ')).join(' ');
const changes = (s: GameState, period: number) => { for (const change of s.changes.filter((one) => one.month === period && one.control.startsWith('business.'))) { const line = changeLine(change, (id) => id, () => ''); plain(`${line.what} ${line.to}`); } };

describe('the slots and the topics', () => {
  it('are there for each line of the two families, in plain words', () => {
    for (const line of ['brokerDealer', 'protection', 'localAgency', 'limitedAgency', 'agency']) for (const slot of [FAMILY_PANELS, FAMILY_ORDERS, FAMILY_TERMS]) expect(slot[line], line).toBeDefined();
    for (const { label, what, affects, risks, peers } of [agencyUi.topics.license, wealthUi.topics.delivery]) for (const text of [label, what, risks, peers, ...affects]) plain(text);
    for (const { title, says } of [...agencyUi.how.open, ...agencyUi.how.tied, ...wealthUi.how.dealer]) { plain(title); plain(says); }
  });
});

describe('an agency in words', () => {
  it('is plain from its first month over the end of its license and its new one to the handing on of its policies', () => {
    const s = game('agency'), said = new Set<string>();
    let handed = false;
    for (let month = 0; month < 26; month++) {
      const now = monthOf(s), view = need(engine.familyView(s, 1)) as AgencyView, { license } = view, b = need(s.businesses.cases[0]);
      plain(textOf(renderToStaticMarkup(<><Policies view={view} /><Insurers view={view} now={now} /></>)));
      if (view.flows) plain(words(premiumRows(view.flows)));
      plain(words(monthRows(view.months, agencyUi.figures)));
      for (const text of [licenseText(license, now, b.status === 'suspended'), licenseBar(license, now) ?? '', ...licenseTexts(license, 3, now), volumeText(view.volume), paysText(view.handing), ...(view.score ? [scoreText(view.score)] : [])]) plain(text);
      said.add(license.why ?? 'open');
      if (license.open) sign(s, { business: { action: 'relicense', id: 1, month: now.period, evidence: license.evidence as never } });
      else if (b.status === 'suspended' && license.filed?.granted) engine.submitDecisions(s, { business: { action: 'restart', id: 1, month: now.period } });
      if (month === 20) engine.submitDecisions(s, { business: { action: 'runoff', id: 1, month: now.period } });
      if (view.handing.why === null && !handed) {
        const patch = { agencyTransfer: { action: 'transfer' as const, id: 1, month: now.period, counterparty: 'Insurance agency 1', cost: view.handing.cost, clientConsent: true as const, successorQualified: true as const } }, told = need(goesText(engine.monthAhead(s, 1, patch), now));
        plain(told.says);
        sign(s, patch);
        advance(s);
        handed = !!need(s.entityBooks?.services?.desks[0]?.history.at(-1)).handoff;
        expect(handed).toBe(told.goes);
      } else advance(s);
      changes(s, now.period);
    }
    expect([...said]).toEqual(expect.arrayContaining(['valid', 'open', 'waiting']));
    plain(loansText({ tied: 4, open: 3 }));
    plain(placeText({ people: 4200, under: 5000 }));
    for (const why of ['valid', 'working', 'waiting', 'refused', 'insurer', 'busy', 'barred'] as const) plain(need(licenseBar({ ...(need(engine.familyView(s, 1)) as AgencyView).license, why }, monthOf(s))));
  });
});

describe('the broker-dealer in words', () => {
  it('tells its net capital, clients’ money apart, and what an order for accounts would bring, as the month then does', () => {
    const s = game('both');
    let came = 0;
    for (let month = 0; month < 14; month++) {
      const now = monthOf(s), view = need(engine.familyView(s, 1)) as WealthView, dealer = need(view.dealer), { delivery } = dealer;
      plain(textOf(renderToStaticMarkup(<NetCapital dealer={dealer} now={now} />)));
      for (const text of [...flowTexts(dealer), memberText(dealer.membership, now) ?? '', deliveryBar(delivery) ?? '', ...deliveryTexts(delivery)]) plain(text);
      if (deliveryBar(delivery) === null) {
        const lines = [{ id: 1, policy: { ...need(s.entityBooks?.services?.desks[0]).policy, mode: 'manual', growth: 100 }, delivery: need(deliveryOrder(delivery)) }], patch = { service: { month: now.period, lines } };
        expect(serviceEdits.safeParse(patch.service).success).toBe(true);
        const told = need(comesText(engine.monthAhead(s, 1, patch as never), delivery.stop, now));
        plain(told.says);
        sign(s, patch as never);
        advance(s);
        const moved = need(s.entityBooks?.services?.desks[0]?.history.at(-1)).movement;
        expect(told.comes).toBe(!!moved);
        if (moved) came++;
      } else advance(s);
      changes(s, now.period);
    }
    expect(came).toBeGreaterThan(0);
  });
  it('says in red that it is short of what it must keep, and that a loss has no order', () => {
    const capital = { equity: 30_000_000, deductions: 9_000_000, net: 21_000_000, required: 25_000_000, excess: -4_000_000, cash: 1 };
    expect(capitalRows(capital).map((row) => [row.amount, row.bad])).toEqual([['$300K', false], ['−$90.0K', false], ['$210K', false], ['−$250K', false], ['−$40.0K', true]]);
    expect(standingText(capital)).toBe(wealthUi.dealer.poor);
    const texts = flowTexts({ clearing: 'Clearing firm 1', flows: { draw: 100, repaid: 0, interest: 200, charged: 5000, recovered: 0, segregated: 1, custody: 1, external: 0, sweep: 0, pending: 0 } });
    expect(texts).toHaveLength(3);
    texts.forEach(plain);
    for (const stop of Object.values(wealthUi.delivery.stops)) plain(stop.replace('{month}', 'July 2029'));
  });
});

describe('an agency whose license has run out', () => {
  it('leads from its reasons to its own order, and no other business does', () => {
    const stand = { what: 'license' as const, why: 'Its license has run out.', until: null, companies: [], agreement: null, signed: false, owed: 0, holds: 0 }, standing = { again: true } as Parameters<typeof standStop>[1]['standing'], base = { entity: null, standing } as Parameters<typeof standStop>[1];
    const agency = standStop(stand, { ...base, id: 3, terms: proposedTerms('agency') }), title = standStop(stand, { ...base, id: 3, terms: { ...proposedTerms('agency'), agency: undefined } as never });
    expect([agency.to, placeOf(need(agency.to)), title.to]).toEqual(['#/play/businesses/line/3?order=license', '“File for a new license”', null]);
  });
});
const proposedTerms = (line: string) => need(engine.launchProposal(game('agency'), line, 'build')).terms;

describe('the agreement of a launch', () => {
  const s = () => game('agency'), proposed = (line: string, way: 'partner' | 'build') => need(engine.launchProposal(s(), line, way)).terms;
  const holds = (terms: BusinessTerms) => businessCommandSchema.safeParse({ action: 'launch', month: 0, id: 1, terms }).success;
  it('of an agency holds in the schema whatever is sold, with a second insurer or without', () => {
    for (const [line, books] of [['agency', ['homeBusiness', 'life', 'health', 'everything']], ['localAgency', ['homeBusiness', 'life', 'health', 'everything']], ['protection', ['credit', 'debt', 'both']]] as const) {
      const base = proposed(line, 'build'), bound = (terms: BusinessTerms) => (terms.agency?.loans ? { ...terms, agency: { ...terms.agency, loans: [1] as [number] } } : terms);
      expect(fieldsOf(base, base).map((field) => field.path)).toEqual(expect.arrayContaining(['agency.book', 'agency.alternate', 'agency.appointmentEnd']));
      for (const book of books) for (const second of [false, true]) for (const share of ['5', '25', '50']) {
        const { terms, problems } = drawUp(base, { 'agency.book': book, 'agency.alternate': second, ...(second ? { 'agency.alternate.share': share } : {}) }, 0);
        expect([problems, holds(bound(terms)), beyondUsual(terms, base)], `${line} ${book}`).toEqual([{}, true, []]);
        expect(terms.agency?.alternate?.share).toBe(second ? Number(share) / 100 : undefined);
      }
    }
    const limited = proposed('limitedAgency', 'build');
    expect(fieldsOf(limited, limited).some((field) => field.path === 'agency.book')).toBe(false);
    // The two insurers are two: one name for both is refused by the schema, and not offered.
    const two = withTerm(proposed('agency', 'build'), 'agency.alternate', true);
    expect(holds(withTerm(two, 'agency.carrier', need(two.agency?.alternate).carrier))).toBe(false);
  });
  it('of a broker-dealer takes every service but the bank’s own credit lines', () => {
    const base = proposed('brokerDealer', 'build'), { terms } = drawUp(base, Object.fromEntries(BROKER_SERVICES.map((service) => [`wealth.dealer.brokerage.${service}`, true])), 0);
    expect([holds(terms), beyondUsual(terms, base)]).toEqual([true, []]);
    expect(Object.keys(need(terms.wealth?.dealer).brokerage)).not.toContain('credit');
    expect(fieldsOf(base, base).some((field) => field.path.endsWith('.ltv'))).toBe(false);
    const team = need(engine.familyTeam(s(), terms));
    expect(team.family === 'wealth' && wealthTeamTexts(team, false, true).join(' ')).toContain(wealthUi.launch.capital);
  });
  it('tells what an agency’s people cost and can do', () => {
    for (const [line, way] of [['agency', 'build'], ['agency', 'partner'], ['protection', 'build'], ['limitedAgency', 'partner']] as const) {
      const team = need(engine.familyTeam(s(), proposed(line, way)));
      if (team.family !== 'agency') throw new Error('another family');
      agencyTeamTexts(team, line !== 'agency').forEach(plain);
      expect(team.sellers === 0).toBe(way === 'partner');
    }
  });
});
