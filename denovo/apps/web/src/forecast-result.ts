import type { ForecastOutcome } from '@denovo/sim';

/** Months here are relative to the forecast origin, starting at one. */
export function forecastResult(path: ForecastOutcome): string {
  if (!path.failure) return `stays open for ${path.requestedMonths} months`;
  const cause = path.failure.reason === 'capital' ? 'capital' : 'cash';
  return `closes in month ${path.simulatedMonths} for lack of ${cause}`;
}

export function changeInClosure(base: ForecastOutcome, changed: ForecastOutcome): string {
  if (!base.failure) return changed.failure ? 'The change introduces a closure.' : 'Both paths stay open.';
  if (!changed.failure) return 'The change avoids closure within the forecast.';
  if (base.failure.month === changed.failure.month) return 'Both paths close in the same month.';
  return base.failure.month > changed.failure.month ? 'The change brings closure forward.' : 'The change delays closure.';
}
