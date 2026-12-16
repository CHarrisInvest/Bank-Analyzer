/**
 * The month loop (03_time_and_turn_loop.md §2). A month resolves through the phases below, in
 * order. Modules register a `step(state, ctx)` for their phase; phases with nothing registered
 * are skipped. Steps mutate state in place.
 */
import { monthIndex, type MonthIndex } from './ids';
import { assertInvariants, type Invariant } from './invariants';
import { derivedRngFromKey, parseSeed, Rng, RNG_STREAMS, streamKeys, type RngState, type RngStream } from './rng';
import { createScratch, type Scratch } from './scratch';
import type { Calendar } from './time';

export const PHASES = [
  'lockDecisions',
  'macro',
  'regulatoryCalendar',
  'marketSizing',
  'clearing',
  'originations',
  'runoff',
  'securities',
  'credit',
  'feesAndCustomers',
  'accrual',
  'opex',
  // H4: settle on open books before the waterfall. Later news belongs in events.
  'corporate',
  'funding',
  'tax',
  'postingAndCapital',
  'riskChecks',
  'mna',
  'agentsStrategic',
  'events',
  'reports',
  'invariantsAndAutosave',
] as const;
export type PhaseId = (typeof PHASES)[number];

/** `expectation` replaces random draws with their expected value and disables discrete shocks. */
export type TickMode = 'stochastic' | 'expectation';

/** The part of game state the loop itself owns. */
export interface MetaState {
  /** The seed as text, as the player entered or was given it. */
  seed: string;
  /** The month about to be resolved. */
  monthIndex: MonthIndex;
  /** State of every named stream at the start of that month. */
  rng: Record<RngStream, RngState>;
}

export interface TickCtx<C> {
  readonly phase: PhaseId;
  /** The month being resolved. */
  readonly month: MonthIndex;
  readonly calendar: Calendar;
  readonly config: C;
  readonly mode: TickMode;
  /** The shared generator of a stream, for draws that are not per entity. */
  rng(stream: RngStream): Rng;
  /** A generator for one entity this month; independent of every other entity and call order. */
  rngFor(stream: RngStream, entity: number): Rng;
  readonly scratch: Scratch;
}

export type PhaseStep<S, C> = (state: S, ctx: TickCtx<C>) => void;

export interface PhaseTiming {
  readonly phase: PhaseId;
  readonly ms: number;
}

export interface TickReport {
  /** The month that was resolved. */
  readonly month: MonthIndex;
  /** One entry per phase that ran; empty when no clock was supplied. */
  readonly timings: readonly PhaseTiming[];
}

export interface TickRunnerOptions<S, C> {
  readonly calendar: Calendar;
  readonly config: C;
  readonly steps: Partial<Record<PhaseId, readonly PhaseStep<S, C>[]>>;
  readonly invariants?: readonly Invariant<S>[];
  /** Run the invariants at the end of every month. On in dev and test builds. */
  readonly checkInvariants: boolean;
  readonly mode?: TickMode;
  /**
   * Millisecond clock for the per-phase profile shown in the dev overlay. Supplied by the host
   * (the engine itself never reads a clock) and never fed back into state.
   */
  readonly clock?: () => number;
}

export interface TickRunner<S> {
  /** Resolves `state.meta.monthIndex` and leaves the state at the start of the next month. */
  advanceMonth(state: S): TickReport;
}

export function createTickRunner<S extends { meta: MetaState }, C>(options: TickRunnerOptions<S, C>): TickRunner<S> {
  const { calendar, config, steps, clock } = options;
  const invariants = options.invariants ?? [];
  const mode = options.mode ?? 'stochastic';
  const scratch = createScratch();

  for (const phase of Object.keys(steps)) {
    if (!(PHASES as readonly string[]).includes(phase)) throw new RangeError(`Unknown tick phase "${phase}"`);
  }

  return {
    advanceMonth(state) {
      const month = state.meta.monthIndex;
      const keys = streamKeys(parseSeed(state.meta.seed));
      const streams = {} as Record<RngStream, Rng>;
      for (const stream of RNG_STREAMS) streams[stream] = new Rng(state.meta.rng[stream]);

      const ctx: TickCtx<C> & { phase: PhaseId } = {
        phase: PHASES[0],
        month,
        calendar,
        config,
        mode,
        rng: (stream) => streams[stream],
        rngFor: (stream, entity) => derivedRngFromKey(keys[stream], entity, month),
        scratch,
      };

      const timings: PhaseTiming[] = [];
      for (const phase of PHASES) {
        const phaseSteps = steps[phase];
        if (!phaseSteps || phaseSteps.length === 0) continue;
        ctx.phase = phase;
        const started = clock ? clock() : 0;
        for (const step of phaseSteps) step(state, ctx);
        if (clock) timings.push({ phase, ms: clock() - started });
      }
      scratch.reset();

      for (const stream of RNG_STREAMS) state.meta.rng[stream] = streams[stream].state();
      if (options.checkInvariants) assertInvariants(invariants, state, month);
      state.meta.monthIndex = monthIndex(month + 1);
      return { month, timings };
    },
  };
}
