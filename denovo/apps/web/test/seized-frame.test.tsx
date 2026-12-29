import { businessesUi, homeUi } from '@denovo/config';
import type { GameState } from '@denovo/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { need } from '../../../packages/sim/bin/company-lines';
import { partner, terms } from '../../../packages/sim/bin/insurer';
import { marketBench } from '../../../packages/sim/bin/insurer-market';
import { Answers, Waits } from '../src/screens/businesses/BusinessPage';
import { outcomeTexts, standsOf } from '../src/screens/businesses/restart-words';
import { modeRows } from '../src/home-words';
import { lastReason, nextOf, stageOf, type BusinessesView } from '../src/screens/businesses/words';

const M = 100_000_000;
/** One storm larger than all an insurer has, in the month given: the invented counties have none of their own. */
let struck = -1;
vi.mock('../../../packages/sim/src/businesses/insurer-catastrophe', () => ({ stormsOf: (_p: unknown, _s: unknown, _d: unknown, month: number, draws: unknown) => (draws && month === struck ? [[1_200_000_000, 1_200_000_000]] : []) }));

describe('the first panels of an insurer its state takes over, played to its end (Stage 35, corrections of part E, finding R3-16)', () => {
  it('say so in every month after, and never that money or a restart would help', () => {
    const b = marketBench(), { engine } = b, s: GameState = b.writer({ ...terms, route: partner }, 2 * M, { premium: 8 * M }, { mode: 'manual' }), id = need(s.entityBooks?.insurers?.[0]).id;
    const calm = () => { s.compliance.strength.fill(0.95); s.supervision.ratings.fill(1); s.supervision.nextExam = 900; s.supervision.reportDue = -1; };
    b.play(s, 4);
    struck = s.meta.monthIndex;
    let seen = 0, ended = false;
    for (let k = 0; k < 40 && !ended; k++) {
      calm();
      b.play(s);
      const view = engine.businesses(s) as unknown as BusinessesView, c = need(view.cases.find((one) => one.id === id));
      if (!c.standing.seized) continue;
      seen++;
      ended = c.standing.finished;
      const now = { year: 2030, monthOfYear: 1, period: s.meta.monthIndex };
      const text = `${renderToStaticMarkup(<><Answers view={view} business={c} /><Waits view={view} business={c} now={now} /></>).replace(/<[^>]*>/g, ' ')} ${outcomeTexts(c, now.period, false).join(' ')}`;
      expect(stageOf(c)).toEqual(businessesUi.seized);
      expect(text).not.toMatch(/pays? .*capital|pay in|start it again|restarted|below what its state|Add capital|may go home/i);
      expect([standsOf(c), engine.payIn(s, id), c.entity?.distributionCeiling]).toEqual([[], null, 0]);
      if (!ended) expect(text).toContain(businessesUi.seized.says);
      // No date of its own is told, no reason beside that one, and nobody is asked who decides on it.
      expect([nextOf(c, now.period), lastReason(c)]).toEqual([null, null]);
      const [row] = modeRows({ ...view, cases: [c] }, engine.deskTerms(s), {}, s.settings.modes, 'manual');
      expect(row?.why).toBe(ended ? undefined : homeUi.delegation.seized);
    }
    expect([seen > 1, ended]).toEqual([true, true]);
  }, 60_000);
});
