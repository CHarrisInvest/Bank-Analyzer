import { bankConfig, businessOrdersUi, serviceEdits } from '@denovo/config';
import type { DeskTerms, Engine, GameState } from '@denovo/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { need } from '../../../packages/sim/bin/company-lines';
import { DESKS, withAddons } from '../../../packages/sim/bin/every-line';
import { refusalText } from '../src/labels';
import { askedOf, ChangePlan, lacksText, rowsOf } from '../src/screens/businesses/ActiveBusinesses';
import { draftPolicy, teamText, thenText } from '../src/screens/businesses/DeskPolicy';
import { NotOpen } from '../src/screens/businesses/Orders';
import { changeText, closingTexts, decidedBy, forceText, worthOf, worthText } from '../src/screens/businesses/terms-words';
import type { Business, BusinessesView } from '../src/screens/businesses/words';

/** The orders and the terms of a business as the screens put them in words (Stage 35, B3). */
const now = { year: 2030, monthOfYear: 5, period: 46 };
const textOf = (html: string) => html.replace(/<[^>]*>/g, ' ').replaceAll('&#x27;', '’').replace(/\s+/g, ' ');
/** No code, key, joined phrase, arrow or raw figure of the engine. */
const plain = (text: string) => expect(text).not.toMatch(/[·→_{}]|undefined|null|NaN|\bcents\b|\b[a-z]+[A-Z]\w*|NDFI|\block\b|explicit/);

describe('the words of a business of every kind at work', () => {
  it.each(Object.entries({ ...DESKS, ...withAddons }))('say what may be ordered, what follows a closing, and what its terms are: %s', async (_, make) => {
    const { s, engine } = (await need(make)()) as { s: GameState; engine: Engine };
    engine.advanceMonth(s);
    const view = engine.businesses(s) as unknown as BusinessesView, terms = engine.deskTerms(s);
    for (const c of view.cases as readonly Business[]) {
      const open = need(engine.ordersOpen(s, c.id));
      plain(textOf(renderToStaticMarkup(<NotOpen open={open} />)));
      const closing = closingTexts(view, c);
      closing.forEach(plain);
      expect(closing.length, c.terms.line).toBeGreaterThan(c.standing.host === null ? 2 : 1);
      // Whoever may be asked a price for has an indication of its worth in its own figures.
      if (open.acts.some((act) => act.action === 'offer' && act.why === null)) expect(worthOf(c), c.terms.line).not.toBeNull();
      plain(worthText(c));
      plain(lacksText(view, c));
    }
    const rows = rowsOf(view, terms, engine.lineResults(s), now);
    expect(rows.map((row) => row.id)).toEqual(view.cases.filter((c) => !c.standing.finished).map((c) => String(c.id)));
    for (const row of rows) plain([row.name, row.owner, row.stage, row.next, row.lacks, decidedBy(row.terms), forceText('pricing', row.terms), forceText('growth', row.terms), forceText('posture', row.terms)].join(' | '));
    const plan = engine.changeTerms(s, view.cases.map((c) => c.id), { mode: 'policy', pricing: 'premium', growth: { times: 1.5 }, posture: 'lean' });
    plain(textOf(renderToStaticMarkup(<ChangePlan lines={plan.lines} />)));
  });
});

describe('what a business might fetch', () => {
  it('is read from its own family’s figures, however they are named, and told as an indication', () => {
    const of = (figures: object) => figures as unknown as Business;
    expect(worthOf(of({ economics: { sale: { normal: 300_000_00, adverse: 200_000_00 } } }))).toEqual({ likely: 300_000_00, weak: 200_000_00 });
    expect(worthOf(of({ swaps: { valuation: { indication: 5, adverse: 4 } } }))).toEqual({ likely: 5, weak: 4 });
    expect(worthText(of({ equipment: { value: 1_500_000_00, adverse: 1_000_000_00 } }))).toBe('What it might fetch is $1.50M, or $1.00M in a downturn. That is an indication, not an offer.');
    expect(worthText(of({ terms: { line: 'treasury' } }))).toBe(businessOrdersUi.sale.unknown);
  });
});

