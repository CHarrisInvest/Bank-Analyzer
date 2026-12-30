import { absOrder, bankConfig, leaseOrder, poolsUi } from '@denovo/config';
import type { GameState, LeasesView, PoolsView } from '@denovo/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { engine as leasing, openLease, play as playLease, sign as signLease } from '../../../packages/sim/bin/equipment';
import { issue, openDesk, ticket } from '../../../packages/sim/bin/securitization';
import { engine as trusts, play, sign } from '../../../packages/sim/bin/servicing';
import { FAMILY_ORDERS, FAMILY_PANELS } from '../src/screens/businesses/families';
import { DealPanel, LeaseEnds, Lots } from '../src/screens/businesses/family/pools';
import { closeAhead, failsText, forProduct, heldText, leaseRows, lotKey, outcomeRows, planIssue, planLeaseTerms, planPoolTerms, poolRows, type IssueDraft } from '../src/screens/businesses/family/pools-words';

/** What the screens of equipment leasing and of securitization say and would sign (Stage 35, E6). */
const need = <T,>(value: T | null | undefined): T => { if (value === null || value === undefined) throw new Error('missing'); return value; };
const textOf = (html: string) => html.replace(/<[^>]*>/g, ' ').replaceAll('&#x27;', '’').replace(/\s+/g, ' ');
const plain = (text: string) => expect(text).not.toMatch(/[·→_{}]|undefined|null|NaN|Infinity|\bcents\b|\b[a-z]+[A-Z]\w*/);
const rowsPlain = (rows: ReturnType<typeof poolRows>) => rows.forEach((row) => plain([row.name, row.last, row.year, row.how, row.from ?? ''].join(' ')));
const now = (s: GameState) => ({ year: 2028, monthOfYear: 8, period: s.meta.monthIndex });
const leasesOf = (s: GameState) => need(leasing.familyView(s, 1)) as LeasesView, poolsOf = (s: GameState) => need(trusts.familyView(s, 1)) as PoolsView;
const nothing = () => undefined;

it('have their slots filled', () => {
  for (const line of ['equipment', 'leasing', 'leasingCompany', 'securitization', 'securitizationOffice']) for (const slot of [FAMILY_PANELS, FAMILY_ORDERS]) expect(slot[line], line).toBeDefined();
});
it('explain every control', () => {
  for (const topic of Object.values(poolsUi.topics)) for (const text of [topic.label, topic.what, topic.risks, topic.peers, ...topic.affects]) plain(text);
});
it('read in plain words from the first lease to the last', () => {
  const s = openLease();
  for (let month = 0; month < 48; month += 3) {
    const view = leasesOf(s);
    rowsPlain(leaseRows(view.months));
    plain(`${heldText(view) ?? ''} ${textOf(renderToStaticMarkup(<LeaseEnds view={view} now={now(s)} />))}`);
    if (month === 24) signLease(s, { business: { id: 1, month: s.meta.monthIndex, action: 'runoff' } });
    playLease(s, 3);
  }
});
it('set the terms of the leases between their bounds', () => {
  const s = openLease();
  playLease(s);
  const { policy } = leasesOf(s);
  for (const utilization of ['0', '35', '100']) {
    const plan = planLeaseTerms(policy, { utilization, review: false, modify: false }), order = leaseOrder.parse({ id: 1, month: s.meta.monthIndex, policy: plan.policy });
    expect(plan.problem).toBeNull();
    expect(leasing.submitDecisions({ ...s }, { lease: order }).ok).toBe(true);
  }
  for (const utilization of ['', '-1', '101', 'x']) expect(planLeaseTerms(policy, { utilization }).problem).not.toBeNull();
});

