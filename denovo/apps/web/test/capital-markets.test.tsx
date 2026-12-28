import { bankConfig, capitalMarketsUi, underwriterOrder, UNDERWRITING_TOPICS, type UnderwriterPolicy } from '@denovo/config';
import type { DecisionPatch, Engine, GameState, UnderwritingTeam, UnderwritingView } from '@denovo/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { bench, company, last, need, partner, terms } from '../../../packages/sim/bin/capital-markets';
import { bankBench, partner as bankerPartner, terms as banker } from '../../../packages/sim/bin/investment-bank';
import { changeLine } from '../src/labels';
import { Holdings, Offers, Sales } from '../src/screens/businesses/family/capital-markets';
import { chosenText, clientName, closeOf, draftTerms, figureRows, heldFor, limitRows, marketText, peopleTexts, soldText, teamTexts, termsNotes, verdictOf, type TermsDraft } from '../src/screens/businesses/family/capital-markets-words';
import { FAMILY_ORDERS, FAMILY_PANELS, FAMILY_TERMS } from '../src/screens/businesses/families';

/** What the screens of the capital markets desks say and would sign (Stage 35, E10). */
const textOf = (html: string) => html.replace(/<[^>]*>/g, ' ').replaceAll('&#x27;', '’').replace(/\s+/g, ' ');
const plain = (text: string) => expect(text).not.toMatch(/[·→_{}]|undefined|null|NaN|\bcents\b|\b[a-z]+[A-Z]\w*/);
const muni = bench(bankConfig, true), bank = bankBench(bankConfig, true);
interface Bench { readonly engine: Engine; readonly play: (s: GameState, months?: number) => unknown; readonly sign: (s: GameState, patch: DecisionPatch) => void }
const LINES: Record<string, { readonly b: Bench; readonly open: () => GameState }> = {
  muniDealer: { b: muni, open: () => muni.open(terms) }, muniDealerCompany: { b: muni, open: () => muni.open(company) }, investmentBank: { b: bank, open: () => bank.open(banker) },
  'muniDealer with an outside dealer': { b: muni, open: () => muni.open({ ...terms, route: partner }) }, 'investmentBank with an outside dealer': { b: bank, open: () => bank.open({ ...banker, route: bankerPartner }) },
};
const viewOf = (engine: Engine, s: GameState): UnderwritingView => need(engine.familyView(s, 1)) as UnderwritingView;
const monthOf = (s: GameState) => ({ year: 2026 + Math.floor((6 + s.meta.monthIndex) / 12), monthOfYear: ((6 + s.meta.monthIndex) % 12) + 1, period: s.meta.monthIndex });
const order = (s: GameState, rest: object): DecisionPatch => ({ underwriting: { id: 1, month: s.meta.monthIndex, ...rest } }) as DecisionPatch;

describe('the slots of the page and of the launch', () => {
  it('are filled for each line of the family', () => {
    for (const line of ['muniDealer', 'muniDealerCompany', 'investmentBank']) for (const slot of [FAMILY_PANELS, FAMILY_ORDERS, FAMILY_TERMS]) expect(slot[line], line).toBeDefined();
  });
  it('explain every control in plain words', () => {
    for (const id of UNDERWRITING_TOPICS) {
      const { label, what, affects, risks, peers } = capitalMarketsUi.topics[id];
      for (const text of [label, what, risks, peers, ...affects]) { expect(text, id).toBeTruthy(); plain(text); }
    }
  });
});

