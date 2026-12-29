/** The player's own signed sales at lock (07 §§10–11). These are alternatives
 * to sending the same principal outside, never an extra source of proceeds.
 */
import { LOAN_LENDERS } from '@denovo/config';
import { minimumRetained, others } from '../businesses/syndication-book';
import { roundHalfAway } from '../core/money';
import type { GameState } from '../game/state';
import { marketBook, type LoanLot } from '../industry/loan-market';
import { LATE, lateIn, LATE_SLOTS } from '../kernels/loan-grid';
import type { PlayerBank } from './bank';
import { advancesOwed } from './borrowing';
import type { Catalog } from './catalog';
import type { PoolSale } from './loan-book';
import { cellOf, loansApart, materialProblem, PAYING, type LoanAction } from './material';
import { titleLots } from './title-sales';
import { loanCollateral } from './pledging';

function cents(n: number) {
  if (!Number.isSafeInteger(n) || n < 0) throw new RangeError('Invalid player loan inventory');
  return n;
}

/** Reserve loan collateral across both kinds of signed sale. Do not pledge
 * additional securities to support a sale. Each lender shares room across
 * its products, but loanCollateral floors each product separately (5.5.6).
 */
function saleCapacity(c: Catalog, bank: PlayerBank, balance: Float64Array) {
  const { borrowings: b, loans: book } = bank, g = book.grid;
  // Totalling the advance ladder writes both scratch arrays.
  const owed = {
    homeLoanBank: cents(advancesOwed({ ...b, due: b.due.slice(), weighted: b.weighted.slice() })),
    discountWindow: cents(b.discountWindow),
  };
  const room = loanCollateral(c, { ...book, grid: { ...g, balance } });
  for (const lender of LOAN_LENDERS) room[lender] = cents(room[lender]) - owed[lender];

  const good = new Map<number, number>(), width = g.tiers * g.buckets;
  // As in loanCollateral, early arrears are collateral but cannot be sold.
  function opening(p: number) {
    let held = 0;
    for (let cell = p * width; cell < (p + 1) * width; cell++) {
      const amount = cents(Number(balance[cell]));
      if (!amount) continue;
      const at = cell * LATE_SLOTS;
      const ineligible = cents(Number(g.late?.[at + LATE.days90])) + cents(Number(g.late?.[at + LATE.liquidation]));
      held += cents(amount - ineligible);
    }
    return cents(held);
  }

  return (p: number, requested: number, indivisible: boolean) => {
    let n = cents(requested);
    const lender = LOAN_LENDERS[Number(c.loanLender[p])], rate = Number(c.loanLendable[p]);
    if (!lender || !rate || !owed[lender]) return requested;
    if (room[lender] < 0) return 0;
    const held = good.get(p) ?? opening(p), before = Math.floor(held * rate);
    const cost = (n: number) => before - Math.floor((held - n) * rate);
    if (n > held) throw new RangeError('Sale exceeds remaining collateral stock');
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
    room[lender] -= cost(n);
    good.set(p, held - n);
    return n;
  };
}

/** Read only the prior close. A later pass must remap vintages after the
 * quarter roll and recalculate available amounts after workouts and runoff.
 * Reservations are cents of pooled paying stock, excluding material loans.
 */
type InventoryState = Pick<GameState, 'bank' | 'entityBooks'> & Partial<Pick<GameState, 'industry'>> & { meta: { monthIndex: number } };
export function playerLots(c: Catalog, s: InventoryState,
  signed: { loanActions: readonly LoanAction[]; poolSales: readonly PoolSale[] },
  reserved: ReadonlyMap<number, number>,
  pledged?: (cell: number, material?: number) => void): LoanLot[] {
  return [...inventory(c, s, signed, reserved, pledged), ...titleLots(c, s, signed.loanActions)];
}

/** At delivery eligibility and pledge room are current. Only the desk
 * stays at the prior close, until both books post the common result. */
export function deliveryLots(c: Catalog, current: InventoryState, opening: InventoryState,
  signed: Parameters<typeof playerLots>[2], reserved: ReadonlyMap<number, number>,
  pledged: (cell: number, material?: number) => void) {
  if (opening === current || opening.meta.monthIndex !== current.meta.monthIndex)
    throw new RangeError('Invalid delivery period');
  return inventory(c, { ...current, meta: { monthIndex: current.meta.monthIndex + 1 } }, signed, reserved, pledged, opening);
}

