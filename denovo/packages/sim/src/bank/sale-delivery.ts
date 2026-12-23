/** Signed sales by the player. Keep B's original tickets distinct even
 * when rollVintages has put two different pools in the oldest bucket. */
import { openPeriod } from '../accounting/ledger';
import { mulDivFloor } from '../businesses/syndication-book';
import { cents, roundHalfAway } from '../core/money';
import type { lockLoanOrders } from '../game/loan-orders';
import type { GameState } from '../game/state';
import { sameLot, type LoanMatch } from '../industry/loan-bids';
import type { LoanLot } from '../industry/loan-market';
import type { IndustrySettlement } from '../industry/matched-book';
import { checkSaleCredit } from '../industry/retained-parts';
import { LATE, LATE_SLOTS, lateIn, type LoanGrid } from '../kernels/loan-grid';
import type { Catalog } from './catalog';
import { deliveryLots, playerLots } from './loan-inventory';
import { cellOf, gradeOf, PAYING, type MaterialBook, type MaterialLoan } from './material';
import { readRetainedClose, type RetainedClose } from './retained-runoff';

type State = Parameters<typeof playerLots>[1];
type Signed = NonNullable<ReturnType<typeof lockLoanOrders>>;
type Delivery = IndustrySettlement['deliveries'][number];
type Claims = ReadonlyMap<number, number>;

export interface WholeSale extends Delivery {
  /** For a retained sale stock is the whole surviving file. The actual
   * offer, before fills, is match.listing.lot.partial. */
  readonly original: LoanMatch;
  /** The actual physical cell, distinct from the ticket's opening cell. */
  readonly current: LoanLot;
  readonly ineligible: number;
  readonly provisional: number;
  readonly delivered: number;
}
export interface WholeSales {
  readonly deliveries: readonly WholeSale[];
  readonly runoff?: RetainedClose;
  /** Opening claims rolled forward, plus additional current claims. */
  readonly reserved: Claims;
}
type Refusal = { refused: LoanMatch; reason: 'pledge' | 'stock' };
type Verify = (c: Catalog, state: State, locked: Signed, reserved: Claims,
  batch: readonly Delivery[]) => ReadonlyMap<Delivery, LoanLot>;
const evidence = new WeakMap<WholeSales, Verify>();

function check(ok: unknown): asserts ok {
  if (!ok) throw new RangeError('Invalid player sale evidence');
}

function amount(n: number): number {
  check(Number.isSafeInteger(n) && n >= 0);
  return cents(n);
}

export function verifyWholeSales(work: WholeSales, ...args: Parameters<Verify>) {
  const verify = evidence.get(work);
  check(verify);
  return verify(...args);
}

function paying(g: LoanGrid, cell: number) {
  check(g.late);
  return amount(amount(Number(g.balance[cell])) - amount(lateIn(g.late, cell)));
}

// The credit pass applies misses only to the pooled, seasoned, unmodified
// portion. Remove separately tracked material loans from that denominator
// and from the observed 30-day entries, including a whole file on offer.
function individuals(g: LoanGrid, m: MaterialBook, month: number) {
  const kept = new Map<number, { paying: number; behind: number }>();
  for (const loan of m.loans) {
    if (loan.made === month) continue;
    const cell = cellOf(g, m, loan);
    const row = kept.get(cell) ?? { paying: 0, behind: 0 };
    if (loan.stage === PAYING) row.paying = amount(row.paying + amount(loan.balance));
    if (loan.stage === LATE.missed || loan.stage === LATE.troubled)
      row.behind = amount(row.behind + amount(loan.balance));
    kept.set(cell, row);
  }
  return kept;
}

function key(cell: number, material?: number) {
  return material === undefined ? 'pool:' + cell : 'file:' + material;
}

function immutable(m: LoanMatch) {
  Object.freeze(m.listing.lot);
  Object.freeze(m.listing);
  m.fills.forEach(f => Object.freeze(f));
  Object.freeze(m.fills);
  return Object.freeze(m);
}

