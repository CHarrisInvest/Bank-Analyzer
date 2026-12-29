/**
 * Customers' swaps as their own page shows them (12 §4.3; Stage 35, E9): the bank's floating loans that could carry one, with what it
 * would cost the customer now; each swap signed with both its sides, what each is worth and who would owe whom; the collateral at
 * the dealer; the limits; and what stands against each order. Every figure is the desk's own record. Reads alone; money in cents.
 */
import type { BusinessCase, SwapMandate, SwapOrder } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { clientPar, dealerSpread } from '../bank/hedges';
import { totalAssets } from '../bank/measures';
import type { GameState } from '../game/state';
import { KEPT_MONTHS } from './service-view';
import { inventory, registration } from './swap-book';
import { swapBar, SWAP_SIGNED, volumes } from './swaps';
import { dealerGone } from './holds';

export interface SwapLoan {
  readonly loan: number;
  readonly borrower: string;
  readonly product: string;
  readonly owed: number;
  /** The months it has left, and the most a swap on it may run. */
  readonly left: number;
  readonly grade: number;
  /** All the customer would pay a year with a swap as long as the loan, at the dealer's price of today. */
  readonly fixed: number;
}
export interface SwapPairRow {
  readonly loan: number;
  readonly borrower: string;
  readonly dealer: string | null;
  readonly notional: number;
  readonly fixed: number;
  readonly opened: number;
  readonly end: number;
  /** Worth to the bank: over nothing where that side would owe it. */
  readonly customer: number;
  readonly hedge: number;
  readonly posted: number;
  /** The loan it was signed on is no longer the bank's, or has been made anew: the swap runs on by itself. */
  readonly detached: boolean;
}
export interface SwapMonth {
  readonly month: number;
  readonly stock: number;
  readonly count: number;
  readonly signed: number;
  readonly refused: number;
  readonly fees: number;
  readonly partner: number;
  readonly execution: number;
  /** What the swaps changed in worth, and what was settled on them, with claims recovered. */
  readonly marks: number;
  readonly settled: number;
  readonly lost: number;
  readonly recovered: number;
  readonly people: number;
  readonly running: number;
  readonly posted: number;
  readonly weighted: number;
}
export interface SwapsView {
  readonly family: 'swaps';
  readonly id: number;
  readonly winding: boolean;
  readonly policy: NonNullable<SwapOrder['policy']>;
  readonly dealer: string;
  readonly dealerLimit: number;
  /** The dealer of its agreement has failed. It never comes back, and no other can take its place there: nothing new is signed any more. */
  readonly dealerFailed: boolean;
  readonly mandate: SwapMandate;
  readonly expires: number;
  /** Room for new swaps in the last month, what its people could carry, how many it may have, and why it had none. */
  readonly room: number;
  readonly carries: number;
  readonly slots: number;
  readonly reason: string;
  /** The most any one customer or dealer may owe the bank on swaps: a part of its capital. */
  readonly most: number;
  /** Signed in the last twelve months on both sides, and how much more may be before it would have to register as a dealer. */
  readonly year: number;
  readonly headroom: number;
  readonly gap: number;
  readonly arrears: number;
  /** Claims on those that failed, by the month they are paid in. */
  readonly claims: readonly { readonly due: number; readonly party: string; readonly amount: number }[];
  readonly loans: readonly SwapLoan[];
  /** Floating loans of the bank's that can carry none now. */
  readonly shut: number;
  readonly pairs: readonly SwapPairRow[];
  /** The swaps the player signed for that the last month turned down, by customer, with the engine's reason. */
  readonly turnedDown: readonly { readonly loan: number; readonly borrower: string; readonly reason: string }[];
  /** Why no order at all can be signed; and by order, why it cannot. */
  readonly closed: string | null;
  readonly signClosed: string | null;
  readonly termsClosed: string | null;
  readonly months: readonly SwapMonth[];
}

export function swapsDetail(c: Catalog, s: GameState, b: BusinessCase): SwapsView | null {
  const d = s.entityBooks?.swaps?.find((x) => x.id === b.id), t = b.terms.swap, q = c.config.swaps, month = s.meta.monthIndex;
  if (!d || !t) return null;
  const last = d.history.at(-1), all = inventory(c, s), ask = dealerSpread(c, totalAssets(c, s.bank.ledger.balances)), screen = registration(c, volumes(s, month), month, 0, 0), policy = d.pending?.policy && !d.pending.policy.override ? d.pending.policy : d.policy;
  const failed = dealerGone(s, b);
  const closed = d.completed !== undefined ? 'It has wound down for good.' : d.pending ? SWAP_SIGNED : b.pending ? 'It is to be closed, handed over or started again this month, and takes no order beside that.' : null;
  const loans = all.filter((l) => l.eligible).map((l): SwapLoan => ({ loan: l.loan, borrower: l.borrower, product: c.loans.find((p) => p.id === l.product)?.name ?? l.product, owed: l.owned, left: l.left, grade: l.grade, fixed: clientPar(c, s.rates, l.left) + ask + l.spread }));
  return {
    family: 'swaps', id: b.id, winding: d.exit !== undefined || b.status === 'runoff', policy: { ...policy }, dealer: t.dealer, dealerLimit: t.dealerLimit, dealerFailed: failed, mandate: t, expires: d.expires, room: last?.capacity ?? 0, carries: last?.physical ?? 0, slots: last?.slots ?? 0, reason: last?.reason ?? '',
    most: Math.floor(Math.max(0, s.bank.capital?.totalCapital ?? 0) * q.limit), year: screen.total, headroom: screen.headroom, gap: last?.gap ?? 0, arrears: d.book.arrears, claims: d.book.recoveries.map(({ due, party, amount }) => ({ due, party, amount })), loans, shut: all.length - loans.length,
    pairs: d.book.pairs.map((x, i) => ({ loan: x.ticket.loan, borrower: x.client.party, dealer: x.hedge?.party ?? null, notional: x.client.notional, fixed: x.client.fixed + x.spread, opened: x.client.opened, end: x.client.end, customer: last?.values[i]?.client ?? 0, hedge: last?.values[i]?.dealer ?? 0, posted: x.posted, detached: x.detached })),
    turnedDown: (last?.refusals ?? []).flatMap(({ loan, reason }) => { const ticket = last?.order?.tickets?.find((x) => x.loan === loan); return ticket ? [{ loan, borrower: ticket.borrower, reason }] : []; }),
    closed, signClosed: closed ?? (failed ? 'The dealer of its agreement has failed, and the agreement can name no other. Nothing new can be signed under it.' : b.status !== 'effective' ? 'It is not at work, and signs no swaps.' : loans.length === 0 ? 'None of the bank’s floating loans can carry a swap now.' : null), termsClosed: closed ?? swapBar(c, s, d, { id: d.id, month, policy: d.policy }),
    months: d.history.slice(-KEPT_MONTHS).map((h): SwapMonth => ({
      month: h.month, stock: h.stock, count: h.book.pairs.length, signed: h.signed, refused: h.queue, fees: h.fee, partner: h.partner, execution: h.execution, marks: h.mark, settled: h.realized, lost: h.loss, recovered: h.recovery, people: h.payroll, running: h.cost - h.payroll, posted: h.margin, weighted: h.rwa,
    })),
  };
}
