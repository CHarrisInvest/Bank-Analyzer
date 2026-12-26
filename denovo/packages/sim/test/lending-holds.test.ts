import { describe, expect, it } from 'vitest';
import * as abl from '../bin/abl';
import * as ndfi from '../bin/ndfi';
import * as warehouse from '../bin/warehouse';
import { holdsOf, STOPS } from '../src/businesses/holds';
import type { FilesView } from '../src/index';

/** What is said to hold a lending desk is what its next lock then finds, month by month, by the player's hand and by a rule (Stage 35, corrections of part E: finding R2-B6). */
const need = <T>(value: T | null | undefined): T => { if (value === null || value === undefined) throw new Error('missing'); return value; };
const seen = new Set<string>();
describe.each([['funds', ndfi], ['asset-based', abl], ['warehouse', warehouse]] as const)('%s', (_, bench) => {
  it.each(['manual', 'policy', 'delegated'] as const)('stops where it is said to stop, and only there, run by %s', (mode) => {
    const s = bench.opening(), { engine } = bench, desk = () => need(s.entityBooks?.services?.desks[0]), business = () => need(s.businesses.cases[0]);
    const input = () => { const h = need(desk().history.at(-1)); return need(h.ndfi ?? h.abl ?? h.warehouse).input; };
    bench.play(s, 3);
    desk().policy = { ...desk().policy, mode, producers: null };
    for (let k = 0; k < 24; k++) {
      const holds = holdsOf(s, business()).filter((hold) => STOPS.has(hold)), view = need(engine.familyView(s, business().id)) as FilesView, { month } = need(desk().history.at(-1));
      if (holds.length > 0) expect([view.eligible, view.cause], String(month)).toEqual([false, expect.any(String)]);
      bench.play(s);
      const h = need(desk().history.at(-1));
      if (!h.staffing || !h.funding || !h.operational || business().status !== 'effective') continue;
      for (const hold of holds) seen.add(hold);
      expect(input().eligible, `${String(month)} ${holds.join()}`).toBe(holds.length === 0);
    }
  }, 60_000);
});
it('has met a desk held by its own rule', () => expect([...seen]).toEqual(expect.arrayContaining(['behind', 'draw'])));
