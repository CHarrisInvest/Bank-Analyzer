/**
 * The bank's premises (13 §6, §7; 05 §9): what is done with an office open (notice given and closed,
 * sold to another bank with its deposits, moved within its county, remodelled, a loan production
 * office converted to a branch), and the head office's space: grown as its people fill it, by
 * leasing more, or held to what the player orders, leased, bought or built. The player's own in
 * every mode until the branch network becomes a decision area of its own (Phase 7 stage 9; 7.P9),
 * when closing, selling or moving a branch and buying or building premises will still always ask
 * (26 §4; 7.P8).
 */
import { OFFICE_ACTIONS, TENURES, type OfficeAction, type Tenure } from '@denovo/config';
import type { ControlSet } from './types';

/** Something to do with an office open, by its id; how the space of an office moved is had (leased where left out). */
export interface OfficeActionOrder {
  readonly office: number;
  readonly action: OfficeAction;
  readonly tenure?: Tenure;
}

/** Space for the head office: seats leased, bought or built. */
export interface HeadOfficeOrder {
  readonly tenure: Tenure;
  readonly seats: number;
}

/** How the head office grows: leasing more as its people fill it, or held to what the player orders. */
export const HEAD_OFFICE_GROWTH = ['lease', 'hold'] as const;
export type HeadOfficeGrowth = (typeof HEAD_OFFICE_GROWTH)[number];

/** The most seats one order of space takes. */
const MOST_SEATS = 5_000;

export interface PremisesSettings {
  /** What to do with offices in the coming month; cleared when it resolves. */
  officeActions: OfficeActionOrder[];
  headOffice: HeadOfficeGrowth;
  /** Space for the head office to order in the coming month; cleared when it resolves. */
  headOfficeOrders: HeadOfficeOrder[];
}

export interface PremisesDecisions {
  readonly officeActions: readonly OfficeActionOrder[];
  readonly headOffice: HeadOfficeGrowth;
  readonly headOfficeOrders: readonly HeadOfficeOrder[];
}

export interface PremisesPatch {
  /** Replaces what is to be done with offices in the coming month. */
  readonly officeActions?: readonly OfficeActionOrder[];
  readonly headOffice?: HeadOfficeGrowth;
  /** Replaces the space ordered for the head office in the coming month. */
  readonly headOfficeOrders?: readonly HeadOfficeOrder[];
}

export const premisesControls: ControlSet<PremisesSettings, PremisesDecisions> = {
  defaults: () => ({ officeActions: [], headOffice: 'lease', headOfficeOrders: [] }),
  queued: ['officeActions', 'headOfficeOrders'],
  patch({ catalog, patch, next, offices, issues, whole }) {
    if (patch.headOffice !== undefined) {
      if (!(HEAD_OFFICE_GROWTH as readonly string[]).includes(patch.headOffice)) issues.push({ control: 'headOffice', code: 'unknown' });
      else next.headOffice = patch.headOffice;
    }
    if (patch.headOfficeOrders) {
      next.headOfficeOrders = [];
      patch.headOfficeOrders.forEach((order, i) => {
        if (!(TENURES as readonly string[]).includes(order.tenure)) issues.push({ control: `headOfficeOrders.${i}.tenure`, code: 'unknown' });
        else if (whole(`headOfficeOrders.${i}.seats`, order.seats, 1, MOST_SEATS)) next.headOfficeOrders.push({ tenure: order.tenure, seats: order.seats });
      });
    }
    if (!patch.officeActions) return;
    next.officeActions = [];
    // A bank that is not in the county markets has no office to act on but its main office, kept as it is.
    if (!offices && patch.officeActions.length > 0) issues.push({ control: 'officeActions', code: 'notAllowed' });
    const config = catalog.config.offices;
    let room = config.maxUnderWay - (offices?.underWay ?? 0) - next.offices.length;
    const named = new Set<number>();
    patch.officeActions.forEach((order, i) => {
      if (!offices) return;
      const control = `officeActions.${i}`;
      const office = offices.offices?.find((entry) => entry.id === order.office);
      if (!(OFFICE_ACTIONS as readonly string[]).includes(order.action)) return issues.push({ control: `${control}.action`, code: 'unknown' });
      if (!office || named.has(order.office)) return issues.push({ control: `${control}.office`, code: 'unknown' });
      named.add(order.office);
      const branch = office.kind !== 'lpo' && office.kind !== 'atm';
      const movable = office.kind !== 'atm';
      // Nothing more is done with an office under notice, being remodelled, moved or converted; the main office is never closed or sold.
      if (office.busy) return issues.push({ control, code: 'notAllowed' });
      switch (order.action) {
        case 'close':
          if (office.main) return issues.push({ control, code: 'notAllowed' });
          break;
        case 'sell':
          if (office.main || !branch || !office.buyer) return issues.push({ control, code: 'notAllowed' });
          break;
        case 'remodel':
          if (!movable) return issues.push({ control, code: 'notAllowed' });
          break;
        case 'relocate':
        case 'convert': {
          const kind = order.action === 'convert' ? 'branch' : office.kind;
          if (!movable || (order.action === 'convert' && office.kind !== 'lpo')) return issues.push({ control, code: 'notAllowed' });
          if (order.tenure !== undefined && (!(TENURES as readonly string[]).includes(order.tenure) || !config.kinds[kind].tenures[order.tenure] || order.action === 'convert')) return issues.push({ control: `${control}.tenure`, code: 'unknown' });
          if ((kind === 'branch' || branch) && !offices.branchesAllowed) return issues.push({ control, code: 'undercapitalized' });
          if (offices.restricted) return issues.push({ control, code: 'restricted' });
          if (room <= 0) return issues.push({ control, code: 'outOfRange', min: 0, max: 0 });
          room -= 1;
          break;
        }
      }
      next.officeActions.push({ office: order.office, action: order.action, ...(order.action === 'relocate' && order.tenure !== undefined && order.tenure !== 'lease' ? { tenure: order.tenure } : {}) });
      return undefined;
    });
  },
  // What is done with offices and the head office's space is the player's own in every mode.
  decide: ({ settings }) => ({ officeActions: settings.officeActions.map((order) => ({ ...order })), headOffice: settings.headOffice, headOfficeOrders: settings.headOfficeOrders.map((order) => ({ ...order })) }),
  changes({ next, previous, setting, changes }) {
    setting('corporate', 'headOffice.growth', previous.headOffice, next.headOffice, 'text');
    for (const order of next.headOfficeOrders) changes.push({ month: next.month, area: 'corporate', mode: 'manual', kind: 'action', control: `headOffice.${order.tenure}`, to: order.seats, unit: 'level' });
  },
};
