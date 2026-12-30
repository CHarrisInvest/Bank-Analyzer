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
import type { Desk as ServiceDesk } from './service';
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

/** What a broker-dealer lends its clients against their securities. It sets nothing aside: a loan its collateral no longer covers is written off through the provision, and what comes back is taken off it. A client short of collateral is sold out within the month, so none is late. */
function marginAt(desk: ServiceDesk, month: number): Omit<HeldApart, 'product'> | null {
  const x = desk.history.find((h) => h.month === month)?.dealer;
  return x ? { balance: x.margin, days30: 0, days60: 0, nonaccrual: 0, allowance: 0, provision: x.charged - x.recovered, chargedOff: x.charged, recovered: x.recovered } : null;
}

/**
 * The loans of the companies the group owns at the close of `month`, with that month's flows: leases and a dealer's loans by product, and
 * loans to community development funds, which are no product's. `uncounted`: what their own ledgers carry as loans and hold against them
 * that none of these has. Nothing, unless a company lends in a way not named here: the engine's checks stop on it, and a report tells it.
 */
export function companyCredit(catalog: Catalog, state: Pick<GameState, 'businesses' | 'entityBooks'>, month: number) {
  const { entityBooks: books } = state, products: HeldApart[] = [];
  const lessor = catalog.loans.findIndex((p) => p.id === 'equipment_lease'), margin = catalog.loans.findIndex((p) => p.ledger.balance === catalog.config.dealer.principal);
  const community = books?.communities ? corporationFigures(catalog, state, month) : undefined;
  const uncounted = { loans: -(community?.loans ?? 0), allowance: -(community?.allowance ?? 0) };
  for (const x of books?.children ?? []) {
    if (x.since > month) continue;
    const { closing } = periodRecord(x.ledger, month);
    uncounted.loans += grossLoans(catalog, closing);
    uncounted.allowance -= Number(closing[leafOf(catalog.chart, catalog.roles.allowance)]);
    const leases = books?.leases?.find((d) => d.id === x.scope), dealer = books?.services?.desks.find((d) => d.id === x.scope);
    for (const [product, row] of [[lessor, leases && leasesAt(leases, month)], [margin, dealer && marginAt(dealer, month)]] as const) if (row) {
      products.push({ product, ...row });
      uncounted.loans -= row.balance;
      uncounted.allowance -= row.allowance;
    }
  }
  return { products, community, uncounted };
}
/** For the engine's checks: a company's loans or allowance in no credit schedule at the close of `month`. */
export function companyCreditFailures(catalog: Catalog, state: Pick<GameState, 'businesses' | 'entityBooks'>, month: number): string[] {
  if (!state.entityBooks?.children.length) return [];
  const { uncounted } = companyCredit(catalog, state, month);
  return uncounted.loans || uncounted.allowance ? [`loans of ${uncounted.loans} cents and an allowance of ${uncounted.allowance} on the companies' books are in no credit schedule`] : [];
}
