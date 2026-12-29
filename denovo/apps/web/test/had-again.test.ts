import { bankConfig, businessesUi, handoverOf } from '@denovo/config';
import type { GameState } from '@denovo/sim';
import { describe, expect, it } from 'vitest';
import { companyBench, need } from '../../../packages/sim/bin/company-lines';
import { exposure, profile } from '../../../packages/sim/src/businesses/powers';
import { stopOf } from '../src/business-words';
import { monthOfGame } from '../src/game-months';
import { outcomeTexts } from '../src/screens/businesses/restart-words';
import { nextOf } from '../src/screens/businesses/words';
import { marketAssets } from './business-games';

/**
 * What the page of a proposal that came to nothing says of proposing the line again, held to the game's own answer to a launch signed in that very
 * month: that it may be, only where one is taken; and where none is, no more than what stops it (piece 3, row 32).
 */
// On data whose counties have clients: a desk with some of them takes its months to wind down.
const b = companyBench(bankConfig, true, await marketAssets(true)), { engine, c } = b, { outcomes } = businessesUi, at = (s: GameState) => s.meta.monthIndex;
const propose = (s: GameState, line: string): number => { const id = s.businesses.next; b.sign(s, { business: { action: 'launch', id, month: at(s), terms: need(engine.launchProposal(s, line, 'build')).terms } }); return id; };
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
const handOver = (s: GameState, desk: number): number => { const next = s.businesses.next; b.sign(s, { business: { action: 'convert', id: desk, month: at(s), ...handoverOf(need(need(engine.ordersOpen(s, desk)).handover)) } }); return next; };
/** Whether the game takes a launch of the line this month, in any way but a purchase, signed on a copy. */
const takes = (s: GameState, line: string): boolean => profile(c, line).modes.filter((mode) => mode !== 'buy').some((mode) => {
  const drawn = engine.launchProposal(s, line, mode);
  return !!drawn && engine.submitDecisions({ ...s }, { business: { action: 'launch', id: s.businesses.next, month: at(s), terms: drawn.terms } }).ok;
});
/** What the page says of it, beside whether the game would take one. */
function told(s: GameState, id: number): { readonly text: string; readonly taken: boolean; readonly why: string | null } {
  const one = need(engine.businesses(s).cases.find((x) => x.id === id)), entry = need(engine.businessCatalog(s).lines.find((x) => x.id === one.terms.line));
  expect(one.standing.finished).toBe(true);
  // Before the catalog has answered nothing is said of it.
  expect(outcomeTexts(one, at(s), false).join(' ')).not.toMatch(/again now|cannot be proposed/);
  return { text: outcomeTexts(one, at(s), false, entry).join(' '), taken: takes(s, one.terms.line), why: entry.held?.why ?? entry.bars[0] ?? null };
}
/** Holds the page to the game: the line may be had again exactly where a launch of it is taken. */
function holds(s: GameState, id: number): boolean {
  const { text, taken, why } = told(s, id);
  expect([at(s), text.includes(outcomes.now)]).toEqual([at(s), taken]);
  if (!taken) expect(text).toContain(outcomes.not.replace('{why}', stopOf(need(why)).says));
  return taken;
}

describe('a proposal that came to nothing', () => {
  it('may be made again where nothing holds the line', () => {
    const s = b.opening(), id = propose(s, 'treasury');
    b.play(s);
    b.sign(s, b.act(s, 'cancel', id));
    b.play(s);
    expect([holds(s, id), told(s, id).text]).toEqual([true, `${outcomes.withdrawn} ${outcomes.now}`]);
  });
  it.each(['trust', 'treasury'])('may not be, withdrawn as what was to take over from a desk that still winds down, until nothing is left of that: %s', (line) => {
    const s = b.opening(), desk = setUp(s, propose(s, line));
    b.play(s, 6);
    const next = handOver(s, desk);
    b.play(s);
    b.sign(s, b.act(s, 'cancel', next));
    b.play(s);
    expect(told(s, next).why).toBe('The business the bank had in this line is still winding down. It may be proposed again once nothing is left of it.');
    let months = 0;
    for (; !holds(s, next); months++) { if (months > 12) break; b.play(s); }
    expect(months).toBeGreaterThan(0);
  }, 60_000);
  it.each([['trust', 'estate'], ['treasury', 'lockbox']])('may not be, a service signed in the month its desk was handed over: %s, %s', (line, service) => {
    const s = b.opening(), desk = setUp(s, propose(s, line));
    b.play(s, 2);
    const id = propose(s, service);
    handOver(s, desk);
    b.play(s);
    expect(b.caseOf(s, id).status).toBe('cancelled');
    expect(holds(s, id)).toBe(false);
  });
  it('may not be, declined, while a service of the old desk is open', () => {
    const s = b.opening(), desk = setUp(s, propose(s, 'trust')), service = propose(s, 'custody'), over = () => need(engine.businesses(s).cases.find((x) => x.id === desk)).standing.finished;
    b.play(s);
    const next = handOver(s, desk);
    for (let k = 0; !over(); k++) { if (k > 24) throw Error('never over'); b.play(s); }
    // No game is looked for in which the outside company declines: its answer is written into the case, and the engine asked in that month what it takes.
    const declined = { ...s, businesses: { ...s.businesses, cases: s.businesses.cases.map((x) => (x.id === next ? { ...x, status: 'refused' as const, effective: null } : x)) } };
    const { text, taken, why } = told(declined, next);
    expect([taken, why]).toEqual([false, 'The business the bank had in this line is over, but a service of it is not. Close or withdraw every service of it first.']);
    expect([text.startsWith(outcomes.declined), text.endsWith(` ${outcomes.not.replace('{why}', stopOf(need(why)).says)}`)]).toEqual([true, true]);
    // It is the service on its way that stands there, which can only be withdrawn.
    expect([need(engine.businessCatalog(declined).lines.find((x) => x.id === 'trust')).held?.business, b.caseOf(declined, service).effective]).toEqual([service, null]);
    // The month after a refusal by a review names the first month it may be asked for, and nothing it cannot know.
    const reviewed = { ...need(engine.businesses(declined).cases.find((x) => x.id === next)) }, refusal = { reviews: [{ kind: 'plan' as const, month: at(s) - 1 }], cost: 0, again: at(s) + 5 };
    expect(outcomeTexts({ ...reviewed, standing: { ...reviewed.standing, refusal } }, at(s), false, { open: false, held: null, bars: [] }).at(-1)).toBe(`It may not be proposed again before ${monthOfGame(at(s) + 5)}.`);
    expect(nextOf({ ...reviewed, standing: { ...reviewed.standing, refusal } }, at(s))).toEqual({ what: 'The wait after its refusal ends', month: at(s) + 5 });
  }, 60_000);
});
