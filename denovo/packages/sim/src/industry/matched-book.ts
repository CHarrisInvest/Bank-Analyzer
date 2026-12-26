/** Settlement of the other banks' loan trades (03 §2.1, 06 §6, 14 §4.6).
 * Build a complete journal before touching either side. The player uses
 * the very same issued rights and service rows, in integer cents. */
import { syndicationPolicy } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { MaterialLoan } from '../bank/material';
import type { readRetainedClose, RetainedClose } from '../bank/retained-runoff';
import { rebaseFollowed } from './followed-parts';
import { placeRetainedPart, serviceRetainedParts, verifyPrimary, type RetainedReceipt } from './retained-parts';
import { serviceLedLoan, type LeadMonth } from './led-loans';
import { cents, roundHalfAway } from '../core/money';
import type { LoanRemovals } from './loan-delivery';
import { deliverableLots, marketBook, type Claims } from './loan-market';
import { issueMatchedLoans, joinPart, lateFace, resellTitle, serviceMatchedLoan, servicerOf, type LateFace, type MatchedLoan, type MatchedMonth } from './matched-loans';
import type { IndustryModel } from './model';
import { indexRights, validRights, type IndustryRights, type IndustryState } from './state';

// A payment deferral or term change restores payment without a cure
// receipt or a write-off. The material action must supply this evidence.
export type LedReceipt = LeadMonth & { readonly restructured?: true;
  /** The stage of `LATE` the file closed the month in. Left out where it pays or is gone. */
  readonly stage?: number };
export interface IndustrySettlement {
  readonly catalog: Catalog;
  readonly month: number;
  /** Final authorized B matches. A traced AI sale keeps its original
   * ticket and signed terms. Its physical reductions travel separately.
   * The caller delivers the player side, including cash checks. */
  readonly deliveries: readonly (Parameters<typeof issueMatchedLoans>[1][number] & {
    /** Actual terminal file before the sale. stock is its full retained
     * balance. The offered face and fills are in the single B match. */
    readonly retained?: MaterialLoan;
  })[];
  /** Transient, authenticated by the open tick, never persisted. */
  readonly runoff?: RetainedClose;
  readonly claims: Claims;
  /** Exactly one receipt per outstanding right, including claims only. */
  readonly receipts: readonly (MatchedMonth | LedReceipt | RetainedReceipt)[];
}

/** A title apart from the one it came from. Thousands are carried each
 * month and most are plain rows: only those with a past are cloned. */
function detached(right: IndustryRights['rights'][number]): IndustryRights['rights'][number] {
  const { loan } = right;
  if (loan.primary || loan.placements || loan.claims.length) return structuredClone(right);
  return { ...right, loan: { ...loan, listing: { ...loan.listing, lot: { ...loan.listing.lot } }, shares: loan.shares.map(x => ({ ...x })), claims: [] } };
}

function check(ok: unknown): asserts ok {
  if (!ok) throw new RangeError('Invalid industry loan settlement');
}

function account(bank: number, book: number) {
  return { bank, book, cash: 0, inKind: 0, interest: 0, fees: 0, nco: 0, removed: 0, spent: 0 };
}

// The material book may spend several months in liquidation. Keep this
// on the same right, even if the original write-down rounded to zero.
export type LedRight = MatchedLoan & { readonly liquidating?: true };

export { verifyPrimary };

function servicePrimary(c: Catalog, loan: LedRight, receipt: LedReceipt) {
  verifyPrimary(c, loan);
  const { begin, close, events } = receipt;
  const property = !!c.loanProperty[loan.listing.lot.product];
  const first = events[0], second = events[1];
  check(!('movements' in receipt || 'interest' in receipt || 'skim' in receipt || 'paying' in receipt) &&
    (loan.liquidating === undefined || (loan.liquidating === true && !begin.paying && begin.balance > 0)));
  // Only one material credit transition. A write-down can immediately
  // precede the final transfer at net book value (bank/material.ts).
  let waiting = !!loan.liquidating;
  check(Array.isArray(events));
  if (receipt.restructured !== undefined) {
    check(receipt.restructured === true && !waiting && !begin.paying && begin.balance > 0 && !events.length);
  } else if (events.length) {
    check(first && !begin.paying && first.before === begin.balance && events.length <= 2);
    if (first.kind === 'cured') {
      check(!waiting && !second && close.paying && Number.isSafeInteger(first.months) && Number(first.months) > 0 &&
        Number.isFinite(first.interest) && Number(first.interest) >= 0);
    } else if (first.kind === 'forgiven') {
      check(!waiting && !second && first.amount > 0 && c.config.workouts.programs.some((p, i) =>
        c.programApplies[i]?.[loan.listing.lot.product] && p.takeUp > 0 &&
        first.amount === Math.min(first.before, roundHalfAway(first.before * p.forgiven)) &&
        (first.back ?? 0) === roundHalfAway(first.amount * p.recovered)));
    } else {
      check(!close.paying && (!second || (first.kind === 'charged' && (!waiting || property))));
      const charged = first.kind === 'charged' ? first.amount : 0;
      const left = begin.balance - charged;
      const disposal = first.kind === 'charged' ? second : first;
      if (disposal) {
        check(disposal.before === left && disposal.amount > 0 && close.balance === left - disposal.amount);
        if (property) check(waiting && disposal.kind === 'taken' && !close.balance);
        else check(disposal.kind === 'sold' && (waiting || first.kind === 'charged'));
      } else check(close.balance === left && (!waiting || (property && !left)));
      waiting = close.balance > 0;
    }
  } else if (!begin.paying) {
    check(!close.paying && begin.balance === close.balance);
  }
  const result = serviceLedLoan(c.credit, loan, receipt);
  const { liquidating, ...rest }: LedRight = result.loan;
  check(liquidating === loan.liquidating);
  const next: LedRight = waiting ? { ...rest, liquidating: true } : rest;
  return { ...result, loan: next };
}

