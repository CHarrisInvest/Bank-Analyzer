import { businessesUi, businessOrdersUi } from '@denovo/config';
import type { Engine, GameState, PayIn } from '@denovo/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { Answers, Waits } from '../src/screens/businesses/BusinessPage';
import { howPaid, outcomeTexts, payTexts, standsOf } from '../src/screens/businesses/restart-words';
import { closingTexts } from '../src/screens/businesses/terms-words';
import { answersOf, lastReason, nextOf, shutBy, stageOf, type Business, type BusinessesView } from '../src/screens/businesses/words';
import { BUSINESS_GAMES, marketAssets, type BusinessGame } from './business-games';

/** The first panels of a business's page, on every business of every game the browser tests open, in each state it can be put in (Stage 35, corrections of part E). */
const need = <T,>(value: T | null | undefined): T => {
  if (value === null || value === undefined) throw new Error('missing');
  return value;
};
const NAMES = Object.keys(BUSINESS_GAMES) as BusinessGame[];
const games = new Map<BusinessGame, { readonly engine: Engine; readonly game: GameState }>();
beforeAll(async () => {
  const assets = await marketAssets();
  for (const name of NAMES) games.set(name, BUSINESS_GAMES[name](assets));
}, 180_000);
const plain = (text: string) => expect(text).not.toMatch(/[·→_{}]|undefined|null|NaN|\bcents\b|\b[a-z]+[A-Z]\w*/);
const textOf = (html: string) => html.replace(/<[^>]*>/g, ' ').replaceAll('&#x27;', '’').replace(/\s+/g, ' ');
const copy = (s: GameState) => structuredClone(s);
const viewOf = (engine: Engine, s: GameState) => engine.businesses(s) as unknown as BusinessesView;
const of = (view: BusinessesView, id: number) => need(view.cases.find((one) => one.id === id));
const now = { year: 2030, monthOfYear: 1, period: 42 };
/** Every sentence of the first panels. */
function said(view: BusinessesView, c: Business): string {
  const text = textOf(renderToStaticMarkup(<><Answers view={view} business={c} /><Waits view={view} business={c} now={now} /></>)) + ` ${stageOf(c).says} ${lastReason(c) ?? ''}`;
  plain(text);
  return text;
}
const answer = (view: BusinessesView, c: Business, asks: string) => need(answersOf(view, c).find((row) => row.asks === asks));
/** The bank's standing changed under it, as a month before could have left it. */
const CAUSES = {
  capital: (s: GameState) => { s.bank.capital = { ...need(s.bank.capital), wellCapitalized: false }; return true; },
  regulator: (s: GameState) => { s.enforcement = { ...s.enforcement, held: 1 }; return true; },
  run: (s: GameState) => { s.runs = { ...s.runs, player: { ...s.runs.player, months: 1, score: 100, severity: 0.2 } }; return true; },
  ownerBills: (s: GameState) => {
    const { parent } = s.organization;
    if (!parent?.review) return false;
    s.organization = { ...s.organization, parent: { ...parent, review: { ...parent.review, restricted: true, input: { ...parent.review.input, overdue: true } } } };
    return true;
  },
} as const;

