/**
 * The interest that loans behind have missed (07_lending_and_credit.md §8.1): what each would have earned had it paid,
 * month by month at the month's rate, kept in whole cents until its borrower catches up and pays all of it.
 *
 * Interest accrues on the average of what pays as a month opens and closes (`accrueOnAverage`). So a loan behind misses
 * half a month's at each end: this pass runs beside `performingWeighted`, once as the month opens and once as it accrues.
 * `LoanGrid.arrears` holds it by cell and stage, the loans kept one by one within it, as `LoanGrid.late` holds what they
 * owe; such a loan's record holds its own. It is no asset of the bank: it is income when it is paid, and a loan that is
 * charged off, sold, or put on modified terms never pays it.
 *
 * Left out: cards, whose own statement collects every month missed (`stepDelinquency`), and failed collateral calls,
 * which never catch up.
 */
import { roundHalfAway } from '../core/money';
import { MONTHS_PER_YEAR } from '../core/time';
import { LATE, LATE_SLOTS, type LoanGrid } from '../kernels/loan-grid';
import { cellOf, PAYING, type MaterialBook, type MaterialLoan } from './material';

/** A month's missed interest by product, cents: owed as it opened, missed in it, paid by borrowers who caught up, and given up. What is owed at its close is the first two less the last two. */
export interface ArrearsMonth {
  readonly begin: Float64Array;
  readonly missed: Float64Array;
  readonly paid: Float64Array;
  readonly forgone: Float64Array;
}

export function createArrearsMonth(products: number): ArrearsMonth {
  const each = () => new Float64Array(products);
  return { begin: each(), missed: each(), paid: each(), forgone: each() };
}

/** Whether a loan in this stage may yet catch up: until its collateral is being sold. */
const mayCure = (stage: number) => stage !== PAYING && stage !== LATE.liquidation;

/** Half a month's interest on an amount behind, in cents not yet rounded. */
const half = (amount: number, coupon: number): number => (amount * coupon) / (2 * MONTHS_PER_YEAR);

/** Calls `each` with what of every cohort is behind in each stage and may yet catch up, but for the loans kept one by one. */
function eachPooled(grid: LoanGrid, own: ReadonlyMap<number, { balance: number }>, each: (product: number, slot: number, amount: number, coupon: number) => void): void {
  const { products, tiers, buckets, balance, coupon, late, securedLine: line } = grid;
  if (!late) return;
  const width = tiers * buckets;
  for (let p = 0; p < products; p++) {
    if (grid.issuing?.[p]) continue;
    for (let k = 0, cell = p * width; k < width; k++, cell++) {
      if (balance[cell] === 0) continue;
      for (let stage = 0; stage < LATE.liquidation; stage++) {
        const slot = cell * LATE_SLOTS + stage;
        let amount = late[slot] as number;
        if (amount === 0) continue;
        amount -= own.get(slot)?.balance ?? 0;
        if (line?.product === p) for (const call of line.deficiencies) if (call.cell === k && call.stage === stage) amount -= call.amount;
        if (amount > 0) each(p, slot, amount, coupon[cell] as number);
      }
    }
  }
}

/** Half a month's interest missed by every loan behind: as the month opens (`opening`, which also clears the month's figures), and as it accrues. */
export function missInterest(grid: LoanGrid, book: MaterialBook, month: ArrearsMonth, opening: boolean): void {
  const { products, tiers, buckets, balance, arrears, late, coupon, securedLine: line } = grid;
  if (!arrears || !late) return;
  // The loans kept one by one first: each misses its own, to the fraction of a cent, and its cohort the cents that makes.
  const own = new Map<number, { balance: number; cents: number }>();
  for (const loan of book.loans) {
    if (!mayCure(loan.stage) || grid.issuing?.[loan.product]) continue;
    const cell = cellOf(grid, book, loan), slot = cell * LATE_SLOTS + loan.stage, row = own.get(slot) ?? { balance: 0, cents: 0 };
    const { months, interest } = loan.arrears ?? { months: 0, interest: 0 };
    loan.arrears = { months: months + (opening ? 1 : 0), interest: interest + half(loan.balance, coupon[cell] as number) };
    own.set(slot, { balance: row.balance + loan.balance, cents: row.cents + roundHalfAway(loan.arrears.interest) - roundHalfAway(interest) });
  }
  const width = tiers * buckets;
  for (let p = 0; p < products; p++) {
    let missed = 0;
    if (!grid.issuing?.[p]) for (let k = 0, cell = p * width; k < width; k++, cell++) {
      if (balance[cell] === 0) continue;
      const at = cell * LATE_SLOTS;
      for (let stage = 0; stage < LATE.liquidation; stage++) {
        let amount = late[at + stage] as number;
        const owed = arrears[at + stage] as number;
        if (amount === 0) continue;
        const kept = own.size > 0 ? own.get(at + stage) : undefined;
        if (kept) amount -= kept.balance;
        if (line?.product === p) for (const call of line.deficiencies) if (call.cell === k && call.stage === stage) amount -= call.amount;
        const cents = (amount > 0 ? roundHalfAway(half(amount, coupon[cell] as number)) : 0) + (kept ? kept.cents : 0);
        missed += cents;
        arrears[at + stage] = owed + cents;
      }
    }
    if (opening) {
      // What the last month closed with, and not what the books show now: a quarter's roll that lost any of it would not tie.
      month.begin[p] = (month.begin[p] as number) + (month.missed[p] as number) - (month.paid[p] as number) - (month.forgone[p] as number);
      month.missed[p] = missed;
      month.paid[p] = 0;
      month.forgone[p] = 0;
    } else month.missed[p] = (month.missed[p] as number) + missed;
  }
}

