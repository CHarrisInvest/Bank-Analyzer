/**
 * The policy of deposit pricing beyond the funding rule (26_automation_and_delegation.md §2;
 * 08_deposits_funding_liquidity.md §3.1, §3.2): a posture for each kind of account, which is a
 * place in the range of rates the banks of the bank's counties pay, as their survey has it.
 */

/** A survey's range for a kind of account: the rates a tenth, half and nine tenths of the providers pay no more than. */
export interface SurveyRange {
  readonly p10: number;
  readonly median: number;
  readonly p90: number;
}

/** The rate at a place in a range: 0 its low end, 0.5 the middle bank's, 1 its high end; between them in proportion. */
export function rateAtPosition(range: SurveyRange, position: number): number {
  const at = Math.min(1, Math.max(0, position));
  return at <= 0.5 ? range.p10 + (range.median - range.p10) * (at / 0.5) : range.median + (range.p90 - range.median) * ((at - 0.5) / 0.5);
}

/**
 * What pricing at a place in the market's range adds to the survey's own figure for a kind of
 * account, which counts every bank by its balances (below zero: takes from it). Nothing where
 * the market has no range for the kind: a bank in no county market prices off the market's rate.
 */
export function postureShift(range: SurveyRange | undefined, surveyed: number | undefined, position: number): number {
  return range === undefined || surveyed === undefined ? 0 : rateAtPosition(range, position) - surveyed;
}
