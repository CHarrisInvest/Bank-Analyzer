/**
 * Loans kept one by one that are drawn in steps (home construction: 07_lending_and_credit.md §5, §10). The record holds
 * what has been lent (`balance`) and the commitment that stands (`committed`), of which each month it pays it draws one
 * part more, to its last cent.
 *
 * A cohort keeps one figure for all its loans, the share of their commitments that is drawn (`LoanGrid.used`). It holds
 * loans of three months, so no loan's own share is the cohort's. So these loans draw first, each on its own commitment;
 * the rest of the cohort, the pool, draws on what is left of the cohort's; and the share is worked out again from both.
 * Whatever changes such a cohort's balance runs between `openDraws` and `closeDraws`. A cohort with no such loan is left
 * to the grid alone.
 */
import { roundHalfAway } from '../core/money';
import type { OwnDraws } from '../credit/draws';
import type { CreditModel } from '../credit/model';
import type { LoanGrid } from '../kernels/loan-grid';
import { cellOf, PAYING, type MaterialBook, type MaterialLoan } from './material';

/** What of its commitment stands: drawn, and still to draw. All it owes, for a loan with nothing to draw. */
export const committedOf = (loan: Pick<MaterialLoan, 'balance' | 'committed'>): number => loan.committed ?? loan.balance;

/** The pool of each cohort that holds such a loan: what it owes, and its commitment, cents. */
export type PoolDraws = ReadonlyMap<number, { readonly balance: number; readonly commitment: number }>;

function ownByCell(grid: LoanGrid, book: MaterialBook, cells: Iterable<number>, rolled: 0 | 1): Map<number, { balance: number; committed: number }> {
  const out = new Map([...cells].map((cell) => [cell, { balance: 0, committed: 0 }]));
  for (const loan of book.loans) {
    const row = out.get(cellOf(grid, book, loan, rolled));
    if (!row) continue;
    row.balance += loan.balance;
    row.committed += committedOf(loan);
  }
  return out;
}

/** The commitments of a cell, cents. */
export const commitmentIn = (grid: LoanGrid, cell: number): number => {
  const held = grid.balance[cell] as number, share = grid.used?.[cell] as number;
  return share > 0 ? held / share : held;
};

/** Reads the pools before a change; null where no loan kept one by one has anything to draw. `rolled` is 1 between the roll of the grid's vintages and that of the records (`matureMaterial`). */
export function openDraws(grid: LoanGrid, book: MaterialBook, rolled: 0 | 1 = 0): PoolDraws | null {
  if (!grid.used || !book.loans.some((loan) => loan.committed !== undefined)) return null;
  const cells = new Set(book.loans.flatMap((loan) => (loan.committed === undefined ? [] : [cellOf(grid, book, loan, rolled)])));
  return new Map([...ownByCell(grid, book, cells, rolled)].map(([cell, own]) => {
    const balance = Math.max(0, (grid.balance[cell] as number) - own.balance);
    return [cell, { balance, commitment: balance > 0 ? Math.max(balance, roundHalfAway(commitmentIn(grid, cell)) - own.committed) : 0 }];
  }));
}

/** After it: the pool's commitment has gone with its balance, each loan's is its own, and the cohort's share drawn is what both owe over both. */
export function closeDraws(grid: LoanGrid, book: MaterialBook, open: PoolDraws | null): void {
  if (!open || !grid.used) return;
  for (const [cell, own] of ownByCell(grid, book, open.keys(), 0)) {
    const held = grid.balance[cell] as number, was = open.get(cell), left = Math.max(0, held - own.balance);
    setShare(grid, cell, own.committed + (was && was.balance > 0 ? (was.commitment * left) / was.balance : left));
  }
}

/** The share drawn of a cell committed for `commitment` cents: nothing left to draw where less than half a cent is. */
export function setShare(grid: LoanGrid, cell: number, commitment: number): void {
  const held = grid.balance[cell] as number;
  if (grid.used) grid.used[cell] = commitment - held < 0.5 || !(held > 0) ? 0 : held / commitment;
}

/** The month's draws of these loans, each a part of its own commitment and the last part whatever is left of it; and what is left of each cohort for the pool (`drawCommitments`). Loans made this month, and loans behind, draw nothing. */
export function ownDraws(model: CreditModel, grid: LoanGrid, book: MaterialBook, month: number): { readonly cells: OwnDraws; readonly settle: () => void } | null {
  const pools = openDraws(grid, book);
  if (!pools) return null;
  const cells = new Map([...pools].map(([cell, pool]) => [cell, { ...pool, paying: 0, draws: 0, committed: 0 }]));
  const each: { loan: MaterialLoan; amount: number }[] = [];
  for (const loan of book.loans) {
    const row = cells.get(cellOf(grid, book, loan));
    if (!row) continue;
    row.committed += committedOf(loan);
    if (loan.stage !== PAYING || loan.made === month) continue;
    row.paying += loan.balance;
    if (loan.committed === undefined) continue;
    const part = loan.committed / (model.drawMonths[loan.product] as number), left = loan.committed - loan.balance;
    // A few cents of rounding make no part of their own.
    const amount = left < 1.5 * part ? left : roundHalfAway(part);
    row.draws += amount;
    each.push({ loan, amount });
  }
  return {
    cells,
    settle() {
      for (const { loan, amount } of each) {
        loan.balance += amount;
        if (loan.balance === loan.committed) delete loan.committed;
      }
      for (const [cell, { committed, commitment, balance }] of cells) setShare(grid, cell, committed + Math.max(commitment, balance));
    },
  };
}

/** What a commitment is once `now` is owed of the `was` it was drawn to: less by the same share, and nothing left to draw where the two meet. */
export function shrinkCommitment(loan: MaterialLoan, was: number, now: number): void {
  if (loan.committed === undefined) return;
  const left = Math.max(now, Math.floor(loan.committed * (now / was)));
  if (left > now && now > 0) loan.committed = left;
  else delete loan.committed;
}

/** Why the commitments of loans kept one by one cannot be a save's, or null: each has drawn a whole number of its parts, no more than its months allow, and they are no more than their cohort's. */
export function commitmentsProblem(model: CreditModel, grid: LoanGrid, book: MaterialBook, monthIndex: number, liquidating: number): string | null {
  for (const loan of book.loans) {
    const months = model.drawMonths[loan.product] as number, age = monthIndex - loan.made, wrong = `the loan to ${loan.borrower} has not drawn what it owes`;
    if (loan.committed === undefined) {
      if (months > 0 && loan.lead === '' && loan.stage !== liquidating && age < months) return wrong;
      continue;
    }
    const { committed, balance } = loan;
    if (!(months > 0) || !Number.isSafeInteger(committed) || committed <= balance || committed > loan.lent || loan.stage === liquidating) return wrong;
    const parts = Math.round((balance * months) / committed);
    if (parts < 1 || parts > age || Math.abs(balance - (committed * parts) / months) > 2 * age + 2) return wrong;
  }
  const open = openDraws(grid, book);
  if (open) for (const [cell, own] of ownByCell(grid, book, open.keys(), 0)) {
    const all = commitmentIn(grid, cell), pool = Math.max(0, (grid.balance[cell] as number) - own.balance);
    if (all < own.committed + pool - 100 || (pool === 0 && all > own.committed + 100)) return 'loans kept one by one are committed for more, or less, than their cohort is';
  }
  return null;
}
