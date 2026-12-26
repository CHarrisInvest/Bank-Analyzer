import { beyondUsual, businessCommandSchema, BROKER_SERVICES, clientsUi, fieldsOf, serviceEdits, termAt, trustModules, trustUi, WEALTH_ORDERS, wealthUi, withTerm, type BusinessTerms } from '@denovo/config';
import type { Engine, GameState, TrustView, WealthView } from '@denovo/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { attach, openTrust } from '../../../packages/sim/bin/trust';
import { engine, play as advance, sign } from '../../../packages/sim/bin/treasury';
import { openBroker } from '../../../packages/sim/bin/brokerage';
import { openWealth } from '../../../packages/sim/bin/wealth';
import { changeLine } from '../src/labels';
import { FAMILY_ORDERS, FAMILY_PANELS, FAMILY_TERMS } from '../src/screens/businesses/families';
import { Clients as TrustClients } from '../src/screens/businesses/family/trust';
import { Clients as WealthClients, Services } from '../src/screens/businesses/family/wealth';
import { breakEvenLine, flowRows, goesText, monthRows, paysText, spanText, successors } from '../src/screens/businesses/family/clients-words';
import { apartText, endingText, feesText, officerText, reviewText, serviceText, trustTeamTexts } from '../src/screens/businesses/family/trust-words';
import { advisersText, fundsText, isServiceField, lookText, policyForm, recordBar, recordTexts, runsText, scoreText, wealthTeamTexts } from '../src/screens/businesses/family/wealth-words';
import { drawUp } from '../src/screens/businesses/TermFields';

/** What the screens of the trust department, the investment program and the advisers say and would sign (Stage 35, E7). */
const need = <T,>(value: T | null | undefined): T => { if (value === null || value === undefined) throw new Error('missing'); return value; };
const textOf = (html: string) => html.replace(/<[^>]*>/g, ' ').replaceAll('&#x27;', '’').replace(/\s+/g, ' ');
const plain = (text: string) => expect(text).not.toMatch(/[·→_{}]|undefined|null|NaN|\bcents\b|\b[a-z]+[A-Z]\w*/);
const monthOf = (s: GameState) => ({ year: 2026 + Math.floor((6 + s.meta.monthIndex) / 12), monthOfYear: ((6 + s.meta.monthIndex) % 12) + 1, period: s.meta.monthIndex });
const GAMES: Record<string, () => GameState> = { trust: () => { const s = openTrust(); attach(s, 'estate'); attach(s, 'collective'); return s; }, networking: () => openWealth('networking'), program: () => openBroker(), privateBanking: () => openWealth(), ria: () => { const s = openWealth('ria'); sign(s, { entityOrders: [{ action: 'capitalize', id: 1, amount: 30_000_000, month: s.meta.monthIndex }] }); return s; } };
const saves = new Map<string, Uint8Array>();
beforeAll(() => { for (const [name, make] of Object.entries(GAMES)) saves.set(name, engine.save(make())); }, 60_000);
const game = (name: string) => engine.load(need(saves.get(name)));
const viewOf = (e: Engine, s: GameState, id = 1) => need(e.familyView(s, id)) as TrustView | WealthView;
const LINES = { trust: ['trust', ...trustModules], wealth: ['networking', 'privateBanking', 'ria', 'advisory'] };

describe('the slots of the page and of the launch', () => {
  it('are filled for each line of the two families, and orders for each with a desk of its own', () => {
    for (const line of [...LINES.trust, ...LINES.wealth]) {
      expect(FAMILY_PANELS[line], line).toBeDefined();
      expect(FAMILY_TERMS[line], line).toBeDefined();
      expect(!!FAMILY_ORDERS[line], line).toBe(!trustModules.some((one) => one === line));
    }
  });
  it('explain every order in plain words', () => {
    for (const { label, what, affects, risks, peers } of [clientsUi.topics.handing, ...WEALTH_ORDERS.map((id) => wealthUi.topics[id])]) for (const text of [label, what, risks, peers, ...affects]) { expect(text).toBeTruthy(); plain(text); }
    for (const points of [...Object.values(trustUi.how), ...Object.values(wealthUi.how)]) for (const { title, says } of points) { plain(title); plain(says); }
  });
});

