/** The text of a figure somebody may type, wherever it is told: in its field and in the change list. No component, for the workers load what tells it. */

/**
 * A share as the text of a percent field: 0.125 as "12.5", 0.0945 as "9.45", with every decimal it has, so that `readPercent` reads back the same
 * share: what was typed, what is shown and what is compared are one value. Only the tail of the arithmetic is left out (0.07 as "7").
 * `least`: the decimals written though they are zeros.
 */
export function asPercent(value: number, least = 0): string {
  const text = String(Math.round(value * 1e12) / 1e10), decimals = text.split('.')[1]?.length ?? 0;
  return decimals < least ? Number(text).toFixed(least) : text;
}

/** The most decimals a figure somebody typed is taken to have. */
const MOST_TYPED = 6;
/**
 * The text of a field whose figure the game may have reckoned itself (what a rule ran a program at, taken back by hand), in the field's own unit:
 * with the decimals it has, or to the hundredth where it has more than anyone types. The field was changed where its text says another figure.
 */
export function asReckoned(value: number, least = 0): string {
  const text = asPercent(value / 100, least);
  return (text.split('.')[1]?.length ?? 0) > MOST_TYPED ? asPercent(Math.round(value * 100) / 10_000, least) : text;
}
