/**
 * Loans on the bank's ledger that stand in no cohort and among no desk's positions: the leases of its own desks, and the loans behind a
 * securitization it kept on its books. Whatever adds up the bank's loans, those behind, their losses or the allowance adds these, once
 * (`credit-views.ts`, `workouts.ts`, `history.ts` and the rest). A company the group owns keeps its own on its own books: a view that takes
 * in those books adds `companyCredit`.
 */
import { leafOf } from '../accounting/coa';
import { periodRecord } from '../accounting/ledger';
import type { Catalog } from '../bank/catalog';
import { grossLoans } from '../bank/measures';
import type { GameState } from '../game/state';
import { corporationFigures } from './community';
import type { LeaseDesk } from './equipment';
import { exposure } from './trust-pool';

/** Cents. A lease is late at 30 and 60 days, and off accrual at 90. A trust reports its late loans in one figure, most of them a month or two behind: they are read as 30 days late, as the statements read them, and those that go no further are written off within it. */
export interface HeldApart {
  readonly product: number;
  readonly balance: number;
  readonly days30: number;
  readonly days60: number;
  readonly nonaccrual: number;
  readonly allowance: number;
  readonly provision: number;
  readonly chargedOff: number;
  readonly recovered: number;
}

/** One row for each lease book and each kept pool; flows are those of `month`, the month being closed or the last one closed. */
export function heldApart(catalog: Catalog, state: GameState, month: number): HeldApart[] {
  const out: HeldApart[] = [], at = (id: string) => catalog.loans.findIndex((p) => p.id === id);
  const { bank, entityBooks: books } = state, leases = bank.loans.equipment;
  if (leases) {
    const desks = books?.leases?.filter((d) => !books.children.some((x) => x.scope === d.id)) ?? [];
    const late = (stage: number) => desks.reduce((n, d) => n + d.cohorts.reduce((m, x) => m + Number(x.late[stage]), 0), 0);
    const sum = (key: 'chargeOff' | 'recovered' | 'provision') => desks.reduce((n, d) => n + (d.history.at(-1)?.[key] ?? 0), 0);
    out.push({ product: at('equipment_lease'), balance: leases.investment, days30: late(0), days60: late(1), nonaccrual: late(2), allowance: leases.acl, provision: sum('provision'), chargedOff: sum('chargeOff'), recovered: sum('recovered') });
  }
  for (const d of books?.trusts ?? []) {
    const h = d.history.at(-1);
    if (!h || h.month !== month) continue;
    const add = (product: string, balance: number, allowance: number, late: number, provision: number, chargedOff = 0, recovered = 0) =>
      out.push({ product: at(product), balance, days30: late, days60: 0, nonaccrual: 0, allowance, provision, chargedOff, recovered });
    const placed = h.placed?.result.pool;
    if (placed && !placed.sale) add(placed.t.product, exposure(placed).balance, placed.acl, 0, placed.acl);
    for (const { flow } of h.receipts) if (!flow.pool.sale)
      add(flow.pool.t.product, exposure(flow.pool).balance, flow.pool.acl, flow.pool.late, flow.provision, flow.f.defaults, flow.f.recovery);
  }
  return out;
}

/** The same loans by product at the last close, cents, added to `out`. */
export function addHeldApart(catalog: Catalog, bank: GameState['bank'], out: Float64Array): void {
  const add = (id: string, amount: number) => { if (amount) { const p = catalog.loans.findIndex((x) => x.id === id); out[p] = (out[p] as number) + amount; } };
  add('equipment_lease', bank.loans.equipment?.investment ?? 0);
  for (const x of bank.trustPositions ?? []) add(x.product, x.loan);
}

/** A lease book at any close still kept. A lease in its third month behind is written off in the next, so each stage follows from the months about it; the last close is read off the leases themselves. */
function leasesAt(desk: LeaseDesk, month: number): Omit<HeldApart, 'product'> | null {
  const i = desk.history.findIndex((x) => x.month === month), h = desk.history[i];
  if (!h) return null;
  const nonaccrual = desk.history[i + 1]?.chargeOff ?? desk.cohorts.reduce((n, x) => n + Number(x.late[2]), 0);
  return { balance: h.stock, days30: h.missed, days60: h.late - h.missed - nonaccrual, nonaccrual, allowance: h.acl, provision: h.provision, chargedOff: h.chargeOff, recovered: h.recovered };
}

/**
 * The loans of the companies the group owns at the close of `month`, with that month's flows: leases by product, and loans to community
 * development funds, which are no product's. What they carry as loans and hold against them is tied to their own ledgers, so that a
 * company whose loans are not counted here is told, not left out.
 */
export function companyCredit(catalog: Catalog, state: GameState, month: number) {
  const { entityBooks: books } = state, products: HeldApart[] = [], lessor = catalog.loans.findIndex((p) => p.id === 'equipment_lease');
  const community = books?.communities ? corporationFigures(catalog, state, month) : undefined;
  const left = { loans: -(community?.loans ?? 0), allowance: -(community?.allowance ?? 0) };
  for (const x of books?.children ?? []) {
    if (x.since > month) continue;
    const { closing } = periodRecord(x.ledger, month), desk = books?.leases?.find((d) => d.id === x.scope), row = desk && leasesAt(desk, month);
    if (row) products.push({ product: lessor, ...row });
    left.loans += grossLoans(catalog, closing) - (row?.balance ?? 0);
    left.allowance -= Number(closing[leafOf(catalog.chart, catalog.roles.allowance)]) + (row?.allowance ?? 0);
  }
  if (left.loans || left.allowance) throw new Error(`Loans of a company are in no credit schedule: ${JSON.stringify(left)}`);
  return { products, community };
}
