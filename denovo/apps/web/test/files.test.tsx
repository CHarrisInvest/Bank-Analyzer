import { filesUi, serviceEdits } from '@denovo/config';
import type { FilesView, GameState } from '@denovo/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import * as abl from '../../../packages/sim/bin/abl';
import * as ndfi from '../../../packages/sim/bin/ndfi';
import * as warehouse from '../../../packages/sim/bin/warehouse';
import { FAMILY_ORDERS, FAMILY_PANELS } from '../src/screens/businesses/families';
import { Files, FilesLimits } from '../src/screens/businesses/family/files';
import { actName, actsOpen, filesOrder, filesRows, planText, setAll, withOrder, type Draft } from '../src/screens/businesses/family/files-words';

/** What the screens of the three desks that lend against collateral say and would sign (Stage 35, E5). */
const need = <T,>(value: T | null | undefined): T => { if (value === null || value === undefined) throw new Error('missing'); return value; };
const textOf = (html: string) => html.replace(/<[^>]*>/g, ' ').replaceAll('&#x27;', '’').replace(/\s+/g, ' ');
const plain = (text: string) => expect(text).not.toMatch(/[·→_{}]|undefined|null|NaN|Infinity|\bcents\b|\b[a-z]+[A-Z]\w*/);
const DESKS = { ndfi, abl, warehouse } as const;
type Pool = keyof typeof DESKS;
const viewOf = (pool: Pool, s: GameState) => need(DESKS[pool].engine.familyView(s, 1)) as FilesView;
const now = (s: GameState) => ({ year: 2028, monthOfYear: 8, period: s.meta.monthIndex });

it('have their slots filled', () => {
  for (const line of ['fund_finance', 'abl', 'warehouse_lending']) for (const slot of [FAMILY_PANELS, FAMILY_ORDERS]) expect(slot[line], line).toBeDefined();
});
it('explain every control', () => {
  for (const topic of Object.values(filesUi.topics)) for (const text of [topic.label, topic.what, topic.risks, topic.peers, ...topic.affects]) plain(text);
});

describe.each(['ndfi', 'abl', 'warehouse'] as const)('the page of a desk that lends against collateral: %s', (pool) => {
  it('reads in plain words from its opening until it winds down, and signs what it drafts', () => {
    const { engine, opening, play, sign } = DESKS[pool], s = opening(), stands = new Set<string>();
    let sales = 0;
    for (let month = 0; month < 42; month++) {
      const view = viewOf(pool, s), { files } = view, text = textOf(renderToStaticMarkup(<><Files files={files} now={now(s)} /><FilesLimits view={view} now={now(s)} /></>));
      plain(text);
      for (const [key, words] of Object.entries(filesUi.stands)) if (text.includes(words.replace(' in {month}', ' in '))) stands.add(key);
      for (const row of filesRows(view.months, pool)) plain([row.name, row.last, row.year, row.how, row.from ?? ''].join(' '));
      for (const f of files) for (const one of f.acts) {
        plain(actName(one, f));
        // A sale is told with what is lost by it before it is signed.
        if (one.act === 'sell') { sales++; expect(need(one.sum)).toBeLessThan(f.claim); expect(planText({ [f.id]: 'sell' }, files)).toMatch(/ to come from sales, with \$[\d,]+ lost for good\.$/); }
      }
      // The same order for all it is open to, for each kind there is: the last one stands where a borrower has several.
      const draft = actsOpen(files).reduce<Draft>((all, act) => setAll(all, files, act), {}), order = filesOrder(1, pool, view.policy, draft, files);
      plain(planText(draft, files));
      expect(order === null).toBe(files.every((f) => f.acts.length === 0));
      if (order) {
        const service = serviceEdits.safeParse({ ...order.service, month: s.meta.monthIndex });
        expect(service.success).toBe(true);
        expect(engine.submitDecisions({ ...s }, { service: need(service.data) }).ok).toBe(true);
      }
      const one = files.find((f) => f.drawn > 0 && f.failed === null), policy = view.policy;
      if (month === 22 && one) sign(s, { service: { month: s.meta.monthIndex, lines: [{ id: 1, policy, [pool]: { notices: [{ id: one.id, status: 'failed' }] } }] } });
      if (month === 24 && one) sign(s, { service: { month: s.meta.monthIndex, lines: [{ id: 1, policy, [pool]: { notices: [{ id: one.id, status: 'missed' }] } }] } });
      if (month === 34) sign(s, { business: { id: 1, month: s.meta.monthIndex, action: 'runoff' } });
      play(s);
    }
    expect([...stands]).toEqual(expect.arrayContaining(['running', 'failed']));
    // The home loans of a failed mortgage company are sold by the game itself.
    expect(sales > 0).toBe(pool !== 'warehouse');
  });
});

describe('the month’s draft', () => {
  const s = abl.opening();
  abl.play(s, 20);
  const { files, policy } = viewOf('abl', s), [first, second] = files.map((f) => f.id);
  it('gives an order to all it is open to, and takes it back from all that have it', () => {
    const all = setAll({}, files, 'audit');
    expect(Object.keys(all)).toHaveLength(files.length);
    expect(setAll(all, files, 'audit')).toEqual({});
    expect(setAll(withOrder(all, need(first), null), files, 'audit')).toEqual(all);
    expect(withOrder({}, need(second), 'audit')).toEqual({ [need(second)]: 'audit' });
    expect(planText({}, files)).toBe('Nothing is ordered yet.');
    expect(planText(all, files)).toBe(`${String(files.length)} to be looked at.`);
    expect(filesOrder(1, 'abl', policy, {}, files)).toBeNull();
  });
});
