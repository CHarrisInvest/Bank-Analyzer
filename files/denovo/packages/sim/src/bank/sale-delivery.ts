/** Whole sales by the player. Keep B's original tickets distinct even
 * when rollVintages has put two different pools in the oldest bucket. */
import { openPeriod } from '../accounting/ledger';
import { mulDivFloor } from '../businesses/syndication-book';
import { cents, roundHalfAway } from '../core/money';
import type { lockLoanOrders } from '../game/loan-orders';
import { sameLot, type LoanMatch } from '../industry/loan-bids';
import type { LoanLot } from '../industry/loan-market';
import type { IndustrySettlement } from '../industry/matched-book';
import { LATE, LATE_SLOTS, lateIn, type LoanGrid } from '../kernels/loan-grid';
import type { Catalog } from './catalog';
import { playerLots } from './loan-inventory';
import { cellOf, gradeOf, PAYING, type MaterialBook } from './material';

type State = Parameters<typeof playerLots>[1];
type Signed = NonNullable<ReturnType<typeof lockLoanOrders>>;
type Delivery = IndustrySettlement['deliveries'][number];
type Claims = ReadonlyMap<number, number>;

export interface WholeSale extends Delivery {
  readonly original: LoanMatch;
  /** The actual physical cell, distinct from the ticket's opening cell. */
  readonly current: LoanLot;
  readonly ineligible: number;
  readonly provisional: number;
  readonly delivered: number;
}
export interface WholeSales {
  readonly deliveries: readonly WholeSale[];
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

function allocate(original: LoanMatch, current: LoanLot, stock: number, coupon: number, remaining: number): WholeSale {
  const prior = original.listing.lot;
  const provisional = amount(prior.principal - original.unfilled);
  const fills: LoanMatch['fills'] = [];
  let left = stock;
  for (const f of original.fills) {
    if (!left) break;
    const principal = Math.min(f.principal, left);
    const consideration = amount(roundHalfAway(principal * f.price));
    check(consideration && consideration <= f.consideration);
    fills.push({ ...f, principal, consideration });
    left -= principal;
  }
  const lot = { ...prior, coupon, remaining, principal: stock };
  const match = immutable({ listing: { ...original.listing, lot }, fills, unfilled: left });
  return Object.freeze({ original, current: Object.freeze(current), match, stock, remaining,
    provisional, delivered: stock - left, ineligible: prior.principal - stock });
}

/** Called by the attempt at clearing with the untouched prior close.
 * Observe the actual rolled book before new production, then repayments
 * before credit. No second loan simulation or independent credit draws. */
export function traceWholeSales(c: Catalog, s: State, locked: Signed, matches: readonly LoanMatch[], roll: boolean) {
  const { month, sales: { state: opening, instructions, reserved } } = locked;
  const old = opening.bank.loans, { grid: prior } = old;
  const last = prior.buckets - 1;
  const aged = (cell: number) => roll && cell % prior.buckets < last ? cell + 1 : cell;
  const lots = playerLots(c, opening, instructions, reserved);
  check(opening !== s && opening.meta.monthIndex === month && lots.length === locked.lots.length &&
    lots.every((x, i) => {
      const copy = locked.lots[i];
      return copy && sameLot(x, copy);
    }));
  const sources = new Map(lots.map(l => [key(l.cell, l.material), l]));
  const claims = new Map<number, number>();
  function reserve(target: Map<number, number>, cell: number, n: number) {
    check(amount(cell) < prior.cells);
    target.set(cell, amount((target.get(cell) ?? 0) + amount(n)));
  }
  for (const [cell, n] of [...reserved].sort(([a], [b]) => a - b)) reserve(claims, aged(cell), n);
  const rows = matches.map(original => {
    const { listing, fills, unfilled } = original, { lot, borrower } = listing;
    const id = key(lot.cell, lot.material), signed = sources.get(id);
    check(signed && sameLot(lot, signed) && sources.delete(id) && listing.month === month &&
      lot.owner === 'player' && lot.whole && listing.right === 'whole' && !original.look && !original.shortfall &&
      fills.length && borrower && !lot.partial && lot.agent === undefined);
    const buyers = new Set<LoanMatch['fills'][number]['buyer']>();
    let sold = 0;
    for (const f of fills) {
      check(!buyers.has(f.buyer) && f.buyer !== 'player' && (f.buyer !== 'outside' || listing.outside) &&
        amount(f.principal) && f.price > 0 && amount(f.consideration) &&
        roundHalfAway(f.principal * f.price) === f.consideration);
      buyers.add(f.buyer);
      sold = amount(sold + f.principal);
    }
    check(sold + amount(unfilled) === lot.principal);
    const file = old.material.loans.find(x => x.id === lot.material);
    if (lot.material !== undefined) check(file && !file.participated && file.borrower === borrower &&
      listing.grade === gradeOf(c.config.material, c.tiers, file) && !unfilled && fills.length === 1);
    const cell = aged(lot.cell), bucket = cell % prior.buckets;
    const joined = roll && bucket === last;
    const before = joined ? amount(paying(prior, cell - 1) + paying(prior, cell)) : paying(prior, lot.cell);
    check(before >= lot.principal);
    return { original: immutable(original), file, cell, bucket, before };
  });
  const { grid: g, material } = s.bank.loans;
  const period = () => check(s.meta.monthIndex === month && openPeriod(s.bank.ledger) === month &&
    s.bank.loans.grid === g && s.bank.loans.material === material && g !== prior &&
    material.quarter === old.material.quarter + Number(roll) && g.buckets === prior.buckets);
  let begun = false;
  return () => {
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
    return () => {
      period();
      check(!ran);
      ran = true;
      const kept = individuals(g, material, month);
      const survivors = positions.map(row => {
        const { cell, bucket, before, due, original } = row;
        const fresh = bucket ? 0 : amount(Number(g.fresh[cell / g.buckets]));
        const after = amount(paying(g, cell) - fresh);
        const pooled = Math.max(0, after - (kept.get(cell)?.paying ?? 0) - amount(g.modified?.[cell] ?? 0));
        const principal = original.listing.lot.principal;
        // A workout elsewhere in this same cohort can reduce the
        // weighted coupon and extend the average life. It must not
        // change the terms bought on this unmodified slice.
        if (!due && !fresh && !(roll && bucket === last) && after) {
          const modified = material.loans.some(x => x.modified && cellOf(g, material, x) === cell);
          check((g.coupon[cell] === row.coupon && g.remTerm[cell] === row.remaining) ||
            (modified && Number(g.coupon[cell]) <= row.coupon && Number(g.remTerm[cell]) >= row.remaining));
        }
        const limit = due ? 0 : mulDivFloor(principal, Math.min(before, after), before);
        return { ...row, pooled, limit, rate: g.coupon[cell], term: g.remTerm[cell], fresh };
      });
      function prepare(additional: Claims): WholeSales | Refusal {
        period();
        const reserved = new Map(claims);
        for (const [cell, n] of [...additional].sort(([a], [b]) => a - b)) reserve(reserved, cell, n);
        const pledged = new Set<string>();
        const lots = playerLots(c, { ...s, meta: { monthIndex: month + 1 } }, instructions, reserved,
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
          if (!now || now.cell !== cell || !limit) return refusal;
          let stock = now.principal;
          if (file) {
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
          deliveries.push(allocate(original, now, stock, coupon, remaining));
        }
        return { deliveries: Object.freeze(deliveries), reserved };
      }
      let prepared = false;
      return (additional: Claims): WholeSales | Refusal => {
        check(!prepared);
        prepared = true;
        const result = prepare(additional);
        if ('refused' in result) return result;
        const fingerprint = JSON.stringify([...result.reserved]);
        evidence.set(result, (catalog, state, lock, reserved, batch) => {
          check(catalog === c && state === s && lock === locked && reserved === result.reserved &&
            JSON.stringify([...reserved]) === fingerprint);
          const actual = batch.filter(d => d.match.listing.lot.owner === 'player' && d.match.listing.right === 'whole');
          check(actual.length === result.deliveries.length && actual.every((d, i) => result.deliveries[i] === d));
          const again = prepare(additional);
          check(!('refused' in again) && JSON.stringify([...again.reserved]) === fingerprint &&
            again.deliveries.every((d, i) => {
              const a = result.deliveries[i];
              return a && d.original === a.original && d.stock === a.stock && sameLot(d.current, a.current);
            }));
          return new Map(result.deliveries.map(d => [d, d.current]));
        });
        return Object.freeze(result);
      };
    };
  };
}