describe.each(NAMES)('the first panels in the game %s', (name) => {
  it('are plain, and give no two answers to one question', () => {
    const { engine, game } = need(games.get(name)), view = viewOf(engine, game);
    for (const c of view.cases) {
      const text = said(view, c), room = answersOf(view, c).find((row) => row.asks === 'Room for more');
      expect(text, c.terms.line).not.toContain('Its own checks stopped it');
      if (room?.answer === 'Yes') expect([c.standing.holds, answersOf(view, c).every((row) => row.answer === 'Yes')], c.terms.line).toEqual([c.standing.holds.filter((hold) => hold === 'nobody' || hold === 'cleared'), true]);
      if (shutBy(c).length > 0 && room) expect(room.answer, c.terms.line).toBe('No');
    }
  });

  it('say of one told to close that it is winding down, and never how to start it again (findings R2-B7, R3-16)', () => {
    const { engine, game } = need(games.get(name)), s = copy(game);
    const mine = s.businesses.cases.filter((one) => one.effective !== null && ['effective', 'suspended'].includes(one.status) && of(viewOf(engine, game), one.id).standing.opened).map((one) => one.id);
    s.businesses.cases = s.businesses.cases.map((one) => (mine.includes(one.id) ? { ...one, status: 'runoff' as const, pending: null } : one));
    const view = viewOf(engine, s);
    for (const id of mine) {
      const c = of(view, id);
      if (c.standing.finished) continue;
      const text = said(view, c);
      expect(answer(view, c, 'Working'), c.terms.line).toMatchObject({ answer: 'No', why: 'It is winding down.' });
      // A service's clients stay with the business it is part of, and it is over with that one.
      expect(answer(view, c, 'Allowed').why, c.terms.line).toBe(c.standing.host === null ? businessesUi.stages.runoff.says : businessesUi.outlasts);
      expect(text, c.terms.line).not.toMatch(/restart|start it again|be started again|capital in/i);
    }
  });

  it('say of one told to close whom it serves with, month by month to its end, and never that they are too few (review 2, N2)', () => {
    const { engine, game } = need(games.get(name)), s = copy(game);
    for (const one of game.businesses.cases) if (one.effective !== null && ['effective', 'suspended'].includes(one.status) && !one.pending) engine.submitDecisions(s, { business: { action: 'runoff', month: s.meta.monthIndex, id: one.id } } as Parameters<Engine['submitDecisions']>[1]);
    const mine = s.businesses.cases.filter((one) => one.pending === 'runoff').map((one) => one.id);
    for (let k = 0; k < 24 && mine.length > 0; k++) {
      engine.advanceMonth(s);
      const view = viewOf(engine, s), left = mine.map((id) => of(view, id)).filter((c) => !c.standing.finished && !c.standing.seized && c.standing.opened);
      if (left.length === 0) break;
      for (const c of left) {
        const row = answer(view, c, 'Staffed'), label = `${c.terms.line}, ${String(k)}`, there = need(c.standing.close).people;
        said(view, c);
        expect(row.why, label).not.toContain('fewer than it needs');
        if (c.standing.host === null && there > 0) expect([row.answer, row.why.includes('for what is left to serve')], label).toEqual(['Yes', true]);
        expect(lastReason(c), label).toBeNull();
      }
    }
  }, 60_000);

  it('name the cause the month then acts on, for each thing that can hold an open business (findings R2-B6, R2-B12)', () => {
    const { engine, game } = need(games.get(name));
    for (const cause of Object.keys(CAUSES) as (keyof typeof CAUSES)[]) {
      const s = copy(game);
      if (!CAUSES[cause](s)) continue;
      const view = viewOf(engine, s), asks = view.cases.filter((c) => c.status === 'effective' && c.standing.opened && !c.pending);
      const held = asks.filter((c) => c.standing.holds.includes(cause));
      for (const c of held) {
        const text = said(view, c);
        expect(text, `${c.terms.line} ${cause}`).toContain(businessesUi.holds[cause].says);
        expect(answer(view, c, 'Room for more').answer, `${c.terms.line} ${cause}`).toBe('No');
        expect(text, `${c.terms.line} ${cause}`).not.toMatch(/nothing bars it|It can take on more/);
      }
      // A purchase of bonds may trip over a standing that is only set: the month is the judge of the rest.
      if ((cause === 'capital' && s.entityBooks?.underwriters?.length)) continue;
      const usual = copy(game), played = copy(s);
      engine.advanceMonth(usual);
      engine.advanceMonth(played);
      const [open, shut] = [viewOf(engine, usual), viewOf(engine, played)];
      for (const c of asks.filter((one) => one.standing.host === null)) {
        const took = of(shut, c.id).constraints.intake, label = `${c.terms.line} ${cause}`;
        if (held.includes(c)) expect(took, label).toBe(false);
        // What closes and is not named here bars it outright, and is told as that.
        else if (of(open, c.id).constraints.intake && !took) expect(answer(view, c, 'Allowed').answer, label).toBe('No');
      }
    }
  }, 60_000);

  it('name the month it stops: the first its agreements or its license end in, and not a later one (finding R3-6)', () => {
    const { engine, game } = need(games.get(name)), view = viewOf(engine, game), rows = engine.partnerships(game).agreements;
    for (const c of view.cases) {
      if (c.status !== 'effective' || !c.standing.opened || c.standing.next?.what === 'review') continue;
      const ends = rows.filter((row) => row.business === c.id && row.until !== null && (row.atEnd === 'stops' || row.atEnd === 'windsDown')).map((row) => Number(row.until));
      if (ends.length > 0) expect(need(c.standing.next).month, c.terms.line).toBeLessThanOrEqual(Math.min(...ends));
      if (c.standing.next) expect(need(nextOf(c, view.month)).what, c.terms.line).toBeTruthy();
    }
  });
});

