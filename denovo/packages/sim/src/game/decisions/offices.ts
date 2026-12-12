/** Offices to open. Never decided by a policy or a department head (26_automation_and_delegation.md §4). */
import { OFFICE_KINDS, TENURES, type OfficeKind, type Tenure } from '@denovo/config';
import type { ControlSet } from './types';

/** An office to open: where, which kind, and how its space is had (leased where left out). */
export interface OfficeOrder {
  /** Position of the county among the counties of the market data. */
  readonly county: number;
  readonly kind: OfficeKind;
  readonly tenure?: Tenure;
}

export interface OfficeSettings {
  /** Offices to start on in the coming month; cleared when it resolves. */
  offices: OfficeOrder[];
}

export interface OfficeDecisions {
  readonly offices: readonly OfficeOrder[];
}

export interface OfficePatch {
  /** Replaces the offices to start on in the coming month. */
  readonly offices?: readonly OfficeOrder[];
}

export const officeControls: ControlSet<OfficeSettings, OfficeDecisions> = {
  defaults: () => ({ offices: [] }),
  queued: ['offices'],
  patch({ catalog, patch, next, offices, issues, whole }) {
    if (!patch.offices) return;
    next.offices = [];
    // A bank that is not in the county markets has nowhere to open an office.
    if (!offices && patch.offices.length > 0) issues.push({ control: 'offices', code: 'notAllowed' });
    const room = catalog.config.offices.maxUnderWay - (offices?.underWay ?? 0);
    if (offices && patch.offices.length > room) issues.push({ control: 'offices', code: 'outOfRange', min: 0, max: Math.max(0, room) });
    patch.offices.forEach((order, i) => {
      if (!offices) return;
      const branch = order.kind !== 'lpo' && order.kind !== 'atm';
      if (!(OFFICE_KINDS as readonly string[]).includes(order.kind)) issues.push({ control: `offices.${i}.kind`, code: 'unknown' });
      // Each kind may be had only some ways: an in-store branch, a loan production office or an ATM site is leased.
      else if (order.tenure !== undefined && (!(TENURES as readonly string[]).includes(order.tenure) || !catalog.config.offices.kinds[order.kind].tenures[order.tenure])) issues.push({ control: `offices.${i}.tenure`, code: 'unknown' });
      else if (branch && !offices.branchesAllowed) issues.push({ control: `offices.${i}`, code: 'undercapitalized' });
      // A branch refused in a county waits before the bank applies for another there.
      else if (branch && offices.branchesWaiting?.includes(order.county)) issues.push({ control: `offices.${i}`, code: 'notAllowed' });
      else if (offices.restricted) issues.push({ control: `offices.${i}`, code: 'restricted' });
      else if (whole(`offices.${i}.county`, order.county, 0, offices.counties - 1)) next.offices.push({ county: order.county, kind: order.kind, ...(order.tenure !== undefined && order.tenure !== 'lease' ? { tenure: order.tenure } : {}) });
    });
  },
  // Opening an office is the player's own decision in every mode.
  decide: ({ settings }) => ({ offices: settings.offices.map((order) => ({ ...order })) }),
};
