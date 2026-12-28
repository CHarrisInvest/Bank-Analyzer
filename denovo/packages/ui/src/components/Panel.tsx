import { useId, type ReactNode } from 'react';
import { cx } from './cx';
import { Under, useHeadingLevel } from './HeadingLevel';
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

/** A ruled region of the page, headed at the level it stands at. Panels sit side by side separated by ledger rules, not shadows. */
export function Panel({ title, actions, flush, className, children }: PanelProps) {
  const id = useId();
  const Title = `h${useHeadingLevel()}` as const;
  return (
    <section className={cx(styles.panel, className)} aria-labelledby={title ? id : undefined}>
      {title || actions ? (
        <header className={styles.header}>
          {title ? (
            <Title id={id} className={styles.title}>
              {title}
            </Title>
          ) : (
            <span />
          )}
          {actions ? <div className={styles.actions}>{actions}</div> : null}
        </header>
      ) : null}
      <div className={cx(styles.body, flush && styles.flush)}>{title ? <Under>{children}</Under> : children}</div>
    </section>
  );
}
