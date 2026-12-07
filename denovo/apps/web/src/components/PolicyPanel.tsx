import { Panel } from '@denovo/ui';
import type { ReactNode } from 'react';
import table from '../screens/decision-table.module.css';
import type { WhoDecides } from '../state/use-decision';

/** The panel in which the player sets an area's policy: there only while the mode on screen is Policy. */
export function PolicyPanel({ who, title = 'Your policy', children }: { readonly who: WhoDecides; readonly title?: string; readonly children: ReactNode }) {
  return who.mode === 'policy' ? <Panel title={title}>{children}</Panel> : null;
}

/** A line on what an area's policy or department head is doing now. Nothing where there is nothing to say. */
export function RuleStatus({ children }: { readonly children: ReactNode }) {
  return children === null || children === undefined || children === false ? null : <p className={table.muted}>{children}</p>;
}
