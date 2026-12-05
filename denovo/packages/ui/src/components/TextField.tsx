import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react';
import { cx } from './cx';
import styles from './TextField.module.css';

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'prefix' | 'size'> {
  /** A unit or icon before the value, such as "$". */
  readonly prefix?: ReactNode;
  /** A unit after the value, such as "%" or "bps". */
  readonly suffix?: ReactNode;
  /** Right-align the value, for amounts and rates. */
  readonly numeric?: boolean;
}

/** A one-line text input. Pair it with `Field` for its label. */
export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField({ prefix, suffix, numeric, className, type = 'text', ...rest }, ref) {
  return (
    <span className={cx(styles.wrap, className)} data-invalid={rest['aria-invalid'] ? '' : undefined} data-disabled={rest.disabled ? '' : undefined}>
      {prefix ? <span className={styles.affix}>{prefix}</span> : null}
      <input ref={ref} type={type} className={cx(styles.input, numeric && styles.numeric)} {...(numeric ? { inputMode: 'decimal' as const } : {})} {...rest} />
      {suffix ? <span className={styles.affix}>{suffix}</span> : null}
    </span>
  );
});
