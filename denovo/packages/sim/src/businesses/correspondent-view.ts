/**
 * Correspondent banking as its own page shows it (12 §4.4; Stage 35, E3): each client bank with what it keeps here, what the bank keeps
 * there and what it has borrowed, the limits on both, what is on its way back, and what stands against each order. Every figure is
 * the desk's own record. Reads alone; money in cents.
 */
import type { BusinessCase, ServicePolicy } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import type { Respondent } from './correspondent';
import { BANKS_SIGNED } from './service';
import { recent, serviceMonth, type ServiceMonth } from './service-view';

export interface ClientBankMonth extends ServiceMonth {
  /** What client banks keep here, what the bank keeps with them, and what they have borrowed of what they may. */
  readonly theirs: number;
  readonly ours: number;
  readonly lent: number;
  readonly unused: number;
  readonly payments: number;
  /** Interest earned on loans to them and on what is placed there, and paid on what they keep here. */
  readonly lending: number;
  readonly placing: number;
  readonly paid: number;
  /** The allowance for loans raised, after what was written off; and lost of what was placed. */
  readonly provision: number;
  readonly gone: number;
}
export type BankStage = 'served' | 'recalled' | 'left' | 'late' | 'watch' | 'held' | 'failed';
export interface ClientBank {
  readonly id: number;
  readonly stage: BankStage;
  readonly theirs: number;
  readonly ours: number;
  readonly lent: number;
  readonly limit: number;
  /** The month its credit line ends; null where it has none. */
  readonly expires: number | null;
  /** Of a bank that failed: the month, what the bank claims there, and draws it had asked for that were not paid. */
  readonly failed: number | null;
  readonly claim: number;
  readonly waiting: number;
}
export interface CorrespondentView {
  readonly family: 'correspondent';
  readonly id: number;
  readonly winding: boolean;
  readonly policy: ServicePolicy;
  readonly expires: number;
  /** The most lent to each bank and placed with it, by the agreement. */
  readonly limit: number;
  readonly placement: number;
  /** The most the bank may have at risk with one of them and with all, as last measured; and what it has. */
  readonly single: number;
  readonly aggregate: number;
  readonly largest: number;
  readonly exposed: number;
  readonly rates: { readonly paid: number; readonly lent: number; readonly placed: number } | null;
  readonly banks: readonly ClientBank[];
  /** Called back and not returned yet. */
  readonly recalled: number;
  readonly recallClosed: string | null;
  /** Banks that failed with a draw still waiting, as the last close has them. */
  readonly discharges: readonly { readonly id: number; readonly failed: number; readonly waiting: number }[];
  readonly dischargeClosed: string | null;
  readonly handoverClosed: string | null;
  readonly months: readonly ClientBankMonth[];
}

const stageOf = (r: Respondent): BankStage => (r.failed ? 'failed' : r.blocked || r.hold ? 'held' : r.late || r.nonaccrual ? 'late' : r.watch ? 'watch' : !r.active ? 'left' : r.recall ? 'recalled' : 'served');

export function correspondentDetail(_c: Catalog, s: GameState, b: BusinessCase): CorrespondentView | null {
  const d = s.entityBooks?.services?.desks.find((x) => x.id === b.id), t = b.terms.correspondent;
  if (!d || !t) return null;
  const last = d.history.at(-1), x = last?.interbank, banks = x?.banks ?? [], winding = d.exit !== undefined || b.status === 'runoff';
  const busy = d.completed !== undefined ? 'It has wound down for good.' : d.instructions ? BANKS_SIGNED : null;
  const discharges = banks.filter((r) => r.failed && r.pending > 0).map((r) => ({ id: r.id, failed: r.failedAt, waiting: r.pending }));
  const back = banks.filter((r) => !r.failed && r.dueFrom > 0);
  return {
    // Its two limits are shares of capital, which may stand under nothing in a bank not closed yet (10 §10): they are told as nothing then.
    family: 'correspondent', id: b.id, winding, policy: { ...d.policy }, expires: t.expires, limit: t.limit, placement: t.placement, single: Math.max(0, x?.input.single ?? 0), aggregate: Math.max(0, x?.input.aggregate ?? 0), largest: x?.largest ?? 0, exposed: banks.reduce((n, r) => n + r.limit + r.dueFrom + r.loanDue + r.placementDue, 0),
    rates: x ? { paid: x.rate, lent: x.lending, placed: x.placement } : null,
    banks: banks.map((r) => ({ id: r.id, stage: stageOf(r), theirs: r.dueTo, ours: r.dueFrom, lent: r.drawn, limit: r.limit, expires: r.limit > 0 && !r.failed ? r.expires : null, failed: r.failed ? r.failedAt : null, claim: r.claim + r.placementClaim, waiting: r.pending })),
    recalled: x?.recalled ?? 0,
    recallClosed: busy ?? (back.length === 0 ? 'Nothing is placed with client banks now.' : back.every((r) => r.recall) ? 'All that is placed with them is called back already.' : null),
    discharges, dischargeClosed: busy ?? (discharges.length === 0 ? 'No bank that failed left a draw waiting to be paid.' : null),
    handoverClosed: busy ?? (d.exit === undefined ? 'Its client banks are handed over only while it winds down. Close it first.' : !banks.some((r) => r.active) ? 'It has no client banks left to hand over.' : null),
    months: recent(d).map((h): ClientBankMonth => {
      const m = h.interbank;
      return { ...serviceMonth(d, h, { running: m?.cost ?? 0 }), theirs: m?.dueTo ?? 0, ours: m?.dueFrom ?? 0, lent: m?.drawn ?? 0, unused: m?.unused ?? 0, payments: m?.transactions ?? 0, lending: m?.interest ?? 0, placing: m?.earned ?? 0, paid: m?.expense ?? 0, provision: h.reserves?.provision ?? 0, gone: (m?.written ?? 0) - (m?.placementRecovered ?? 0) };
    }),
  };
}