describe('the words of a desk', () => {
  it.each(Object.keys(GAMES))('are plain from its first month to its last, whoever its clients are: %s', (name) => {
    const s = game(name), { terms } = need(s.businesses.cases[0]), key = name === 'trust' ? 'trustTransfer' : 'wealthTransfer', kind = 'Broker';
    let handed = false;
    for (let month = 0; month < 16; month++) {
      const now = monthOf(s);
      if (month === 7) sign(s, { business: { action: 'runoff', id: 1, month: now.period } });
      for (const id of [1, ...(name === 'trust' ? [2, 3] : [])]) {
        const view = viewOf(engine, s, id), last = view.months.at(-1);
        if (view.flows) for (const row of flowRows(view.flows)) plain(Object.values(row).filter((x) => typeof x === 'string').slice(1).join(' '));
        for (const row of monthRows(view.months)) plain(Object.values(row).filter((x) => typeof x === 'string').slice(1).join(' '));
        plain(spanText(view.months)); plain(paysText(view.handing)); plain(view.handing.why ?? '');
        if (view.family === 'trust') {
          plain(textOf(renderToStaticMarkup(<TrustClients view={view} now={now} />)));
          for (const text of [apartText(view), feesText(view), feesText({ ...view, terms: { ...view.terms, schedule: 'blended' }, price: 1.1 }), officerText(view.officer, now), officerText({ there: false, left: now.period - 1, joins: now.period + 2 }, now), officerText({ there: false, left: null, joins: null }, now), reviewText(view), need(endingText(terms)), ...view.services.map((x) => serviceText(x, now))]) plain(text);
        } else {
          plain(textOf(renderToStaticMarkup(<><WealthClients view={view} now={now} />{view.brokerage ? <Services brokerage={view.brokerage} now={now} /> : null}</>)));
          for (const text of [advisersText(view, now), fundsText(view, now), need(endingText(terms)), ...(view.score ? [scoreText(view.score)] : []), ...(view.brokerage ? [recordBar(view.brokerage, now) ?? '', ...recordTexts(view.brokerage)] : [])]) plain(text);
          for (const look of [{ month: 30, least: 100, held: 50, leaves: false }, { month: 30, least: 100, held: 200, leaves: false }, { month: 30, least: 100, held: 50, leaves: true }]) plain(lookText(look, now));
        }
        expect(last === undefined || last.month < now.period).toBe(true);
      }
      const { handing } = viewOf(engine, s);
      if (handing.why === null && !handed) {
        const patch = { [key]: { action: 'transfer' as const, id: 1, month: now.period, counterparty: need(successors(kind)[0]), cost: handing.cost, clientConsent: true as const, successorQualified: true as const } };
        const told = need(goesText(engine.monthAhead(s, 1, patch), now));
        plain(told.says);
        sign(s, patch);
        advance(s);
        // What the month was said to make of it is what it did, and the change list says so in words.
        expect(!!need(s.entityBooks?.services?.desks[0]?.history.at(-1)).handoff).toBe(told.goes);
        const change = need(s.changes.find((one) => one.control.endsWith('.transfer') || String(one.to).startsWith('Transfer')));
        const line = changeLine(change, (id) => id, () => '');
        plain(`${line.what} ${line.to}`);
        handed = true;
      } else advance(s);
      for (const change of s.changes.filter((one) => one.month === now.period && one.control.startsWith('business.'))) { const line = changeLine(change, (id) => id, () => ''); plain(`${line.what} ${line.to}`); }
    }
    expect(handed).toBe(name !== 'networking');
  });
  it('name a successor that is not the company its clients are with', () => {
    expect(successors('Broker', 'broker2')).toEqual(['Broker 1', 'Broker 3', 'Broker 4', 'Broker 5']);
  });
});

describe('the terms of a program’s services', () => {
  const s = () => game('program'), agreed = () => need(s().businesses.cases[0]).terms, place = (key: string) => `wealth.network.brokerage.policy.${key}`;
  const brokerage = () => need((viewOf(engine, s()) as WealthView).brokerage);
  it.each([['lowest', { rate: '2', free: false, ltv: '50' }], ['usual', { rate: '2.5', free: true, ltv: '60' }], ['highest', { rate: '100', free: true, ltv: '70' }]] as const)('hold in the schema and are taken by the game: %s', (_, typed) => {
    const { policy, problems, beyond, fields } = policyForm(agreed(), brokerage(), Object.fromEntries(Object.entries(typed).map(([key, value]) => [place(key), value])), 12);
    expect([problems, beyond, fields.length]).toEqual([{}, false, 3]);
    expect(policy).toEqual({ rate: Number(typed.rate) / 100, free: typed.free, ltv: Number(typed.ltv) / 100 });
    const copy = s(), lines = [{ id: 1, policy: need(copy.entityBooks?.services?.desks[0]).policy, brokerage: policy }];
    expect(serviceEdits.safeParse({ month: copy.meta.monthIndex, lines }).success).toBe(true);
    expect(engine.submitDecisions(copy, { service: { month: copy.meta.monthIndex, lines: lines as never } }).ok).toBe(true);
  });
  it.each([['rate', '1.9'], ['rate', ''], ['ltv', '49'], ['ltv', '71'], ['rate', '-1']])('are refused beside the field where a figure is outside its bounds: %s "%s"', (key, text) => {
    const { problems, policy } = policyForm(agreed(), brokerage(), { [place(key)]: text }, 12);
    expect(Object.keys(problems)).toEqual([place(key)]);
    plain(need(problems[place(key)]));
    expect(policy).toEqual(brokerage().policy);
  });
  it('ask only for what the agreement offers, and say what the month would run on', () => {
    const one = brokerage(), only = policyForm(agreed(), { ...one, services: one.services.filter((x) => x.service === 'research') }, {}, 12);
    expect(only.fields.map((field) => field.path)).toEqual([place('free')]);
    expect(runsText(one.policy, one.policy, ['sweep'])).toBe(wealthUi.runs.as);
    expect(runsText({ rate: 0.05, free: false, ltv: 0.7 }, { rate: 0.02, free: true, ltv: 0.5 }, ['sweep', 'research', 'credit'])).toMatch(/2\.00% on clients’ cash, research for nothing, 50% lent against securities\.$/);
  });
});