describe.each(NAMES)('the panel of the family in the game %s', (name) => {
  it('names the cause the first panel names, or none, in every state that is held (findings R2-B1, R2-B6, R2-B11)', () => {
    const { engine, game } = need(games.get(name));
    const states: readonly (readonly [string, (s: GameState) => boolean])[] = [
      ['as it is', () => true], ...(Object.entries(CAUSES)),
      ['a line too large', (s) => { for (const desk of s.entityBooks?.services?.desks ?? []) { const last = desk.history.at(-1), input = last?.ndfi?.input ?? last?.abl?.input ?? last?.warehouse?.input; if (input) Object.assign(input, { single: 1, eligible: false }); } return true; }],
      ['a borrower behind', (s) => { for (const desk of s.entityBooks?.services?.desks ?? []) { const last = desk.history.at(-1), made = last?.ndfi ?? last?.abl ?? last?.warehouse; if (made) { Object.assign(made, { deficiency: 500 }); made.input.eligible = false; desk.policy = { ...desk.policy, mode: 'policy' }; } } return true; }],
      ['last month’s cause cleared', (s) => { for (const desk of s.entityBooks?.services?.desks ?? []) { const last = desk.history.at(-1), made = last?.ndfi ?? last?.abl ?? last?.warehouse; if (made) made.input.eligible = false; } return true; }],
    ];
    for (const [cause, strike] of states) {
      const s = copy(game);
      if (!strike(s)) continue;
      const view = viewOf(engine, s);
      for (const c of view.cases) {
        if (c.status !== 'effective' || !c.standing.opened || c.pending) continue;
        const own = engine.familyView(s, c.id) as { readonly family?: string; readonly cause?: string | null; readonly eligible?: boolean; readonly replaced?: boolean; readonly dealerFailed?: boolean; readonly reason?: string } | null, label = `${c.terms.line}, ${cause}`;
        const texts = shutBy(c).map((hold) => `${businessesUi.holds[hold].says} ${businessesUi.holds[hold].mend}`), room = need(answersOf(view, c).find((row) => row.asks === 'Room for more'));
        const sound = c.standing.close !== null && answersOf(view, c).slice(0, 4).every((row) => row.answer === 'Yes');
        if (own?.family === 'files' && sound) {
          if (own.cause) expect(texts, label).toContain(own.cause);
          else expect([texts, room.answer === 'Yes' || own.eligible], label).toEqual([[], true]);
        }
        if (own?.family === 'leases' && texts.length > 0) expect(texts, label).toContain(own.reason);
        if (own?.family === 'cards') expect(c.standing.holds.includes('ownCards'), label).toBe(own.replaced);
        if (own?.family === 'swaps') expect(c.standing.holds.includes('dealer'), label).toBe(own.dealerFailed);
      }
    }
  });
});

describe('a swap business whose dealer has failed (finding R2-B11)', () => {
  it('says in every panel that a restart leads nowhere, and that closing is the way on', () => {
    const { engine, game } = need(games.get('swapping')), s = copy(game), desk = need(s.entityBooks?.swaps?.[0]), was = need(s.businesses.cases.find((one) => one.id === desk.id));
    need(desk.history.at(-1)).tape.failed = [need(was.terms.swap).dealer];
    for (const status of ['suspended', 'effective'] as const) {
      s.businesses.cases = s.businesses.cases.map((one) => (one.id === desk.id ? { ...one, status } : one));
      const view = viewOf(engine, s), c = of(view, desk.id), text = said(view, c);
      expect(c.standing.holds).toEqual(['dealer']);
      expect(answer(view, c, 'Room for more').answer).toBe('No');
      expect(text).toContain(businessesUi.holds.dealer.says);
      expect(text).toContain('It is to be closed: nothing new can be signed under its agreement, started again or not');
      expect(text).not.toMatch(/What stopped it is cleared|waits to be restarted|to be restarted, or wound down|It can take on more/);
      if (status === 'suspended' && c.standing.restart?.open) expect(answer(view, c, 'Allowed').why).toBe('It may be started again, and could then sign nothing new.');
    }
  });
});

