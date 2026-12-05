import { useMemo } from 'react';
import { sealGeometry, type SealDetail } from './geometry';
import styles from './Seal.module.css';

export interface SealProps {
  /** The bank's charter number: the seal's seed. */
  readonly charter: number | string;
  /** Rendered width and height, px. */
  readonly size: number;
  /** Accessible name, such as "Seal of Juniper Ridge Bank". Leave out when the name is beside it. */
  readonly label?: string;
  /** Defaults by size: the simplified mark under 64 px, the full engraving above. */
  readonly detail?: SealDetail;
  readonly className?: string;
}

/** The bank's guilloché seal, drawn in the accent color (or the current text color via `className`). */
export function Seal({ charter, size, label, detail, className }: SealProps) {
  const level = detail ?? (size < 64 ? 'mark' : 'full');
  const geometry = useMemo(() => sealGeometry(charter, level), [charter, level]);
  // Strokes stay a constant width on screen whatever the size.
  const base = level === 'mark' ? (size < 24 ? 1 : size < 40 ? 1.25 : 1.5) : Math.max(0.5, Math.min(0.9, size / 420));
  return (
    <svg
      className={className ? `${styles.seal} ${className}` : styles.seal}
      width={size}
      height={size}
      viewBox="-100 -100 200 200"
      fill="none"
      stroke="currentColor"
      strokeLinejoin="round"
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      {geometry.rings.map((ring) => (
        <circle key={ring.r} r={ring.r} strokeWidth={base * ring.weight} vectorEffect="non-scaling-stroke" />
      ))}
      {geometry.paths.map((path, i) => (
        <path key={i} d={path.d} strokeWidth={base * path.weight} opacity={path.opacity} vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  );
}
