/**
 * Auto-advance (26_automation_and_delegation.md §6): run months until a target is reached or an
 * enabled stop condition fires. A failure always stops it.
 */
import { ALERT_KINDS, type AlertKind } from './state';

export const STOP_CONDITIONS = ['redAlert', 'businessAnswer', 'anyAlert', 'quarterEnd', ...ALERT_KINDS] as const;
export type StopCondition = (typeof STOP_CONDITIONS)[number];

export interface MonthOutcome {
  readonly month: number;
  readonly alerts: readonly { readonly kind: AlertKind; readonly severity: 'red' | 'amber' }[];
  readonly quarterEnd: boolean;
  readonly yearEnd: boolean;
  readonly failed: boolean;
  readonly removed?: boolean;
  /** What came to need the player's answer in the month, by whatever name its reader gives it; left out where nobody asked. */
  readonly answers?: readonly string[];
}

export interface AdvanceRequest {
  /** How far to go: a number of months, or to the next quarter or year end. */
  readonly target: { readonly months: number } | { readonly until: 'quarterEnd' | 'yearEnd' };
  readonly stopOn: readonly StopCondition[];
}

export interface AdvanceResult<O extends MonthOutcome> {
  readonly outcomes: readonly O[];
  /** The condition that ended the run early, or null when it reached its target. */
  readonly stoppedBy: StopCondition | 'removal' | 'failure' | null;
}

/** The first enabled condition a month meets, in the order of STOP_CONDITIONS; failure comes before all. */
export function stopReason(outcome: MonthOutcome, stopOn: readonly StopCondition[]): StopCondition | 'removal' | 'failure' | null {
  if (outcome.failed) return 'failure';
  if (outcome.removed) return 'removal';
  for (const condition of STOP_CONDITIONS) {
    if (!stopOn.includes(condition)) continue;
    if (condition === 'redAlert') {
      if (outcome.alerts.some((a) => a.severity === 'red')) return condition;
    } else if (condition === 'businessAnswer') {
      if (outcome.answers?.length) return condition;
    } else if (condition === 'anyAlert') {
      if (outcome.alerts.length > 0) return condition;
    } else if (condition === 'quarterEnd') {
      if (outcome.quarterEnd) return condition;
    } else if (outcome.alerts.some((a) => a.kind === condition)) {
      return condition;
    }
  }
  return null;
}

/**
 * What waits after a month and did not before it. `waits` names all that waits as the game stands; each month is set beside the one
 * before, so what goes on waiting is told once, and what is answered and comes back is told again. Nothing of it is kept in the game.
 */
export function comesToWait(waits: () => readonly string[]): () => string[] {
  let before = new Set(waits());
  return () => {
    const now = waits(), come = now.filter((one) => !before.has(one));
    before = new Set(now);
    return come;
  };
}

export function autoAdvance<O extends MonthOutcome>(step: () => O, request: AdvanceRequest): AdvanceResult<O> {
  const { target } = request;
  if ('months' in target && (!Number.isInteger(target.months) || target.months < 1)) throw new RangeError(`months to advance must be a positive whole number, got ${target.months}`);
  const outcomes: O[] = [];
  for (;;) {
    const outcome = step();
    outcomes.push(outcome);
    const reached = 'months' in target ? outcomes.length >= target.months : target.until === 'quarterEnd' ? outcome.quarterEnd : outcome.yearEnd;
    const stoppedBy = stopReason(outcome, request.stopOn);
    // Reaching the target is not an early stop, even when a stop condition coincides with it.
    if (outcome.removed || outcome.failed || (stoppedBy && !reached)) return { outcomes, stoppedBy };
    if (reached) return { outcomes, stoppedBy: null };
  }
}