describe.each(Object.keys(LINES))('the words of %s', (name) => {
  it('are plain from its first month to its last, whatever it is asked and holds', () => {
    const { b, open } = need(LINES[name]), { engine } = b, s = open(), seen = { offers: 0, holdings: 0, sales: 0, verdicts: new Set<string>() };
    for (let month = 0; month < 26; month++) {
      const now = monthOf(s), view = viewOf(engine, s), chosen = view.offers.filter((one) => one.why === null).map((one) => one.issuer);
      const takes = need(s.entityBooks?.underwriters?.[0]).history.at(-1)?.offers.filter((one) => chosen.includes(one.issuer)).map(({ issuer, kind, security, par, spread }) => ({ issuer, kind, security, par, spread, approved: true as const })) ?? [];
      const held = view.holdings.map((one) => one.issuer);
      const patch = month === 20 ? { business: { id: 1, month: now.period, action: 'runoff' as const } } : month > 20 ? {} : month % 3 === 2 && held.length > 0 ? order(s, { clear: held }) : takes.length > 0 ? order(s, { takes }) : {};
      const ahead = need(closeOf(engine.monthAhead(s, 1, patch)));
      const text = textOf(renderToStaticMarkup(<><Offers view={view} now={now} chosen={chosen} ahead={ahead} onChoose={() => undefined} /><Holdings view={view} now={now} chosen={held} ahead={ahead} onChoose={null} /><Sales view={view} now={now} /></>));
      plain(text);
      for (const row of figureRows(view.months, view.limits.total)) plain(Object.values(row).filter((part) => typeof part === 'string').slice(1).join(' '));
      for (const row of limitRows(view, chosen, ahead)) plain(`${row.name} ${row.most} ${row.takes}`);
      plain(peopleTexts(view, now)); plain(chosenText(view.offers));
      if (view.market !== null) plain(marketText(view.market));
      for (const one of view.offers) { const { says } = verdictOf(one, ahead, view.limits); plain(says); expect(says).not.toMatch(/capacity|Mandate|suspended/); seen.verdicts.add(says); }
      for (const one of view.holdings) if (ahead.sales.some((sale) => sale.issuer === one.issuer)) expect(soldText(one.issuer, ahead)).toMatch(/sold|Sold/);
      seen.offers += view.offers.length; seen.holdings += held.length; seen.sales += view.sales.length;
      b.sign(s, patch);
      b.play(s);
      // What it did stands in the month's change list in words.
      for (const change of engine.catalog ? s.changes.filter((one) => one.month === now.period && one.control === 'business.underwriting.1') : []) { const line = changeLine(change, (id) => id, () => ''); plain(line.to); plain(line.what); }
    }
    expect(seen.offers).toBeGreaterThan(3);
    if (name.startsWith('muni')) expect(seen.holdings).toBeGreaterThan(0); else expect(seen.sales).toBeGreaterThan(0);
    expect(seen.verdicts).toContain(capitalMarketsUi.verdicts.order);
    expect(viewOf(engine, s).closed).toMatch(/^It (is winding down|has wound down)/);
  });
});

