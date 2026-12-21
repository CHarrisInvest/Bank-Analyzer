/** The player's own signed sales at lock (07 §§10–11). These are alternatives
 * to sending the same principal outside, never an extra source of proceeds.
 */
import { LOAN_LENDERS } from '@denovo/config';
import { others } from '../businesses/syndication-book';
import { roundHalfAway } from '../core/money';
import type { GameState } from '../game/state';
import { marketBook, type LoanLot } from '../industry/loan-market';
import { LATE, lateIn, LATE_SLOTS } from '../kernels/loan-grid';
import type { PlayerBank } from './bank';
import { advancesOwed } from './borrowing';
import type { Catalog } from './catalog';
import type { PoolSale } from './loan-book';
import { cellOf, loansApart, materialProblem, PAYING, type LoanAction } from './material';
import { loanCollateral } from './pledging';

function cents(n: number) {
  if (!Number.isSafeInteger(n) || n < 0) throw new RangeError('Invalid player loan inventory');
  return n;
}

/** Reserve loan collateral across both kinds of signed sale. Do not pledge
 * additional securities to support a sale. Each lender shares room across
 * its products, but loanCollateral floors each product separately (5.5.6).
 */
function saleCapacity(c: Catalog, bank: PlayerBank, reserved: ReadonlyMap<number, number>) {
  const { borrowings: b, loans: book } = bank, g = book.grid;
  // Totalling the advance ladder writes both scratch arrays.
  const owed = {
    homeLoanBank: cents(advancesOwed({ ...b, due: b.due.slice(), weighted: b.weighted.slice() })),
    discountWindow: cents(b.discountWindow),
  };
  const room = loanCollateral(c, book);
  for (const lender of LOAN_LENDERS) room[lender] = cents(room[lender]) - owed[lender];

  const good = new Float64Array(g.products), width = g.tiers * g.buckets;
  for (let p = 0; p < g.products; p++) {
    const lender = LOAN_LENDERS[Number(c.loanLender[p])], rate = Number(c.loanLendable[p]);
    if (!lender || !rate || !owed[lender]) continue;
    // Prior reservations consume collateral even if this product is not
    // offered again. Early arrears are collateral but cannot be sold.
    let held = 0, claimed = 0;
    for (let cell = p * width; cell < (p + 1) * width; cell++) {
      const balance = cents(Number(g.balance[cell]));
      const at = cell * LATE_SLOTS;
      const ineligible = cents(Number(g.late?.[at + LATE.days90])) + cents(Number(g.late?.[at + LATE.liquidation]));
      held += cents(balance - ineligible);
      claimed += cents(reserved.get(cell) ?? 0);
    }
    const remaining = cents(held) - cents(claimed);
    good[p] = cents(remaining);
    room[lender] -= Math.floor(held * rate) - Math.floor(remaining * rate);
  }

  return (p: number, requested: number, indivisible: boolean) => {
    cents(requested);
    const lender = LOAN_LENDERS[Number(c.loanLender[p])], rate = Number(c.loanLendable[p]);
    if (!lender || !rate || !owed[lender]) return requested;
    if (room[lender] < 0) return 0;
    const held = Number(good[p]), before = Math.floor(held * rate);
    const cost = (n: number) => before - Math.floor((held - n) * rate);
    let n = Math.min(requested, held);
    if (cost(n) > room[lender]) {
      if (indivisible) return 0;
      // Inverting the haircut can miss the last cent at a rounding boundary.
      let low = 0, high = n;
      while (high - low > 1) {
        const mid = low + Math.floor((high - low) / 2);
        if (cost(mid) <= room[lender]) low = mid;
        else high = mid;
      }
      n = low;
    }
    if (indivisible && n < requested) return 0;
    room[lender] -= cost(n);
    good[p] = held - n;
    return n;
  };
}

/** Read only the prior close. A later pass must remap vintages after the
 * quarter roll and recalculate available amounts after workouts and runoff.
 * Reservations are cents of pooled paying stock, excluding material loans.
 */
