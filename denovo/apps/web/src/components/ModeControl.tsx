import type { ControlMode } from '@denovo/config';
import { SegmentedControl } from '@denovo/ui';
import styles from './ModeControl.module.css';

const OPTIONS = [
  { value: 'manual', label: 'Manual' },
  { value: 'policy', label: 'Policy' },
  { value: 'delegated', label: 'Delegated' },
] as const;

/** Who decides an area each month, with a sentence on what the chosen mode does here. */
export function ModeControl({ area, saved, value, onChange, notes, onFocus }: { readonly area: string; readonly saved: ControlMode; readonly value: ControlMode; readonly onChange: (mode: ControlMode) => void; readonly notes: Record<ControlMode, string>; readonly onFocus?: () => void }) {
  return (
    <div className={styles.mode} onFocus={onFocus}>
      <span className={styles.label}>Decided by</span>
      <SegmentedControl label={`Who decides ${area}`} value={value} onValueChange={onChange} options={OPTIONS} />
      <p className={styles.note}>{saved !== value ? <strong>{OPTIONS.find(option => option.value === saved)?.label} remains in force. Proposed change — </strong> : null}{notes[value]}</p>
    </div>
  );
}