function allocate(original: LoanMatch, current: LoanLot, offered: number, coupon: number, remaining: number,
  retained?: MaterialLoan, follows?: Delivery['follows']): WholeSale {
  const prior = original.listing.lot;
  const provisional = amount(prior.principal - original.unfilled);
  const fills: LoanMatch['fills'] = [];
  let left = offered;
  for (const f of original.fills) {
    if (!left) break;
    const principal = Math.min(f.principal, left);
    const consideration = amount(roundHalfAway(principal * f.price));
    check(consideration && consideration <= f.consideration);
    fills.push({ ...f, principal, consideration });
    left -= principal;
  }
  const lot = retained ? { ...current, coupon, remaining, principal: offered, partial: offered }
    : { ...prior, coupon, remaining, principal: offered, ...(follows && { partial: offered }) };
  const match = immutable({ listing: { ...original.listing, lot }, fills, unfilled: left });
  return Object.freeze({ original, current: Object.freeze(current), match, stock: retained?.balance ?? offered, remaining,
    ...(retained && { retained: Object.freeze(retained) }), ...(follows && { follows: Object.freeze(follows) }),
    provisional, delivered: offered - left, ineligible: prior.principal - offered });
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function titleAtLock(c: Catalog, state: State & Partial<Pick<GameState, 'industry'>>, file: MaterialLoan, lot: LoanLot) {
  const desks = state.entityBooks?.syndications ?? [];
  const desk = desks.find(d => d.id === lot.agent);
  const book = desk?.book;
  check(book && desk && desk.completed === undefined && desks.filter(d => d.id === desk.id).length === 1 &&
    book.titles && book.titles.length === book.credits.length);
  const index = book.credits.findIndex(x => x.loan === file.id);
  const credit = book.credits[index], title = book.titles[index];
  const rights = state.industry?.matched?.rights.filter(x => x.loan.primary?.loan === file.id);
  check(credit && title && title.stage === PAYING && title.loan.month === state.meta.monthIndex - 1 &&
    title.loan.listing.lot.agent === file.agent && title.loan.primary?.loan === file.id &&
    file.share === file.lent / credit.asked && file.lead === '' && file.sbaSold === undefined &&
    file.sbaSeverity === undefined && credit.rate === lot.coupon && rights?.length === 1 && same(rights[0]?.loan, title.loan));
  checkSaleCredit(c, title.loan, credit);
  return title;
}

/** Called by the attempt at clearing with the untouched prior close.
 * Observe the actual rolled book before new production, then repayments
 * before credit. No second loan simulation or independent credit draws. */
export function traceWholeSales(c: Catalog, s: State, locked: Signed, matches: readonly LoanMatch[], roll: boolean):
  () => () => (additional: Claims) => WholeSales | Refusal {
  return trace(c, s, locked, matches, roll, false).rolled;
}

/** Pass every filled player sale in B order, before beginLoanMonth.
 * Supply firstSales to openRetainedRunoff alongside all old titles. */
export function tracePlayerSales(c: Catalog, s: GameState, locked: Signed, matches: readonly LoanMatch[], roll: boolean) {
  return trace(c, s, locked, matches, roll, true);
}

function trace(c: Catalog, s: State & Partial<Pick<GameState, 'industry'>>, locked: Signed,
  matches: readonly LoanMatch[], roll: boolean, mixed: boolean) {
  const { month, sales: { state: opening, instructions, reserved } } = locked;
  const signature = () => JSON.stringify([instructions, locked.lots, [...reserved]]);
  const signedTerms = signature();
  const firstSales: number[] = [];
  const old = opening.bank.loans, { grid: prior } = old;
  const last = prior.buckets - 1;
  const aged = (cell: number) => roll && cell % prior.buckets < last ? cell + 1 : cell;
  const lots = playerLots(c, opening, instructions, reserved);
  check(opening !== s && opening.meta.monthIndex === month && lots.length === locked.lots.length &&
    lots.every((x, i) => {
      const copy = locked.lots[i];
      return copy && sameLot(x, copy);
    }));
  // A loan held by title leaves no cohort: its cell says only how long it has to run, and may be a pool's too.
  const sources = new Map(lots.filter(l => l.title === undefined).map(l => [key(l.cell, l.material), l]));
  const claims = new Map<number, number>();
  function reserve(target: Map<number, number>, cell: number, n: number) {
    check(amount(cell) < prior.cells);
    target.set(cell, amount((target.get(cell) ?? 0) + amount(n)));
  }
  for (const [cell, n] of [...reserved].sort(([a], [b]) => a - b)) reserve(claims, aged(cell), n);
  const rows = matches.map(original => {
    const { listing, fills, unfilled } = original, { lot, borrower } = listing;
    const id = key(lot.cell, lot.material), signed = sources.get(id);
    const part = listing.right === 'part';
    check(signed && sameLot(lot, signed) && sources.delete(id) && listing.month === month &&
      lot.owner === 'player' && original.look === undefined && original.shortfall === undefined &&
      fills.length && borrower && (part ? mixed && !lot.whole && lot.material !== undefined &&
        lot.partial === lot.principal && listing.outside === false && Number.isFinite(listing.monthlyLoss) &&
        listing.monthlyLoss >= 0 : lot.whole && listing.right === 'whole' && !lot.partial && lot.agent === undefined));
    const buyers = new Set<LoanMatch['fills'][number]['buyer']>();
    let sold = 0;
    for (const [i, f] of fills.entries()) {
      check(!buyers.has(f.buyer) && f.buyer !== 'player' && (f.buyer !== 'outside' || listing.outside) &&
        amount(f.principal) && f.price > 0 && amount(f.consideration) &&
        roundHalfAway(f.principal * f.price) === f.consideration);
      if (part) {
        const prev = fills[i - 1], { lowest, highest } = c.config.sales.portfolio.price;
        check(typeof f.buyer === 'number' && s.industry?.closed[amount(f.buyer)] === -1 &&
          f.price >= lowest && f.price <= highest && (!prev || prev.price > f.price ||
            (prev.price === f.price && Number(prev.buyer) < f.buyer)));
      }
      buyers.add(f.buyer);
      sold = amount(sold + f.principal);
    }
    check(sold + amount(unfilled) === lot.principal);
    const file = old.material.loans.find(x => x.id === lot.material);
    if (lot.material !== undefined) check(file && file.borrower === borrower &&
      listing.grade === gradeOf(c.config.material, c.tiers, file) &&
      (part ? lot.agent !== undefined || (!file.participated && file.balance > lot.principal) :
        !file.participated && !unfilled && fills.length === 1));
    const title = part && file && lot.agent !== undefined ? titleAtLock(c, opening, file, lot) : undefined;
    if (title && file) {
      check(same(titleAtLock(c, s, file, lot), title) && same(file, s.bank.loans.material.loans.find(x => x.id === file.id)));
      if (!title.loan.placements) firstSales.push(file.id);
    }
    const cell = aged(lot.cell), bucket = cell % prior.buckets;
    const joined = roll && bucket === last;
    const before = joined ? amount(paying(prior, cell - 1) + paying(prior, cell)) : paying(prior, lot.cell);
    check(before >= lot.principal);
    return { original: immutable(original), file, title: title && structuredClone(title), cell, bucket, before };
  });
  const { grid: g, material } = s.bank.loans;
  const period = () => check(signature() === signedTerms && locked.sales.state === opening &&
    locked.sales.instructions === instructions && locked.sales.reserved === reserved &&
    opening.meta.monthIndex === month && s.meta.monthIndex === month && openPeriod(s.bank.ledger) === month &&
    s.bank.loans.grid === g && s.bank.loans.material === material && g !== prior &&
    material.quarter === old.material.quarter + Number(roll) && g.buckets === prior.buckets);
  let begun = false;
  function rolled() {
    period();
    check(!begun);
    begun = true;
    const positions = rows.map(row => {
      const { cell, bucket, before, original } = row;
      const lot = original.listing.lot;
      const balloon = Number(c.loanRules.balloonQuarter[lot.product]);
      const due = roll && balloon > 0 && bucket >= balloon;
      // In the terminal merge the weighted average is no longer a
      // source-specific quote. Preserve the sealed note coupon there.
      const coupon = roll && bucket === last ? lot.coupon : Number(g.coupon[cell]);
      check(Number.isFinite(coupon) && coupon >= 0 && paying(g, cell) === (due ? 0 : before));
      // An incoming vintage or new production must never extend the
      // contractual life of the slice bid upon.
      const amortizes = bucket >= Number(c.loanInterestOnlyQuarters[lot.product]);
      const remaining = amortizes && lot.remaining > 1 ? Math.fround(lot.remaining - 1) : lot.remaining;
      return { ...row, coupon, remaining, due: due || (amortizes && lot.remaining <= 1) };
    });
    let ran = false;
    // From here to the month's payments, only what is done about single loans moves a cohort's terms.
    material.easedCells = [];
    return () => {
      period();
      check(!ran && material.easedCells);
      ran = true;
      const eased = new Set(material.easedCells);
      delete material.easedCells;
      const kept = individuals(g, material, month);
      const survivors = positions.map(row => {
        const { cell, bucket, before, due, original } = row;
        const fresh = bucket ? 0 : amount(Number(g.fresh[cell / g.buckets]));
        const after = amount(paying(g, cell) - fresh);
        const pooled = Math.max(0, after - (kept.get(cell)?.paying ?? 0) - amount(g.modified?.[cell] ?? 0));
        const principal = original.listing.lot.principal;
        // A workout this month of another loan of the cohort, sold
        // or not since, can reduce the weighted coupon and extend
        // the average life. It must not change the terms bought on
        // this unmodified slice.
        if (!row.title && !due && !fresh && !(roll && bucket === last) && after) {
          check((g.coupon[cell] === row.coupon && g.remTerm[cell] === row.remaining) ||
            (eased.has(cell) && Number(g.coupon[cell]) <= row.coupon && Number(g.remTerm[cell]) >= row.remaining));
        }
        const limit = due ? 0 : mulDivFloor(principal, Math.min(before, after), before);
        return { ...row, pooled, limit, rate: g.coupon[cell], term: g.remTerm[cell], fresh };
      });
      function prepare(additional: Claims, close?: RetainedClose): WholeSales | Refusal {
        period();
        const observations = close ? readRetainedClose(close, c, month, s) : [];
        const reserved = new Map(claims);
        for (const [cell, n] of [...additional].sort(([a], [b]) => a - b)) reserve(reserved, cell, n);
        const pledged = new Set<string>();
        const lots = deliveryLots(c, s, opening, instructions, reserved,
          (cell, file) => pledged.add(key(cell, file)));
        const available = new Map(lots.map(l => [key(l.cell, l.material), l]));
        const files = individuals(g, material, month);
        const taken = new Map<number, number>(), deliveries: WholeSale[] = [];
        for (const row of survivors) {
          const { original, cell, file, limit, coupon, remaining, pooled } = row;
          const eased = amount(g.modified?.[cell] ?? 0) > 0;
          check(g.late && (row.bucket || g.fresh[cell / g.buckets] === row.fresh) &&
            ((g.coupon[cell] === row.rate && g.remTerm[cell] === row.term) ||
              (eased && Number(g.coupon[cell]) <= Number(row.rate) && Number(g.remTerm[cell]) >= Number(row.term))));
          const id = key(cell, file?.id), now = available.get(id);
          const refusal: Refusal = { refused: original, reason: pledged.has(id) ? 'pledge' : 'stock' };
          if (row.title && file) {
            const observed = observations.find(x => x.title.loan.id === row.title?.loan.id);
            check(observed && same(observed.title, row.title) && same(observed.priorFile, file) &&
              same(titleAtLock(c, opening, file, original.listing.lot), row.title));
            const { receipt, file: current } = observed;
            if (!now || !current || row.due || observed.stage !== PAYING || current.modified ||
              current.cohort !== file.cohort || current.industry !== file.industry || current.county !== file.county ||
              observed.cell !== cell || now.cell !== cell || !receipt.begin.paying || !receipt.close.paying ||
              receipt.restructured || receipt.events.length || current.balance > file.balance) return refusal;
            check(current.balance === receipt.close.balance && now.coupon === receipt.close.rate &&
              now.agent === original.listing.lot.agent && !now.whole && now.partial === now.principal);
            const offered = Math.min(original.listing.lot.principal, now.principal);
            deliveries.push(allocate(original, now, offered, now.coupon, Math.max(1, row.title.loan.remaining - 1), current));
            continue;
          }
          if (!now || now.cell !== cell || !limit) return refusal;
          let stock = now.principal;
          let follows: Delivery['follows'];
          if (file && original.listing.right === 'part') {
            // The bank keeps the rest and services it: any payment since the lock is shared by both.
            const loan = material.loans.find(x => x.id === file.id);
            if (!loan || loan.cohort !== file.cohort || loan.made !== file.made || loan.agent !== undefined ||
              loan.borrower !== file.borrower || loan.lent !== file.lent || loan.county !== file.county ||
              loan.industry !== file.industry || loan.participated || loan.balance > file.balance || loan.made >= month) return refusal;
            stock = Math.min(original.listing.lot.principal, now.principal);
            check(!now.whole && now.partial === now.principal && stock < loan.balance);
            follows = { loan: loan.id, balance: loan.balance };
          } else if (file) {
            const loan = material.loans.find(x => x.id === file.id);
            if (!loan || loan.cohort !== file.cohort || loan.made !== file.made ||
              loan.borrower !== file.borrower || loan.lent !== file.lent || loan.county !== file.county ||
              loan.industry !== file.industry || loan.participated || loan.balance > Math.min(limit, file.balance) ||
              loan.balance !== stock || loan.made >= month) return refusal;
          } else {
            // Ignore cures. At most the post-runoff performing principal
            // less all possible new misses and troubled entries survives.
            const at = cell * LATE_SLOTS;
            const late = amount(Number(g.late[at + LATE.missed])) + amount(Number(g.late[at + LATE.troubled]));
            const entered = Math.max(0, late - (files.get(cell)?.behind ?? 0));
            const covered = pooled ? mulDivFloor(Math.min(limit, pooled), Math.max(0, pooled - entered), pooled) : 0;
            const used = taken.get(cell) ?? 0;
            stock = Math.min(covered, amount(stock - used));
            if (!stock) return refusal;
            taken.set(cell, amount(used + stock));
          }
          deliveries.push(allocate(original, now, stock, coupon, remaining, undefined, follows));
        }
        return { deliveries: Object.freeze(deliveries), reserved, ...(close && { runoff: close }) };
      }
      let prepared = false;
      return (additional: Claims, close?: RetainedClose): WholeSales | Refusal => {
        check(!prepared);
        prepared = true;
        const result = prepare(additional, close);
        if ('refused' in result) return result;
        const fingerprint = JSON.stringify([...result.reserved]);
        evidence.set(result, (catalog, state, lock, reserved, batch) => {
          check(catalog === c && state === s && lock === locked && reserved === result.reserved &&
            JSON.stringify([...reserved]) === fingerprint);
          const actual = batch.filter(d => d.match.listing.lot.owner === 'player' && d.match.listing.lot.title === undefined &&
            (d.match.listing.right === 'whole' || (mixed && !d.primary)));
          check(actual.length === result.deliveries.length && actual.every((d, i) => result.deliveries[i] === d));
          const again = prepare(additional, close);
          check(!('refused' in again) && JSON.stringify([...again.reserved]) === fingerprint &&
            again.deliveries.every((d, i) => {
              const a = result.deliveries[i];
              return a && d.original === a.original && d.stock === a.stock && sameLot(d.current, a.current) &&
                same(d.match, a.match) && same(d.retained, a.retained) && same(d.follows, a.follows);
            }));
          return new Map(result.deliveries.map(d => [d, d.current]));
        });
        return Object.freeze(result);
      };
    };
  }
  return { firstSales: Object.freeze(firstSales), rolled };
}