describe('an agent card program beside the bank’s own cards (finding R2-B1)', () => {
  it('names those as what ended its intake, and not its plan, people or cash', () => {
    const { engine, game } = need(games.get('issuing')), view = viewOf(engine, game), c = need(view.cases.find((one) => one.terms.line === 'agentCards'));
    expect(c.standing.holds).toEqual(['ownCards']);
    expect(said(view, c)).toContain('The bank has cards of its own, and customers are sent to those');
    expect(answer(view, c, 'Room for more')).toMatchObject({ answer: 'No', why: 'It takes on nothing new as things stand.' });
  });
});

describe('an agency with two insurers', () => {
  it('stops with the last of them, or with its license where that ends first', () => {
    const { engine, game } = need(games.get('insured')), at = need(game.businesses.cases.find((one) => one.terms.agency));
    const next = (first: number, second: number | null, license: number) => {
      const s = copy(game), agency = { ...need(at.terms.agency), appointmentEnd: first, expires: license };
      if (second === null) delete (agency as { alternate?: unknown }).alternate;
      else agency.alternate = { carrier: 'second', share: 0.25, end: second };
      s.businesses.cases = s.businesses.cases.map((one) => (one.id === at.id ? { ...one, terms: { ...one.terms, agency } } : one));
      const { next: date } = of(viewOf(engine, s), at.id).standing;
      return [date?.what, date?.month];
    };
    const m = game.meta.monthIndex;
    expect([next(m + 20, m + 25, m + 60), next(m + 25, m + 20, m + 60), next(m + 20, null, m + 60), next(m + 20, m + 25, m + 10)]).toEqual([['agreement', m + 25], ['agreement', m + 25], ['agreement', m + 20], ['license', m + 10]]);
  });
});

describe('an insurer its state has taken over (finding R3-16)', () => {
  it('is told as that alone, in every panel, whatever status it has', () => {
    const { engine, game } = need(games.get('insured')), id = need(game.entityBooks?.insurers?.[0]).id;
    for (const status of ['suspended', 'runoff'] as const) {
      const view = viewOf(engine, game), was = of(view, id);
      const c = { ...was, status, standing: { ...was.standing, seized: true, bars: ['Taken over by its state', 'Statutory capital under the required minimum. Add capital before an explicit restart'], restart: { open: false, stands: [{ what: 'other', why: 'Taken over by its state', until: null, companies: [], agreement: null, signed: false, owed: 0, holds: 0 }] } } } as unknown as Business;
      const text = said(view, c);
      expect(stageOf(c)).toEqual(businessesUi.seized);
      expect(text).not.toMatch(/Its owner pays|start it again|be restarted|wound down|below what its state/);
      expect(standsOf(c)).toEqual([]);
      expect(answer(view, c, 'Allowed').why).toBe(businessesUi.seized.says);
    }
    expect(engine.payIn(game, id)).toBeNull();
  });
});

const some = (more: object): Business => ({ id: 1, status: 'effective', terms: { line: 'insurer', route: { mode: 'build' } }, pending: null, reviews: [], bars: [], entity: null, exposure: 0, constraints: { funding: true, staffing: false, operational: false, capacity: 0, intake: false }, ...more,
  standing: { bars: [], holds: [], seized: false, severance: 3, opened: true, finished: false, host: null, interrupted: false, down: [], next: null, close: null, restart: null, refusal: null, services: [], joins: null, ...(more as { standing?: object }).standing } }) as unknown as Business;
const none = { cases: [], profiles: [] } as unknown as BusinessesView;