export function playerLots(c: Catalog, s: Pick<GameState, 'bank' | 'entityBooks'> & { meta: { monthIndex: number } },
  signed: { loanActions: readonly LoanAction[]; poolSales: readonly PoolSale[] },
  reserved: ReadonlyMap<number, number>): LoanLot[] {
  const { bank } = s, book = bank.loans, g = book.grid, m = book.material;
  const month = s.meta.monthIndex, lots: LoanLot[] = [];
  if (!signed.poolSales.length && !signed.loanActions.some((x) => x.action === 'sell' || x.action === 'participate')) return lots;
  if (!Number.isSafeInteger(month) || month < 0 || !Number.isSafeInteger(m.quarter) || m.quarter < 0) throw new RangeError('Invalid loan inventory period');
  const problem = materialProblem(c, g, m, true);
  if (problem) throw new RangeError(problem);
  if (!g.late || !g.quantized || g.products !== c.loans.length || g.tiers !== c.tiers ||
    g.scheme.kind !== 'vintage' || g.buckets !== c.config.cohorts.playerVintageQuarters + 1) throw new RangeError('Invalid loan inventory grid');
  const pending = s.entityBooks?.trusts ?? [];
  const eligible = (p: number) => marketBook(c, p) && !pending.some((d) => d.pending?.issue?.product === c.loans[p]?.id);
  const available = saleCapacity(c, bank, reserved);
  function terms(cell: number) {
    const coupon = Number(g.coupon[cell]), remaining = Number(g.remTerm[cell]);
    if (!Number.isFinite(coupon) || !Number.isFinite(remaining) || coupon < 0 || remaining < 0) throw new RangeError('Invalid loan terms');
    return { cell, bucket: cell % g.buckets, coupon, remaining };
  }
  const ids = new Set<number>(), individual = new Map<number, number>();
  for (const x of m.loans) {
    if (!Number.isSafeInteger(x.id) || x.id <= 0 || ids.has(x.id) || !Number.isInteger(x.product) ||
      !Number.isInteger(x.tier) || !Number.isInteger(x.stage) || x.stage < PAYING || x.stage >= LATE_SLOTS ||
      !Number.isInteger(x.cohort) || x.cohort < 0 || x.cohort > m.quarter ||
      !Number.isInteger(x.made) || x.made < 0 || x.made >= month) throw new RangeError('Invalid material loan identity');
    ids.add(x.id);
    if (x.stage === PAYING) {
      const cell = cellOf(g, m, x);
      individual.set(cell, cents((individual.get(cell) ?? 0) + x.balance));
    }
  }
  const listed = new Set<number>();
  for (const action of signed.loanActions) {
    if (action.action !== 'sell' && action.action !== 'participate') continue;
    const loan = m.loans.find((x) => x.id === action.loan);
    if (!loan || listed.has(loan.id)) continue;
    listed.add(loan.id);
    if (loan.lead || loan.sbaSold || loan.stage !== PAYING || loan.modified || !eligible(loan.product)) continue;
    const cell = cellOf(g, m, loan), file = terms(cell);
    // The book check permits a rounding difference between individual
    // loans and their cohort. Never offer that difference to a buyer.
    const paying = cents(Number(g.balance[cell])) - cents(lateIn(g.late, cell));
    if (!file.remaining || paying < Number(individual.get(cell))) continue;
    let keep = 1;
    const led = s.entityBooks?.syndications?.flatMap((desk) =>
      desk.book.credits.filter((x) => x.loan === loan.id).map((credit) => ({ desk, credit }))) ?? [];
    if (loan.agent !== undefined || led.length) {
      const entry = led[0];
      if (!entry || led.length !== 1 || entry.desk.id !== loan.agent) throw new RangeError('Invalid syndication owner');
      const { credit } = entry;
      if (credit.product !== loan.product || credit.tier !== loan.tier || credit.balance !== loan.balance ||
        credit.borrower !== loan.borrower || credit.opened !== loan.made || !credit.paying ||
        credit.retained !== loan.lent || credit.placed !== loan.participated) throw new RangeError('Missing led credit');
      keep = Math.max(keep, Math.ceil((loan.balance + others(credit, loan.balance)) * c.config.syndications.skin));
    }
    const whole = action.action === 'sell';
    if (whole && (loan.agent !== undefined || loan.share !== 1)) continue;
    const share = action.share ?? 0;
    if (!whole && !(share > 0 && share < 1)) continue;
    const wanted = whole ? loan.balance : Math.max(0, Math.min(loan.balance - keep, roundHalfAway(loan.balance * share)));
    const principal = available(loan.product, wanted, whole);
    if (principal) lots.push({ owner: 'player', product: loan.product, tier: loan.tier, ...file, material: loan.id,
      ...(loan.agent === undefined ? {} : { agent: loan.agent }), principal, whole, partial: whole ? 0 : principal });
  }

  if (!signed.poolSales.length) return lots;
  const apart = loansApart(g, m, month - 1, { paying: new Float64Array(g.cells), late: new Float64Array(g.cells * LATE_SLOTS) });
  const pools = new Set<number>();
  for (const { product, share, kind } of signed.poolSales) {
    if (kind !== 'paying' || !eligible(product) || pools.has(product) || !(share > 0 && share <= 1)) continue;
    pools.add(product);
    for (let tier = 0; tier < g.tiers; tier++) for (let k = 0; k < g.buckets; k++) {
      const row = product * g.tiers + tier, cell = row * g.buckets + k;
      const balance = cents(Number(g.balance[cell]));
      let late = 0;
      for (let j = 0; j < LATE_SLOTS; j++) late += cents(Number(g.late[cell * LATE_SLOTS + j]));
      if (late > balance) throw new RangeError('Invalid pool arrears');
      const fresh = k ? 0 : cents(Number(g.fresh[row]));
      const excluded = Math.max(individual.get(cell) ?? 0, fresh + Number(apart.paying[cell]));
      const paying = balance - late - excluded - cents(g.modified?.[cell] ?? 0) - cents(reserved.get(cell) ?? 0);
      if (paying <= 0) continue;
      const file = terms(cell);
      if (!file.remaining) continue;
      const principal = available(product, Math.floor(paying * share), false);
      if (principal) lots.push({ owner: 'player', product, tier, ...file, principal, whole: true, partial: 0 });
    }
  }
  return lots;
}
