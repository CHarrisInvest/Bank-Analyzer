import { cx } from './cx';
import styles from './Sparkline.module.css';

export interface SparklineProps {
  /** Values in time order; gaps (null) break the line. */
  readonly values: readonly (number | null)[];
  readonly width?: number;
  readonly height?: number;
  /** Draws a faint line at this value, such as zero or a limit. */
  readonly baseline?: number;
  /** A sentence describing the trend. Leave out when the figures beside it say the same thing. */
  readonly label?: string;
  readonly className?: string;
}

/** A word-sized line of recent history, with the latest point marked. */
export function Sparkline({ values, width = 72, height = 20, baseline, label, className }: SparklineProps) {
  const present = values.filter((v): v is number => v !== null && Number.isFinite(v));
  const inset = 2.5;
  let low = Math.min(...present, ...(baseline === undefined ? [] : [baseline]));
  let high = Math.max(...present, ...(baseline === undefined ? [] : [baseline]));
  if (present.length === 0) {
    low = 0;
    high = 1;
  } else if (low === high) {
    // A flat series sits mid-height instead of on the floor.
    low -= 1;
    high += 1;
  }
  const x = (i: number) => (values.length <= 1 ? width / 2 : inset + (i / (values.length - 1)) * (width - 2 * inset));
  const y = (v: number) => height - inset - ((v - low) / (high - low)) * (height - 2 * inset);
  let d = '';
  let pen = false;
  let last: { x: number; y: number } | null = null;
  values.forEach((v, i) => {
    if (v === null || !Number.isFinite(v)) {
      pen = false;
      return;
    }
    const point = { x: x(i), y: y(v) };
    d += `${pen ? 'L' : 'M'}${point.x.toFixed(1)} ${point.y.toFixed(1)}`;
    pen = true;
    last = point;
  });
  const end = last as { x: number; y: number } | null;
  return (
    <svg className={cx(styles.spark, className)} width={width} height={height} viewBox={`0 0 ${width} ${height}`} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      {baseline === undefined ? null : <line className={styles.baseline} x1={0} x2={width} y1={y(baseline)} y2={y(baseline)} />}
      {d ? <path className={styles.line} d={d} /> : null}
      {end ? <circle className={styles.end} cx={end.x} cy={end.y} r={2} /> : null}
    </svg>
  );
}
