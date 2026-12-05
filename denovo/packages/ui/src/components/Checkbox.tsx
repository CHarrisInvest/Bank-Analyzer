import * as RadixCheckbox from '@radix-ui/react-checkbox';
import { useId, type ReactNode } from 'react';
import styles from './Checkbox.module.css';
import { CheckIcon } from './icons';

export interface CheckboxProps {
  readonly checked: boolean;
  readonly onCheckedChange: (checked: boolean) => void;
  readonly label: ReactNode;
  readonly disabled?: boolean;
}

export function Checkbox({ checked, onCheckedChange, label, disabled }: CheckboxProps) {
  const id = useId();
  return (
    <span className={styles.row} data-disabled={disabled ? '' : undefined}>
      <RadixCheckbox.Root id={id} className={styles.box} checked={checked} onCheckedChange={(state) => onCheckedChange(state === true)} {...(disabled ? { disabled } : {})}>
        <RadixCheckbox.Indicator className={styles.mark}>
          <CheckIcon size={12} />
        </RadixCheckbox.Indicator>
      </RadixCheckbox.Root>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
    </span>
  );
}
