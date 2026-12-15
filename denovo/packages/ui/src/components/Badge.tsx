import { cx } from './cx';
import styles from './Badge.module.css';

const MODES = {
  manual: { letter: 'M', name: 'Manual: you make each decision' },
  policy: { letter: 'P', name: 'Policy: your rules decide' },
  delegated: { letter: 'D', name: 'Delegated: your managers decide' },
} as const;
export type ControlModeName = keyof typeof MODES;

/** The control mode of a decision area, as one letter (26_automation_and_delegation.md). */
export function ModeBadge({ mode, area, className }: { readonly area?: string; readonly mode: ControlModeName; readonly className?: string }) {
  const { letter, name } = MODES[mode];
  const label = area ? `${area} — ${name}` : name;
  return (
    <span className={cx(styles.mode, className)} data-mode={mode} role="img" aria-label={label} title={label}>
      {letter}
    </span>
  );
}

export interface CountBadgeProps {
  readonly count: number;
  /** What is being counted, for screen readers: "3 unread messages". */
  readonly label: string;
  readonly className?: string;
}

/** A count of things that need action. Renders nothing at zero. */
export function CountBadge({ count, label, className }: CountBadgeProps) {
  if (count <= 0) return null;
  return (
    <span className={cx(styles.count, className)} role="img" aria-label={label}>
      {count > 99 ? '99+' : count}
    </span>
  );
}
