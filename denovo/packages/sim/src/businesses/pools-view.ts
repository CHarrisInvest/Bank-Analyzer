/**
 * Securitization as its own page shows it (12 §4.3; Stage 35, E6): the loans that could be pooled, lot by lot with why the rest cannot;
 * what investors ask now; each issue with its notes, what the bank keeps of them and how the last month's payments were passed
 * down; and what stands against each order. Every figure is the desk's own record. Reads alone; money in cents.
 */
import type { AbsOrder, BusinessCase, PoolClass } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { treasuryYield } from '../bank/market-rates';
import { saleMarketOf } from '../game/sales';
import type { GameState } from '../game/state';
import { trustBar, type Close, type Desk } from './securitization';
import { KEPT_MONTHS } from './service-view';
import { inventory } from './trust-inventory';
import { exposure, pools, type ranks } from './trust-pool';

type Rank = (typeof ranks)[number];
export interface PoolLot {
  readonly tier: number;
  /** The month of the game it was made in, or the first of the quarter; under 0 for loans the bank opened with. */
  readonly made: number;
  readonly owned: number;
  readonly late: number;
  readonly eligible: number;
  readonly rate: number;
  readonly left: number;
  readonly excluded: '' | 'Seasoning' | 'Tier' | 'Arrears' | 'No current unencumbered receivables' | 'Matured';
}
export interface PoolStock {
  readonly product: string;
  readonly name: string;
  readonly kind: PoolClass;
  readonly scale: 'consumer' | 'commercial';
  readonly owned: number;
  /** What of it no lender of the bank's holds as collateral. */
  readonly free: number;
  /** What investors ask now for the safest notes on it, at the best rating. */
  readonly asked: number;
  readonly lots: readonly PoolLot[];
}
export interface NoteRow {
  readonly rank: Rank;
  readonly face: number;
  readonly kept: number;
  readonly rate: number;
  /** Of its face, to investors and as the bank's own part is valued. */
  readonly price: number;
  readonly worth: number;
  /** In the last month: interest and principal passed to it, losses it bore and interest it was owed and did not get. */
  readonly interest: number;
  readonly principal: number;
  readonly loss: number;
  readonly short: number;
}
export interface PoolDeal {
  readonly issued: number;
  readonly product: string;
  readonly name: string;
  /** Sold, or borrowed on loans that stay on the bank's books. */
  readonly sold: boolean;
  /** Whether the bank's capital is freed of the loans, and it goes on collecting them. */
  readonly relief: boolean;
  readonly collects: boolean;
  readonly amount: number;
  readonly left: number;
  readonly late: number;
  readonly grade: string;
  readonly months: number;
  /** What it takes of the bank's risk-weighted assets now, and the bank's own part or the loans on its books. */
  readonly weighted: number;
  readonly worth: number;
  readonly notes: readonly NoteRow[];
  /** What the loans paid in the last month; null before it has closed one. */
  readonly paid: { readonly interest: number; readonly due: number; readonly early: number; readonly recovered: number; readonly lost: number; readonly fee: number } | null;
}
export interface PoolMonth {
  readonly month: number;
  readonly sold: number;
  readonly raised: number;
  /** Over what the loans stood at, as they were sold. */
  readonly gain: number;
  /** Interest on what the bank keeps, what that changed in worth, and fees for collecting. */
  readonly kept: number;
  readonly marks: number;
  readonly fees: number;
  /** On loans it borrowed against: their interest less what investors are paid, and losses set aside. */
  readonly borrowed: number;
  readonly issue: number;
  readonly partner: number;
  readonly failed: number;
  readonly people: number;
  readonly running: number;
  readonly handling: number;
  readonly outstanding: number;
  readonly reason: string;
}
export interface PoolsView {
  readonly family: 'pools';
  readonly id: number;
  readonly winding: boolean;
  readonly policy: NonNullable<AbsOrder['policy']>;
  readonly trustee: string;
  readonly rater: string;
  readonly backup: string;
  readonly expires: number;
  readonly successor: string | null;
  /** The most it could have sold in the last month, what its people could carry, and why it could sell nothing. */
  readonly room: number;
  readonly carries: number;
  readonly reason: string;
  readonly seats: number;
  /** A mortgage servicing business that can go on collecting home loans once they are sold. */
  readonly collectsHomeLoans: boolean;
  readonly stock: readonly PoolStock[];
  readonly deals: readonly PoolDeal[];
  readonly late: number;
  readonly issueClosed: string | null;
  readonly termsClosed: string | null;
  readonly handoverClosed: string | null;
  readonly months: readonly PoolMonth[];
}
const sum = <T>(xs: readonly T[], f: (x: T) => number) => xs.reduce((n, x) => n + f(x), 0);

