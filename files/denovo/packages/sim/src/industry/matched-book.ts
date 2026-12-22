/** Settlement of the other banks' loan trades (03 §2.1, 06 §6, 14 §4.6).
 * Build a complete journal before touching either side. The player uses
 * the very same issued rights and service rows, in integer cents. */
import type { Catalog } from '../bank/catalog';
import { cents } from '../core/money';
import { deliverableLots, marketBook, type Claims } from './loan-market';
import { issueMatchedLoans, serviceMatchedLoan, type MatchedMonth, type MatchedLoan } from './matched-loans';
import type { IndustryModel } from './model';
import { indexRights, validRights, type IndustryState } from './state';

export interface IndustrySettlement {
  readonly catalog: Catalog;
  readonly month: number;
  /** Final authorized B matches. AI source terms identify the actual
   * post-age slice. The caller establishes continuity from lock and
   * delivers the player side, including its source and cash checks. */
  readonly deliveries: Parameters<typeof issueMatchedLoans>[1];
  readonly claims: Claims;
  /** Exactly one receipt per outstanding right, including claims only. */
  readonly receipts: readonly MatchedMonth[];
}

function check(ok: boolean) {
  if (!ok) throw new RangeError('Invalid industry loan settlement');
}

function account(bank: number, book: number) {
  return { bank, book, cash: 0, interest: 0, fees: 0, nco: 0, removed: 0, spent: 0 };
}

