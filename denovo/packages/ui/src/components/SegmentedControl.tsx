import { useId } from 'react';
import styles from './SegmentedControl.module.css';

export interface SegmentedControlProps<V extends string> {
  /** Names the group for screen readers. */
  readonly label: string;
  readonly value: V;
  readonly onValueChange: (value: V) => void;
  readonly options: readonly { readonly value: V; readonly label: string }[];
}

/** A choice among two to four options that are all worth seeing at once. Arrow keys move the selection. */
export function SegmentedControl<V extends string>({ label, value, onValueChange, options }: SegmentedControlProps<V>) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label={label} className={styles.group}>
      {options.map((option) => (
        <label key={option.value} className={styles.option}>
          <input type="radio" className={styles.input} name={name} value={option.value} checked={option.value === value} onChange={() => onValueChange(option.value)} />
          <span className={styles.face}>{option.label}</span>
        </label>
      ))}
    </div>
  );
}