describe('the terms drafted', () => {
  const game = bank.open(banker), dealer = muni.open(terms), views = { banking: viewOf(bank.engine, game), municipal: viewOf(muni.engine, dealer) };
  const EVERY: Record<string, TermsDraft> = {
    lowest: { mode: 'policy', commitment: '0', inventory: '0', spread: '0', utilization: '0', revenue: false, equity: false, services: false, review: false },
    usual: { mode: 'policy', commitment: '5,000,000', inventory: '$10,000,000', spread: '0.5', utilization: '80', revenue: true, equity: true, services: true, review: true },
    highest: { mode: 'delegated', commitment: '1000000000000', inventory: '1000000000000', spread: '5', utilization: '100', revenue: true, equity: true, services: true, review: true },
    manual: { mode: 'manual', utilization: '50', review: true },
  };
  it.each(Object.entries(EVERY))('hold in the schema and are taken by the game: %s', (_, draft) => {
    for (const [view, s, engine] of [[views.banking, game, bank.engine], [views.municipal, dealer, muni.engine]] as const) {
      const { policy, problems } = draftTerms(view, draft);
      expect(problems).toEqual({});
      expect(underwriterOrder.safeParse({ id: 1, month: 0, policy }).success).toBe(true);
      expect(engine.monthAhead(s, 1, order(s, { policy })).why).toBeNull();
      if (draft.mode !== 'manual') expect(policy.spread).toBeCloseTo(Number(draft.spread) / 100, 9);
      expect('equity' in policy).toBe(view.banking);
    }
  });
  it.each<[keyof TermsDraft, string]>([['commitment', '-1'], ['commitment', ''], ['commitment', '1000000000001'], ['inventory', 'much'], ['spread', '5.01'], ['spread', '-0.1'], ['utilization', '101'], ['utilization', '']])('are refused beside the field where a figure is outside its bounds: %s "%s"', (field, text) => {
    const { policy, problems } = draftTerms(views.banking, { [field]: text });
    expect(problems).toEqual({ [field]: expect.stringMatching(/^Enter /) as string });
    expect(policy[field as 'spread']).toBe(views.banking.policy[field as 'spread']);
  });
  it('tell of a rule that signs nothing, of bounds at odds and of a desk that would be stopped', () => {
    const base: UnderwriterPolicy = { mode: 'policy', review: true, utilization: 1, commitment: 0, inventory: 0, spread: 0, revenue: true, services: false, equity: false, override: false }, { notes } = capitalMarketsUi;
    const says = (change: Partial<UnderwriterPolicy>) => termsNotes({ ...base, ...change }).map((one) => one.says);
    expect(says({})).toEqual([notes.idle]);
    expect(says({ services: true })).toEqual([]);
    expect(says({ commitment: 2, inventory: 1 })).toEqual([notes.smaller]);
    expect(says({ mode: 'manual', review: false })).toEqual([notes.unreviewed]);
    expect(says({ mode: 'delegated', review: false, commitment: 1, inventory: 1 })).toEqual([]);
    expect(says({ mode: 'manual', utilization: 0 })).toEqual([notes.full]);
    // What is said of a review is what the month then does.
    const copy = muni.engine.load(muni.engine.save(dealer));
    muni.sign(copy, order(copy, { policy: { ...base, mode: 'manual', review: false } }));
    muni.play(copy);
    expect(copy.businesses.cases[0]?.status).toBe('suspended');
  });
  it('are put aside for one month alone where its rule is held', () => {
    const s = muni.engine.load(muni.engine.save(dealer)), rule = { ...draftTerms(views.municipal, need(EVERY.usual)).policy };
    muni.sign(s, order(s, { policy: rule }));
    muni.play(s, 4);
    for (let month = 0; !viewOf(muni.engine, s).offers.some((one) => one.why === null && one.buys <= rule.commitment); month++) { if (month > 12) throw new Error('nobody asked'); muni.play(s); }
    expect(need(closeOf(muni.engine.monthAhead(s, 1, {}))).deals.length).toBeGreaterThan(0);
    muni.sign(s, order(s, { policy: heldFor(viewOf(muni.engine, s).policy) }));
    muni.play(s);
    expect(last(s).deals).toEqual([]);
    expect(s.businesses.cases[0]?.status).toBe('effective');
    expect(viewOf(muni.engine, s).policy).toEqual(rule);
  });
});

describe('what a team is told to cost', () => {
  it.each([['muniDealer', terms, 'bank’s total capital'], ['muniDealerCompany', company, 'capital of whoever signs'], ['investmentBank', banker, 'capital of whoever signs']] as const)('reads for %s, with an outside dealer or without one', (line, of, on) => {
    const s = muni.open(terms), says = (t: typeof terms, bankers: number, outside: boolean) => teamTexts(line, need(muni.engine.familyTeam(s, t)) as UnderwritingTeam, bankers, outside, line !== 'muniDealer').join(' ');
    const one = says(of, 1, false), beside = says({ ...of, route: partner }, 1, true);
    for (const text of [one, beside]) { plain(text); expect(text).toContain(on); }
    expect(one).toMatch(/^A team of \d people for one banker, paid \$/);
    expect(beside).toMatch(/^The outside dealer leads, and 2 people of the bank’s stay beside it/);
  });
  it('keeps a client’s number, which is its name', () => {
    expect([clientName('muniDealer', 12003), clientName('investmentBank', 12003)]).toEqual(['Municipal issuer 3 of July 2027', 'Client 3 of July 2027']);
  });
});
