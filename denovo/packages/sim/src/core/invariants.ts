/**
 * Invariant harness (CLAUDE.md §5). Each module registers checks over the state; the tick runner
 * calls them at the end of every month in dev and test builds. A failed check throws.
 */
import type { MonthIndex } from './ids';

export interface Invariant<S> {
  /** Stable identifier, e.g. "ledger.balance-sheet-ties". */
  readonly id: string;
  /** Returns one message per violation; empty when the state is sound. */
  check(state: S): readonly string[];
}

export interface InvariantFailure {
  readonly id: string;
  readonly message: string;
}

export class InvariantError extends Error {
  constructor(
    readonly month: MonthIndex,
    readonly failures: readonly InvariantFailure[],
  ) {
    super(
      `${failures.length} invariant failure${failures.length === 1 ? '' : 's'} at month ${month}:\n` +
        failures.map((f) => `  - [${f.id}] ${f.message}`).join('\n'),
    );
    this.name = 'InvariantError';
  }
}

/** Runs every check (not stopping at the first), so one report shows everything that broke. */
export function collectFailures<S>(invariants: readonly Invariant<S>[], state: S): InvariantFailure[] {
  const failures: InvariantFailure[] = [];
  for (const invariant of invariants) {
    for (const message of invariant.check(state)) failures.push({ id: invariant.id, message });
  }
  return failures;
}

export function assertInvariants<S>(invariants: readonly Invariant<S>[], state: S, month: MonthIndex): void {
  const failures = collectFailures(invariants, state);
  if (failures.length > 0) throw new InvariantError(month, failures);
}
