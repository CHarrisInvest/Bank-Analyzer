import { treasuryModules } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import type { GameState, MonthIndex } from '../src/index';
import { barsNow } from '../src/businesses/lifecycle';
import { companyBench, lineOf, need } from '../bin/company-lines';
import { engine as serviceEngine, launch, play, sign } from '../bin/treasury';

/** Where each business stands, as the screens read it (Stage 35, A1): one shape for every line, and nothing of it kept in a game. */
const b = companyBench();
const { engine } = b;
const start = engine.save(b.opening());

describe('a company of the group', () => {
  const s = engine.load(start);
  const from = s.meta.monthIndex;
  const of = (id: number) => b.view(s, id).standing;
  it('is followed from its filing to its last month', () => {
    const id = s.businesses.next;
    b.sign(s, b.launch(s, lineOf('swapOffice').terms));
    expect(of(id)).toMatchObject({ bars: [], opened: false, finished: false, next: { what: 'filing', month: from, review: null }, close: null });
    const seen = new Set<string>();
    for (let k = 0; b.caseOf(s, id).status !== 'effective'; k++) {
      if (k > 30) throw Error('Never effective');
      b.play(s);
      const view = b.view(s, id);
      const { next } = view.standing;
      seen.add(view.status);
      if (view.status === 'review') {
        const waiting = view.reviews.filter((review) => review.granted === null);
        expect(next).toEqual({ what: 'review', month: Math.min(...waiting.map((review) => review.due)), review: waiting.find((review) => review.due === next?.month)?.kind });
      }
      if (view.status === 'building') expect(next).toEqual({ what: 'opening', month: Math.max(s.meta.monthIndex, need(view.earliest)), review: null });
      if (view.status === 'expired') {
        expect(next).toBeNull();
        b.sign(s, b.act(s, 'renew', id));
      }
    }
    expect([...seen]).toEqual(expect.arrayContaining(['review', 'effective']));
    // Allowed to work, and nobody has paid for it yet: its agreement already has a date.
    expect(of(id)).toMatchObject({ opened: false, finished: false, next: { what: 'agreement', month: need(b.caseOf(s, id).terms.swap).expires }, close: null });
    b.form(s, id);
    b.open(s, id);
    b.play(s);
    expect(of(id)).toMatchObject({ opened: true, close: { month: s.meta.monthIndex - 1, reason: 'Hiring', people: 0, unpaid: 0, systems: null, compliance: null } });
    b.wind(s, id);
    expect(of(id)).toMatchObject({ bars: [], opened: true, finished: true, interrupted: false, next: null, close: { reason: 'runoff' } });
  });
});

it('says what a license is due for, and what bars a company its state would not let work', () => {
  const s = engine.load(start);
  const id = need(b.authorize(s, lineOf('settlement'))[0]);
  expect(b.view(s, id).standing).toMatchObject({ bars: [], next: { what: 'license', month: need(b.caseOf(s, id).terms.titleCompany).expires } });
  const later = structuredClone(s);
  later.meta.monthIndex = need(b.caseOf(s, id).terms.titleCompany).expires as MonthIndex;
  // The bars the page shows are those that would stop it, the ones its own line adds among them.
  expect(barsNow(engine.catalog, null, later, b.caseOf(later, id))).toContain('Title license missing or expired');
});

describe('a desk of the bank and its add-ons', () => {
  const s = launch();
  const cases = (state: GameState) => serviceEngine.businesses(state).cases;
  it('reads an add-on from the desk it is part of', () => {
    const [desk, ...added] = cases(s);
    const month = s.meta.monthIndex - 1;
    expect(desk?.standing).toMatchObject({ bars: [], opened: true, finished: false, host: null, next: null, close: { month, systems: true, compliance: true } });
    expect(added).toHaveLength(treasuryModules.length);
    for (const one of added) expect(one.standing).toEqual({ ...desk?.standing, host: desk?.id });
  });
  it('ends an add-on with the month it is told to, and the desk once nobody is left', () => {
    sign(s, { business: { month: s.meta.monthIndex, action: 'runoff', id: 2 } });
    play(s);
    expect(cases(s).find((one) => one.id === 2)?.standing).toMatchObject({ finished: true, next: null });
    expect(cases(s).find((one) => one.id === 3)?.standing.finished).toBe(false);
  });
  it('names what a company down stops, and changes nothing of the game', () => {
    const before = serviceEngine.hash(s);
    cases(s);
    expect(serviceEngine.hash(s)).toBe(before);
    const held = structuredClone(s);
    held.incidents.tail = 1;
    expect(cases(held)[0]?.standing).toMatchObject({ interrupted: true, down: [] });
  });
});
