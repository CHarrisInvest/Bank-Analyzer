import * as RadixTabs from '@radix-ui/react-tabs';
import type { ReactNode } from 'react';
import { cx } from './cx';
import styles from './Tabs.module.css';

export interface TabsProps {
  readonly value: string;
  readonly onValueChange: (value: string) => void;
  readonly className?: string;
  readonly children: ReactNode;
}

/** The sub-tab strip of a section. Arrow keys move between tabs; the panel follows the selection. */
export function Tabs({ value, onValueChange, className, children }: TabsProps) {
  return (
    <RadixTabs.Root value={value} onValueChange={onValueChange} className={cx(styles.root, className)}>
      {children}
    </RadixTabs.Root>
  );
}

export function TabList({ label, children }: { readonly label: string; readonly children: ReactNode }) {
  return (
    <RadixTabs.List aria-label={label} className={styles.list}>
      {children}
    </RadixTabs.List>
  );
}

export function Tab({ value, disabled, children }: { readonly value: string; readonly disabled?: boolean; readonly children: ReactNode }) {
  return (
    <RadixTabs.Trigger value={value} disabled={disabled} className={styles.tab}>
      {children}
    </RadixTabs.Trigger>
  );
}

export function TabPanel({ value, className, children }: { readonly value: string; readonly className?: string; readonly children: ReactNode }) {
  return (
    <RadixTabs.Content value={value} className={cx(styles.panel, className)}>
      {children}
    </RadixTabs.Content>
  );
}
