import { handoverOf, performanceUi } from '@denovo/config';
import type { GameState, MonthRef, PerformanceCut, PerformanceSpan } from '@denovo/sim';
import { expect, it } from 'vitest';
import { companyBench, need } from '../../../packages/sim/bin/company-lines';
import { discharged } from '../../../packages/sim/src/businesses/companies';
import { exposure, profile } from '../../../packages/sim/src/businesses/powers';
import { lineTables } from '../src/screens/corporate/report-words';
import { rowNames } from '../src/screens/businesses/performance-words';
import { lineName } from '../src/screens/businesses/words';

/**
 * Every business has one place among those of its line, from the month it is proposed, and no two rows have one name (before Stage 36): asked of the
 * engine's own rows in every month, cut and period, of a line proposed, withdrawn, proposed again, handed over where that is open to it, and closed.
 */
const b = companyBench(), { engine } = b, at = (s: GameState) => s.meta.monthIndex;
const CUTS = Object.keys(performanceUi.cuts) as PerformanceCut[], SPANS = Object.keys(performanceUi.spans) as PerformanceSpan[], ORDER = ['First', 'Second', 'Third', 'Number 4', 'Number 5'];
const nowOf = (s: GameState): MonthRef => ({ period: at(s), year: 2026 + Math.floor((at(s) + 6) / 12), monthOfYear: ((at(s) + 6) % 12) + 1 });
it.each([['trust', 'build'], ['treasury', 'build'], ['agentCards', 'partner'], ['merchant', 'build'], ['networking', 'partner'], ['ria', 'build']] as const)('no two rows have one name, whatever became of the business: %s', (line, mode) => {
  const s = b.opening(), mine: number[] = [], told = new Set<string>();
  b.sign(s, { modes: { staffing: 'manual' } });
  /** The rows of this month: the place of each is the count of its line's proposals up to it, as they were signed here. */
  function look() {
    for (const cut of CUTS) for (const span of SPANS) {
      const view = engine.performance(s, { cut, span, books: 'company' }), label = `${cut} ${span} month ${String(at(s))}`;
      if (view.why !== null) continue;
      const names = rowNames(view, nowOf(s));
      expect(new Set(names).size, `${label}: ${names.join(', ')}`).toBe(names.length);
      expect(lineTables(view, nowOf(s))[0]?.rows.map((row) => row.Line)).toEqual(names);
      for (const [i, { business, rank, part }] of view.rows.entries()) {
        // A company's own row is told by when it was formed.
        if (business === null || !mine.includes(business) || cut === 'entity') continue;
        expect(rank, label).toBe(mine.indexOf(business) + 1);
        const name = names[i] ?? '', own = view.rows.filter((row) => row.line === line && row.part === part).length;
        if (part === null && cut === 'product') { expect(name, label).toBe(own > 1 ? `${ORDER[mine.indexOf(business)] ?? ''}: ${lineName(line)}` : lineName(line)); told.add(name); }
      }
    }
  }
  const play = (months = 1) => { for (let k = 0; k < months; k++) { b.play(s); look(); } };
  function propose() {
    const id = s.businesses.next;
    b.sign(s, { business: { action: 'launch', id, month: at(s), terms: need(engine.launchProposal(s, line, mode)).terms } });
    mine.push(id);
    return id;
  }
  function setUp(id: number) {
    for (let k = 0; b.caseOf(s, id).status !== 'effective'; k++) {
      if (k > 20) throw Error(`never approved: ${b.caseOf(s, id).status}`);
      if (b.caseOf(s, id).status === 'expired') b.sign(s, b.act(s, 'renew', id));
      play();
    }
    if (profile(b.c, line).entity !== 'bank') b.form(s, id, 400_000_000);
    b.sign(s, b.batch(s, [id, 'commit', exposure(b.caseOf(s, id).terms.route)]));
    play(2);
    return id;
  }
  const over = (id: number) => { for (let k = 0; !discharged(s, b.caseOf(s, id), at(s)); k++) { if (k > 30) throw Error('never over'); play(); } };
  const first = propose();
  play(2);
  b.sign(s, b.act(s, 'cancel', first));
  play();
  let last = setUp(propose());
  // Handed over the next one is proposed with the order; a line that cannot be is closed and proposed again.
  const open = engine.ordersOpen(s, last), handover = open?.handover;
  if (handover && open.acts.some((act) => act.action === 'convert' && act.why === null)) {
    mine.push(s.businesses.next);
    b.sign(s, { business: { action: 'convert', id: last, month: at(s), ...handoverOf(handover) } });
    last = need(mine.at(-1));
    play(2);
    setUp(last);
  }
  b.sign(s, b.act(s, 'runoff', last));
  play();
  over(last);
  propose();
  play(3);
  expect(s.businesses.cases.map((one) => one.id)).toEqual(mine);
  if (line === 'trust') expect([...told].sort()).toEqual(expect.arrayContaining(['First: Trust department', 'Second: Trust department', 'Third: Trust department', 'Number 4: Trust department']));
}, 90_000);
