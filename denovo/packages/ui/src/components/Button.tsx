import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import styles from './Button.module.css';
import { cx } from './cx';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** `primary` is the brass action: at most one per view. */
  readonly variant?: 'primary' | 'secondary' | 'quiet';
  /** An icon before the label, or alone with `aria-label`. */
  readonly icon?: ReactNode;
}

/** Labels say what happens: "Open branch", "Submit bid" (19_ui_ux_spec.md §10). */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({ variant = 'secondary', icon, className, children, type = 'button', ...rest }, ref) {
  return (
    <button ref={ref} type={type} className={cx(styles.button, styles[variant], !children && styles.iconOnly, className)} {...rest}>
      {icon}
      {children ? <span className={styles.label}>{children}</span> : null}
    </button>
  );
});