function monthOf(c: Catalog, d: Desk, h: Close): PoolMonth {
  const q = c.config.securitization, sales = h.receipts.filter((r) => r.opening.pool.sale), debts = h.receipts.filter((r) => !r.opening.pool.sale), z = h.placed?.result, people = h.seats * q.specialist * (d.exit === h.month ? 1 + c.config.profit.leavingMonths : 1);
  const accrual = (r: (typeof debts)[number]) => { const { opening: { pool: p }, flow: { pool: b } } = r; return p.fees - b.fees - p.costs + b.costs; };
  const serviced = sales.filter((r) => r.opening.pool.service && !r.transfer);
  return {
    month: h.month, sold: h.placed?.tape.t.amount ?? 0, raised: z?.proceeds ?? 0, gain: (z?.gain ?? 0) + (h.placed?.rights?.right ?? 0), kept: sum(sales, (r) => r.flow.earned), marks: sum(sales, (r) => r.flow.change + (r.rights ? r.rights.right - (r.opening.rights?.right ?? 0) : 0)), fees: sum(serviced, (r) => r.flow.fee) + sum(sales, (r) => r.rights?.float ?? 0),
    // The allowance of loans it borrows on comes over to it with them.
    borrowed: sum(debts, (r) => r.flow.f.interest + accrual(r) - r.flow.expense - r.flow.fee - r.flow.provision + r.flow.written) - (z && !z.pool.sale ? z.pool.acl : 0), issue: z?.cost ?? 0, partner: h.partner, failed: h.failed, people, running: h.cost - people,
    handling: sum(serviced, (r) => (r.rights ? 0 : Math.round(r.opening.pool.late * q.collection))) + sum(sales, (r) => (r.rights ? r.rights.expense + r.rights.writeoff : 0)), outstanding: h.stock, reason: h.reason,
  };
}

export function poolsDetail(c: Catalog, s: GameState, b: BusinessCase): PoolsView | null {
  const d = s.entityBooks?.trusts?.find((x) => x.id === b.id), t = b.terms.arranger, q = c.config.securitization, month = s.meta.monthIndex;
  if (!d || !t) return null;
  const last = d.history.at(-1), order = { id: b.id, month }, name = (product: string) => c.loans.find((p) => p.id === product)?.name ?? product;
  const stress = Math.min(q.stress, saleMarketOf(c, s.macro).stress), base = Math.max(0, treasuryYield(s.rates, 24));
  const stock = Object.entries(pools).flatMap(([product, kind]): PoolStock[] => {
    const { lots, stock: owned, free } = inventory(c, s, product), loan = c.loans.find((p) => p.id === product);
    return owned === 0 || !loan ? [] : [{
      product, name: loan.name, kind, scale: loan.credit.tiers, owned, free, asked: base + q.senior[kind] * stress,
      lots: lots.map((x) => ({ tier: x.tier, made: x.vintage, owned: x.owned, late: x.late, eligible: x.eligible, rate: x.coupon, left: x.remaining, excluded: x.excluded as PoolLot['excluded'] })),
    }];
  });
  // Whether a pool of these loans would be signed is asked of the order itself. That any may be, is asked with the first lot there is.
  const some = stock.flatMap((one) => one.lots.filter((x) => x.eligible > 0).map((x) => ({ product: one.product, tier: x.tier, vintage: x.made })))[0];
  const probe = trustBar(c, s, d, { ...order, policy: d.policy });
  return {
    family: 'pools', id: b.id, winding: d.exit !== undefined || b.status === 'runoff', policy: { ...(d.pending?.policy ?? d.policy) }, trustee: t.trustee, rater: t.rater, backup: t.servicer, expires: d.expires, successor: d.successor ?? null, room: last?.capacity ?? 0, carries: last?.physical ?? 0, reason: last?.reason ?? '', seats: d.seats,
    collectsHomeLoans: s.entityBooks?.servicing?.some((x) => x.history.at(-1)?.retain) ?? false, stock, late: sum(d.deals, (x) => x.pool.late),
    deals: d.deals.map((x): PoolDeal => {
      const { pool: p } = x, e = exposure(p), flow = last?.receipts.find((r) => r.opening.issued === x.issued && r.opening.pool.t.product === p.t.product)?.flow;
      return {
        issued: x.issued, product: p.t.product, name: name(p.t.product), sold: p.sale, relief: p.transfer, collects: p.service && !d.successor, amount: p.t.amount, left: p.stock + p.due, late: p.late, grade: p.grade, months: p.remaining, weighted: e.rwa, worth: p.sale ? e.value : e.balance,
        notes: p.notes.map((n, i) => ({ rank: n.rank, face: n.par, kept: n.held, rate: n.coupon, price: n.price, worth: n.value, interest: flow?.out[i]?.interest ?? 0, principal: flow?.out[i]?.principal ?? 0, loss: flow?.out[i]?.loss ?? 0, short: flow?.out[i]?.short ?? 0 })),
        paid: flow ? { interest: flow.f.interest, due: flow.f.scheduled, early: flow.f.prepaid, recovered: flow.f.received, lost: flow.f.defaults - flow.f.recovery, fee: flow.fee } : null,
      };
    }),
    issueClosed: probe ?? (b.status !== 'effective' ? 'It is not at work, and cannot sell loans.' : !some ? 'The bank holds no loans that could be sold in an issue.' : null), termsClosed: probe,
    handoverClosed: trustBar(c, s, d, { ...order, successor: { name: 'another', verified: true, acceptsArrears: true } }), months: d.history.slice(-KEPT_MONTHS).map((h) => monthOf(c, d, h)),
  };
}
