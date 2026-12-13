/**
 * Deposit runs as the game keeps them (08_deposits_funding_liquidity.md §8): how alarmed
 * depositors everywhere are, whether the emergency facility is open, and where the player's own
 * bank stands. The other banks' scores and runs are with their balance sheets
 * (`industry/state.ts`); the score and the run themselves are `bank/runs.ts`.
 */
import { RUN_TERMS, type RunsConfig } from '@denovo/config';
import type { Rng } from '../core/rng';
import { MONTHS_PER_YEAR } from '../core/time';

/** Where the player's bank stands with its depositors. Money in cents. */
export interface PlayerRun {
  /** Its run score as last measured, at a month end, and what each term of `RUN_TERMS` added to it. */
  score: number;
  terms: Float64Array;
  /** Its equity over assets by the books, and all in, as it last reported them: depositors read a bank's capital when it reports, at each quarter's end. */
  reported: Float64Array;
  /** Months a run on it has lasted, the coming one included; 0 while there is none. */
  months: number;
  /** The run's severity: the share of what is uninsured that its first month takes. And the share this month takes. */
  severity: number;
  rate: number;
  /** What the run took this month, and since it began. */
  fled: number;
  fledInRun: number;
  /** 1 once the bank has been told that its depositors are uneasy, until they no longer are. */
  uneasy: number;
}

export interface RunsState {
  /** How alarmed depositors everywhere are, 0 to 1: raised by runs at large banks and by the economy's episodes of bank stress, halving each month. */
  panic: number;
  /** Months the emergency facility stays open; 0 while it is closed. */
  facilityMonths: number;
  /** Months the systemic risk exception still covers every failing bank's uninsured depositors (10 §10); 0 while it is not in force. */
  exceptionMonths: number;
  /** Among the other banks this month: runs begun, the domestic deposits of the banks they began at (dollars), and banks now in a run. */
  begun: number;
  begunDeposits: number;
  running: number;
  player: PlayerRun;
}

export function createRunsState(): RunsState {
  return { panic: 0, facilityMonths: 0, exceptionMonths: 0, begun: 0, begunDeposits: 0, running: 0, player: { score: 0, terms: new Float64Array(RUN_TERMS.length), reported: Float64Array.of(1, 1), months: 0, severity: 0, rate: 0, fled: 0, fledInRun: 0, uneasy: 0 } };
}

/** Why a saved game's runs cannot be played, or null when they can. */
export function runsStateProblem(runs: RunsState | undefined): string | null {
  const finite = (value: unknown): boolean => typeof value === 'number' && Number.isFinite(value);
  if (!runs || !runs.player || !(runs.player.terms instanceof Float64Array) || runs.player.terms.length !== RUN_TERMS.length || !(runs.player.reported instanceof Float64Array) || runs.player.reported.length !== 2) return 'this save keeps no record of deposit runs';
  const { player } = runs;
  if (![runs.panic, runs.facilityMonths, runs.exceptionMonths, runs.begun, runs.begunDeposits, runs.running, player.score, player.months, player.severity, player.rate, player.fled, player.fledInRun, player.uneasy].every(finite)) return 'the deposit runs of the save are not valid';
  if (runs.panic < 0 || runs.panic > 1 || runs.facilityMonths < 0 || runs.exceptionMonths < 0 || player.months < 0 || player.rate < 0 || player.rate > 1) return 'the deposit runs of the save are not valid';
  return null;
}

/** The alarm that reaches a bank's score: none while the emergency facility is open, which is what it is for, nor while the systemic risk exception covers failing banks' uninsured depositors. */
export function alarm(runs: RunsState): number {
  return runs.facilityMonths > 0 || runs.exceptionMonths > 0 ? 0 : runs.panic;
}

/**
 * The start of a month, once every bank's run has moved on: the alarm fades, and runs that began
 * this month at banks holding `begunShare` of the industry's deposits raise it. The emergency
 * facility counts a month down; closed, it may open while the alarm stands high, by a draw from
 * `rng` (none in a forecast, or in a month made to follow a given economy). Returns true in the
 * month it opens.
 */
export function stepAlarm(config: RunsConfig, runs: RunsState, begunShare: number, rng: Rng | null): boolean {
  const { contagion, facility } = config;
  runs.panic = Math.min(1, Math.max(runs.panic * contagion.persistence, begunShare / contagion.systemicShareOfDeposits));
  if (runs.facilityMonths > 0) {
    runs.facilityMonths -= 1;
    return false;
  }
  if (!rng || runs.panic < facility.opensAtPanic || !rng.chance(facility.chancePerMonth)) return false;
  runs.facilityMonths = facility.months;
  return true;
}

/** A month end: the economy's own measure of stress among banks (0 to 1) becomes alarm where it stands higher. */
export function noteMarketStress(config: RunsConfig, runs: RunsState, bankStress: number): void {
  runs.panic = Math.min(1, Math.max(runs.panic, config.contagion.marketStressShare * Math.max(0, bankStress)));
}

/** A bank's net income over its last twelve months, cents: a shorter record is brought to a year's pace. */
export function yearIncome(summaries: readonly { readonly netIncome: number }[]): number {
  const months = summaries.slice(-MONTHS_PER_YEAR);
  if (months.length === 0) return 0;
  return (months.reduce((sum, month) => sum + month.netIncome, 0) * MONTHS_PER_YEAR) / months.length;
}