describe('what is asked of the businesses chosen', () => {
  it('is nothing while every control is left as it is, and one change of what is not', () => {
    expect(askedOf({})).toEqual({ change: null, problem: null });
    expect(askedOf({ mode: 'policy', pricing: 'premium', posture: 'lean', growth: 'none' })).toEqual({ change: { mode: 'policy', pricing: 'premium', posture: 'lean', growth: { to: 0 } }, problem: null });
    expect(askedOf({ growth: 'to', figure: '1,200' }).change).toEqual({ growth: { to: 1200 } });
    expect(askedOf({ growth: 'by', figure: '−25%' }).change).toEqual({ growth: { times: 0.75 } });
  });
  it.each([['to', ''], ['to', '2.5'], ['to', '-1'], ['to', '1000001'], ['by', ''], ['by', '-101'], ['by', '1001'], ['by', 'half']] as const)('is refused with what may be entered: %s "%s"', (growth, figure) => {
    const { change, problem } = askedOf({ growth, figure });
    expect(change).toBeNull();
    expect(problem).toMatch(/^Enter a (whole number of new customers up to 1,000,000|percent from −100 to 1,000)\.$/);
  });
  it('tells each business that cannot take a part of it, once for each reason', () => {
    const text = textOf(renderToStaticMarkup(<ChangePlan lines={[
      { id: 1, line: 'treasury', pool: 'treasury', mode: 'manual', changes: [{ what: 'pricing', from: { set: 'standard', runs: 'standard' }, to: { set: 'premium', runs: 'premium' } }], kept: [], cannot: [] },
      { id: 2, line: 'syndications', pool: null, mode: 'manual', changes: [], kept: [], cannot: [{ what: 'pricing', why: 'It is over.' }, { what: 'growth', why: 'It is over.' }] },
      { id: 3, line: 'ria', pool: 'wealth', mode: 'manual', changes: [], kept: [], cannot: [] },
    ]} />));
    expect(text).toContain('Treasury management Price: Premium, in place of Usual price Nothing is refused');
    expect(text).toContain('Nothing Price, most new customers a month: it is over.');
    expect(text).toContain('Nothing: it has these terms already');
  });
});

describe('a term that a rule keeps closer than it is set', () => {
  const both = (set: string, runs = set) => ({ set, runs });
  it.each([
    // Taken by hand and set to what it was set to before: the price changes, though what is set does not.
    ['manual', both('standard', 'premium'), both('standard'), 'Price: Usual price, in place of Premium'],
    ['manual', both('standard', 'premium'), both('premium'), 'Price: Premium stays, and is now what you set, in place of Usual price'],
    ['delegated', both('standard', 'premium'), both('discount', 'premium'), 'Price: set to Discount. Premium stays in force while its head decides'],
    ['policy', both('standard'), both('discount', 'standard'), 'Price: set to Discount. Usual price stays in force while a policy decides'],
    ['policy', both('standard'), both('discount', 'premium'), 'Price: set to Discount. Premium is in force while a policy decides, in place of Usual price'],
    ['manual', both('standard'), both('discount'), 'Price: Discount, in place of Usual price'],
  ] as const)('is told by what the month runs on: %s, %o then %o', (mode, from, to, says) => {
    expect(changeText({ what: 'pricing', from, to }, mode)).toBe(says);
  });
  it('says so where it is asked for what it is set to already', () => {
    const line = { id: 1, line: 'settlement', pool: null, mode: 'delegated' as const, changes: [], cannot: [], kept: [{ what: 'pricing' as const, from: both('standard', 'premium'), to: both('standard', 'premium') }] };
    const text = textOf(renderToStaticMarkup(<ChangePlan lines={[line]} />));
    expect(text).toContain('Price: Usual price is set already. Premium stays in force while its head decides');
    expect(text).not.toContain('it has these terms already');
  });
  it('is told beside the draft of one business', () => {
    const at = (mode: 'manual' | 'delegated', growth: number, runs: number) => ({ mode, set: { pricing: 'standard', growth, posture: null }, inForce: { pricing: 'standard', growth: runs, posture: null } }) as unknown as DeskTerms;
    expect(thenText('growth', at('delegated', 12, 0), at('delegated', 25, 0))).toBe('With your changes: still 0, while its head decides.');
    expect(thenText('growth', at('delegated', 12, 0), at('manual', 12, 12))).toBe('With your changes: 12.');
    expect(thenText('pricing', at('delegated', 12, 0), at('manual', 12, 12))).toBeNull();
    expect(thenText('growth', at('delegated', 12, 0), null)).toBeNull();
  });
});

