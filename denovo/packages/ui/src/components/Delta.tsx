import { directionOf } from '../format/format';
import { cx } from './cx';
import styles from './Delta.module.css';
import { ArrowDownIcon, ArrowUpIcon, FlatIcon } from './icons';

export interface DeltaProps {
  /** The change itself; its sign picks the arrow. */
  readonly value: number | null | undefined;
  /** The change as text, usually formatted with `signed: true`. */
  readonly text: string;
  /** Which direction is good news. `none` leaves the change uncolored (a balance that simply moved). */
  readonly good?: 'up' | 'down' | 'none';
  readonly className?: string;
}

/** A change with its direction shown by an arrow and a sign as well as by color. */
export function Delta({ value, text, good = 'up', className }: DeltaProps) {
  const direction = directionOf(value);
  const tone = direction === 'flat' || good === 'none' ? 'neutral' : direction === good ? 'positive' : 'negative';
  const Arrow = direction === 'up' ? ArrowUpIcon : direction === 'down' ? ArrowDownIcon : FlatIcon;
  return (
    <span className={cx(styles.delta, styles[tone], className)}>
      <Arrow size={12} />
      {text}
    </span>
  );
}
