/**
 * The three desks that lend against collateral as their own pages show them (12 §4.3; Stage 35, E5), in one shape: fund finance,
 * asset-based lending and mortgage warehouse. Each borrower's line with what is drawn, what its collateral carries, what it falls short
 * by and when it ends; and the orders open to it, each made out in full from the last close, so that nothing outside the bank is
 * ever typed. Every figure is the desk's own record. Reads alone; money in cents.
 */
import type { AblOrders, BusinessCase, NdfiOrders, ServicePolicy, WarehouseOrders } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { roundHalfAway as round } from '../core/money';
import type { GameState } from '../game/state';
import { ablNoticeBar, ablProduct } from './abl';
import { ndfiNoticeBar, ndfiProduct, promisedByHouse } from './ndfi';
import { lendingCause } from './credit-cause';
import { heldBecause, STOPS } from './holds';
import { FILES_SIGNED, type Desk, type ServiceClose } from './service';
import { recent, serviceMonth, type ServiceMonth } from './service-view';
import { basis, warehouseNoticeBar, warehouseProduct } from './warehouse';

export type FilesPool = 'ndfi' | 'abl' | 'warehouse';
/** What the bank may order of a borrower: a longer line; the repayment of what its collateral does not carry; an audit; its investors called on; what it left sold; a draw it was never paid released. */
export type FileAct = 'renew' | 'repay' | 'audit' | 'call' | 'sell' | 'release';
export type FileNotice = NdfiOrders['notices'][number] | AblOrders['notices'][number] | WarehouseOrders['notices'][number];
export interface OpenOrder {
  readonly act: FileAct;
  /** The sum it is for, where it is for one. */
  readonly sum: number | null;
  readonly notice: FileNotice;
}
export interface FileRow {
  readonly id: number;
  readonly kind: 'fund' | 'finance' | 'borrower' | 'mortgage';
  /** The house a fund or a finance company is of; null of any other borrower. */
  readonly sponsor: number | null;
  readonly expires: number;
  readonly limit: number;
  readonly drawn: number;
  /** A draw asked for and not paid yet. */
  readonly waiting: number;
  /** What it may have drawn on the collateral it has, and what is drawn over that. */
  readonly carried: number;
  readonly short: number;
  readonly late: number;
  /** What stands behind the line: what investors promised and were not asked for; bills and stock; or home loans waiting to be sold. */
  readonly collateral: number;
  /** Asked of investors and not paid in yet. */
  readonly called: number;
  /** The month its books were last looked at; null where nobody does. */
  readonly audited: number | null;
  /** How many home loans, and the days the oldest has waited. */
  readonly loans: { readonly count: number; readonly days: number } | null;
  readonly failed: number | null;
  readonly claim: number;
  readonly acts: readonly OpenOrder[];
}
export interface FilesMonth extends ServiceMonth {
  readonly drawn: number;
  readonly unused: number;
  readonly carried: number;
  readonly short: number;
  readonly late: number;
  readonly draws: number;
  readonly repaid: number;
  readonly interest: number;
  /** Fees for opening lines, as they are earned over their lives. */
  readonly earned: number;
  readonly audits: number;
  readonly provision: number;
  readonly written: number;
  readonly recovered: number;
  readonly renewed: number;
  /** Of funds: called from investors, and paid in. */
  readonly called: number;
  readonly collected: number;
}
export interface FilesView {
  readonly family: 'files';
  readonly id: number;
  readonly pool: FilesPool;
  readonly winding: boolean;
  readonly policy: ServicePolicy;
  readonly expires: number;
  readonly limit: number;
  /** What is lent for each dollar of collateral: of promises, bills or home loans; and of stock. */
  readonly advance: number;
  readonly stock: number | null;
  /** The bank that serves its borrowers now; null while this one does. */
  readonly successor: string | null;
  /**
   * The most it may have promised to one borrower or house and to all, as last measured, and what the desk counts against each when it
   * opens or renews a line: of a house, all its lines (`largest`); of all, each borrower at the largest line its terms allow (`counted`); a line that failed until it is settled.
   */
  readonly single: number;
  readonly aggregate: number;
  readonly largest: number;
  readonly counted: number;
  /** What it has promised, drawn or not, as its last month recorded it. */
  readonly promised: number;
  /** The most of that with one borrower or house. */
  readonly promisedOne: number;
  /** Whether it could open or renew lines in the last month. */
  readonly eligible: boolean;
  /** What was in the way where it could not; null where nothing of it is left now. */
  readonly cause: string | null;
  readonly rate: number;
  readonly files: readonly FileRow[];
  /** Why no order for its borrowers can be signed now, whatever it is; and why its service cannot be handed over. */
  readonly closed: string | null;
  readonly handoverClosed: string | null;
  readonly months: readonly FilesMonth[];
}

