/** The regulators suspend the desk in the month it leads a credit: the credit was committed before their news and closes as
 * agreed, the player hears of it, and no other is led. Invented figures. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type * as lifecycle from '../src/businesses/lifecycle';
import { agent } from './loan-live-fixture';
import { need } from './syndication-fixture';

const news = vi.hoisted(() => ({ lost: false }));
vi.mock('../src/businesses/lifecycle', async original => {
  const real = await original<typeof lifecycle>();
  return { ...real, recheck: ((catalog, regional, state) => {
    real.recheck(catalog, regional, state);
    if (news.lost) state.businesses.events = state.businesses.events.filter(e => !e.message.includes(' suspended. '));
  }) as typeof real.recheck };
});
afterEach(() => { news.lost = false; });

/** An agent with a borrower at the door, and an exam report due this month that grades every part of the bank `grade`. */
function examined(grade: number) {
  const x = agent(), { s } = x;
  x.ask();
  s.supervision.reportDue = s.meta.monthIndex;
  s.supervision.lastExam = s.meta.monthIndex - 2;
  s.supervision.found.fill(grade);
  const desk = () => need(s.entityBooks?.syndications?.[0]);
  return { ...x, desk, close: () => need(desk().history.at(-1)), status: () => s.businesses.cases.find(y => y.id === desk().id)?.status, led: x.led().length };
}
const told = (x: ReturnType<typeof examined>) => x.s.businesses.events.filter(e => e.message.includes('before the suspension closed as agreed'));

describe('a desk suspended in the month it leads a credit', () => {
  for (const [name, grade] of [['formal', 4], ['consent', 5]] as const) it('closes what it had committed to, says so and leads no more: ' + name, () => {
    const x = examined(grade), month = x.s.meta.monthIndex;
    x.go();
    expect(x.status()).toBe('suspended');
    expect(x.s.businesses.events.some(e => e.id === x.desk().id && e.month === month && e.message.includes(' suspended. ' + name))).toBe(true);
    const close = x.close();
    expect(close.led.length).toBeGreaterThan(0);
    expect(close.placed).toBeGreaterThan(0);
    const led = x.rights().filter(r => r.loan.primary).length;
    expect(led).toBe(x.led + close.led.length);
    expect(told(x)).toHaveLength(1);
    expect(x.s.alerts.some(a => a.severity === 'red' && a.policy === told(x)[0]?.message)).toBe(true);
    // It goes on servicing them, and the next borrower finds no desk.
    for (let m = 0; m < 3; m++) {
      if (m === 0) x.ask();
      x.go();
      expect(x.close()).toMatchObject({ reason: 'suspended', led: [] });
    }
    expect(told(x)).toHaveLength(1);
    expect(x.engine.hash(x.engine.load(x.engine.save(x.s)))).toBe(x.engine.hash(x.s));
  });

  it('goes on as it was where the report asks for less', () => {
    const x = examined(3);
    x.go();
    expect(x.status()).toBe('effective');
    expect(told(x)).toEqual([]);
  });

  it('settles nothing led without authority where no suspension of the month explains it', () => {
    const x = examined(4);
    // The news is lost: all there is to see is a desk that is suspended and has led.
    news.lost = true;
    expect(() => x.go()).toThrow('Missing funded desk authority');
  });
});