describe('a word for each figure beside it', () => {
  const close = { month: 41, reason: 'Hiring', people: 3, unpaid: 0, systems: null, compliance: null };
  it('counts the people who are there, and says who is not (finding R3-19)', () => {
    const c = some({ standing: { close } });
    expect(answer(none, c, 'Staffed').why).toBe('3 people worked there in the month last closed. Nobody who brings in new customers worked there.');
    expect(lastReason(c)).toBe('Nobody who brings in new customers worked there.');
    expect(lastReason(some({ standing: { close: { ...close, people: 0 } } }))).toBe('Nobody has been hired for it yet.');
    expect(lastReason(some({ standing: { joins: 46, close: { ...close, people: 0 } } }))).toMatch(/^Its first people start in /);
    expect(lastReason(some({ status: 'runoff', standing: { close } }))).toBeNull();
  });
  it('tells what is owed as what it is, however many months it comes from (finding R3-21)', () => {
    expect(answer(none, some({ standing: { close: { ...close, unpaid: 102_432_500 } } }), 'Funded').why).toBe('It has not paid $1,024,325 that is past its date.');
    // Tax counts, which no bill of the last month shows.
    expect(answer(none, some({ status: 'runoff', entity: { support: { lacks: 49_278_900 } }, standing: { close } }), 'Funded').why).toBe('It has not paid $492,789 that is past its date.');
  });
  it('leads to the tick that has its work reviewed, on the page itself (finding R3-22)', () => {
    expect(businessesUi.stands.review).toEqual({ says: 'Its work goes without the review it must have.', mend: 'Tick its review again among its terms on this page, or hand it to a department head, who has the review made.' });
  });
  it('says how long people are paid after, by line (finding R2-B8)', () => {
    const says = (line: string, severance: number) => closingTexts(none, some({ terms: { line, route: { mode: 'build' } }, standing: { close: { ...close, people: 2 }, severance } })).join(' ');
    expect([says('leasing', 1), says('swapOffice', 1)].every((text) => text.includes('one month') && !text.includes('three months'))).toBe(true);
    expect(says('ria', 3)).toContain('are paid for three months after');
  });
  it('says that one nothing can start again is to be wound down', () => {
    const c = some({ status: 'suspended', standing: { close, restart: { open: false, stands: [{ what: 'expired', why: 'x', until: null, companies: [], agreement: null, signed: false, owed: 0, holds: 0 }] } } });
    expect(said(none, c)).toContain('It is to be wound down: nothing starts it again');
  });
});

