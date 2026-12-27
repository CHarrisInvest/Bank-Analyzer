import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { homeUi, type ControlMode, type DecisionArea } from '@denovo/config';
import type { Alert, DecisionPatch, GameState, MonthRef } from '@denovo/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { eventText } from '../src/business-words';
import { briefing } from '../src/engine/corporate';
import { lineName } from '../src/screens/businesses/words';
import { alertLines, companyLines, joinPlans, minuteText, modeRows, modesAsked, stockText, waitingOf, type BusinessModes } from '../src/home-words';
import { alertText, changeLine, monthsText } from '../src/labels';
import { levelName, nameOf } from '../src/names';
import { WaitsForYou, YourBusinesses } from '../src/screens/Home';
import { BUSINESS_GAMES, marketAssets, WITH_CLIENTS, type BusinessGame, type Played } from './business-games';

/** Home, the digest and Delegation (Stage 35, G2), on games with businesses proposed, approved, at work, stopped, closing and over. */
const need = <T,>(value: T | null | undefined): T => { if (value === null || value === undefined) throw new Error('missing'); return value; };
const nowOf = (s: GameState): MonthRef => ({ year: 2026 + Math.floor((6 + s.meta.monthIndex) / 12), monthOfYear: ((6 + s.meta.monthIndex) % 12) + 1, period: s.meta.monthIndex });
const textOf = (html: string) => html.replace(/<[^>]*>/g, ' ').replaceAll('&#x27;', '’').replace(/\s+/g, ' ');
/** Nothing of the engine's in what the player reads: no raw cents, number of a business, key, code, arrow or joined phrase. */
const readable = (text: string) => expect(text).not.toMatch(/[→_{}#·]|undefined|NaN|\bnull\b|\bcents\b|\b[a-z]+[A-Z]\w*|\d{6,}|\.\.| {2}| \.|\bpca\b/);
const GAMES = ['atWork', 'proposing', 'expired', 'group', 'suspended', 'windingDown', 'ended', 'lenders', 'licensed', 'insured', 'issuing', 'partnered', 'swapping'] as const satisfies readonly BusinessGame[];
const games = new Map<string, Played>();
beforeAll(async () => { for (const name of GAMES) games.set(name, BUSINESS_GAMES[name](await marketAssets(WITH_CLIENTS.has(name)))); }, 115_000);
const open = (name: string) => { const { engine, game } = need(games.get(name)); return { engine, s: engine.load(engine.save(game)) }; };

describe('every list of the month', () => {
  it.each(GAMES)('reads in plain words, whatever a family wrote, for as long as it is played: %s', (name) => {
    const { engine, s } = open(name);
    // All the engine ever logged of these businesses, and all the board was asked.
    for (const { message } of s.businesses.events) readable(eventText(message));
    for (const { proposal: { kind }, decision, reason, accepted, withdrawn } of s.governance.minutes) { const says = minuteText({ kind, decision, reason, accepted, withdrawn }); readable(says); expect(says).toMatch(/^(The board|The shareholders|You) .*[.]$/); }
    for (let month = 0; month < 4; month++) {
      const now = nowOf(s), view = engine.businesses(s), lines = companyLines(briefing(s) as never, now);
      for (const text of [stockText(briefing(s)), ...lines.map((line) => line.says), ...alertLines(s.alerts, view).map((line) => line.says)]) readable(text);
      for (const change of [...s.changes, ...view.digest]) { const line = changeLine(change, nameOf, levelName); for (const text of [line.what, line.to, line.from ?? '', line.why ?? '']) readable(text); }
      const { answers, dates } = waitingOf(view);
      for (const one of [...answers, ...dates]) { readable(`${one.name}: ${one.what}`); expect(one.link).toBe(`#/play/businesses/line/${String(one.id)}`); }
      for (const one of dates) expect(one.month).toBeGreaterThanOrEqual(s.meta.monthIndex);
      readable(textOf(renderToStaticMarkup(<><WaitsForYou view={view} now={now} /><YourBusinesses view={view} results={engine.lineResults(s)} now={now} /></>)));
      engine.advanceMonth(s);
    }
  });
  it('has a word for every kind of proposal and every reason of the board', () => {
    const at = resolve(import.meta.dirname, '../../../packages/sim/src/governance/consent.ts'), code = readFileSync(at, 'utf8');
    const reasons = new Set([...code.matchAll(/reason(?: =|:) '([^']+)'/g)].map((one) => need(one[1])));
    expect(reasons.size).toBeGreaterThan(7);
    expect([...reasons].filter((reason) => !homeUi.board.reasons.some((one) => one.code === reason))).toEqual([]);
    const kinds = [...need(/export type Action =([^;]+);/.exec(code)?.[1]).matchAll(/'(\w+)'/g)].map((one) => need(one[1]));
    expect(Object.keys(homeUi.board.what).sort()).toEqual([...kinds].sort());
    for (const kind of kinds) for (const reason of reasons) for (const [decision, accepted] of [['approved', true], ['approved', false], ['refused', false], ['counter', false]] as const) readable(minuteText({ kind: kind as never, decision, reason, accepted, withdrawn: false }));
    expect(minuteText({ kind: 'business', decision: 'approved', reason: 'Within mandate', accepted: true, withdrawn: false })).toBe('The board agreed to a new line of business.');
    expect(minuteText({ kind: 'business', decision: 'counter', reason: 'Risk exceeds mandate', accepted: false, withdrawn: false })).toBe('The board asked for other terms for a new line of business. It is too large for the bank, or pays back too late.');
  });
  it('has a word for every state an order of shares, debt or dividends can end in', () => {
    const dir = resolve(import.meta.dirname, '../../../packages/sim/src/corporate'), code = readdirSync(dir).filter((file) => /^(common|dividends|instruments)\.ts$/.test(file)).map((file) => readFileSync(resolve(dir, file), 'utf8')).join('\n');
    const found = new Set([...code.matchAll(/status ?[:=] ?'(\w+)'/g)].map((one) => need(one[1])));
    expect([...found].filter((status) => status !== 'active' && !(status in homeUi.company.status))).toEqual([]);
  });
});

describe('what waits, and what is only news', () => {
  it('is an answer where a business goes on only when the player signs, and a date where the calendar brings it', () => {
    const stopped = open('suspended'), view = stopped.engine.businesses(stopped.s), { answers } = waitingOf(view);
    expect(answers.map((one) => one.what)).toContain('It is to be restarted, or wound down');
    // Its stop is serious; the same news in amber, while it still waits, needs an answer and leads to its page.
    const [alert] = stopped.s.alerts, [line] = alertLines(stopped.s.alerts, view);
    expect(line).toMatchObject({ kind: 'serious', link: { to: need(answers[0]).link } });
    expect(alertLines([{ ...need(alert), severity: 'amber' }], view)[0]).toMatchObject({ kind: 'answer', says: alertText(need(alert)) });
    // Of a business that closes nothing waits: it is news.
    const closing = open('windingDown'), said = alertLines(closing.s.alerts, closing.engine.businesses(closing.s));
    expect(said.map((one) => [one.kind, one.link])).toEqual([['news', null]]);
    // What is no business's stays a notice, and the gravest comes first.
    const other: Alert[] = [{ kind: 'largeLoanBehind', severity: 'amber', month: 3, amount: 5_000_000 }, ...closing.s.alerts, { kind: 'cashBelowMinimum', severity: 'red', month: 3 }];
    expect(alertLines(other, closing.engine.businesses(closing.s)).map((one) => one.kind)).toEqual(['serious', 'notice', 'news']);
    expect(alertLines(other, null)).toHaveLength(3);
  });
  it('waits for the player in the month an approval would run out, and not only once it has', async () => {
    // The desk that lapsed, played again to the month before it was found to have run out.
    const lapsed = open('expired'), id = need(lapsed.s.businesses.cases.at(-1)).id, mine = ({ engine, s }: Pick<ReturnType<typeof open>, 'engine' | 's'>) => { const { answers, dates } = waitingOf(engine.businesses(s)); return [answers, dates].map((list) => list.filter((one) => one.id === id)); };
    const { engine, game: s } = BUSINESS_GAMES.expired(await marketAssets(false), true), [answers, dates] = mine({ engine, s });
    expect(answers).toEqual([{ id, name: lineName('syndications'), link: `#/play/businesses/line/${String(id)}`, what: homeUi.waits.renewalNow }]);
    expect(dates?.some((one) => one.what === homeUi.waits.renewal)).toBe(false);
    expect(textOf(renderToStaticMarkup(<WaitsForYou view={engine.businesses(s)} now={nowOf(s)} />))).toContain('Its approval runs out as the month is played, unless you renew it by an order on its page');
    // Told as it is: left alone it runs out as this month is played, and renewed it does not.
    const left = engine.load(engine.save(s)), renewed = engine.load(engine.save(s));
    engine.advanceMonth(left);
    expect(need(left.businesses.cases.at(-1)).status).toBe('expired');
    expect(mine({ engine, s: left })[0]?.map((one) => one.what)).toEqual(['Its approval is to be renewed, or the proposal withdrawn']);
    expect(engine.submitDecisions(renewed, { business: { id, month: renewed.meta.monthIndex, action: 'renew' } })).toMatchObject({ ok: true });
    expect(mine({ engine, s: renewed })[0]).toEqual([]);
    engine.advanceMonth(renewed);
    expect(need(renewed.businesses.cases.at(-1)).status).not.toBe('expired');
  });
  it('is a date ahead in the months before that one', async () => {
    const { engine, game: s } = BUSINESS_GAMES.expired(await marketAssets(false), true), b = need(s.businesses.cases.at(-1)), opens = need(b.earliest), view = engine.businesses(s), early = { ...view, month: s.meta.monthIndex - 2 } as typeof view;
    expect(waitingOf(early).answers.filter((one) => one.id === b.id)).toEqual([]);
    expect(waitingOf(early).dates.filter((one) => one.what === homeUi.waits.renewal).map((one) => [one.id, one.month])).toEqual([[b.id, opens]]);
  });
  it('calls a business by one name, whoever signed the line, and one month a month', () => {
    const { engine, s } = open('group'), { cases } = engine.businesses(s), nameOfLine = (id: number) => cases.find((one) => one.id === id)?.terms.line ?? null;
    const told = (control: string) => changeLine({ month: 3, area: 'staffing', mode: 'manual', kind: 'setting', control, to: 'x' } as never, nameOf, levelName, nameOfLine).what;
    const closings = need(cases.find((one) => one.terms.line === 'settlement')), swaps = need(cases.find((one) => one.terms.line === 'swapOffice'));
    expect([told(`business.titleCompany.${String(closings.id)}`), told(`business.swaps.${String(swaps.id)}`)]).toEqual([told('business.settlement'), told('business.swapOffice')]);
    // Of a business this screen does not know the family's name serves.
    expect(told('business.titleCompany.99')).toBe('Title and settlement');
    expect([monthsText(0), monthsText(1), monthsText(2)]).toEqual(['0 months', '1 month', '2 months']);
  });
  it('asks for no renewal of a purchase, which is never completed', async () => {
    const { engine, game: s } = BUSINESS_GAMES.expired(await marketAssets(false), true), b = need(s.businesses.cases.at(-1)), route = { mode: 'buy' } as unknown as typeof b.terms.route, view = engine.businesses(s);
    const bought = { ...view, cases: view.cases.map((one) => (one.id === b.id ? { ...one, terms: { ...one.terms, route } } : one)) } as typeof view;
    expect(waitingOf(view).answers.map((one) => one.what)).toContain(homeUi.waits.renewalNow);
    expect(waitingOf(bought).answers.map((one) => one.what)).not.toContain(homeUi.waits.renewalNow);
  });
  it('is asked in the last month of an agreement, which has not run out yet, and once it has', () => {
    const { engine, s } = open('partnered'), view = engine.businesses(s), c = need(view.cases.find((one) => one.status === 'effective' && one.standing.opened)), says = (month: number) => {
      const next = { what: 'agreement', month, review: null } as const, { answers, dates } = waitingOf({ ...view, cases: [{ ...c, standing: { ...c.standing, next } }] } as typeof view);
      return [answers, dates].map((list) => list.map((one) => one.what).filter((what) => what.startsWith('Its agreement')));
    };
    expect([1, 0, -1].map((later) => says(view.month + later))).toEqual([[[], ['Its agreement runs out']], [['Its agreement ends this month'], []], [['Its agreement ran out'], []]]);
  });
  it('ends once the player has done it', () => {
    const { engine, s } = open('expired'), before = waitingOf(engine.businesses(s)).answers, mine = need(before.find((one) => one.what.startsWith('Its approval is to be renewed')));
    expect(engine.submitDecisions(s, { business: { action: 'cancel', id: mine.id, month: s.meta.monthIndex } })).toMatchObject({ ok: true });
    expect(waitingOf(engine.businesses(s)).answers.some((one) => one.id === mine.id)).toBe(false);
    engine.advanceMonth(s);
    expect(waitingOf(engine.businesses(s)).answers.some((one) => one.id === mine.id)).toBe(false);
  });
});

describe('each business under staffing', () => {
  const read = (name: string) => { const { engine, s } = open(name), modes = s.settings.modes; return { engine, s, modes, rows: (draft: BusinessModes = {}, staffing: ControlMode = modes.staffing) => modeRows(engine.businesses(s), engine.deskTerms(s), draft, modes, staffing) }; };
  const plan = ({ engine, s }: ReturnType<typeof read>, asked: ReturnType<typeof modesAsked>) => joinPlans(asked.map(({ ids, mode }) => engine.changeTerms(s, ids, { mode })));
  it.each(GAMES)('has its own mode, set as drafted, or the reason why not: %s', (name) => {
    const game = read(name), all = game.rows();
    for (const mode of ['manual', 'policy', 'delegated'] as const) {
      const free = all.filter((row) => row.why === null), rows = game.rows(Object.fromEntries(free.map((row) => [row.id, mode]))), { patch, refused } = plan(game, modesAsked(rows));
      for (const row of rows) if (row.why !== null) { readable(row.why); expect(row.why).toMatch(/\.$/); }
      const copy = game.engine.load(game.engine.save(game.s));
      if (patch) expect(game.engine.submitDecisions(copy, patch)).toMatchObject({ ok: true });
      const after = modeRows(game.engine.businesses(copy), game.engine.deskTerms(copy), {}, game.modes, game.modes.staffing);
      for (const row of free) if (!refused.some((one) => one.id === row.id)) expect([row.name, after.find((one) => one.id === row.id)?.saved]).toEqual([row.name, mode]);
      for (const { why } of refused) readable(why);
    }
  });
  it('may differ from one to the next in one step, beside an area that changes', () => {
    const game = read('group'), free = game.rows().filter((row) => row.why === null), modes: ControlMode[] = ['manual', 'policy', 'delegated'], want = Object.fromEntries(free.map((row, i) => [row.id, need(modes[i % 3])]));
    expect(free.length).toBeGreaterThan(1);
    const { patch, refused } = plan(game, modesAsked(game.rows(want)));
    expect(refused).toEqual([]);
    const both: DecisionPatch = { ...patch, modes: { depositPricing: 'manual' } };
    expect(game.engine.submitDecisions(game.s, both)).toMatchObject({ ok: true });
    for (const row of game.rows()) if (row.id in want) expect(row.saved).toBe(want[row.id]);
    expect(game.s.settings.modes.depositPricing).toBe('manual');
  });
  it('follows staffing where that changes hands, as the page says before', () => {
    const game = read('group'), to: ControlMode = game.modes.staffing === 'policy' ? 'delegated' : 'policy', shown = game.rows({}, to), moved = shown.filter((row) => row.why === homeUi.delegation.following);
    expect(moved.length).toBeGreaterThan(1);
    expect(game.engine.submitDecisions(game.s, { modes: { staffing: to } as Partial<Record<DecisionArea, ControlMode>> })).toMatchObject({ ok: true });
    const after = game.engine.deskTerms(game.s);
    for (const row of moved) expect([row.name, after.find((one) => one.id === row.id)?.mode]).toEqual([row.name, row.mode]);
  });
  it('tells which area decides on the lines that follow one, and how it stands', () => {
    const rows = read('lenders').rows();
    expect(rows.map((row) => [row.name, row.area, row.mode])).toEqual([['Mortgage banking', 'mortgageSales', null], ['Mortgage servicing', 'mortgageSales', null], ['Guaranteed lending desk', 'loanPricing', null]]);
    expect(need(rows[0]).why).toMatch(/^[A-Z].* decides on it: Manual\.$/);
  });
  it('holds one order of a kind, and tells the other to wait', () => {
    const line = (id: number) => ({ id, line: 'swapOffice', pool: null, changes: [], kept: [], mode: 'policy' as const, cannot: [] });
    const joined = joinPlans([{ patch: { swaps: { id: 1 } } as never, lines: [line(1)] }, { patch: { swaps: { id: 2 } } as never, lines: [line(2)] }]);
    expect(joined).toEqual({ patch: { swaps: { id: 1 } }, refused: [{ id: 2, why: homeUi.delegation.kind }] });
  });
});
