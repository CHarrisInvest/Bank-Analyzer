/** Parts of a loan the bank made alone, sold later to other banks (07 §11).
 * The bank goes on holding and servicing the rest: its own file is the one
 * record of what the borrower does, and each title follows that file. What
 * its holders have is always the same share of what the file owes, so the
 * two can never fall behind, cure, be written down or be paid off apart.
 * Nothing is drawn here. The bank keeps the servicing fee out of the
 * holders' interest, as it does on any part it sold. */
import { credit, debit, post } from '../accounting/ledger';
import type { Catalog } from '../bank/catalog';
import { cellOf, gradeOf, PAYING, type MaterialLoan } from '../bank/material';
import { mulDivFloor } from '../businesses/syndication-book';
import { benchmarkRate } from '../bank/market-rates';
import { cents, roundHalfAway } from '../core/money';
import { MONTHS_PER_YEAR } from '../core/time';
import type { GameState } from '../game/state';
import { pastRatesOf } from '../macro/rates';
import { scheduledPrincipalShare } from '../kernels/loan-kernels';
import { joinPart, lateFace, type FollowedPart, type MatchedLoan, type MatchedMonth } from './matched-loans';
import type { LoanListing } from './loan-bids';
import type { IndustryRights } from './state';

type Book = GameState['bank']['loans'];
interface Reading { readonly balance: number; readonly paying: boolean; readonly rate: number }
export type FollowedOpening = ReadonlyMap<number, Reading>;

function check(ok: unknown): asserts ok {
  if (!ok) throw new RangeError('Invalid part of a loan the bank services');
}

/** What the holders have of a file that owes `held`. */
export function followedBalance(part: FollowedPart, held: number) {
  return mulDivFloor(part.placed, held, part.kept);
}

function read({ grid, material }: Book, file: MaterialLoan): Reading {
  return { balance: file.balance, paying: file.stage === PAYING, rate: Number(grid.coupon[cellOf(grid, material, file)]) };
}

/** Just after the quarter's maturities and before any action on a loan: what
 * each file others follow owes and pays, and a clean page for its events. */
export function openFollowed(s: Pick<GameState, 'bank' | 'industry'>): FollowedOpening | undefined {
  const { loans } = s.bank, wanted = new Set<number>();
  for (const { loan } of s.industry?.matched?.rights ?? []) if (loan.follows && loan.balance) wanted.add(loan.follows.loan);
  if (!wanted.size) return undefined;
  loans.material.titleEvents = [];
  return new Map(loans.material.loans.flatMap(file => wanted.has(file.id) ? [[file.id, read(loans, file)] as const] : []));
}

/** The month of each title, off the file after its last credit event and
 * before any sale at the month's end. */
export function followedReceipts(c: Catalog, s: Pick<GameState, 'bank' | 'industry'>, month: number, opening: FollowedOpening | undefined): MatchedMonth[] {
  const titles = s.industry?.matched?.rights.filter(r => r.loan.follows) ?? [];
  const { loans } = s.bank, events = loans.material.titleEvents ?? [];
  delete loans.material.titleEvents;
  if (!titles.length) return [];
  const files = new Map(loans.material.loans.map(file => [file.id, file]));
  const fee = c.config.sales.participations.servicingFee;
  return titles.map(({ loan }) => {
    const { follows, id, balance, remaining } = loan;
    check(follows && loan.month === month - 1);
    if (!balance) return { id, month, paying: false, interest: 0, skim: 0, movements: [] };
    // A file paid off as the quarter began was gone before it could be read.
    const file = files.get(follows.loan), begin = opening?.get(follows.loan) ?? { balance: 0, paying: true, rate: loan.listing.lot.coupon };
    check(opening && (!file || file.titled));
    const close = file ? read(loans, file) : { balance: 0, paying: false, rate: 0 };
    const part = (held: number) => followedBalance(follows, held);
    const movements: MatchedMonth['movements'][number][] = [];
    let left = balance, caughtUp = 0, catchFee = 0;
    let scheduled = begin.paying ? roundHalfAway(balance * Math.min(1, scheduledPrincipalShare(begin.rate, remaining))) : 0;
    function repay(to: number) {
      check(to <= left);
      for (const kind of ['scheduled', 'prepaid'] as const) {
        const face = kind === 'scheduled' ? Math.min(scheduled, left - to) : left - to;
        if (!face) continue;
        movements.push({ kind, before: left, face });
        left -= face;
        if (kind === 'scheduled') scheduled -= face;
      }
    }
    for (const e of events) {
      if (e.loan !== follows.loan) continue;
      repay(part(e.before));
      if (e.kind === 'cured') {
        const months = Number(e.months);
        caughtUp += roundHalfAway(left * (Number(e.interest) / e.before));
        catchFee += roundHalfAway(left * months / MONTHS_PER_YEAR * fee);
        continue;
      }
      const face = left - part(e.before - e.amount);
      if (!face) continue;
      // What a sale of collateral or a property brings is what the file is carried at by then.
      movements.push(e.kind === 'sold' || e.kind === 'taken' ? { kind: e.kind, before: left, face, value: face }
        : { kind: 'charged', before: left, face, back: e.back ? mulDivFloor(face, e.back, e.amount) : 0 });
      left -= face;
    }
    repay(part(close.balance));
    // As the grid accrues: half on what the month began with and half on what it ends with.
    const first = begin.paying ? part(begin.balance) : 0, last = close.paying ? left : 0;
    const accrued = roundHalfAway((first * begin.rate + last * close.rate) / 2 / MONTHS_PER_YEAR);
    const skim = Math.min(accrued, roundHalfAway((first + last) / 2 / MONTHS_PER_YEAR * fee)) + Math.min(caughtUp, catchFee);
    // The parts are behind as their file is, in the one stage it is in.
    const late = file && lateFace(file.stage, left);
    return { id, month, paying: close.paying, interest: cents(accrued + caughtUp), skim: cents(skim), movements, ...(late && { late }) };
  });
}