/** Why the interest missed does not tie out, or null: whole cents, which roll forward by product. */
export function arrearsProblem(grid: LoanGrid, month: ArrearsMonth): string | null {
  const { arrears, balance, tiers, buckets } = grid;
  if (!arrears) return null;
  const whole = (n: unknown) => Number.isSafeInteger(n) && (n as number) >= 0;
  const width = tiers * buckets;
  const owed = new Float64Array(grid.products);
  for (let cell = 0; cell < balance.length; cell++) {
    // A cohort that owes nothing has missed nothing: what it held would not roll forward.
    if (balance[cell] === 0) continue;
    for (let slot = cell * LATE_SLOTS, end = slot + LATE_SLOTS; slot < end; slot++) {
      const interest = arrears[slot] as number;
      if (interest === 0) continue;
      if (!whole(interest)) return `a cohort has missed ${interest} cents of interest`;
      owed[(cell / width) | 0] = (owed[(cell / width) | 0] as number) + interest;
    }
  }
  for (let p = 0; p < owed.length; p++) {
    if (![month.begin[p], month.missed[p], month.paid[p], month.forgone[p]].every(whole)) return 'missed interest is no whole number of cents';
    const rolled = (month.begin[p] as number) + (month.missed[p] as number) - (month.paid[p] as number) - (month.forgone[p] as number);
    if (rolled !== owed[p]) return `missed interest is ${owed[p]} cents, and it rolls forward to ${rolled}`;
  }
  return null;
}

/** The least months a loan has been behind at a month's end, by the stage it is in; one in trouble has been in it since this month, and no longer. */
const LEAST_MONTHS = [0, 0, 1, 2];

/** What a save's rates say of how far a loan's may have moved. */
export interface RateRoom {
  readonly moved: (months: number) => number;
  readonly firstReset: ArrayLike<number>;
}
/** How far a cohort's rate may move by itself, as loans join it in its first quarters or are put on easier terms: a year's rate. */
const COHORT_ROOM = 0.02;


/**
 * What a save must also show, at a month's end: missed interest stands only against loans that may catch up; every loan behind has missed at least the half month just accrued, one
 * that fell behind this month that and no more, and none more than its months at a rate of 100% a year. A loan kept one by
 * one is held to its months, which set the fee on what others hold of it: what it has missed is that many months at its
 * rate now, as far as its rate can have moved in them. `moved` gives the furthest any market rate has stood from today's
 * in so many months; loans old enough to have had their rate set again (`firstReset`, by product) may have moved further.
 */
export function savedArrearsProblem(grid: LoanGrid, book: MaterialBook, monthIndex: number, room?: RateRoom): string | null {
  const { arrears, coupon, buckets } = grid;
  if (!arrears) return null;
  const wrong = 'the interest that loans behind have missed is not what they owe';
  const own = new Map<number, { balance: number; interest: number }>();
  const most = (balance: number, months: number) => Math.ceil((balance * (months + 1)) / MONTHS_PER_YEAR);
  for (const loan of book.loans as readonly MaterialLoan[]) {
    if (!mayCure(loan.stage) || grid.issuing?.[loan.product]) {
      if (loan.arrears) return wrong;
      continue;
    }
    const cell = cellOf(grid, book, loan), slot = cell * LATE_SLOTS + loan.stage, least = half(loan.balance, coupon[cell] as number);
    if (!loan.arrears) return wrong;
    const { months, interest } = loan.arrears;
    if (!Number.isSafeInteger(months) || !Number.isFinite(interest)) return wrong;
    if (months < (LEAST_MONTHS[loan.stage] as number) || (loan.stage === LATE.troubled && months !== 0) || months >= monthIndex - loan.made) return wrong;
    if (interest < least || (months === 0 && interest !== least) || interest > most(loan.balance, months)) return wrong;
    const age = book.quarter - loan.cohort, first = room ? (room.firstReset[loan.product] as number) : 0, year = coupon[cell] as number;
    if (room && year > 0 && age < buckets - 1 && !(first > 0 && age >= first)) {
      const own = room.moved(months) + (age * 3 <= months + 2 || (grid.modified?.[cell] as number) > 0 ? COHORT_ROOM : 0);
      if (Math.abs(interest / (2 * half(loan.balance, year)) - months - 0.5) > 0.49 + ((months + 0.5) * own) / year) return wrong;
    }
    const row = own.get(slot) ?? { balance: 0, interest: 0 };
    own.set(slot, { balance: row.balance + loan.balance, interest: row.interest + roundHalfAway(interest) });
  }
  let bad = false;
  const seen = new Set<number>();
  eachPooled(grid, own, (_, slot, amount, rate) => {
    seen.add(slot);
    const interest = (arrears[slot] as number) - (own.get(slot)?.interest ?? 0), least = roundHalfAway(half(amount, rate)), stage = slot % LATE_SLOTS;
    const bucket = ((slot / LATE_SLOTS) | 0) % buckets;
    // A cohort's oldest loans are its quarter's, but for the last, which holds everything older.
    const months = bucket === buckets - 1 ? monthIndex : Math.min(monthIndex, 3 * bucket + 2);
    if (interest < least || (stage === LATE.troubled && interest !== least) || interest > most(amount, months)) bad = true;
  });
  // A stage that is all loans kept one by one owes what they do, and one of failed calls alone owes nothing.
  for (let slot = 0; slot < arrears.length && !bad; slot++) if (arrears[slot] !== 0 && !seen.has(slot) && arrears[slot] !== (own.get(slot)?.interest ?? 0)) bad = true;
  return bad ? wrong : null;
}