/** No writes to the open panel, including on a rejected last ticket.
 * The open tick always enforces live terms. The arithmetic examples
 * separately exercise hypothetical contracts and undecorated fills. */
export const prepareSettlement = prepare.bind(null, undefined);

// Bind the bank's live reader at the month boundary to avoid a runtime
// dependency back through the ordinary loan book. The standalone journal
// has no right to accept material observations for a split.
export function withRetainedRunoff(read: typeof readRetainedClose) {
  return prepare.bind(null, read);
}

function prepare(read: typeof readRetainedClose | undefined, model: IndustryModel, s: IndustryState, order: IndustrySettlement,
  originated: Float64Array, available: (bank: number) => number, live = false, traced?: LoanRemovals) {
  const { catalog: c, month, claims, receipts, deliveries } = order;
  check(month === s.creditMonths - 1 && validRights(model, s));
  const observed = new Map<string, ReturnType<typeof readRetainedClose>[number]>();
  if (order.runoff !== undefined) {
    check(live && read);
    for (const item of read(order.runoff, c, month)) {
      const id = item.title.loan.id;
      check(!observed.has(id));
      observed.set(id, item);
    }
    check(observed.size);
  }
  const B = model.books.length;
  const rights: { book: number; loan: MatchedLoan; late?: LateFace }[] = [];
  const entries = new Map<number, ReturnType<typeof account>>();
  const cells = new Map<number, number>();
  const routes = new Map<number, number>();
  function route(product: number) {
    let book = routes.get(product);
    if (book === undefined) {
      const id = marketBook(c, product);
      book = model.books.findIndex((b) => b.id === id);
      check(book >= 0);
      routes.set(product, book);
    }
    return book;
  }
  function entry(bank: number, book: number) {
    check(s.closed[bank] === -1 && model.filed[bank] === 1);
    const bp = bank * B + book;
    const row = entries.get(bp) ?? account(bank, book);
    entries.set(bp, row);
    return row;
  }

  function buy(buyer: number, book: number, cost: number) {
    const row = entry(buyer, book);
    check(s.marketed[buyer] === -1 && !s.enforcement[buyer] && !s.runMonths[buyer] && !s.emergency[buyer]);
    row.spent = cents(row.spent + cost);
    row.cash = cents(row.cash - cost);
  }

  const files = new Map<number, { file: MaterialLoan; cell: number }>();
  const due = new Map(receipts.map((r) => [r.id, r]));
  check(due.size === receipts.length);
  const material = new Set<number>();
  const fee = c.config.sales.participations.servicingFee;
  type Service = ReturnType<typeof servicePrimary> | ReturnType<typeof serviceMatchedLoan>;
  type Observed = ReturnType<typeof readRetainedClose>[number];
  function service(loan: MatchedLoan, r: MatchedMonth | LedReceipt, observation: Observed | undefined): Service {
    if ('events' in r) {
      check(loan.primary && (!live || r.servicingFee === fee) && !material.has(loan.primary.loan));
      material.add(loan.primary.loan);
      if (loan.placements !== undefined) {
        check(observation?.runoff && 'runoff' in r);
        return serviceRetainedParts(c, loan, { ...observation.receipt, runoff: observation.runoff });
      }
      check(!('runoff' in r));
      return servicePrimary(c, loan, observation?.receipt ?? r);
    }
    check(!('runoff' in r) && loan.primary === undefined && loan.listing.lot.agent === undefined && !('liquidating' in loan) &&
      !('begin' in r || 'close' in r || 'servicingFee' in r || 'restructured' in r) && (loan.follows || !r.movements.some(m => m.kind === 'taken')));
    return serviceMatchedLoan(c.credit, loan, r);
  }
  const servicing: { owner: number; cash: number }[] = [];
  const serviced = (s.matched?.rights ?? []).map<Service>(({ book, loan }) => {
    const receipt = due.get(loan.id);
    const lot = loan.listing.lot;
    check(receipt && receipt.month === month && route(lot.product) === book);
    due.delete(loan.id);
    const observation = observed.get(loan.id);
    if (observation) {
      check(loan.primary && JSON.stringify(loan) === JSON.stringify(observation.title.loan) &&
        JSON.stringify(receipt) === JSON.stringify(observation.receipt));
      observed.delete(loan.id);
      const { file, cell } = observation;
      if (file && cell !== undefined) {
        check(file.stage === observation.stage);
        files.set(file.id, { file, cell });
      }
    }
    const result = service(loan, receipt, observation);
    if (!result.closed) {
      const late = 'events' in receipt ? receipt.stage === undefined ? undefined : lateFace(receipt.stage, result.loan.balance) : receipt.late;
      check(!('events' in receipt) || receipt.stage === undefined || !receipt.close.paying);
      rights.push({ book, loan: result.loan, ...(late && { late }) });
    }
    // The fee for a part whose loan was sold is its servicer's, where that is a bank.
    const servicer = 'skim' in receipt && receipt.skim ? servicerOf(s.matched?.rights ?? [], loan) : undefined;
    if (servicer !== undefined && 'skim' in receipt) {
      const row = entry(servicer, book);
      row.cash = cents(row.cash + receipt.skim);
      row.fees = cents(row.fees + receipt.skim);
      servicing.push({ owner: servicer, cash: receipt.skim });
    }
    for (const r of result.rows) {
      if (typeof r.owner !== 'number') continue;
      const row = entry(r.owner, book);
      row.cash = cents(row.cash + r.cash);
      row.interest = cents(row.interest + cents(r.interest + r.accretion));
      row.fees = cents(row.fees + cents(r.fee + r.gain));
      row.inKind = cents(row.inKind + r.inKind);
      row.nco = cents(row.nco + cents(r.loss - r.recovered));
    }
    return result;
  });
  check(!due.size && !observed.size);

  const seen = new Set<string>();
  // Do not issue a new right. Service has already accrued this month
  // to the previous slots, including any releases of purchase basis.
  const resales = deliveries.filter(d => d.retained !== undefined);
  const sales = resales.map(({ match, retained, stock, remaining, primary, opening }) => {
    const { lot } = match.listing;
    check(retained && live && primary === undefined && opening === undefined && lot.material !== undefined);
    const source = files.get(lot.material);
    const right = rights.find(x => x.loan.primary?.loan === lot.material);
    check(right && source && JSON.stringify(source.file) === JSON.stringify(retained) &&
      source.cell === lot.cell && source.file.balance === stock && right.loan.primary?.rate === lot.coupon &&
      right.loan.remaining === remaining && remaining === lot.remaining);
    const sale = placeRetainedPart(c, right.loan, source.file, match);
    check(!seen.has(sale.placement.ticket));
    seen.add(sale.placement.ticket);
    files.delete(lot.material);
    right.loan = sale.loan;
    for (const purchase of sale.purchases) buy(purchase.owner, right.book, purchase.cost);
    return structuredClone({ ...sale, file: source.file, match });
  }).sort((a, b) => a.placement.ticket < b.placement.ticket ? -1 : a.placement.ticket > b.placement.ticket ? 1 : 0);
  // A title the player sells on: the right goes on, and only its holder changes.
  const moves = deliveries.filter(d => d.match.listing.lot.title !== undefined).map(({ match: { listing, fills }, stock, remaining, retained, primary, opening, follows }) => {
    const { title, owner, product } = listing.lot, right = rights.find(x => x.loan.id === title), [fill] = fills;
    check(right && fill && fills.length === 1 && owner === 'player' && !(retained || primary || opening || follows) && listing.month === month && listing.right === 'whole' &&
      product === right.loan.listing.lot.product && listing.borrower === right.loan.listing.borrower && fill.principal === stock && right.loan.remaining === remaining);
    const move = resellTitle(right.loan, fill);
    right.loan = move.loan;
    if (typeof fill.buyer === 'number') buy(fill.buyer, right.book, move.cash);
    return move;
  });
  const batch = deliveries.filter(d => d.retained === undefined && d.match.listing.lot.title === undefined).map((delivery) => {
    const issued = issueMatchedLoans(month, [delivery], seen)[0];
    if (!issued) throw new RangeError('Missing industry delivery');
    seen.add(issued.ticket);
    return { delivery, issued };
  }).sort((a, b) => a.issued.ticket < b.issued.ticket ? -1 : a.issued.ticket > b.issued.ticket ? 1 : 0);

  const placed = new Map<number, number>();
  const sources = new Map<number, ReturnType<typeof deliverableLots>>();
  const issued = batch.map(({ delivery, issued: sale }) => {
    const { lot, right } = delivery.match.listing;
    const { owner, product, cell } = lot;
    const book = route(product);
    if (delivery.primary) {
      const loan = sale.loans[0];
      check(loan?.primary && !material.has(loan.primary.loan) && !delivery.match.look && !delivery.match.shortfall &&
        (!live || (delivery.primary.servicingFee === fee &&
          syndicationPolicy.shape.fee.safeParse(delivery.primary.agentFee).success)));
      verifyPrimary(c, loan);
      const agent = Number(lot.agent);
      const total = cents((placed.get(agent) ?? 0) + sale.sold);
      check(total <= c.config.syndications.panel.monthly);
      placed.set(agent, total);
      material.add(loan.primary.loan);
    } else if (live) check(delivery.primary === undefined && lot.agent === undefined &&
      (delivery.follows !== undefined) === (owner === 'player' && lot.material !== undefined && right === 'part'));
    if (owner === 'player' && lot.material !== undefined && !delivery.primary) check(!material.has(lot.material));
    if (typeof owner === 'number') {
      const row = entry(owner, book);
      check(s.marketed[owner] === -1 && !s.enforcement[owner] && !s.runMonths[owner] && !s.emergency[owner] &&
        lot.material === undefined && lot.agent === undefined && !delivery.opening);
      // A participation removes the entire attributed slice. Its retained
      // piece now lives only in slot zero. Unfilled whole stock stays pooled.
      const removed = right === 'part' ? delivery.stock : sale.sold;
      if (traced) {
        const legs = traced.get(delivery.match);
        check(legs && legs.reduce((sum, leg) => cents(sum + leg.principal), 0) === removed);
        for (const leg of legs) cells.set(leg.cell, cents((cells.get(leg.cell) ?? 0) + leg.principal));
      } else {
        // Standalone settlement of a contemporaneous, post-age lot.
        const bp = owner * B + book;
        const limit = Number.MAX_SAFE_INTEGER;
        const lots = sources.get(bp) ?? deliverableLots(c, model, s, owner,
          { book, product, sell: limit, buy: 0 }, limit, month, claims, originated);
        sources.set(bp, lots);
        const source = lots.find((x) => x.cell === cell && x.tier === lot.tier);
        check(!!source && source.product === product && source.bucket === lot.bucket && source.coupon === lot.coupon &&
          source.remaining === delivery.remaining && delivery.stock <= source.principal &&
          (right === 'whole' || sale.sold <= source.partial));
        cells.set(cell, cents((cells.get(cell) ?? 0) + removed));
      }
      row.removed = cents(row.removed + removed);
      row.cash = cents(row.cash + sale.cash);
      row.fees = cents(row.fees + sale.gain);
    }
    // Parts of the same file sold before keep their cents, on the smaller file.
    const { follows } = delivery;
    if (follows) for (const row of rights) if (row.loan.follows?.loan === follows.loan && row.loan.balance)
      row.loan = rebaseFollowed(row.loan, follows.balance - sale.sold);
    // Or the file goes whole, and they go with it.
    const { listing, fills: [fill] } = delivery.match;
    if (owner === 'player' && right === 'whole' && lot.material !== undefined && fill) for (const row of rights)
      if (row.loan.follows?.loan === lot.material) row.loan = joinPart(row.loan, { listing, buyer: fill.buyer }, delivery.remaining);
    for (const loan of sale.loans) {
      rights.push({ book, loan });
      for (const share of loan.shares) {
        if (typeof share.owner !== 'number' || share.owner === owner) continue;
        buy(share.owner, book, share.cost);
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
    check(cents(cents(change - row.removed) + row.inKind) === cents(cents(row.interest + row.fees) - cents(row.cash + row.nco)));
    return { ...row, bp, line, carrying, gross };
  });
  const property = new Map<number, number>();
  const oreo = model.sheet.columns.indexOf('otherRealEstate');
  for (const { bank, inKind } of journal) if (inKind) {
    check(oreo >= 0 && model.sheet.assetSign[oreo] === 1);
    const at = bank * model.sheet.count + oreo;
    property.set(at, cents((property.get(at) ?? 0) + inKind));
  }
  const transfers = [...property].map(([at, value]) => {
    const before = Number(s.sheet[at]), after = before + value / 100;
    check(before >= 0 && Number.isFinite(after) && after > before);
    return { at, after, bank: Math.floor(at / model.sheet.count), value };
  });
  // Detached copies keep the returned journal independent of future ticks
  // and prevent a consumer from changing the bank's title through that journal.
  return { reductions, transfers, journal, matched: { positions, rights: rights.map(detached) }, issued, serviced, ...(servicing.length && { servicing }), ...(moves.length && { moves }), ...(sales.length && { sales }) };
}