type Bar = (notice: FileNotice) => string | null;
const DAYS = 30;
/** The orders of these the game would take, in this order. */
const opens = (bar: Bar, ...acts: readonly (OpenOrder | null)[]): OpenOrder[] => acts.filter((one) => one !== null && bar(one.notice) === null) as OpenOrder[];
/** What a failed borrower's collateral usually brings of what it owed, as every loan of its kind is reckoned. */
const brings = (owed: number, lgd: number) => round(owed * (1 - lgd));
const renewal = (id: number): OpenOrder => ({ act: 'renew', sum: null, notice: { id, status: 'renew' } });
const settled = (id: number, failedAt: number | undefined, waiting: number, claim: number | null, lgd: number): (OpenOrder | null)[] => failedAt === undefined ? [] : [
  claim !== null && claim > 0 ? { act: 'sell', sum: brings(claim, lgd), notice: { id, status: 'liquidate', verified: true, failedAt, proceeds: brings(claim, lgd) } } : null,
  waiting > 0 ? { act: 'release', sum: waiting, notice: { id, status: 'discharge', verified: true, failedAt } } : null,
];

function filesOf(c: Catalog, b: BusinessCase, h: ServiceClose | undefined, month: number, exit: boolean): FileRow[] {
  const lgdOf = (id: string) => c.loans.find((p) => p.id === id)?.credit.lgd ?? 1, sum = (all: readonly number[]) => all.reduce((n, one) => n + one, 0);
  if (h?.ndfi) {
    const { book, tape } = h.ndfi, bar: Bar = (n) => ndfiNoticeBar(n as NdfiOrders['notices'][number], book, month, exit);
    return book.lines.map((f) => {
      // What investors were called on for already comes in by itself: a demand is made out for the rest alone.
      const called = sum(f.investors.map((i) => i.called)), callable = f.funded - called, uncovered = Math.max(0, f.deficiency - called), { id } = f;
      return {
        id, kind: f.specialty ? 'finance' : 'fund', sponsor: f.sponsor, expires: f.expires, limit: f.limit, drawn: f.funded, waiting: f.pending, carried: f.failedAt === undefined ? (tape.find((row) => row.id === id)?.available ?? 0) : 0, short: f.deficiency, late: f.late,
        collateral: sum(f.investors.map((i) => (i.failed || i.excluded ? 0 : i.uncalled))), called, audited: f.audited, loans: null, failed: f.failedAt ?? null, claim: f.estate,
        acts: opens(bar, renewal(id), uncovered > 0 ? { act: 'repay', sum: uncovered, notice: { id, status: 'cure', verified: true } } : null, !f.specialty && callable > 0 ? { act: 'call', sum: callable, notice: { id, status: 'normal', call: callable } } : null,
          ...settled(id, f.failedAt, f.pending, f.estate, f.specialty ? c.config.ndfi.specialty.lgd : lgdOf(ndfiProduct))),
      };
    });
  }
  if (h?.abl) {
    const { book, tape } = h.abl, bar: Bar = (n) => ablNoticeBar(n as AblOrders['notices'][number], book, month, exit);
    return book.lines.map((f) => {
      const { id } = f;
      return {
        id, kind: 'borrower', sponsor: null, expires: f.expires, limit: f.limit, drawn: f.funded, waiting: f.pending, carried: f.failedAt === undefined ? (tape.find((row) => row.id === id)?.pool.available ?? 0) : 0, short: f.deficiency, late: f.late,
        collateral: sum(f.ar) + round(f.inventory * f.mark), called: 0, audited: f.audited, loans: null, failed: f.failedAt ?? null, claim: f.estate,
        acts: opens(bar, renewal(id), f.deficiency > 0 ? { act: 'repay', sum: f.deficiency, notice: { id, status: 'cure', verified: true } } : null, { act: 'audit', sum: null, notice: { id, status: 'review' } }, ...settled(id, f.failedAt, f.pending, f.estate, lgdOf(ablProduct))),
      };
    });
  }
  const x = h?.warehouse, q = c.config.warehouse, term = (c.loans.find((p) => p.id === warehouseProduct)?.term.months ?? 0) * DAYS;
  if (!x) return [];
  const bar: Bar = (n) => warehouseNoticeBar(n as WarehouseOrders['notices'][number], x.book, month, exit), advance = b.terms.warehouse?.advance ?? 0;
  return x.book.lines.map((f) => {
    const { id } = f, held = f.parcels.filter((r) => !r.pending), waiting = sum(f.parcels.filter((r) => r.pending).map((r) => r.amount));
    const allowed = held.map((r) => (r.age + r.waiting >= term ? 0 : basis(round(r.face * (1 - x.input.stress * q.stressMark)), advance)));
    return {
      id, kind: 'mortgage', sponsor: null, expires: f.expires, limit: b.terms.warehouse?.limit ?? 0, drawn: sum(held.map((r) => r.amount)), waiting, carried: sum(allowed), short: sum(held.map((r, i) => Math.max(0, r.amount - Number(allowed[i])))), late: Math.max(0, ...held.map((r) => r.late)),
      collateral: f.failedAt === undefined ? sum(held.map((r) => r.face)) : f.collateral, called: 0, audited: null, loans: { count: held.length, days: Math.max(0, ...held.map((r) => r.age)) }, failed: f.failedAt ?? null, claim: f.estate,
      // What a failed lender left is sold by the game itself in the month after.
      acts: opens(bar, renewal(id), ...settled(id, f.failedAt, waiting, null, 1)),
    };
  });
}

