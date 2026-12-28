import { Field, TextField } from '@denovo/ui';
import type { ReactNode } from 'react';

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
/** The share such a field of percent holds: the one in force, with all its decimals, while the field still says it. */
export const heldShare = (typed: number | null, inForce: number): number | null => (typed !== null && asReckoned(typed * 100) === asReckoned(inForce * 100) ? inForce : typed);

/**
 * What a field of percent holds, as a share: "12.5" as 0.125. Null where it is not a number, or
 * is outside `range` (given in percent, both ends allowed).
 */
export function readPercent(text: string, range?: { readonly min: number; readonly max: number }): number | null {
  const value = Number(text);
  if (text.trim() === '' || !Number.isFinite(value)) return null;
  // The ends are shares times a hundred, with a tail of their own: 0.07 comes to a little over 7.
  return range && (value < range.min - 1e-9 || value > range.max + 1e-9) ? null : value / 100;
}

export interface NumberFieldProps {
  readonly label: string;
  readonly hint?: ReactNode;
  /** What is wrong with what is typed and how to fix it. */
  readonly error?: string | undefined;
  /** The text as typed: a draft keeps the text, so that a half-typed figure is not rewritten under the player's hands. */
  readonly value: string;
  readonly onChange: (text: string) => void;
  /** The unit after the figure, such as "%" or "bps". */
  readonly suffix?: ReactNode;
  readonly prefix?: ReactNode;
  /** `numeric` for whole numbers. */
  readonly inputMode?: 'decimal' | 'numeric';
}

/** A labeled field for a figure that is typed, with its explanation and any error. */
export function NumberField({ label, hint, error, value, onChange, suffix, prefix, inputMode = 'decimal' }: NumberFieldProps) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(control) => <TextField {...control} numeric {...(prefix !== undefined ? { prefix } : {})} {...(suffix !== undefined ? { suffix } : {})} inputMode={inputMode} value={value} onChange={(e) => onChange(e.target.value)} />}
    </Field>
  );
}