/** No writes to the open panel, including on a rejected last ticket. */
export function prepareSettlement(model: IndustryModel, s: IndustryState, order: IndustrySettlement,
  originated: Float64Array, available: (bank: number) => number) {
  const { catalog: c, month, claims, receipts, deliveries } = order;
  check(month === s.creditMonths - 1 && validRights(model, s));
  const B = model.books.length;
  const rights: { book: number; loan: MatchedLoan }[] = [];
  const entries = new Map<number, ReturnType<typeof account>>();
  const cells = new Map<number, number>();
  const route = (product: number) => {
    const id = marketBook(c, product);
    const book = model.books.findIndex((b) => b.id === id);
    check(book >= 0);
    return book;
  };
  function entry(bank: number, book: number) {
    check(s.closed[bank] === -1 && model.filed[bank] === 1);
    const bp = bank * B + book;
    const row = entries.get(bp) ?? account(bank, book);
    entries.set(bp, row);
    return row;
  }

  const due = new Map(receipts.map((r) => [r.id, r]));
  check(due.size === receipts.length);
  const serviced = (s.matched?.rights ?? []).map(({ book, loan }) => {
    const receipt = due.get(loan.id);
    if (!receipt || receipt.month !== month || route(loan.listing.lot.product) !== book ||
      receipt.movements.some((m) => m.kind === 'taken')) throw new RangeError('Invalid or unsupported industry receipt');
    due.delete(loan.id);
    const result = serviceMatchedLoan(c.credit, loan, receipt);
    if (!result.closed) rights.push({ book, loan: result.loan });
    for (const r of result.rows) {
      if (typeof r.owner !== 'number') continue;
      const row = entry(r.owner, book);
      row.cash = cents(row.cash + r.cash);
      row.interest = cents(row.interest + cents(r.interest + r.accretion));
      row.fees = cents(row.fees + cents(r.fee + r.gain));
      row.nco = cents(row.nco + cents(r.loss - r.recovered));
    }
    return result;
  });
  check(!due.size);

  const seen = new Set<string>();
  const batch = deliveries.map((delivery) => {
    const issued = issueMatchedLoans(month, [delivery], seen)[0];
    if (!issued) throw new RangeError('Missing industry delivery');
    seen.add(issued.ticket);
    return { delivery, issued };
  }).sort((a, b) => a.issued.ticket < b.issued.ticket ? -1 : a.issued.ticket > b.issued.ticket ? 1 : 0);

  const sources = new Map<number, ReturnType<typeof deliverableLots>>();
  const issued = batch.map(({ delivery, issued: sale }) => {
    const { lot, right } = delivery.match.listing;
    const { owner, product, cell } = lot;
    const book = route(product);
    if (typeof owner === 'number') {
      const row = entry(owner, book);
      check(s.marketed[owner] === -1 && !s.enforcement[owner] && !s.runMonths[owner] && !s.emergency[owner] &&
        lot.material === undefined && lot.agent === undefined && !delivery.opening);
      const bp = owner * B + book;
      // Limit here is physical inventory only. B and funded authority
      // must already have applied every economic and mandate limit.
      const limit = Number.MAX_SAFE_INTEGER;
      const lots = sources.get(bp) ?? deliverableLots(c, model, s, owner,
        { book, product, sell: limit, buy: 0 }, limit, month, claims, originated);
      sources.set(bp, lots);
      const source = lots.find((x) => x.cell === cell && x.tier === lot.tier);
      check(!!source && source.product === product && source.bucket === lot.bucket && source.coupon === lot.coupon &&
        source.remaining === delivery.remaining && delivery.stock <= source.principal &&
        (right === 'whole' || sale.sold <= source.partial));
      // A participation removes the entire attributed slice. Its retained
      // piece now lives only in slot zero. Unfilled whole stock stays pooled.
      const removed = right === 'part' ? delivery.stock : sale.sold;
      cells.set(cell, cents((cells.get(cell) ?? 0) + removed));
      row.removed = cents(row.removed + removed);
      row.cash = cents(row.cash + sale.cash);
      row.fees = cents(row.fees + sale.gain);
    }
    for (const loan of sale.loans) {
      rights.push({ book, loan });
      for (const share of loan.shares) {
        if (typeof share.owner !== 'number' || share.owner === owner) continue;
        const buyer = share.owner;
        const row = entry(buyer, book);
        check(s.marketed[buyer] === -1 && !s.enforcement[buyer] && !s.runMonths[buyer] && !s.emergency[buyer]);
        row.spent = cents(row.spent + share.cost);
        row.cash = cents(row.cash - share.cost);
      }
    }
    for (const r of sale.accrued) {
      if (typeof r.owner !== 'number') continue;
      const row = entry(r.owner, book);
      row.cash = cents(row.cash + r.cash);
      row.interest = cents(row.interest + r.interest);
      row.fees = cents(row.fees + r.fee);
    }
    return sale;
  });

  const reductions = [...cells].sort(([a], [b]) => a - b).map(([cell, removed]) => {
    const after = Number(s.loans.balance[cell]) - removed / 100;
    check(after >= 0);
    return { cell, after };
  });
  const positions = indexRights(model, s, rights);
  const spent = new Map<number, number>();
  const journal = [...entries].sort(([a], [b]) => a - b).map(([bp, row]) => {
    const { bank, book } = row;
    if (row.spent) {
      const debit = cents((spent.get(bank) ?? 0) + row.spent);
      // No simultaneous sales, borrower receipts or plug borrowing assumed.
      check(debit / 100 <= available(bank));
      spent.set(bank, debit);
    }
    const line = bank * model.sheet.count + Number(model.books[book]?.line);
    const old = s.matched?.positions[bp];
    const ordinary = (old?.ordinary ?? Number(s.sheet[line])) - row.removed / 100;
    check(!row.removed || ordinary >= 0);
    const position = positions[bp];
    if (position) position.ordinary = ordinary;
    const face = position?.face ?? 0, basis = position?.basis ?? 0;
    const carrying = ordinary + (face + basis) / 100;
    const gross = Math.max(0, ordinary) + face / 100;
    // Reconcile principal, basis and net losses to the cash and earnings
    // journal in cents before crossing into the AI panel's dollars.
    const change = cents(face + basis - ((old?.face ?? 0) + (old?.basis ?? 0)));
    check(cents(change - row.removed) === cents(cents(row.interest + row.fees) - cents(row.cash + row.nco)));
    return { ...row, bp, line, carrying, gross };
  });
  // Detached copies keep the returned journal independent of future ticks
  // and prevent a consumer from changing the bank's title through that journal.
  return { reductions, journal, matched: { positions, rights: structuredClone(rights) }, issued, serviced };
}
