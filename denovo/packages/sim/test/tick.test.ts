import { describe, expect, it } from 'vitest';
import {
  createCalendar,
  createScratch,
  createTickRunner,
  initialStreamStates,
  InvariantError,
  monthIndex,
  parseSeed,
  PHASES,
  type Invariant,
  type MetaState,
  type PhaseId,
  type PhaseStep,
} from '../src/index';

interface TestState {
  meta: MetaState;
  trace: string[];
  shared: number[];
  perBank: number[][];
  balance: number;
}

const calendar = createCalendar('2026-07-01');

function newState(seed: string): TestState {
  return {
    meta: { seed, monthIndex: monthIndex(0), rng: initialStreamStates(parseSeed(seed)) },
    trace: [],
    shared: [],
    perBank: [],
    balance: 0,
  };
}

const draw: PhaseStep<TestState, { banks: number }> = (state, ctx) => {
  state.shared.push(ctx.rng('macro').uniform());
  const row: number[] = [];
  for (let bank = 0; bank < ctx.config.banks; bank++) row.push(ctx.rngFor('credit', bank).uniform());
  state.perBank.push(row);
};

describe('tick runner', () => {
  it('runs phases in the order of the turn loop, whatever order they were registered in', () => {
    const mark = (name: string): PhaseStep<TestState, null> => (state) => void state.trace.push(name);
    const steps: Partial<Record<PhaseId, PhaseStep<TestState, null>[]>> = {
      reports: [mark('reports')],
      accrual: [mark('accrual-1'), mark('accrual-2')],
      macro: [mark('macro')],
      lockDecisions: [mark('lock')],
    };
    const runner = createTickRunner({ calendar, config: null, steps, checkInvariants: true });
    const state = newState('order');
    const report = runner.advanceMonth(state);
    expect(state.trace).toEqual(['lock', 'macro', 'accrual-1', 'accrual-2', 'reports']);
    expect(report.month).toBe(0);
    expect(state.meta.monthIndex).toBe(1);
    expect(report.timings).toEqual([]);
  });

  it('has the 22 phases of the spec', () => {
    expect(PHASES.length).toBe(22);
    expect(PHASES[0]).toBe('lockDecisions');
    expect(PHASES[21]).toBe('invariantsAndAutosave');
  });

  it('rejects a step registered under an unknown phase', () => {
    const steps = { settle: [] } as unknown as Partial<Record<PhaseId, PhaseStep<TestState, null>[]>>;
    expect(() => createTickRunner({ calendar, config: null, steps, checkInvariants: true })).toThrow(RangeError);
  });

  it('is deterministic: same seed, same numbers; different seed, different numbers', () => {
    const run = (seed: string) => {
      const runner = createTickRunner({ calendar, config: { banks: 5 }, steps: { credit: [draw] }, checkInvariants: true });
      const state = newState(seed);
      for (let i = 0; i < 24; i++) runner.advanceMonth(state);
      return state;
    };
    expect(run('a')).toEqual(run('a'));
    expect(run('a').shared).not.toEqual(run('b').shared);
    expect(new Set(run('a').shared).size).toBe(24);
  });

  it('continues identically from a state that was saved and loaded mid-run', () => {
    const options = { calendar, config: { banks: 3 }, steps: { credit: [draw] }, checkInvariants: true } as const;
    const straight = newState('save');
    const a = createTickRunner(options);
    for (let i = 0; i < 12; i++) a.advanceMonth(straight);

    const first = newState('save');
    for (let i = 0; i < 5; i++) createTickRunner(options).advanceMonth(first);
    const loaded = JSON.parse(JSON.stringify(first)) as TestState;
    const b = createTickRunner(options);
    for (let i = 0; i < 7; i++) b.advanceMonth(loaded);
    expect(loaded).toEqual(straight);
  });

  it('gives a bank the same draws whether or not other banks exist', () => {
    const run = (banks: number) => {
      const runner = createTickRunner({ calendar, config: { banks }, steps: { credit: [draw] }, checkInvariants: true });
      const state = newState('isolation');
      for (let i = 0; i < 6; i++) runner.advanceMonth(state);
      return state.perBank.map((row) => row[2]);
    };
    expect(run(3)).toEqual(run(4300));
  });

  it('throws when an invariant fails, naming the month and every failure', () => {
    const invariants: Invariant<TestState>[] = [
      { id: 'test.non-negative', check: (s) => (s.balance < 0 ? [`balance is ${s.balance}`] : []) },
      { id: 'test.always', check: () => [] },
    ];
    const steps = { funding: [(s: TestState) => void (s.balance -= 1)] };
    const state = newState('invariant');
    state.balance = 1;
    const runner = createTickRunner({ calendar, config: null, steps, invariants, checkInvariants: true });
    runner.advanceMonth(state);
    let error: unknown;
    try {
      runner.advanceMonth(state);
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(InvariantError);
    expect((error as InvariantError).month).toBe(1);
    expect((error as InvariantError).failures).toEqual([{ id: 'test.non-negative', message: 'balance is -1' }]);

    const unchecked = createTickRunner({ calendar, config: null, steps, invariants, checkInvariants: false });
    expect(() => unchecked.advanceMonth(newState('invariant'))).not.toThrow();
  });

  it('reports time per phase from the supplied clock', () => {
    let now = 0;
    const steps = { macro: [() => void (now += 3)], accrual: [() => void (now += 5)] };
    const runner = createTickRunner({ calendar, config: null, steps, checkInvariants: true, clock: () => now });
    expect(runner.advanceMonth(newState('clock')).timings).toEqual([
      { phase: 'macro', ms: 3 },
      { phase: 'accrual', ms: 5 },
    ]);
  });

  it('passes the mode through to steps', () => {
    const seen: string[] = [];
    const steps = { macro: [(_: TestState, ctx: { mode: string }) => void seen.push(ctx.mode)] };
    createTickRunner({ calendar, config: null, steps, checkInvariants: true }).advanceMonth(newState('m'));
    createTickRunner({ calendar, config: null, steps, checkInvariants: true, mode: 'expectation' }).advanceMonth(newState('m'));
    expect(seen).toEqual(['stochastic', 'expectation']);
  });
});

describe('scratch', () => {
  it('hands out zeroed, non-overlapping views and reuses memory after reset', () => {
    const scratch = createScratch(4);
    const a = scratch.f64(3);
    const b = scratch.f64(5); // does not fit: comes from a new buffer, a stays valid
    a.fill(1);
    b.fill(2);
    expect([...a]).toEqual([1, 1, 1]);
    expect([...b]).toEqual([2, 2, 2, 2, 2]);
    scratch.reset();
    const c = scratch.f64(3);
    const d = scratch.f64(5);
    expect(c.buffer).toBe(d.buffer);
    expect([...c, ...d]).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
    c.fill(7);
    expect([...d]).toEqual([0, 0, 0, 0, 0]);
    expect(() => scratch.f64(-1)).toThrow(RangeError);
  });
});
