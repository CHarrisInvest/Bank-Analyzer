import { businessesUi, businessOrdersUi, handoverOf } from '@denovo/config';
import type { GameState } from '@denovo/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { companyBench, need } from '../../../packages/sim/bin/company-lines';
import { exposure } from '../../../packages/sim/src/businesses/powers';
import { Handover } from '../src/screens/businesses/Orders';
import { nextOf, stageOf } from '../src/screens/businesses/words';

/** What the form of a handover says of the services of its desk, beside what the game then does with each of them (before Stage 36). */
// The month the game stands in, which names the others.
const now = vi.hoisted(() => ({ month: { period: 0, year: 2026, monthOfYear: 7 } }));
vi.mock('../src/state/game', () => ({ useGame: (pick: (state: unknown) => unknown) => pick({ shell: now }) }));

const b = companyBench(), { engine } = b, at = (s: GameState) => s.meta.monthIndex, { handsOver } = businessOrdersUi.closing;
function propose(s: GameState, line: string): number {
  const id = s.businesses.next;
  b.sign(s, { business: { action: 'launch', id, month: at(s), terms: need(engine.launchProposal(s, line, 'build')).terms } });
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
const pageOf = (s: GameState, id: number) => need(engine.businesses(s).cases.find((one) => one.id === id));

it('one not set up yet goes on with the next desk or never opens, and its page says which once the month is played', () => {
  const s = b.opening(), desk = setUp(s, propose(s, 'trust')), custody = setUp(s, propose(s, 'custody')), [through, own] = [propose(s, 'institutional'), propose(s, 'estate')];
  b.play(s);
  const late = propose(s, 'retirement'), next = s.businesses.next, open = need(engine.ordersOpen(s, desk));
  const form = (services: boolean) => renderToStaticMarkup(<Handover business={pageOf(s, desk)} open={open} services={services} onSigned={() => undefined} />);
  expect(form(true)).toContain(`<p>${handsOver}</p>`);
  expect(form(false)).not.toContain(handsOver);
  expect(handsOver).toBe('The services set up at this desk stop with it and never start again: each is to be closed. One that is not set up yet may go on with the outside company’s desk, or never open: its page says which once the month is played.');
  b.sign(s, { business: { action: 'convert', id: desk, month: at(s), ...handoverOf(need(open.handover)) } });
  b.play(s);
  // At work at the desk; through a service of the desk; at the desk itself; and signed in the month of the handover.
  expect([custody, through, own, late].map((id) => stageOf(pageOf(s, id)).name)).toEqual([businessesUi.left.name, businessesUi.never.name, businessesUi.stages.building.name, businessesUi.stages.cancelled.name]);
  expect([through, own].map((id) => nextOf(pageOf(s, id), at(s))?.what)).toEqual([undefined, 'It may open, if the trust department is at work by then']);
  setUp(s, next);
  // Played to the end, each is as its page said.
  setUp(s, own);
  expect(pageOf(s, own)).toMatchObject({ status: 'effective', standing: { opened: true, host: next } });
  const refused = (action: 'renew' | 'restart', id: number) => engine.submitDecisions({ ...s }, b.act(s, action, id)).issues[0]?.reason;
  expect([refused('renew', through), refused('restart', custody)]).toEqual(['Was to work through a closed trust', 'Worked through a closed trust']);
  expect([through, custody, late].map((id) => pageOf(s, id).status)).toEqual(['expired', 'suspended', 'cancelled']);
}, 60_000);
