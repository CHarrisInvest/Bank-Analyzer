import { businessesUi } from '@denovo/config';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { GameState } from '@denovo/sim';
import { companyBench, lineOf, need } from '../../../packages/sim/bin/company-lines';
import { DESKS, withAddons } from '../../../packages/sim/bin/every-line';
import { Answers, Head, Waits } from '../src/screens/businesses/BusinessPage';
import { answersOf, barText, companyName, barsOf, catalogLink, lineName, lineOfProduct, nextOf, pageLink, reasonText, stageOf, waitsOf, type Business, type BusinessesView } from '../src/screens/businesses/words';
import { SECTIONS, sectionOf } from '../src/sections';

const now = { year: 2030, monthOfYear: 5, period: 46 };
/** Everything the page says of a business in words. */
const page = (view: BusinessesView, business: Business) => {
  const text = renderToStaticMarkup(
    <>
      <Head view={view} business={business} now={now} />
      <Answers view={view} business={business} />
      <Waits view={view} business={business} now={now} />
    </>,
  );
  return text.replace(/<[^>]*>/g, ' ').replaceAll('&#x27;', '’').replace(/\s+/g, ' ');
};
/** No code, key, joined phrase or raw figure of the engine. */
const plain = (text: string) => expect(text).not.toMatch(/[·→_{}]|undefined|null|NaN|\bpca\b|\bcents\b|\b[a-z]+[A-Z]\w*|NDFI|\block\b|explicit/);
const says = (view: BusinessesView, c: Business) => answersOf(view, c).map((row) => `${row.asks}: ${row.answer}. ${row.why}`);

describe('the page of every kind of business at work', () => {
  it.each(Object.keys({ ...DESKS, ...withAddons }))('reads in plain words: %s', async (id) => {
    const { s, engine } = await need({ ...DESKS, ...withAddons }[id])();
    const view = engine.businesses(s);
    expect(view.cases.length).toBeGreaterThan(0);
    for (const c of view.cases) {
      const answers = answersOf(view, c);
      expect(answers.map((row) => row.asks)).toEqual(['Allowed', 'Funded', 'Staffed', 'Working', 'Room for more']);
      // Every reason the game gave has a word of its own.
      expect(answers.map((row) => row.why)).not.toContain(businessesUi.unknownReason);
      expect(barsOf(c)).not.toContain(businessesUi.unknownBar);
      const text = page(view, c);
      plain(text);
      expect(text).toContain(lineName(c.terms.line));
    }
  });
});

describe('a business from its proposal to its end', () => {
  const b = companyBench();
  const s = b.opening();
  const read = (id: number) => {
    const view = b.engine.businesses(s);
    return { view, c: need(view.cases.find((one) => one.id === id)) };
  };
  it('says where it stands, what it waits for and what holds it back at each step', () => {
    const id = s.businesses.next;
    b.sign(s, b.launch(s, lineOf('swapOffice').terms));
    const steps: { stage: string; answers: string[]; waits: string[] }[] = [];
    const note = () => {
      const { view, c } = read(id);
      const text = page(view, c);
      plain(text);
      const at = { stage: stageOf(c).name, answers: says(view, c), waits: waitsOf(view, c, view.month).map((wait) => wait.what) };
      if (steps.at(-1)?.stage !== at.stage) steps.push(at);
    };
    note();
    for (let k = 0; b.caseOf(s, id).status !== 'effective'; k++) {
      if (k > 30) throw Error('Never effective');
      if (b.caseOf(s, id).status === 'expired') b.sign(s, b.act(s, 'renew', id));
      b.play(s);
      note();
    }
    b.form(s, id);
    b.open(s, id);
    b.play(s);
    note();
    b.sign(s, b.act(s, 'runoff', id));
    expect(waitsOf(read(id).view, read(id).c, read(id).view.month)[0]?.what).toBe(businessesUi.pending.runoff);
    b.play(s);
    note();
    b.wind(s, id);
    note();
    const names = steps.map((step) => step.stage);
    expect(names[0]).toBe('To be filed');
    for (const stage of ['Under review', 'Approved, not set up', 'Open', 'Closed']) expect(names).toContain(stage);
    const of = (stage: string) => need(steps.find((step) => step.stage === stage));
    expect(of('Under review').answers[0]).toBe('Allowed: Not yet. It is filed and waits for an answer.');
    expect(of('Under review').waits.length).toBeGreaterThan(0);
    expect(of('Approved, not set up').answers[0]).toBe('Allowed: Yes. Every approval is in hand, and nothing bars it.');
    expect(of('Approved, not set up').answers[1]).toMatch(/^Funded: Not yet\. Setting it up costs \$[\d,]+, which has not been paid\. The company has no capital yet\.$/);
    expect(of('Open').answers.slice(1)).toEqual([
      'Funded: Yes. It is set up, and its bills are paid.',
      expect.stringMatching(/^Staffed: Not yet\. Its first people start in [A-Z][a-z]+ \d{4}\.$/),
      'Working: Not yet. It starts work when its first people do.',
      'Room for more: Not yet. It takes nothing new until every answer above is yes.',
    ]);
    expect(of('Closed')).toMatchObject({ answers: [], waits: [] });
  });
});