export function filesDetail(c: Catalog, s: GameState, b: BusinessCase): FilesView | null {
  const d: Desk | undefined = s.entityBooks?.services?.desks.find((x) => x.id === b.id), { ndfi, abl, warehouse } = b.terms, t = ndfi ?? abl ?? warehouse;
  if (!d || !t) return null;
  const last = d.history.at(-1), x = last?.ndfi ?? last?.abl ?? last?.warehouse, exit = d.exit !== undefined, month = s.meta.monthIndex, files = filesOf(c, b, last, month, exit);
  const closed = d.completed !== undefined ? 'It has wound down for good.' : d.ndfiOrders ?? d.ablOrders ?? d.warehouseOrders ? FILES_SIGNED : b.pending === 'runoff' ? 'It is to be closed this month, and takes no order for its borrowers beside that.' : null;
  const each = last?.ndfi ? [...promisedByHouse(last.ndfi.book.lines).values()] : files.filter((f) => f.failed === null).map((f) => f.limit);
  // Lent and promised, as the record counts it: a line whole while it may be drawn on, and after that what is drawn and what was asked for.
  const owing = new Map<string, number>();
  for (const f of files) { const who = f.sponsor === null ? `f${String(f.id)}` : `s${String(f.sponsor)}`; owing.set(who, (owing.get(who) ?? 0) + (f.failed === null && last && last.month < f.expires ? f.limit : f.drawn + f.waiting)); }
  return {
    family: 'files', id: b.id, pool: ndfi ? 'ndfi' : abl ? 'abl' : 'warehouse', winding: exit || b.status === 'runoff', policy: { ...d.policy }, expires: t.expires, limit: t.limit, advance: ndfi?.advance ?? abl?.receivable ?? warehouse?.advance ?? 0, stock: abl?.inventory ?? null,
    successor: x?.book.successor ?? null, single: x?.input.single ?? 0, aggregate: x?.input.aggregate ?? 0, largest: Math.max(0, ...each), counted: files.length * t.limit, promised: x?.commitment ?? 0, promisedOne: Math.max(0, ...owing.values()), eligible: !!x?.input.eligible && heldBecause(s, b, c, STOPS) === null, cause: x?.input.eligible ? heldBecause(s, b, c) : lendingCause(c, s, d, b, t.expires), rate: x?.rate ?? 0,
    files, closed, handoverClosed: closed ?? (!exit ? 'Its service is handed over only while the business winds down. Close it first.' : x?.book.successor ? 'Its service is handed over already.' : files.length === 0 ? 'It has no borrowers left to hand over.' : null),
    months: recent(d).map((h): FilesMonth => {
      const m = h.ndfi ?? h.abl ?? h.warehouse;
      return {
        ...serviceMonth(d, h, { running: h.ndfi?.cost ?? h.abl?.cost ?? 0 }), partner: m?.partner ?? 0, drawn: m?.balance ?? 0, unused: m?.unused ?? 0, carried: m?.base ?? 0, short: m?.deficiency ?? 0, late: m?.late ?? 0, draws: m?.draw ?? 0, repaid: m?.paid ?? 0, interest: m?.interest ?? 0, earned: m?.earned ?? 0,
        audits: h.ndfi?.cost ?? h.abl?.cost ?? 0, provision: h.reserves?.provision ?? 0, written: m?.charged ?? 0, recovered: m?.recovered ?? 0, renewed: m?.renewed ?? 0, called: h.ndfi?.calls ?? 0, collected: h.ndfi?.collections ?? 0,
      };
    }),
  };
}
