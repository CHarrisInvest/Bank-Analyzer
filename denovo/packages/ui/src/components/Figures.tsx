import type { ReactNode } from 'react';
import { cx } from './cx';
import styles from './Figures.module.css';

export interface FiguresProps {
  /** Names the list for screen readers when no heading sits directly above it. */
  readonly label?: string;
  readonly className?: string;
  readonly children: ReactNode;
}

/**
 * Figures set out like lines of a ledger: label, amount, then whatever explains it (a plan
 * figure, a change, a sparkline). The dashboard's alternative to a grid of cards.
 */
export function Figures({ label, className, children }: FiguresProps) {
  return (
    <dl className={cx(styles.list, className)} aria-label={label}>
      {children}
    </dl>
  );
}

export interface FigureProps {
  readonly label: string;
  /** The formatted amount. */
  readonly value: string;
  /** The amount at full precision, shown on hover. */
  readonly title?: string;
  /** Context to the right: a comparison, a `Delta`, a `Sparkline`. */
  readonly children?: ReactNode;
}

export function Figure({ label, value, title, children }: FigureProps) {
  return (
    <div className={styles.row}>
      <dt className={styles.label}>{label}</dt>
      <dd className={styles.value} title={title}>
        {value}
      </dd>
      <dd className={styles.context}>{children}</dd>
    </div>
  );
}
