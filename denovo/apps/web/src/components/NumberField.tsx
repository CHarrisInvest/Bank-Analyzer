import { Field, TextField } from '@denovo/ui';
import type { ReactNode } from 'react';
import { asPercent, asReckoned } from '../typed-figures';

export { asPercent, asReckoned };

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
