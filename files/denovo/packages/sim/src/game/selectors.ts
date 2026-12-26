/**
 * Read models over the game state for the turn flow (26_automation_and_delegation.md §5).
 */
import { monthChanges } from './kept';
import type { Alert, ChangeEntry, GameState, MonthSummary } from './state';

/** Everything that changed in the last resolved month: settings, modes and actions, whoever made them. */
export function monthChangeList(state: GameState): readonly ChangeEntry[] {
  return monthChanges(state);
}

/** The part of the change list made by policies and department heads. */
export function delegationDigest(state: GameState): readonly ChangeEntry[] {
  return monthChanges(state).filter((c) => c.mode !== 'manual');
}

export function monthAlerts(state: GameState): readonly Alert[] {
  return state.alerts;
}

/** Latest month-end summaries, oldest first. */
export function monthSummaries(state: GameState): readonly MonthSummary[] {
  return state.summaries;
}