describe('the agreement of a launch', () => {
  const s = () => game('privateBanking'), proposed = (line: string, way: 'partner' | 'build') => need(engine.launchProposal(s(), line, way)).terms;
  const holds = (terms: BusinessTerms) => businessCommandSchema.safeParse({ action: 'launch', month: 0, id: 1, terms }).success;
  it('takes each service by its tick, margin with the options it needs, and none better than usual', () => {
    const base = proposed('networking', 'partner'), at = (service: string, rest = '') => `wealth.network.brokerage.${service}${rest}`;
    const { terms, problems } = drawUp(base, Object.fromEntries(BROKER_SERVICES.map((service) => [at(service), true])), 0);
    expect([problems, holds(terms), beyondUsual(terms, base)]).toEqual([{}, true, []]);
    for (const service of BROKER_SERVICES) expect(termAt(terms, at(service)), service).toBeDefined();
    expect(fieldsOf(base, base).filter(isServiceField).map((field) => field.path)).toEqual(BROKER_SERVICES.map((service) => at(service)));
    expect(termAt(drawUp(base, { [at('margin')]: true }, 0).terms, at('options'))).toBeDefined();
    // Options cannot be left out under margin: the schema refuses it, and the form does not offer it.
    expect(holds(withTerm(terms, at('options'), false))).toBe(false);
    // Later options move margin with them, and never before them.
    const later = drawUp(base, { [at('margin')]: true, [at('options', '.after')]: '9' }, 0).terms;
    expect([termAt(later, at('margin', '.after')), holds(later)]).toEqual([12, true]);
    // A larger part of clients than is usual, or a figure of theirs, is nobody's to claim.
    for (const [path, value] of [[at('sweep', '.adoption'), 0.9], [at('sweep', '.existing'), 5], [at('policy', '.rate'), 0.001]] as const) expect(beyondUsual(withTerm(terms, path, value), base)).toEqual([path]);
    expect(drawUp(terms, Object.fromEntries(BROKER_SERVICES.toReversed().map((service) => [at(service), false])), 0).terms.wealth?.network?.brokerage).toBeUndefined();
    expect(drawUp(proposed('ria', 'build'), { [at('sweep')]: true }, 0).terms).toEqual(proposed('ria', 'build'));
  });
  it('is taken by the game with every service in it', () => {
    const copy = s(), base = proposed('networking', 'partner'), { terms } = drawUp(base, Object.fromEntries(BROKER_SERVICES.map((service) => [`wealth.network.brokerage.${service}`, true])), copy.meta.monthIndex);
    expect(engine.submitDecisions(copy, { business: { action: 'launch', month: copy.meta.monthIndex, id: copy.businesses.next, terms } })).toMatchObject({ ok: true });
  });
  it('tells what its people cost and can do', () => {
    for (const [line, way] of [['trust', 'build'], ['trust', 'partner'], ['estate', 'build'], ['collective', 'build'], ['networking', 'partner'], ['privateBanking', 'build'], ['ria', 'build']] as const) {
      const terms = proposed(line, way), team = need(engine.familyTeam(s(), terms));
      const texts = team.family === 'trust' ? trustTeamTexts(team, way === 'partner') : team.family === 'wealth' ? wealthTeamTexts(team, way === 'partner') : [];
      expect(texts.length, line).toBeGreaterThan(1);
      texts.forEach(plain);
    }
    const terms = withTerm(proposed('networking', 'partner'), 'wealth.network.brokerage.sweep', true), team = need(engine.familyTeam(s(), terms));
    expect(team.family === 'wealth' && wealthTeamTexts(team, true).join(' ')).toMatch(/^With services of its own the bank keeps 2 advisers and .+ cash sweep into deposits 3\./);
  });
});

describe('how far a department has to go', () => {
  it('says what the study counts that the figures beside it leave out, where it tells a volume or that there is none', () => {
    const row = { id: 1, line: 'trust', host: null, measure: 'departmentAssets' as const, now: { count: 115, cents: 1 }, reached: false, at: null, distance: null, most: null, why: 'never' as const, over: null, common: true };
    expect(breakEvenLine(row)).toBe('Break-even: At no size it can reach. It counts the business’s part of the bank’s common costs, and what money costs or earns the bank. The figures below leave both out.');
    expect([breakEvenLine({ ...row, common: false }), breakEvenLine({ ...row, why: 'closing' })?.includes('common costs'), breakEvenLine(undefined)]).toEqual(['Break-even: At no size it can reach.', false, null]);
  });
});
