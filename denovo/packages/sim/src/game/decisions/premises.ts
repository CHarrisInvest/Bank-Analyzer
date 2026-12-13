/**
 * The bank's premises (13 §6, §7; 05 §9): what is done with an office open (notice given and closed,
 * sold to another bank with its deposits, moved within its county, remodelled, a loan production
 * office converted to a branch), and the head office's space: grown as its people fill it, by
 * leasing more, or held to what the player orders, leased, bought or built.
 *
 * The branch network is a decision area (26 §1-§2; 7.P9). Closing, selling and moving an office,
 * converting one and buying or building premises always ask (26 §4; 7.P8): they are the player's in
 * every mode, as opening one is (`offices.ts`). In Policy and under a department head the rule
 * remodels an office worn under its level and flags the branches that contribute too little
 * (`agents/network-policy.ts`); the head office grows by lease under a department head, as the player
 * sets it in Policy.
 */
import { OFFICE_ACTIONS, TENURES, type ControlMode, type OfficeAction, type Tenure } from '@denovo/config';
import { officesToRemodel, type NetworkRule } from '../../agents/network-policy';
import type { Catalog } from '../../bank/catalog';
import type { PlayerSettings } from './index';
import type { ControlSet } from './types';

/** Something to do with an office open, by its id; how the space of an office moved is had (leased where left out). */
export interface OfficeActionOrder {
  readonly office: number;
  readonly action: OfficeAction;
  readonly tenure?: Tenure;
  /** A remodel the network's rule ordered: the office's appeal against new, and the level it is remodelled at. */
  readonly ruled?: { readonly condition: number; readonly limit: number };
}

/** The least a branch should contribute and the level an office is remodelled at: the player's in Policy, the house's when Delegated. */
export function networkRuleOf(catalog: Catalog, mode: ControlMode, settings: Pick<PlayerSettings, 'networkPolicy'>): NetworkRule {
  const house = catalog.config.policies.branchNetwork.house;
  return mode === 'policy' ? settings.networkPolicy : { minimumContribution: house.minimumContribution, remodelAt: house.remodelAt };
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
  /** Policy mode (26 §2): the least a branch should contribute a year after transfer pricing (dollars), and the share of new an office's appeal falls to before it is remodelled (0: never). */
  networkPolicy: NetworkRule;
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
  /** The network's policy: only what is named changes. */
  readonly networkPolicy?: Partial<Readonly<NetworkRule>>;
}

export const premisesControls: ControlSet<PremisesSettings, PremisesDecisions> = {
  defaults: (catalog) => {
    const house = catalog.config.policies.branchNetwork.house;
    return { officeActions: [], headOffice: 'lease', headOfficeOrders: [], networkPolicy: { minimumContribution: house.minimumContribution, remodelAt: house.remodelAt } };
  },
  queued: ['officeActions', 'headOfficeOrders'],
  patch({ catalog, patch, next, offices, issues, whole, inRange }) {
    const rule = patch.networkPolicy;
    const limits = catalog.config.policies.branchNetwork;
    if (rule?.minimumContribution !== undefined && inRange('networkPolicy.minimumContribution', rule.minimumContribution, limits.lowestContribution, limits.highestContribution)) next.networkPolicy.minimumContribution = rule.minimumContribution;
    if (rule?.remodelAt !== undefined && inRange('networkPolicy.remodelAt', rule.remodelAt, 0, 1)) next.networkPolicy.remodelAt = rule.remodelAt;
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
  // What the player orders done with offices and the head office's space is theirs in every mode; the rule adds its remodels, and a department head grows the head office by lease.
  decide: ({ catalog, settings, network }) => {
    const mode = settings.modes.branchNetwork;
    const own = settings.officeActions.map((order) => ({ ...order }));
    const orders = settings.headOfficeOrders.map((order) => ({ ...order }));
    if (mode === 'manual') return { officeActions: own, headOffice: settings.headOffice, headOfficeOrders: orders };
    const rule = networkRuleOf(catalog, mode, settings);
    const condition = new Map((network?.offices ?? []).map((office) => [office.id, office.condition]));
    const remodels = officesToRemodel(rule, network, own.map((order) => order.office)).map((office): OfficeActionOrder => ({ office, action: 'remodel', ruled: { condition: condition.get(office) ?? 1, limit: rule.remodelAt } }));
    return { officeActions: [...own, ...remodels], headOffice: mode === 'delegated' ? catalog.config.policies.branchNetwork.house.headOffice : settings.headOffice, headOfficeOrders: orders };
  },
  // The head office's growth is the player's own, or the department head's in the month it took charge; space ordered is the player's in every mode. What is done with offices is told as it is done (`network.ts`).
  changes({ next, previous, handed, changes }) {
    handed('branchNetwork', 'headOffice.growth', previous.headOffice, next.headOffice, 'text');
    for (const order of next.headOfficeOrders) changes.push({ month: next.month, area: 'branchNetwork', mode: 'manual', kind: 'action', control: `headOffice.${order.tenure}`, to: order.seats, unit: 'level' });
  },
  // Taking the network back by hand starts from how the head office was growing (26 §1: no reset).
  takeBack({ patch, settings, last, taken }) {
    if (taken('branchNetwork') && patch.headOffice === undefined) settings.headOffice = last.headOffice;
  },
};