describe('an issue of loans', () => {
  const s = openDesk(), view = poolsOf(s), auto = need(view.stock.find((one) => one.product === 'auto_direct')), lots = auto.lots.filter((lot) => lot.eligible > 0 && lot.tier < 2).map(lotKey);
  const plan = (draft: IssueDraft) => need(planIssue(view, { product: 'auto_direct', lots, ...draft })), asked = (draft: IssueDraft) => ({ securitization: absOrder.parse({ id: 1, month: s.meta.monthIndex, issue: need(plan(draft).issue) }) });
  it.each<[string, IssueDraft]>([
    ['as proposed', {}], ['at the least', { part: '1', senior: '1', mezzanine: '1', retain: '5', limit: '0.1' }], ['at the most', { part: '100', senior: '90', mezzanine: '7.5', retain: '99', limit: '99', rating: 'A', servicing: 'released' }], ['as a loan', { way: 'funding' }],
  ])('is one the game takes: %s', (_, draft) => {
    expect(plan(draft).problems).toEqual({});
    expect(trusts.submitDecisions({ ...s }, asked(draft)).ok).toBe(true);
    const close = need(closeAhead(trusts.monthAhead(s, 1, asked(draft))));
    plain(`${failsText(close) ?? ''} ${outcomeRows(close).map((row) => `${row.name} ${row.value} ${row.note}`).join(' ')}`);
  });
  it('goes through as it is proposed, and is carried out as it was told', () => {
    const x = trusts.load(trusts.save(s)), told = need(closeAhead(trusts.monthAhead(x, 1, asked({}))));
    expect(failsText(told)).toBeNull();
    sign(x, asked({})); play(x);
    const done = need(need(x.entityBooks?.trusts?.[0]).history.at(-1)).placed;
    expect(done?.result.pool.grade).toBe(told.placed?.result.pool.grade);
    // What investors ask on the day differs a little from what they ask now.
    expect(Math.abs(need(done).result.proceeds / need(told.placed).result.proceeds - 1)).toBeLessThan(0.02);
  });
  it('is no order while a figure is wrong or nothing is chosen', () => {
    for (const draft of [{ part: '0' }, { senior: '' }, { senior: '60', mezzanine: '40' }, { retain: '4' }, { limit: 'x' }] as IssueDraft[]) { expect(Object.keys(plan(draft).problems)).toHaveLength(1); expect(plan(draft).issue).toBeNull(); }
    expect(plan({ lots: [] }).issue).toBeNull();
    // Loans of another kind have lots and a rate of their own.
    expect(forProduct({ lots, limit: '9', senior: '70' }, 'res_1st_fixed30')).toEqual({ senior: '70', product: 'res_1st_fixed30' });
    expect(need(planIssue(view, { product: 'res_1st_fixed30', servicing: 'retained' })).servicing).toBe('released');
  });
  it('says why it would fail', () => {
    for (const [draft, says] of [[{ limit: '1' }, poolsUi.refused['Investor declined']], [{ senior: '97.5', mezzanine: '1' }, poolsUi.refused.Structure], [{ senior: '94', mezzanine: '3' }, poolsUi.refused.Rating]] as const) expect(failsText(need(closeAhead(trusts.monthAhead(s, 1, asked(draft)))))).toBe(says);
  });
  it('reads in plain words with its loans, its notes and what they were paid', () => {
    const x = trusts.load(trusts.save(s));
    for (const stock of poolsOf(x).stock) plain(textOf(renderToStaticMarkup(<Lots stock={stock} now={now(x)} chosen={[]} onChoose={nothing} />)));
    issue(x, ticket(x)); issue(x, { ...ticket(x), isolated: false, fundInstead: true });
    for (let month = 0; month < 60; month += 6) {
      const { deals, months } = poolsOf(x);
      for (const deal of deals) plain(textOf(renderToStaticMarkup(<DealPanel deal={deal} now={now(x)} />)));
      rowsPlain(poolRows(months));
      if (month === 30) sign(x, { business: { id: 1, month: x.meta.monthIndex, action: 'runoff' } });
      play(x, 6);
    }
  });
  it('calls a note written off that losses ended, and repaid only one that was paid', () => {
    const x = trusts.load(trusts.save(s));
    issue(x, { ...ticket(x), isolated: false, fundInstead: true });
    play(x, 2);
    const deal = need(poolsOf(x).deals[0]), owed = (...faces: number[]) => ({ ...deal, notes: deal.notes.map((note, i) => ({ ...note, face: need(faces[i]) })) });
    const says = (of: typeof deal) => ['Safest', 'Middle', 'Last'].map((_, i) => { const row = need([...renderToStaticMarkup(<DealPanel deal={of} now={now(x)} />).matchAll(/<tr>.*?<\/tr>/g)][i + 1])[0]; return row.includes('Written off') ? 'written off' : row.includes('Repaid') ? 'repaid' : row.includes('Nothing owed') ? 'nothing' : 'owed'; });
    expect(says(owed(9000, 500, 100))).toEqual(['owed', 'owed', 'owed']);
    expect(says(owed(9000, 500, 0))).toEqual(['owed', 'owed', 'written off']);
    expect(says(owed(9000, 0, 0))).toEqual(['owed', 'written off', 'written off']);
    expect(says(owed(0, 500, 0))).toEqual(['repaid', 'owed', 'written off']);
    expect(says(owed(0, 0, 100))).toEqual(['repaid', 'repaid', 'owed']);
    // With none owed any more, a pool kept for what its collector is due does not say which was paid and which was lost.
    expect(says(owed(0, 0, 0))).toEqual(['nothing', 'nothing', 'nothing']);
  });
  it('runs on terms between their bounds', () => {
    for (const draft of [{ utilization: '1' }, { mode: 'policy', utilization: '100', override: true }, { mode: 'manual', review: false }] as const) {
      const { policy, problem } = planPoolTerms(view.policy, draft);
      expect(problem).toBeNull();
      expect(trusts.submitDecisions({ ...s }, { securitization: { id: 1, month: s.meta.monthIndex, policy } }).ok).toBe(true);
    }
    expect(planPoolTerms(view.policy, { utilization: '0' }).problem).not.toBeNull();
    expect(planPoolTerms(view.policy, { mode: 'manual', override: true }).policy.override).toBe(false);
    expect(bankConfig.securitization.limit).toBeLessThan(1);
  });
});
