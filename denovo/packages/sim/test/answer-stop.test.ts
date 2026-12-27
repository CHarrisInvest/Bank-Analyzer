import { describe, expect, it } from 'vitest';
import { autoAdvance, comesToWait, STOP_CONDITIONS, stopReason, type MonthOutcome } from '../src/index';

/** The stop a player may choose for what comes to need their answer (26 §6): when it comes, when it goes on waiting, and when it comes again. */
const month = (more: Partial<MonthOutcome> = {}): MonthOutcome => ({ month: 0, alerts: [], quarterEnd: false, yearEnd: false, failed: false, ...more });
describe('what comes to need an answer', () => {
  it('is told once as it comes, not while it goes on, and again when it comes back', () => {
    const waits = [['a'], ['a'], ['a', 'b'], ['a', 'b'], ['b'], ['a', 'b'], []];
    let at = 0;
    const come = comesToWait(() => waits[at] ?? []);
    const told = waits.slice(1).map(() => { at++; return come(); });
    // `a` waits from the start and is never told; `b` once; `a` again only once it had been answered.
    expect(told).toEqual([[], ['b'], [], [], ['a'], []]);
  });
  it('stops only where it is chosen, after a failure, a removal and a serious alert, and before the rest', () => {
    const answers = ['b'], every = STOP_CONDITIONS, amber = { kind: 'borrowedFunds', severity: 'amber' } as const, red = { kind: 'borrowedFunds', severity: 'red' } as const;
    expect(stopReason(month({ answers }), ['redAlert'])).toBeNull();
    expect(stopReason(month({ answers }), ['businessAnswer'])).toBe('businessAnswer');
    expect(stopReason(month({ answers: [] }), ['businessAnswer'])).toBeNull();
    expect(stopReason(month(), ['businessAnswer'])).toBeNull();
    expect(stopReason(month({ answers, alerts: [amber], quarterEnd: true }), every)).toBe('businessAnswer');
    expect(stopReason(month({ answers, alerts: [red] }), every)).toBe('redAlert');
    expect(stopReason(month({ answers, removed: true, alerts: [red] }), every)).toBe('removal');
    expect(stopReason(month({ answers, failed: true, removed: true }), every)).toBe('failure');
  });
  it('ends a run in the month it comes, and is no early stop in the last one', () => {
    const run = (months: number, at: number) => { let n = 0; return autoAdvance(() => { n++; return month({ month: n, answers: n === at ? ['b'] : [] }); }, { target: { months }, stopOn: ['redAlert', 'businessAnswer'] }); };
    expect([run(6, 4).outcomes.length, run(6, 4).stoppedBy]).toEqual([4, 'businessAnswer']);
    expect([run(6, 6).outcomes.length, run(6, 6).stoppedBy]).toEqual([6, null]);
    expect([run(6, 9).outcomes.length, run(6, 9).stoppedBy]).toEqual([6, null]);
  });
});