describe('the terms of a service desk as they are drafted', () => {
  const policy = { ...bankConfig.service.defaults, mode: 'delegated' as const };
  const service: NonNullable<DeskTerms['service']> = {
    pool: 'treasury', policy, outside: false, team: { producers: 2, support: 0.5, managers: 0.25 }, joining: [{ month: 48, people: 1 }],
    handed: { manual: { ...policy, mode: 'manual', growth: 0, posture: 'lean' }, policy: { ...policy, mode: 'policy' }, delegated: policy },
  };
  const fits = (draft: Parameters<typeof draftPolicy>[1]) => {
    const drafted = draftPolicy(service, draft);
    expect(Object.keys(drafted.problems)).toEqual([]);
    expect(serviceEdits.safeParse({ month: 1, lines: [{ id: 1, policy: drafted.policy }] }).success).toBe(true);
    return drafted.policy;
  };
  it('are its own until something is chosen, and start from what is in force where it is taken back', () => {
    expect(fits({})).toEqual(policy);
    expect(fits({ mode: 'manual' })).toEqual(service.handed.manual);
    expect(fits({ mode: 'manual', growth: '40' })).toMatchObject({ growth: 40, posture: 'lean' });
  });
  it('hold an exact number of people by hand alone, and pass the game’s own schema at every bound', () => {
    expect(fits({ mode: 'manual', exact: true })).toMatchObject({ producers: 2 });
    expect(fits({ mode: 'manual', exact: true, producers: '500', maximum: '500', growth: '1,000,000', utilization: '100' })).toMatchObject({ producers: 500, maximum: 500, growth: 1_000_000, utilization: 1 });
    expect(fits({ mode: 'manual', exact: true, producers: '0', maximum: '0', growth: '0', utilization: '0' })).toMatchObject({ producers: 0, maximum: 0, growth: 0, utilization: 0 });
    expect(fits({ mode: 'policy', exact: true, producers: '9' })).toMatchObject({ producers: null });
    expect(fits({ utilization: '62.5' }).utilization).toBe(0.625);
  });
  it.each([
    [{ growth: '1.5' }, 'growth', 'Enter a whole number up to 1,000,000.'],
    [{ growth: '1000001' }, 'growth', 'Enter a whole number up to 1,000,000.'],
    [{ maximum: '501' }, 'maximum', 'Enter a whole number up to 500.'],
    [{ maximum: '' }, 'maximum', 'Enter a whole number up to 500.'],
    [{ mode: 'manual', exact: true, producers: '21' }, 'producers', 'Enter no more than the most allowed, 20.'],
    [{ mode: 'manual', exact: true, producers: 'two' }, 'producers', 'Enter a whole number up to 500.'],
    [{ utilization: '101' }, 'utilization', 'Enter a figure from 0% to 100%.'],
  ] as const)('say what may be entered: %j', (draft, key, says) => {
    expect(draftPolicy(service, draft).problems[key]).toBe(says);
  });
  it('tell the team there is and who joins it', () => {
    expect(teamText(service, now)).toBe('2 people at work, with 0.8 people in support. 1 person more starts in July 2030.');
    expect(teamText({ team: { producers: 0, support: 0, managers: 0 }, joining: [] }, now)).toBe('Nobody is at work yet.');
  });
});

describe('an order that is not open', () => {
  it('has its reason in words wherever a business stands', () => {
    // Whatever reason the engine gives for one passes through here as it does when the order is signed.
    for (const { name, sign } of Object.values(businessOrdersUi.acts)) plain(`${name} ${sign}`);
    expect(refusalText([{ control: 'business', code: 'notAllowed', reason: 'Requires active treasury' }])).toBe('It needs Treasury management at work first.');
  });
});
