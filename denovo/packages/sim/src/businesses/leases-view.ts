/**
 * Equipment leasing as its own page shows it (12 §4.3; Stage 35, E6): the terms its leases are signed on, who brings them, how full its
 * people are, when leases end and what the equipment is counted on to be worth then, and what stands against each order. Every
 * figure is the desk's own record. Reads alone; money in cents.
 */
import type { BusinessCase, LeaseContract, LeaseOrder } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { MONTHS_PER_YEAR } from '../core/time';
import type { GameState } from '../game/state';
import { GROUP_HELD, groupHeld } from './credit-cause';
import { leaseBar } from './equipment';
import { KEPT_MONTHS } from './service-view';

export interface LeaseMonth {
  readonly month: number;
  /** Left of what the bank put into its leases, with equipment given back and not sold; how many; and what of it is counted on at their ends. */
  readonly invested: number;
  readonly leases: number;
  readonly residual: number;
  readonly behind: number;
  readonly asked: number;
  readonly signed: number;
  /** Won and not signed, for want of people, cash or room. */
  readonly left: number;
  readonly disputed: number;
  readonly fromVendor: number;
  /** Of what its people could sign, the part they did. */
  readonly used: number;
  readonly interest: number;
  /** Equipment bought by its user or given back at the end, leases carried on, and what selling returned equipment brought over what it stood at. */
  readonly bought: number;
  readonly returned: number;
  readonly renewed: number;
  readonly resale: number;
  readonly written: number;
  readonly recovered: number;
  readonly provision: number;
  readonly commission: number;
  readonly people: number;
  readonly running: number;
}
export interface LeasesView {
  readonly family: 'leases';
  readonly id: number;
  readonly winding: boolean;
  readonly contract: LeaseContract;
  readonly policy: NonNullable<LeaseOrder['policy']>;
  /** Room for new leases last month, by number, and why there was none. */
  readonly room: number;
  readonly reason: string;
  readonly seats: number;
  readonly support: number;
  readonly successor: string | null;
  /** Leases by the year they end in, counted from the month to be played: how many, what is left in them, and what the equipment is counted on to be worth. */
  readonly ends: readonly { readonly from: number; readonly leases: number; readonly invested: number; readonly residual: number }[];
  /** Given back and not sold yet. */
  readonly waiting: number;
  readonly behind: number;
  readonly termsClosed: string | null;
  readonly handoverClosed: string | null;
  readonly months: readonly LeaseMonth[];
}

export function leasesDetail(c: Catalog, s: GameState, b: BusinessCase): LeasesView | null {
  const d = s.entityBooks?.leases?.find((x) => x.id === b.id), t = b.terms.lease, q = c.config.equipment, month = s.meta.monthIndex;
  if (!d || !t) return null;
  const last = d.history.at(-1), years = new Map<number, { leases: number; invested: number; residual: number }>();
  for (const x of d.cohorts) {
    const year = Math.floor(Math.max(0, x.remaining - 1) / MONTHS_PER_YEAR), row = years.get(year) ?? { leases: 0, invested: 0, residual: 0 };
    years.set(year, { leases: row.leases + x.units, invested: row.invested + x.investment, residual: row.residual + x.residual });
  }
  return {
    family: 'leases', id: b.id, winding: d.exit !== undefined || b.status === 'runoff', contract: t, policy: { ...(d.pending?.policy ?? d.policy) }, room: last?.capacity ?? 0, reason: last?.reason === 'Capital or house limit' && groupHeld(s) && s.bank.capital?.wellCapitalized && !s.bank.capital.deNovoLeverageShortfall ? GROUP_HELD : (last?.reason ?? ''), seats: d.seats, support: last?.support ?? 0, successor: d.transfer?.successor?.name ?? null,
    ends: [...years].sort(([a], [z]) => a - z).map(([year, row]) => ({ from: month + year * MONTHS_PER_YEAR, ...row })), waiting: last?.returned ?? 0, behind: last?.late ?? 0,
    termsClosed: leaseBar(s, d, { policy: d.policy }), handoverClosed: leaseBar(s, d, { successor: { name: 'another', approved: true, acceptsArrears: true } }),
    months: d.history.slice(-KEPT_MONTHS).map((h): LeaseMonth => {
      const people = h.seats * q.producerCost * (d.exit === h.month ? 2 : 1) + h.support * q.supportCost;
      return {
        month: h.month, invested: h.stock, leases: h.files, residual: h.residual, behind: h.late, asked: h.applications, signed: h.opened, left: h.queue, disputed: h.disputed, fromVendor: h.vendor, used: h.utilization, interest: h.interest + h.penalty, bought: h.purchase, returned: h.returned, renewed: h.renewed, resale: h.gain,
        written: h.chargeOff, recovered: h.recovered, provision: h.provision, commission: h.commission, people, running: h.cost - h.commission - people,
      };
    }),
  };
}
