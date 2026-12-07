import { Field, TextField } from '@denovo/ui';
import type { ReactNode } from 'react';

/** A share as the text of a percent field: 0.125 as "12.5". */
export const asPercent = (value: number) => String(Math.round(value * 1000) / 10);

/**
 * What a field of percent holds, as a share: "12.5" as 0.125. Null where it is not a number, or
 * is outside `range` (given in percent, both ends allowed).
 */
export function readPercent(text: string, range?: { readonly min: number; readonly max: number }): number | null {
  const value = Number(text);
  if (text.trim() === '' || !Number.isFinite(value)) return null;
  return range && (value < range.min || value > range.max) ? null : value / 100;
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
