import { useId, type ReactNode } from 'react';
import { cx } from './cx';
import styles from './Panel.module.css';

export interface PanelProps {
  readonly title?: string;
  /** Controls at the right of the title. */
  readonly actions?: ReactNode;
  /** No padding round the content, for a table that runs edge to edge. */
  readonly flush?: boolean;
  readonly className?: string;
  readonly children: ReactNode;
}

/** A ruled region of the page. Panels sit side by side separated by ledger rules, not shadows. */
export function Panel({ title, actions, flush, className, children }: PanelProps) {
  const id = useId();
  return (
    <section className={cx(styles.panel, className)} aria-labelledby={title ? id : undefined}>
      {title || actions ? (
        <header className={styles.header}>
          {title ? (
            <h3 id={id} className={styles.title}>
              {title}
            </h3>
          ) : (
            <span />
          )}
          {actions ? <div className={styles.actions}>{actions}</div> : null}
        </header>
      ) : null}
      <div className={cx(styles.body, flush && styles.flush)}>{children}</div>
    </section>
  );
}
