/**
 * The funding rule every bank's monthly pricing follows (14_ai_banks_and_competition.md §4.1):
 * a bank whose loans have outgrown its funding pays more for deposits and asks more on loans,
 * and one with funding to spare does the opposite, each moving part of the way every month.
 * The other banks measure the gap against where they started; the player's policies and
 * department heads measure it against a band the bank means to stay in
 * (26_automation_and_delegation.md §1: one set of decision policies for both).
 */

/** How far a bank's deposit rates answer to a funding gap. */
export interface DepositNeed {
  readonly maxPremium: number;
  readonly perLoanToDepositGap: number;
  readonly adjustmentPerMonth: number;
}

/** How far a bank's loan pricing answers to a funding gap, in dispersions of loan rates. */
export interface LendingNeed {
  readonly maxPosture: number;
  readonly perLoanToDepositGap: number;
  readonly adjustmentPerMonth: number;
}

/** What a bank with this gap means to add to (or take off) what it offers on deposits. */
export function premiumWanted(need: DepositNeed, gap: number): number {
  return Math.min(need.maxPremium, Math.max(-need.maxPremium, need.perLoanToDepositGap * gap));
}

/** How many dispersions dearer (or cheaper) than before a bank with this gap means to price its loans. */
export function postureWanted(lending: LendingNeed, gap: number): number {
  return Math.min(lending.maxPosture, Math.max(-lending.maxPosture, lending.perLoanToDepositGap * gap));
}

/** A month's move from where a bank stood toward where it means to be. */
export function moveToward(from: number, wanted: number, adjustmentPerMonth: number): number {
  return from + (wanted - from) * adjustmentPerMonth;
}

/** A band a ratio is meant to stay in. */
export interface Band {
  readonly low: number;
  readonly high: number;
}

/** How far a ratio is outside its band: above it positive, below it negative, inside it nothing. Nothing where there is no ratio yet. */
export function bandGap(ratio: number | null, band: Band): number {
  if (ratio === null) return 0;
  if (ratio > band.high) return ratio - band.high;
  if (ratio < band.low) return ratio - band.low;
  return 0;
}