describe('a company that winds down and owes, or is over and holds (findings R3-1, R3-18)', () => {
  const pay: PayIn = { winding: true, later: [], hands: null, way: null, tied: false, serves: false, ends: 50, owes: 49_278_950, holds: 0, burns: 0, signed: 0, busy: false, amount: 49_278_950, proposed: 49_278_950, payments: 1, held: null, works: 43, clears: 44, restarts: false, owner: 'parent', shut: null, closes: null, next: null, nextMonth: false };
  it('is told what stands, the payment that ends it to the cent, and when nothing is left', () => {
    const text = payTexts(pay, false).join(' ');
    plain(text);
    for (const part of ['It owes $492,789.50 past its date', 'It cannot finish winding down until that is paid.', '$492,789.50 pays it: no more than it owes is taken', 'It has then wound down in']) expect(text).toContain(part);
    expect(text).not.toMatch(/started again|carry it through|sum proposed/);
    for (const more of [{ payments: 3 }, { ends: null }, { clears: null, payments: null }, { amount: 0, payments: 0 }, { amount: 100, held: 'board' as const, payments: 5 }, { signed: 500, amount: 0, busy: true, payments: null, clears: null }]) plain(howPaid({ ...pay, ...more }, false).join(' '));
    const c = some({ status: 'runoff', entity: { support: { lacks: 49_278_900 } } });
    expect(said(none, c)).toContain('Its owner is to pay in the $492,789 it owes: it cannot finish winding down before');
  });
  it('is told the way in its order where it still serves people, and what stands in the way only where nothing ends it', () => {
    const says = (more: Partial<PayIn>) => { const text = howPaid({ ...pay, serves: true, burns: 500, ...more }, false).join(' '); plain(text); return text; };
    const later = [{ month: 43, amount: 29_660_200 }, { month: 44, amount: 6_870_000 }, { month: 48, amount: 100_000 }];
    const all = says({ later, hands: 45 });
    const at = ['Pay in $492,789.50 now.', 'It will need more: about $296,602 in ', 'and 1 more, the last in ', 'can be handed to a successor', 'It has then wound down in'].map((part) => all.indexOf(part));
    expect(at.every((place, k) => place >= 0 && (k === 0 || place > Number(at[k - 1])))).toBe(true);
    expect(says({ hands: 42, amount: 0, owes: 0 })).toContain('Hand those it serves to a successor this month');
    expect(says({ amount: 0, holds: 49_278_950, later: later.slice(0, 1) })).toContain('What it holds covers what it owes now, but not all of its bills to the end. It will need more: about $296,602');
    expect(says({ held: 'board', later })).toMatch(/^The board lets its owner put in no more than \$492,789.50 at once\. It will need more:/);
    expect(says({})).toContain('leave by themselves');
    expect(says({ tied: true, clears: null, ends: null, payments: null })).toContain('no month can be told for its end');
    expect(says({ amount: 0, later })).toContain('Pay in nothing this month.');
    // Where no end was reached, that is said, and never how long it would go on (Stage 35, F1a).
    const way = { settle: null, hand: null, lacks: null, waits: false, untold: null } as const, none = { ends: null, payments: null, later };
    for (const serves of [true, false]) expect(says({ ...none, serves, way: { ...way, untold: 'far' } })).toMatch(/No end can be told yet\..*do each month what this page says\.$/);
    expect(says({ ...none, amount: 0, later: [], way: { ...way, waits: true, untold: 'incident' } })).toMatch(/interrupts its work\. Nothing can be told of its end while that lasts\. Pay in nothing until that has passed\./);
    expect(says({ ...none, amount: 0, later: [], way: { ...way, waits: true, untold: 'run' } })).toContain('Depositors are leaving the bank.');
  });
  it('is told what comes first, and an order that is signed as signed (Stage 35, F1a)', () => {
    const way = { settle: null, hand: null, lacks: null, waits: false, untold: null } as const;
    const says = (more: Partial<PayIn>) => { const text = howPaid({ ...pay, serves: true, burns: 500, ...more }, false).join(' '); plain(text); return text; };
    expect(says({ way: { ...way, settle: 'now' }, hands: 45 })).toMatch(/^First settle the processor’s statement, .* Pay in|^First settle the processor’s statement, .*\$492,789\.50 pays it/);
    expect(says({ way: { ...way, settle: 'signed' } })).toMatch(/^The order that settles the processor’s statement is signed/);
    const signed = says({ amount: 0, owes: 0, way: { ...way, hand: 'signed' }, later: [{ month: 46, amount: 5_000_000 }] });
    expect(signed).toMatch(/^The order that hands those it serves to a successor is signed, .* It will need more: about \$50,000 in/);
    expect(signed).not.toContain('leave by themselves');
    expect(says({ amount: 0, owes: 0, way: { ...way, lacks: 'people' }, hands: 45 })).toMatch(/too few people work there.* In .* can be handed to a successor/);
    // More than is lacking is asked for: both sums are told.
    expect(says({ amount: 40_000_000, holds: 29_278_950, hands: 45 })).toContain('That is the $200,000 it lacks now, and bills of the months to come.');
    expect(says({ amount: 40_000_000, holds: 49_278_950, hands: 45 })).toContain('What it holds pays what it owes now: this is for bills of the months to come.');
  });
  it('names no month for those it serves while customers wait to be served, and does not say that what it holds will do where no end is told (review of F1a)', () => {
    const way = { settle: null, hand: null, lacks: null, waits: false, untold: null } as const;
    const says = (more: Partial<PayIn>) => { const text = howPaid({ ...pay, serves: true, burns: 500, ...more }, false).join(' '); plain(text); return text; };
    const waiting = { hands: 45, way: { ...way, lacks: 'service' as const } };
    expect(says({ ...waiting, owes: 0, amount: 0 })).toMatch(/^Customers still wait to be served, and they come first: nobody can be handed to a successor before\. It owes nothing past its date, so nothing is to be paid in this month\. It has then wound down in/);
    expect(says(waiting)).toMatch(/^Customers still wait .* \$492,789\.50 pays it/);
    for (const text of [says(waiting), says({ ...waiting, owes: 0, amount: 0 })]) expect(text).not.toMatch(/can be handed to a successor, by|leave by themselves/);
    const untold = { ends: null, payments: null, way: { ...way, untold: 'far' as const } };
    expect(says({ ...untold, amount: 0, holds: 49_278_950 })).toMatch(/^What it holds pays what it owes now, so nothing is to be paid in this month\. No end can be told yet/);
    expect(says(untold)).toMatch(/^Pay in \$492,789\.50 now\..* No end can be told yet/);
  });
  it('says under what waits that it owes, and why nothing is to be done this month, with the form’s own reason (review of F1a)', () => {
    const way = { settle: null, hand: null, lacks: null, waits: false, untold: null } as const, c = some({ status: 'runoff', entity: { support: { lacks: 49_278_950, holds: 0 } } });
    const panel = (more: Partial<PayIn> | null, one = c) => textOf(renderToStaticMarkup(<Waits view={none} business={one} now={now} pay={more && { ...pay, ends: null, payments: null, amount: 0, ...more }} />));
    const owes = 'It owes $492,789.50 past its date, and holds $0 of its own. ', text = businessOrdersUi.payIn;
    expect(panel({ held: 'board', way: { ...way, untold: 'owner' } })).toContain(owes + text.none);
    expect(panel({ way: { ...way, waits: true, untold: 'far' } })).toContain(owes + text.wait);
    expect(panel({ way: { ...way, waits: true, untold: 'incident' } })).toContain(`${owes}${text.incident} ${text.waitDown}`);
    expect(panel({ busy: true })).toContain(owes + text.busy);
    expect(panel({ holds: 60_000_000, way: { ...way, untold: 'far' } })).toContain(text.coversNow);
    const holds = some({ status: 'runoff', entity: { support: { lacks: 49_278_900, holds: 49_278_900 } } });
    // Until the form has reckoned the month, what it owes is told all the same.
    expect(panel(null, holds)).toContain('It has not paid $492,789 that is past its date, and holds enough to pay it.');
    for (const said of [panel({}), panel(null, holds)]) expect(said).not.toContain('Nothing has a date');
    expect(panel(null, some({ status: 'runoff', entity: { support: { lacks: 0, holds: 0 } } }))).toContain('Nothing has a date or waits for a decision.');
  });
  it('is never told of a successor where nobody can take over those it serves, whatever its month is like', () => {
    const c = some({ status: 'runoff', entity: { support: { lacks: 49_278_950, holds: 0 } } }), text = businessOrdersUi.payIn, seen = new Set<string>();
    for (const untold of ['incident', 'run', 'owner', 'far', null] as const) for (const waits of [true, false]) for (const amount of [0, 49_278_950]) for (const holds of [0, 60_000_000]) for (const owes of [0, 49_278_950]) for (const held of ['board', 'cash', null] as const) for (const busy of [true, false]) for (const later of [[], [{ month: 46, amount: 5_000_000 }]]) {
      const one: PayIn = { ...pay, tied: true, serves: true, ends: null, payments: null, amount, holds, owes, held, busy, later, way: { settle: null, hand: null, lacks: null, waits, untold } };
      for (const said of [howPaid(one, false).join(' '), textOf(renderToStaticMarkup(<Waits view={{ ...none, month: 42 as BusinessesView['month'] }} business={c} now={now} pay={one} />))]) { seen.add(said); expect(said).not.toMatch(/successor|hand(?:ed|s)? (?:on|to)|hands/i); }
    }
    for (const said of [text.waitTied, text.waitDownTied, text.runTied, text.tied]) expect([...seen].some((all) => all.includes(said))).toBe(true);
  });
  it('is not asked again for a payment that waits in it', () => {
    const c = some({ status: 'runoff', entity: { support: { lacks: 49_278_900, holds: 49_278_900 } } }), part = some({ status: 'runoff', entity: { support: { lacks: 49_278_900, holds: 9_278_900 } } });
    expect(said(none, c)).toContain('It has not paid $492,789 that is past its date, and holds enough to pay it.');
    expect(said(none, c)).not.toContain('Its owner is to pay in');
    expect(said(none, part)).toContain('Its owner is to pay in $400,000: it cannot finish winding down before');
    expect(answer(none, part, 'Funded')).toMatchObject({ answer: 'No', why: 'It has not paid $492,789 that is past its date, and lacks $400,000 of it.' });
  });
  it('is told what it holds and that it may go home, or why not; and nothing of the kind where nothing is left', () => {
    const over = (entity: object | null, more: object = {}) => outcomeTexts(some({ status: 'runoff', entity, standing: { finished: true, ...more } }), 42, false, { open: true, held: null, bars: [] }).join(' ');
    expect(over({ cash: 38_600_000 })).toBe('It has wound down: nobody is served and nothing is owed. It still holds $386,000. The line may be started again now, as a new proposal.');
    expect(over({ cash: 0 })).toContain('nothing is left of it');
    expect(over({ cash: 38_600_000 }, { seized: true })).toContain('Nothing came home from it.');
    expect(over({ cash: 38_600_000, distributionBar: 'The group is short of capital. The money waits in the company and goes home once that is cured.' })).toContain('It still holds $386,000. None of that can go home now. The group is short of capital.');
  });
});
