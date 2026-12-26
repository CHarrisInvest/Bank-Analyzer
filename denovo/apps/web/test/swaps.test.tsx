import { swapOrder, swapsUi } from '@denovo/config';
import type { GameState, SwapsView } from '@denovo/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { engine, openDesk, play, sign } from '../../../packages/sim/bin/customer-derivatives';
import { failedDealer } from '../../../packages/sim/bin/swap-corrections';
import { FAMILY_ORDERS, FAMILY_PANELS } from '../src/screens/businesses/families';
import { SwapLimits, SwapLoans, SwapPairs } from '../src/screens/businesses/family/swaps';
import { otherDealers, planSwaps, planTerms, replacement, swapRows, swapsAhead, verdictOf } from '../src/screens/businesses/family/swaps-words';

/** What the screens of customers' swaps say and would sign (Stage 35, E9). */
const need = <T,>(value: T | null | undefined): T => { if (value === null || value === undefined) throw new Error('missing'); return value; };
const textOf = (html: string) => html.replace(/<[^>]*>/g, ' ').replaceAll('&#x27;', '’').replace(/\s+/g, ' ');
const plain = (text: string) => expect(text).not.toMatch(/[·→_{}]|undefined|null|NaN|Infinity|\bcents\b|\b[a-z]+[A-Z]\w*/);
const viewOf = (s: GameState) => need(engine.familyView(s, 1)) as SwapsView, now = (s: GameState) => ({ year: 2028, monthOfYear: 8, period: s.meta.monthIndex });
const dated = (s: GameState, order: object) => ({ swaps: swapOrder.parse({ month: s.meta.monthIndex, ...order }) });
const nothing = () => undefined;

it('have their slots filled, and explain every control', () => {
  for (const line of ['customerSwaps', 'swapOffice']) for (const slot of [FAMILY_PANELS, FAMILY_ORDERS]) expect(slot[line], line).toBeDefined();
  for (const topic of Object.values(swapsUi.topics)) for (const text of [topic.label, topic.what, topic.risks, topic.peers, ...topic.affects]) plain(text);
  for (const says of Object.values(swapsUi.refused)) plain(says);
});

describe('the swaps drafted', () => {
  const s = openDesk(), view = viewOf(s), loans = view.loans.map((loan) => loan.loan);
  it.each(['1', '60', '100'])('are taken by the game for %s of a hundred parts of each loan, and carried out as the month ahead tells', (part) => {
    const x = engine.load(engine.save(s)), plan = planSwaps(view, { loans, part, alone: true }), patch = dated(x, need(plan.order)), hash = engine.hash(x), told = need(swapsAhead(engine.monthAhead(x, 1, patch)));
    expect(engine.hash(x)).toBe(hash);
    expect(plan.problem).toBeNull();
    for (const loan of loans) plain(verdictOf(loan, told).says);
    sign(x, patch); play(x);
    const done = need(x.entityBooks?.swaps?.[0]?.history.at(-1));
    expect([done.signed, done.fee, done.refusals]).toEqual([told.signed, told.fee, told.refusals]);
    expect(done.signed).toBeGreaterThan(0);
  });
  it('leave a dollar of each loan, so that a cent repaid does not undo them', () => {
    for (const ticket of need(planSwaps(view, { loans, part: '100' }).order).tickets) expect(need(view.loans.find((loan) => loan.loan === ticket.loan)).owed - ticket.notional).toBe(100);
  });
  it('go to another dealer than the desk’s own, by its name or by its key', () => {
    for (const own of ['Swap dealer 1', 'swapDealer1']) expect(otherDealers(own).map((one) => one.label)).toEqual(['Swap dealer 2', 'Swap dealer 3', 'Swap dealer 4', 'Swap dealer 5']);
  });
  it('are none while nothing is chosen or the part is wrong', () => {
    expect(planSwaps(view, {}).order).toBeNull();
    for (const part of ['', '0', '101', 'x']) expect(planSwaps(view, { loans, part })).toMatchObject({ order: null, problem: 'Enter a figure from 1% to 100%.' });
  });
  it('have terms no better than customers usually pay', () => {
    for (const draft of [{ fee: '0.15', utilization: '0' }, { fee: '0.6', utilization: '100', review: false, mode: 'manual' }] as const) {
      const { policy, problems } = planTerms(view.policy, draft);
      expect(problems).toEqual({});
      expect(engine.submitDecisions({ ...s }, dated(s, { id: 1, policy })).ok).toBe(true);
    }
    for (const fee of ['0.7', '0.1', '']) expect(planTerms(view.policy, { fee }).problems.fee).toMatch(/what customers usually pay\.$/);
  });
});

it('read in plain words from the first swap to the last, with a dealer that fails on the way', () => {
  const s = openDesk();
  for (let month = 0; month < 30; month++) {
    const view = viewOf(s);
    plain(textOf(renderToStaticMarkup(<><SwapLoans loans={view.loans} now={now(s)} chosen={[]} ahead={null} onChoose={nothing} /><SwapPairs pairs={view.pairs} now={now(s)} /><SwapLimits view={view} now={now(s)} business={1} /></>)));
    for (const row of swapRows(view.months)) plain([row.name, row.last, row.year, row.how, row.from ?? ''].join(' '));
    if (month === 0) sign(s, dated(s, need(planSwaps(view, { loans: view.loans.map((loan) => loan.loan) }).order)));
    const open = view.pairs.find((pair) => pair.dealer === null);
    if (month === 5 && open) sign(s, dated(s, replacement(view, open.loan, 'swapDealer2', now(s))));
    if (month === 8) sign(s, { business: { id: 1, month: s.meta.monthIndex, action: 'runoff' } });
    if (month === 3) failedDealer.advance(s, { target: { months: 1 }, stopOn: [] }); else play(s);
  }
});
