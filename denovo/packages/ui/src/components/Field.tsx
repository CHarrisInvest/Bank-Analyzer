import { useId, type ReactNode } from 'react';
import styles from './Field.module.css';

/** What `Field` hands to its control so the label, hint and error are announced with it. */
export interface FieldControlProps {
  readonly id: string;
  readonly 'aria-describedby'?: string;
  readonly 'aria-invalid'?: true;
}

export interface FieldProps {
  readonly label: string;
  /** What the control is, in one plain sentence (19_ui_ux_spec.md §6). */
  readonly hint?: ReactNode;
  /** What is wrong and how to fix it. */
  readonly error?: string | undefined;
  readonly children: (control: FieldControlProps) => ReactNode;
}

/** A labeled control with its explanation and any error. */
export function Field({ label, hint, error, children }: FieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ');
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      {children({ id, ...(describedBy ? { 'aria-describedby': describedBy } : {}), ...(error ? { 'aria-invalid': true } : {}) })}
      {hint ? (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