function inventory(c: Catalog, s: InventoryState, signed: Parameters<typeof playerLots>[2],
  reserved: ReadonlyMap<number, number>, pledged?: (cell: number, material?: number) => void, opening?: InventoryState): LoanLot[] {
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
  const arrears = g.late;
  const apart = signed.poolSales.length || reserved.size
    ? loansApart(g, m, month - 1, { paying: new Float64Array(g.cells), late: new Float64Array(g.cells * LATE_SLOTS) })
    : null;
  function pooled(cell: number) {
    const balance = cents(Number(g.balance[cell]));
    let late = 0;
    for (let j = 0; j < LATE_SLOTS; j++) late += cents(Number(arrears[cell * LATE_SLOTS + j]));
    if (late > balance) throw new RangeError('Invalid pool arrears');
    const fresh = cell % g.buckets ? 0 : cents(Number(g.fresh[Math.floor(cell / g.buckets)]));
    const excluded = Math.max(individual.get(cell) ?? 0, fresh + (apart?.paying[cell] ?? 0));
    return Math.max(0, balance - late - excluded - cents(g.modified?.[cell] ?? 0));
  }
  // A prior claim consumes collateral even without another order on its
  // product. After runoff it attaches only to surviving pooled stock in
  // that cell. The caller must remap claims when vintages roll.
  const unreserved = reserved.size ? g.balance.slice() : g.balance;
  for (const cell of [...reserved.keys()].sort((a, b) => a - b)) {
    if (cents(cell) >= g.cells) throw new RangeError('Invalid loan reservation cell');
    const claim = cents(reserved.get(cell) ?? Number.NaN);
    unreserved[cell] = Number(g.balance[cell]) - Math.min(claim, pooled(cell));
  }
  const available = saleCapacity(c, bank, unreserved);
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
      const prior = opening ? opening.bank.loans.material.loans.find(x => x.id === loan.id) : loan;
      if (opening) {
        const old = opening.entityBooks?.syndications?.find(x => x.id === loan.agent)?.book;
        if (!old || JSON.stringify(old) !== JSON.stringify(entry.desk.book))
          throw new RangeError('Changed syndication book');
        if (!prior || prior.agent !== loan.agent || prior.stage !== PAYING || prior.modified || prior.lead ||
          prior.cohort !== loan.cohort || prior.balance < loan.balance || prior.made !== loan.made ||
          prior.borrower !== loan.borrower || prior.product !== loan.product || prior.tier !== loan.tier ||
          prior.lent !== loan.lent || prior.participated !== loan.participated || prior.share !== loan.share) continue;
      }
      if (credit.product !== loan.product || credit.tier !== loan.tier || credit.balance !== prior?.balance ||
        credit.borrower !== loan.borrower || credit.opened !== loan.made || !credit.paying ||
        credit.retained !== loan.lent || credit.placed !== loan.participated) throw new RangeError('Missing led credit');
      keep = Math.max(keep, minimumRetained(cents(loan.balance + others(credit, loan.balance)), c.config.syndications.skin));
    }
    const whole = action.action === 'sell';
    if (whole && (loan.agent !== undefined || (loan.share !== 1 && !loan.titled))) continue;
    const share = action.share ?? 0;
    if (!whole && !(share > 0 && share < 1)) continue;
    const wanted = whole ? loan.balance : Math.max(0, Math.min(loan.balance - keep, roundHalfAway(loan.balance * share)));
    const principal = available(loan.product, wanted, whole);
    if (principal < wanted) pledged?.(cell, loan.id);
    if (principal) lots.push({ owner: 'player', product: loan.product, tier: loan.tier, ...file, material: loan.id,
      ...(loan.agent === undefined ? {} : { agent: loan.agent }), principal, whole, partial: whole ? 0 : principal });
  }

  if (!signed.poolSales.length) return lots;
  const pools = new Set<number>();
  for (const { product, share, kind } of signed.poolSales) {
    if (kind !== 'paying' || !eligible(product) || pools.has(product) || !(share > 0 && share <= 1)) continue;
    pools.add(product);
    for (let tier = 0; tier < g.tiers; tier++) for (let k = 0; k < g.buckets; k++) {
      const row = product * g.tiers + tier, cell = row * g.buckets + k;
      const paying = pooled(cell) - (reserved.get(cell) ?? 0);
      if (paying <= 0) continue;
      const file = terms(cell);
      if (!file.remaining) continue;
      const wanted = Math.floor(paying * share);
      const principal = available(product, wanted, false);
      if (principal < wanted) pledged?.(cell);
      if (principal) lots.push({ owner: 'player', product, tier, ...file, principal, whole: true, partial: 0 });
    }
  }
  return lots;
}
