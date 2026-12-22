/** Settlement of the other banks' loan trades (03 §2.1, 06 §6, 14 §4.6).
 * Build a complete journal before touching either side. The player uses
 * the very same issued rights and service rows, in integer cents. */
import { syndicationPolicy } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { leadTerms } from '../businesses/syndication-book';
import { serviceLedLoan, type LeadMonth } from './led-loans';
import { cents, roundHalfAway } from '../core/money';
import type { LoanRemovals } from './loan-delivery';
import { deliverableLots, marketBook, type Claims } from './loan-market';
import { issueMatchedLoans, serviceMatchedLoan, type MatchedMonth, type MatchedLoan } from './matched-loans';
import type { IndustryModel } from './model';
import { indexRights, validRights, type IndustryState } from './state';

// A payment deferral or term change restores payment without a cure
// receipt or a write-off. The material action must supply this evidence.
export type LedReceipt = LeadMonth & { readonly restructured?: true };
export interface IndustrySettlement {
  readonly catalog: Catalog;
  readonly month: number;
  /** Final authorized B matches. A traced AI sale keeps its original
   * ticket and signed terms. Its physical reductions travel separately.
   * The caller delivers the player side, including cash checks. */
  readonly deliveries: Parameters<typeof issueMatchedLoans>[1];
  readonly claims: Claims;
  /** Exactly one receipt per outstanding right, including claims only. */
  readonly receipts: readonly (MatchedMonth | LedReceipt)[];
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

export function verifyPrimary(c: Catalog, loan: MatchedLoan) {
  const { listing, shares } = loan, { lot, grade } = listing;
  const { products, panel, skin } = c.config.syndications;
  const retained = lot.principal - lot.partial;
  check(loan.primary && lot.agent !== undefined && cents(lot.agent) > 0 && shares[0]?.owner === 'player' &&
    products.includes(String(c.loans[lot.product]?.id)) &&
    Number.isSafeInteger(lot.product) && cents(lot.tier) >= 0 && lot.tier < c.tiers &&
    lot.bucket === 0 && lot.cell === (lot.product * c.tiers + lot.tier) * c.credit.buckets &&
    Number.isFinite(lot.coupon) && lot.coupon >= 0 && Number.isFinite(lot.remaining) && lot.remaining > 0 &&
    Number.isFinite(listing.monthlyLoss) && listing.monthlyLoss >= 0 && typeof listing.borrower === 'string' &&
    grade !== undefined && cents(grade) >= 0 && grade <= c.tiers && listing.outside === false && lot.whole === false &&
    shares.length - 1 <= panel.members && shares.slice(1).every(s => s.face <= panel.ticket && s.owner !== 'player') &&
    leadTerms(lot.principal, { house: retained, legal: retained, hold: 1, skin, room: panel.monthly, slots: 1 }).led);
}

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
      check(!waiting && !second && close.paying && first.monthly === close.rate / 12 &&
        (first.months === 1 || first.months === 2 || first.months === 3));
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
export function prepareSettlement(model: IndustryModel, s: IndustryState, order: IndustrySettlement,
  originated: Float64Array, available: (bank: number) => number, live = false, traced?: LoanRemovals) {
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
  const material = new Set<number>();
  const fee = c.config.sales.participations.servicingFee;
  type Service = ReturnType<typeof servicePrimary> | ReturnType<typeof serviceMatchedLoan>;
  const serviced = (s.matched?.rights ?? []).map<Service>(({ book, loan }) => {
    const receipt = due.get(loan.id);
    const lot = loan.listing.lot;
    check(receipt && receipt.month === month && route(lot.product) === book);
    due.delete(loan.id);
    function service(r: MatchedMonth | LedReceipt): Service {
      if ('events' in r) {
        check(loan.primary && (!live || r.servicingFee === fee) && !material.has(loan.primary.loan));
        material.add(loan.primary.loan);
        return servicePrimary(c, loan, r);
      }
      check(loan.primary === undefined && lot.agent === undefined && !('liquidating' in loan) &&
        !('begin' in r || 'close' in r || 'servicingFee' in r || 'restructured' in r) && !r.movements.some(m => m.kind === 'taken'));
      return serviceMatchedLoan(c.credit, loan, r);
    }
    const result = service(receipt);
    if (!result.closed) rights.push({ book, loan: result.loan });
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
  check(!due.size);

  const seen = new Set<string>();
  const batch = deliveries.map((delivery) => {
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
      !(owner === 'player' && lot.material !== undefined && right === 'part' && lot.partial < lot.principal));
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
    return { at, after };
  });
  // Detached copies keep the returned journal independent of future ticks
  // and prevent a consumer from changing the bank's title through that journal.
  return { reductions, transfers, journal, matched: { positions, rights: structuredClone(rights) }, issued, serviced };
}
