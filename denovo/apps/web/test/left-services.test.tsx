import { businessesUi, handoverOf, homeUi, renewAgreement } from '@denovo/config';
import type { Alert, GameState } from '@denovo/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { companyBench, need } from '../../../packages/sim/bin/company-lines';
import { exposure } from '../../../packages/sim/src/businesses/powers';
import { stopOf } from '../src/business-words';
import { createHost } from '../src/engine/host';
import { monthOfGame } from '../src/game-months';
import { alertLines, waitingOf } from '../src/home-words';
import { stateText, stopsOfStep } from '../src/screens/businesses/add-on-words';
import { Renewal } from '../src/screens/businesses/Opening';
import { endText, standsShort, standsText } from '../src/screens/businesses/partnership-words';
import { standsOf } from '../src/screens/businesses/restart-words';
import { answersOf, barsOf, leftAs, nextOf, stageOf, waitsOf } from '../src/screens/businesses/words';

/**
 * What the screens say of the services of a business that was closed or handed over (before Stage 36, item 123), in games that are played: one at
 * work stays behind and is to be closed, one on its way goes on to the next desk, or is to be withdrawn where there is none. Each page names the
 * one order the game takes, and what it says will come is held to what then comes.
 */
const b = companyBench(), { engine } = b, at = (s: GameState) => s.meta.monthIndex;
const read = (s: GameState, id: number) => { const view = engine.businesses(s); return { view, c: need(view.cases.find((x) => x.id === id)) }; };
const taken = (s: GameState, action: 'restart' | 'renew' | 'cancel' | 'runoff', id: number) => engine.submitDecisions({ ...s }, b.act(s, action, id)).ok;
const nowOf = (s: GameState) => ({ year: 2026 + Math.floor((6 + at(s)) / 12), monthOfYear: ((6 + at(s)) % 12) + 1, period: at(s) });
const home = (s: GameState, id: number) => { const { answers, dates } = waitingOf(engine.businesses(s)); return [answers, dates].map((list) => list.filter((one) => one.id === id).map((one) => one.what)); };
const renewal = (s: GameState, id: number) => renderToStaticMarkup(<Renewal business={{ ...read(s, id).c, pending: null }} now={nowOf(s)} />);
const step = (s: GameState, line: string) => need(engine.addonTrees(s).steps.find((x) => x.id === line));
/** All a business's page and Home say of it, in one text. */
const said = (s: GameState, id: number) => { const { view, c } = read(s, id); return [stageOf(c).says, ...answersOf(view, c).map((row) => row.why), ...standsOf(c).flatMap((stop) => [stop.says, stop.mend]), ...waitsOf(view, c, at(s)).map((one) => one.what), ...home(s, id).flat()].join(' '); };
const plain = (text: string) => expect(text).not.toMatch(/[·→_{}#]|undefined|NaN|\b[a-z]+[A-Z]\w*/);
function propose(s: GameState, line: string, terms = need(engine.launchProposal(s, line, 'build')).terms): number {
  const id = s.businesses.next;
  b.sign(s, { business: { action: 'launch', id, month: at(s), terms } });
  return id;
}
function setUp(s: GameState, id: number): number {
  for (let k = 0; b.caseOf(s, id).status !== 'effective'; k++) {
    if (k > 20) throw Error('never approved');
    if (b.caseOf(s, id).status === 'expired') b.sign(s, b.act(s, 'renew', id));
    b.play(s);
  }
  b.sign(s, b.batch(s, [id, 'commit', exposure(b.caseOf(s, id).terms.route)]));
  b.play(s);
  return id;
}
/** The desk, one service at work and one just proposed. */
function begin(line: string, here: string, coming: string) {
  const s = b.opening(), desk = setUp(s, propose(s, line)), kept = setUp(s, propose(s, here));
  b.play(s);
  const way = propose(s, coming);
  b.play(s);
  return { s, desk, kept, way };
}

describe.each([['treasury', 'lockbox', 'achOrigin', 'Treasury management'], ['trust', 'custody', 'estate', 'the trust department']] as const)('the services of %s', (line, here, coming, name) => {
  /** The one that stayed behind: closed is all it can be, on every screen and whatever the line has since. */
  function leftBehind(s: GameState, id: number) {
    const { view, c } = read(s, id), closed = `It works through ${name}, which the bank has closed or handed over. It cannot be started again.`;
    expect([taken(s, 'restart', id), taken(s, 'runoff', id), leftAs(c)]).toEqual([false, true, 'left']);
    expect([stageOf(c).says, barsOf(c), standsOf(c)]).toEqual([businessesUi.left.says, [closed], [{ says: closed, mend: businessesUi.mendsClosed, to: null }]]);
    expect(answersOf(view, c).map((row) => [row.asks, row.answer])).toEqual([['Allowed', 'No'], ['Funded', 'Yes'], ['Staffed', 'No'], ['Working', 'No'], ['Room for more', 'No']]);
    expect([waitsOf(view, c, at(s)).map((one) => one.what), home(s, id)]).toEqual([[businessesUi.left.waits], [[businessesUi.left.waits], []]]);
    expect(said(s, id)).not.toMatch(/restarted|is cleared|at work first|yet/);
    plain(said(s, id));
  }
  it('go their ways as it is handed over: each page says what the game then does', () => {
    const { s, desk, kept, way } = begin(line, here, coming), next = s.businesses.next;
    b.sign(s, { business: { action: 'convert', id: desk, month: at(s), ...handoverOf(need(need(engine.ordersOpen(s, desk)).handover)) } });
    const host = createHost({ checkInvariants: false });
    expect(host.loadGame(engine.save(s, '2026-12-27T00:00:00.000Z')).ok).toBe(true);
    b.play(s);
    leftBehind(s, kept);
    // The news of the month it stopped in names what never comes back to it, and leads to where it is closed.
    const news = s.alerts.filter((one: Alert) => one.policy?.startsWith(`${here} #`)), told = alertLines(news, engine.businesses(s)).map((one) => one.says);
    expect(told).toEqual([expect.stringContaining(`It works through ${name}, which the bank has closed or handed over.`)]);
    // What is told of the months played has it in the same words.
    expect(host.advance({ target: { months: 1 }, stopOn: [] }).recap.alerts.filter((one) => one.policy?.startsWith(`${here} #`)).map((one) => one.says)).toEqual(told);
    // The one on its way may open once the next desk is at work, and not before.
    const opens = need(b.caseOf(s, way).earliest), { view, c } = read(s, way), wait = businessesUi.awaits.opening.replace('{line}', name);
    expect([leftAs(c), nextOf(c, at(s)), stateText(step(s, coming), nowOf(s))]).toEqual([null, { what: wait, month: opens }, `It is on its way, and starts in ${monthOfGame(opens)} at the earliest.`]);
    expect([waitsOf(view, c, at(s)).at(-1), home(s, way)]).toEqual([{ what: wait, month: opens }, [[], [wait]]]);
    while (b.caseOf(s, way).status !== 'expired') b.play(s);
    const later = businessesUi.awaits.renewal.replace('{line}', name);
    while (b.caseOf(s, next).status !== 'effective') {
      expect([taken(s, 'renew', way), taken(s, 'cancel', way), renewal(s, way), home(s, way)]).toEqual([false, true, '', [[later], []]]);
      if (b.caseOf(s, next).status === 'expired') b.sign(s, b.act(s, 'renew', next));
      b.play(s);
    }
    expect([taken(s, 'renew', way), home(s, way)[0]]).toEqual([true, ['Its approval is to be renewed, or the proposal withdrawn']]);
    expect(renewal(s, way)).toContain('Renew its approval');
    setUp(s, next);
    leftBehind(s, kept);
    setUp(s, way);
    expect(stageOf(read(s, way).c).name).toBe('Open');
    expect(read(s, way).c.standing.host).toBe(next);
    b.sign(s, b.act(s, 'runoff', kept));
    b.play(s);
    plain(stageOf(read(s, kept).c).says);
  }, 60_000);
  it('come to an end as it is closed: a proposal is withdrawn, and no screen speaks of an opening or a renewal', () => {
    const { s, desk, kept, way } = begin(line, here, coming);
    b.sign(s, b.act(s, 'runoff', desk));
    b.play(s);
    leftBehind(s, kept);
    for (let k = 0; k < 8; k++) {
      const { view, c } = read(s, way), never = `It was to work through ${name}, which the bank has closed or handed over. It cannot open.`;
      expect([leftAs(c), taken(s, 'cancel', way), taken(s, 'renew', way)]).toEqual(['never', true, false]);
      expect([stageOf(c).says, nextOf(c, at(s)), renewal(s, way)]).toEqual([businessesUi.never.says, null, '']);
      expect([waitsOf(view, c, at(s)), home(s, way)]).toEqual([[{ what: businessesUi.never.waits, month: null }], [[businessesUi.never.waits], []]]);
      expect(answersOf(view, c).every((row) => row.answer === 'No')).toBe(true);
      expect(stopsOfStep(step(s, coming).missing)).toEqual([{ says: never, mend: businessesUi.mendsNever, to: null }]);
      expect(stateText(step(s, coming), nowOf(s))).not.toContain('on its way');
      expect(stopOf(need(engine.submitDecisions({ ...s }, b.act(s, 'renew', way)).issues[0]?.reason))).toEqual(b.caseOf(s, way).status === 'expired' ? { says: never, mend: businessesUi.mendsNever, to: null } : expect.anything());
      expect(said(s, way)).not.toMatch(/may open|renewed|started again|Close it|at work first|yet/);
      plain(said(s, way));
      b.play(s);
    }
    expect(b.caseOf(s, way).status).toBe('expired');
    b.sign(s, b.act(s, 'cancel', way));
    expect(home(s, way)).toEqual([[], []]);
  }, 60_000);
});

it('a closed service of the trust department says that it is over with the department, on its page and in the catalog', () => {
  const { s, kept } = begin('trust', 'custody', 'estate');
  b.sign(s, b.act(s, 'runoff', kept));
  b.play(s, 3);
  expect([read(s, kept).c.standing.finished, stageOf(read(s, kept).c)]).toEqual([false, { name: businessesUi.stages.runoff.name, says: businessesUi.outlasts }]);
});

it('one approved and not paid for says that it is not set up, and starts at the next desk', () => {
  const s = b.opening(), desk = setUp(s, propose(s, 'treasury')), way = propose(s, 'lockbox');
  while (b.caseOf(s, way).status !== 'effective') b.play(s);
  const next = s.businesses.next;
  b.sign(s, { business: { action: 'convert', id: desk, month: at(s), ...handoverOf(need(need(engine.ordersOpen(s, desk)).handover)) } });
  b.play(s);
  expect([b.caseOf(s, way).status, stageOf(read(s, way).c), taken(s, 'restart', way)]).toEqual(['suspended', businessesUi.unstarted, false]);
  expect(said(s, way)).not.toMatch(/customers it has|cannot be started again\./);
  setUp(s, next);
  b.sign(s, b.act(s, 'restart', way));
  b.play(s);
  expect(stageOf(read(s, way).c)).toEqual(businessesUi.unopened);
});

it('one approved and not paid for that is left behind says that it is never set up, and so does one that was closed', () => {
  const s = b.opening(), desk = setUp(s, propose(s, 'trust'));
  setUp(s, propose(s, 'custody'));
  const [way, other] = [propose(s, 'institutional'), propose(s, 'estate')];
  while ([way, other].some((id) => b.caseOf(s, id).status !== 'effective')) b.play(s);
  b.sign(s, b.act(s, 'runoff', other));
  b.play(s);
  // Nothing of it stays with the department, and its page does not wait for that.
  expect([stageOf(read(s, other).c), home(s, other)]).toEqual([businessesUi.finished, [[], []]]);
  b.sign(s, { business: { action: 'convert', id: desk, month: at(s), ...handoverOf(need(need(engine.ordersOpen(s, desk)).handover)) } });
  b.play(s);
  const { view, c } = read(s, way);
  expect([leftAs(c), stageOf(c).says]).toEqual(['left', businessesUi.left.says]);
  expect(answersOf(view, c).slice(0, 2)).toEqual([{ asks: 'Allowed', answer: 'No', why: 'It is stopped, and cannot be started again.' }, { asks: 'Funded', answer: 'No', why: businessesUi.never.gone }]);
  expect(said(s, way)).not.toMatch(/has not been paid|yet/);
  expect(stageOf(read(s, other).c)).toEqual(businessesUi.finished);
}, 60_000);

it('Home tells of an approval in its last month once: to be renewed, and not that it may open', () => {
  const s = b.opening(), desk = setUp(s, propose(s, 'treasury'));
  expect(desk).toBeGreaterThan(0);
  const way = propose(s, 'lockbox');
  b.play(s);
  // An approval that ends with the month it could open in.
  const mine = b.caseOf(s, way);
  while (mine.earliest !== null && at(s) < mine.earliest) b.play(s);
  mine.consent = at(s) - b.c.config.governance.expires;
  expect([mine.status, home(s, way)]).toEqual(['building', [[homeUi.waits.renewalNow], []]]);
});

describe('the last month of an agreement', () => {
  const row = (s: GameState, id: number) => need(engine.partnerships(s).agreements.find((one) => one.business === id)), agreement = (s: GameState, id: number) => { const one = row(s, id); return [`${standsShort(one, nowOf(s))}.`, standsText(one, nowOf(s)), endText(one, nowOf(s))].join(' '); };
  const NEVER_YET = /ran out|run out|has ended|It ended|suspended it/;
  it.each([['agentCards', 'cards', 'partner'], ['merchant', 'merchant', 'build'], ['muniDealer', 'underwriter', 'build']] as const)('is told as the one it ends in while the business is open, and as past once it has stopped: %s', (line, part, mode) => {
    const s = b.opening(), ends = at(s) + 15, { terms } = need(engine.launchProposal(s, line, mode)), id = setUp(s, propose(s, line, { ...terms, [part]: { ...terms[part], expires: ends } } as typeof terms));
    while (at(s) < ends) b.play(s);
    const text = () => `${said(s, id)} ${nextOf(read(s, id).c, at(s))?.what ?? ''} ${agreement(s, id)}`, last = text(), order = need(row(s, id).renewal.agreement);
    expect(b.caseOf(s, id).status).toBe('effective');
    expect(last).not.toMatch(NEVER_YET);
    expect(last).toContain('Its agreement ends this month');
    expect(last).toContain('It ends this month, unless it is renewed.');
    expect(home(s, id)).toEqual([['Its agreement ends this month'], []]);
    // Renewed in it, nothing says any more that it ends; and where the processor's new term still stops the business, that is told before it does.
    const renewed = engine.load(engine.save(s)), patch = JSON.parse(JSON.stringify(renewAgreement(order.order, order.proposed))) as Record<string, { month?: number }>;
    for (const one of Object.values(patch)) one.month = at(s);
    b.sign(renewed, patch as never);
    expect(nextOf(read(renewed, id).c, at(s))).toEqual({ what: 'Its agreement runs out', month: order.proposed });
    expect(`${said(renewed, id)} ${agreement(renewed, id)}`).not.toMatch(/ends this month|ran out|run out|has ended/);
    const stops = /It stops as this month is played/.test(said(renewed, id));
    b.play(renewed);
    expect(b.caseOf(renewed, id).status).toBe(stops ? 'suspended' : 'effective');
    expect(stops).toBe(line === 'merchant');
    // Its closing signed in that month, nothing of the agreement is the player's to act in any more.
    const closing = engine.load(engine.save(s));
    b.sign(closing, b.act(closing, 'runoff', id));
    expect(home(closing, id)).toEqual([[], []]);
    b.play(s);
    expect([b.caseOf(s, id).status, nextOf(read(s, id).c, at(s))]).toEqual(['suspended', { what: 'Its agreement ran out', month: null }]);
    expect(agreement(s, id)).toContain(`It has ended. It ran out in ${monthOfGame(ends)}.`);
  }, 60_000);
});
