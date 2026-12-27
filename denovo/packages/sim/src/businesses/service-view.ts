/**
 * What the screens of every service desk read alike (Stage 35, E): its customers and its money month by month, from the desk's own
 * record. A family adds what is its own to it. Reads alone: nothing in the month reads this file, and nothing of it is saved. Cents.
 */
import { MONTHS_PER_YEAR } from '../core/time';
import type { Desk, ServiceClose } from './service';

export interface ServiceMonth {
  readonly month: number;
  /** Customers at its end, those won and lost in it, and those who waited to be served. */
  readonly customers: number;
  readonly won: number;
  readonly lost: number;
  readonly waiting: number;
  /** What customers paid, and what an outside company kept of it. */
  readonly fees: number;
  readonly partner: number;
  readonly payroll: number;
  /** The part of the fees its people are paid. */
  readonly payout: number;
  /** Systems, contracts and the work itself. */
  readonly running: number;
}
export const KEPT_MONTHS = 2 * MONTHS_PER_YEAR;
/** `d`: whose desk it is. A company of its own pays its part of the systems all desks share, `shared`; the bank's desks have theirs among the bank's costs. */
export const serviceMonth = (d: Pick<Desk, 'bank'>, h: ServiceClose, more: { readonly running?: number } = {}): ServiceMonth => ({
  month: h.month, customers: h.stock, won: h.won, lost: h.lost, waiting: h.queue, fees: h.gross, partner: h.gross - h.revenue, payroll: h.payroll + h.severance, payout: h.payout,
  running: h.fixed + (d.bank ? 0 : h.shared) + h.termination + h.unitCost + h.step + (h.handoff?.cost ?? 0) + (more.running ?? 0),
});
/** The oldest first: as many as two years. */
export const recent = (d: Pick<Desk, 'history'>): readonly ServiceClose[] => d.history.slice(-KEPT_MONTHS);