/** After a further sale of the same file: each earlier title keeps its cents,
 * as a share of what the bank has left. */
export function rebaseFollowed(loan: MatchedLoan, kept: number): MatchedLoan {
  check(loan.follows && loan.balance > 0 && kept > 0);
  return { ...loan, follows: { ...loan.follows, placed: loan.balance, kept } };
}

/** The desk is to sell a file others hold parts of to investors, as this
 * month begins: the parts go on with the loan from how the last month left
 * it. Before the month's credit is read. A market sale settles its own. */
export function sellFollowed(c: Catalog, s: Pick<GameState, 'bank' | 'industry' | 'macro'>, month: number, id: number): void {
  const { grid, material } = s.bank.loans, { industry } = s, matched = industry?.matched;
  const file = material.loans.find(x => x.id === id), first = matched?.rights.find(({ loan }) => loan.follows?.loan === id);
  if (!industry || !matched || !file || !first) return;
  const cell = cellOf(grid, material, file), { product, tier, stage, balance, borrower } = file, remaining = Math.max(1, Number(grid.remTerm[cell]));
  // A sale is read from the rates its month opened on. The file was last priced a month after those.
  const past = s.macro && pastRatesOf(c.macro, s.macro), rate = c.loans[product]?.rate;
  const moved = past && rate?.type === 'floating' ? benchmarkRate(past.at(1), rate.benchmark) - benchmarkRate(past.at(2), rate.benchmark) : 0;
  const listing: LoanListing = { month: month - 1, right: 'whole', borrower, outside: true, monthlyLoss: first.loan.listing.monthlyLoss,
    grade: gradeOf(c.config.material, c.tiers, file), lot: { owner: 'player', product, tier, cell, bucket: cell % grid.buckets,
      coupon: Math.max(0, Number(grid.coupon[cell]) - moved), remaining, principal: balance, whole: true, partial: 0, material: id } };
  const joined = { listing, buyer: 'outside' as const, ...(stage !== PAYING && { stage }) };
  industry.matched = { ...matched, rights: matched.rights.map(x => x.loan.follows?.loan === id ? { ...x, loan: joinPart(x.loan, joined, remaining) } : x) };
}

/** The bank's fee for servicing the parts, kept out of what it passed on. */
export function postFollowedFees(c: Catalog, s: Pick<GameState, 'bank' | 'industry'>, month: number, receipts: readonly MatchedMonth[], products: ReadonlyMap<string, number>) {
  const { ledger, loans } = s.bank, { chart, roles } = c;
  const fees = new Map<number, number>();
  for (const { id, skim } of receipts) {
    const p = products.get(id);
    check(p !== undefined);
    if (skim) fees.set(p, cents((fees.get(p) ?? 0) + skim));
  }
  for (const [p, fee] of [...fees].sort(([a], [b]) => a - b)) {
    loans.sales.month.servicingFees[p] = Number(loans.sales.month.servicingFees[p]) + fee;
    post(chart, ledger, { period: month, phase: 'corporate', source: 'loans.servicingFees',
      lines: [debit(roles.cash, cents(fee)), credit(roles.loanServicingFees, cents(fee))] });
  }
}

/** Every title that follows a file against that file, at a month's end. */
export function followedProblem(rights: IndustryRights['rights'], files: readonly MaterialLoan[]): string | null {
  const byId = new Map(files.map(file => [file.id, file]));
  for (const { loan } of rights) {
    const { follows, listing: { lot, borrower, right }, shares } = loan;
    if (!follows) continue;
    const file = byId.get(follows.loan), name = `the part of the loan to ${borrower}`;
    if (loan.primary || loan.placements || right !== 'part' || lot.owner !== 'player' || lot.agent !== undefined || lot.material !== follows.loan ||
      !shares.length || shares.some(x => typeof x.original !== 'number' || x.owner === 'player')) return `${name} is not one the bank services`;
    if (!(Number.isSafeInteger(follows.placed) && follows.placed > 0 && Number.isSafeInteger(follows.kept) && follows.kept > 0)) return `${name} has no share to follow`;
    if (file && (!file.titled || file.agent !== undefined || file.lead !== '' || file.product !== lot.product || file.borrower !== borrower || !(file.share < 1))) return `${name} follows another loan`;
    if (loan.balance !== followedBalance(follows, file?.balance ?? 0)) return `${name} is ${loan.balance} cents where its file has ${followedBalance(follows, file?.balance ?? 0)}`;
  }
  return null;
}
