import { partnershipsUi } from '@denovo/config';
import type { DecisionPatch, Engine, GameState, MonthRef } from '@denovo/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { changeLine } from '../src/labels';
import { monthNameAt } from '../src/figures';
import { ownText, RenewLink } from '../src/screens/businesses/family/agreement';
import { AgreementDetail } from '../src/screens/businesses/Partnerships';
import { standStop } from '../src/screens/businesses/restart-words';
import { placeOf, renewLink } from '../src/screens/businesses/words';
import { BUSINESS_GAMES, marketAssets } from './business-games';

/** What the screens say of an agreement a business makes longer itself (piece 1 before Stage 36): with an outside company, and with none. */
const need = <T,>(x: T | undefined | null): T => { if (x === undefined || x === null) throw new Error('missing'); return x; };
const nowOf = (s: GameState): MonthRef => ({ year: 2026 + Math.floor((6 + s.meta.monthIndex) / 12), monthOfYear: ((6 + s.meta.monthIndex) % 12) + 1, period: s.meta.monthIndex });
const textOf = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, '’').replace(/\s+/g, ' ');
let engine: Engine, fiduciary: GameState;
beforeAll(async () => { const played = BUSINESS_GAMES.fiduciary(await marketAssets(true)); engine = played.engine; fiduciary = played.game; }, 60_000);
const copy = () => engine.load(engine.save(fiduciary));
const idOf = (s: GameState, line: string) => need(s.businesses.cases.find((one) => one.terms.line === line)).id;
const linkOf = (s: GameState, line: string) => { const c = need(engine.businesses(s).cases.find((one) => one.terms.line === line)); return renderToStaticMarkup(<RenewLink business={c} view={engine.partnerships(s)} />); };

describe('the way to make an agreement longer', () => {
  it('is Partnerships with an outside company, the page itself with none, and nowhere once it winds down', () => {
    const s = copy(), trust = idOf(s, 'trust'), program = idOf(s, 'networking');
    expect(linkOf(s, 'networking')).toContain(`#/play/businesses/partnerships?with=b${String(program)}.broker`);
    expect(linkOf(s, 'trust')).toContain(`href="${renewLink(trust)}"`);
    // A service of the department has no agreement of its own.
    expect(linkOf(s, 'estate')).toBe('');
    expect(placeOf(renewLink(trust))).toBe(`“${partnershipsUi.own.title}”`);
    expect(engine.submitDecisions(s, { business: { action: 'runoff', id: trust, month: s.meta.monthIndex } }).ok).toBe(true);
    engine.advanceMonth(s);
    expect(linkOf(s, 'trust')).toBe('');
    expect(engine.partnerships(s).own).toEqual([]);
  });
  it('is nowhere on the page of a program that winds down, whose agreement still has a row', () => {
    const s = copy(), program = idOf(s, 'networking'), month = s.meta.monthIndex;
    expect(engine.submitDecisions(s, { business: { action: 'runoff', id: program, month } }).ok).toBe(true);
    engine.advanceMonth(s);
    const row = need(engine.partnerships(s).agreements.find((one) => one.business === program)), now = nowOf(s), said = textOf(renderToStaticMarkup(<AgreementDetail row={row} now={now} onBack={() => undefined} />));
    expect([row.stage, linkOf(s, 'networking')]).toEqual(['ending', '']);
    // One sentence on the end of it, and nothing of an order nobody would take.
    expect(said).toContain('When it ends The business is winding down, and its agreement is not made longer. If the company fails');
    expect(said).not.toMatch(/longer on the same terms|Not now|Renew it|takes nothing new, and goes on|It ends in/);
  });
  it('is told by the month it ends in, before, in and after it', () => {
    const now = nowOf(fiduciary), at = fiduciary.meta.monthIndex, month = (n: number) => monthNameAt(now, n);
    expect(ownText({ until: at + 7 }, now)).toBe(`Its agreement runs until ${month(at + 7)}. ${partnershipsUi.ends.stops}`);
    expect(ownText({ until: at }, now)).toBe(`Its agreement ends this month, unless it is renewed. ${partnershipsUi.ends.stops}`);
    expect(ownText({ until: at - 1 }, now)).toBe(`Its agreement ended in ${month(at - 1)}. If the business has stopped for that, it must also be started again once the renewal is played.`);
  });
  it('is where a business stopped for it is sent', () => {
    const stand = { what: 'expired', why: '', until: null, companies: [], signed: false, owed: 0, holds: 0 } as const, business = { id: 3, entity: null, standing: { again: false } } as never;
    expect(standStop({ ...stand, agreement: 'b3.own' }, business)).toEqual({ says: 'Its agreement has run out.', mend: 'Renew it, and start the business again the month after.', to: renewLink(3) });
    expect(standStop({ ...stand, agreement: 'b3.broker' }, business).to).toBe('#/play/businesses/partnerships?with=b3.broker');
  });
});

it('a renewal is told in the detail of its agreement and in the change list, by its month', () => {
  const s = copy(), id = idOf(s, 'networking'), month = s.meta.monthIndex, row = () => need(engine.partnerships(s).agreements.find((one) => one.business === id)), now = nowOf(s);
  // Told as possible while the game would take the order, and why not where it would not.
  const told = (change: object) => textOf(renderToStaticMarkup(<AgreementDetail row={{ ...row(), ...change, renewal: { ...row().renewal, agreement: null, ...change } }} now={now} onBack={() => undefined} />)), longer = 'An order in any month makes it longer on the same terms, with the same company.';
  expect(told({})).toContain(longer);
  expect(told({ why: 'Not yet.' })).toContain('Not now. Not yet.');
  expect(told({ why: 'Not yet.' })).not.toContain(longer);
  const order: DecisionPatch = { business: { action: 'extend', id, month, company: need(row().companies[0]), expires: month + 90, accepted: true } };
  expect(engine.submitDecisions(s, order).ok).toBe(true);
  expect(textOf(renderToStaticMarkup(<AgreementDetail row={row()} now={now} onBack={() => undefined} />))).toContain(`It would run until ${monthNameAt(now, month + 90)}, `);
  engine.advanceMonth(s);
  const entry = need(s.changes.find((one) => one.month === month && String(one.to).includes('agreement renewed')));
  expect(changeLine(entry, (x) => x, (x) => x, () => 'networking')).toMatchObject({ to: expect.stringContaining(`Its agreement is renewed, and runs until ${monthNameAt(now, month + 90)}.`) as unknown });
});