describe('a business set up this month', () => {
  it('is paid for, and is not told that it lacks cash before its first month is played', () => {
    const b = companyBench(), s = b.opening(), id = need(b.authorize(s, lineOf('swapOffice'))[0]);
    b.form(s, id);
    b.open(s, id);
    const view = b.engine.businesses(s), c = need(view.cases.find((one) => one.id === id));
    expect(c.standing).toMatchObject({ opened: true, close: null });
    expect(says(view, c)[1]).toBe('Funded: Yes. It is set up and paid for.');
  });
});

describe('the words for what the engine reports', () => {
  const at = (over: Partial<Business['standing']>, more: Partial<Business> = {}): { view: BusinessesView; c: Business } => {
    const { view, c } = held;
    const changed = { ...c, bars: [], ...more, standing: { ...c.standing, ...over } } as Business;
    return { view: { ...view, cases: [changed] }, c: changed };
  };
  const b = companyBench();
  const held = (() => {
    const s: GameState = b.opening();
    const id = need(b.authorize(s, lineOf('swapOffice'))[0]);
    b.form(s, id);
    b.open(s, id);
    b.play(s);
    const view = b.engine.businesses(s);
    return { view, c: need(view.cases.find((one) => one.id === id)) };
  })();
  it('names the business another waits for, and never a code it has no word for', () => {
    expect(barText('Requires active treasury')).toBe('It needs Treasury management at work first.');
    expect(barText('pca')).toBe('The bank is short of capital and may not enter new lines of business.');
    expect([barText('Requires active nothing'), barText('some new code')]).toEqual([businessesUi.unknownBar, businessesUi.unknownBar]);
    expect([reasonText(''), reasonText('Hiring'), reasonText('suspended'), reasonText('some new code')]).toEqual([null, 'Nobody has been hired for it yet.', 'It was not open during that month.', businessesUi.unknownReason]);
  });
  it('says each thing that bars it once, and that a cleared one waits for its restart', () => {
    const barred = at({ bars: ['formal', 'Warehouse agreement expired', 'NDFI agreement expired'] });
    expect(says(barred.view, barred.c)[0]).toBe('Allowed: No. The bank is under a formal agreement with its regulator, which bars new activities. Its agreement ends this month.');
    // An open one is stopped as the month its agreement ends in is played; one that is not open meets an agreement that has run out.
    const waiting = at({ bars: ['NDFI agreement expired'], opened: false }, { status: 'expired' });
    expect(says(waiting.view, waiting.c)[0]).toMatch(/^Allowed: Not yet\. .* Its servicing agreement has run out\.$/);
    // Cleared is said only where the game would start it again.
    const stands = at({ bars: [], restart: { open: false, stands: [{ what: 'other', why: 'formal', until: null, companies: [], agreement: null, signed: false, owed: 0, holds: 0 }] } }, { status: 'suspended' });
    expect(says(stands.view, stands.c)[0]).toBe('Allowed: No. It is stopped, and cannot be started again yet.');
    const clear = at({ bars: [], restart: { open: true, stands: [] } }, { status: 'suspended' });
    expect(says(clear.view, clear.c)[0]).toBe('Allowed: No. What stopped it is cleared. It waits to be restarted.');
    expect(waitsOf(clear.view, clear.c, clear.view.month).map((wait) => wait.what)).toContain('It is to be restarted, or wound down');
  });
  it('tells people, work and room apart, and says what is owed in dollars', () => {
    const close = need(held.c.standing.close);
    const open = { authority: true, funding: true, staffing: true, operational: true, capacity: 3, intake: true, serviceExisting: true };
    const full = at({ close: { ...close, reason: 'Capacity', people: 4 } }, { constraints: { ...open, operational: false, intake: false, capacity: 0 } });
    expect(says(full.view, full.c).slice(2)).toEqual(['Staffed: Yes. 4 people worked there in the month last closed.', 'Working: Yes. It runs, and nothing interrupts it.', 'Room for more: No. Its people have all the work they can carry.']);
    const down = at({ interrupted: true, down: ['Harbor Systems'], close: { ...close, reason: '', people: 1, unpaid: 1_234_500 } }, { constraints: open });
    expect(says(down.view, down.c).slice(1)).toEqual([
      'Funded: No. It has not paid $12,345 that is past its date.',
      'Staffed: Yes. 1 person worked there in the month last closed.',
      'Working: No. Harbor Systems, on which it relies, is down.',
      'Room for more: No. It takes nothing new until every answer above is yes.',
    ]);
    const idle = at({ close: { ...close, reason: '', people: 2 } }, { constraints: open });
    expect(says(idle.view, idle.c).at(-1)).toBe('Room for more: Yes. It can take on more business.');
  });
  it('says who pays to set a business up: the company itself once it is formed, and the bank for a desk of its own (finding L4)', () => {
    const { view, c } = at({ opened: false, close: null }), said = (more: object) => waitsOf(view, { ...c, status: 'effective', exposure: 7_500_000, pending: null, ...more } as Business, view.month).map((wait) => wait.what);
    expect(said({ terms: { ...c.terms, line: 'settlement' }, entity: null })).toContain('Its owner is to form the company, which then pays $75,000 to set it up');
    expect(said({ terms: { ...c.terms, line: 'settlement' }, entity: {} })).toContain('The company is to pay $75,000 to set it up');
    expect(said({ terms: { ...c.terms, line: 'treasury' }, entity: null })).toContain('The bank is to pay $75,000 to set it up');
  });
  it('tells two companies of one line apart by when they were formed, and leaves any other its name', () => {
    const company = (id: number, line: string, since: number | null) => ({ id, terms: { line }, entity: since === null ? null : { since } }) as unknown as Business, all = [company(1, 'brokerDealer', 0), company(4, 'brokerDealer', 24), company(5, 'settlement', 9), company(6, 'swapOffice', null)];
    expect(all.map((one) => companyName(all, { id: one.id, line: one.terms.line }))).toEqual(['Broker-dealer, formed in July 2026', 'Broker-dealer, formed in July 2028', 'Settlement company', 'Swap company of the bank']);
  });
  it('gives no date that has gone by, and says in the past tense what it was (finding R4)', () => {
    const next = { what: 'agreement', month: 10, review: null } as const;
    const { c } = at({ next });
    expect([9, 10, 11].map((month) => nextOf(c, month))).toEqual([{ what: 'Its agreement runs out', month: 10 }, { what: 'Its agreement ends this month', month: 10 }, { what: 'Its agreement ran out', month: null }]);
  });
});

describe('where the section leads', () => {
  it('stands after Treasury and keeps a business’s page under Active businesses', () => {
    const ids = SECTIONS.map((section) => section.id);
    expect(ids.indexOf('businesses')).toBe(ids.indexOf('treasury') + 1);
    expect(sectionOf('/play/businesses/line/4')?.id).toBe('businesses');
    expect([catalogLink('sweep'), pageLink(4)]).toEqual(['#/play/businesses/catalog?line=sweep', '#/play/businesses/line/4']);
  });
  it('leads a product that opens with a business to its line', () => {
    expect([lineOfProduct('hsa'), lineOfProduct('escrow'), lineOfProduct('savings')]).toEqual(['hsa_custodian', 'servicing', null]);
  });
});
