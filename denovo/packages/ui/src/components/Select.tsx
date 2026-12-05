import * as RadixSelect from '@radix-ui/react-select';
import { cx } from './cx';
import { CheckIcon, ChevronDownIcon } from './icons';
import styles from './Select.module.css';

export interface SelectOption<V extends string> {
  readonly value: V;
  readonly label: string;
  readonly disabled?: boolean;
}

export interface SelectProps<V extends string> {
  readonly value: V;
  readonly onValueChange: (value: V) => void;
  readonly options: readonly SelectOption<V>[];
  /** Supplied by `Field`, or set `aria-label` when there is no visible label. */
  readonly id?: string;
  readonly 'aria-label'?: string;
  readonly 'aria-describedby'?: string;
  readonly disabled?: boolean;
  readonly className?: string;
}

/** A single choice from a short list. Type to jump to an option; arrow keys move. */
export function Select<V extends string>({ value, onValueChange, options, id, disabled, className, ...aria }: SelectProps<V>) {
  return (
    <RadixSelect.Root value={value} onValueChange={(next) => onValueChange(next as V)} {...(disabled ? { disabled } : {})}>
      <RadixSelect.Trigger id={id} className={cx(styles.trigger, className)} {...aria}>
        <RadixSelect.Value />
        <RadixSelect.Icon className={styles.chevron}>
          <ChevronDownIcon />
        </RadixSelect.Icon>
      </RadixSelect.Trigger>
      <RadixSelect.Portal>
        <RadixSelect.Content position="popper" sideOffset={4} collisionPadding={8} className={styles.content}>
          <RadixSelect.Viewport>
            {options.map((option) => (
              <RadixSelect.Item key={option.value} value={option.value} className={styles.item} {...(option.disabled ? { disabled: true } : {})}>
                <span className={styles.check}>
                  <RadixSelect.ItemIndicator>
                    <CheckIcon size={14} />
                  </RadixSelect.ItemIndicator>
                </span>
                <RadixSelect.ItemText>{option.label}</RadixSelect.ItemText>
              </RadixSelect.Item>
            ))}
          </RadixSelect.Viewport>
        </RadixSelect.Content>
      </RadixSelect.Portal>
    </RadixSelect.Root>
  );
}
