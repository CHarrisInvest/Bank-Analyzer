/** The bank sells what it holds by title of another bank's loan (07 §11):
 * whole, and to whoever bids for it, as any single loan of its own. The
 * seller goes on servicing the loan, and the title only changes hands. */
import { credit, debit, openPeriod, post, type PostingLine } from '../accounting/ledger';
import { cents, roundHalfAway } from '../core/money';
import { MONTHS_PER_QUARTER } from '../core/time';
import type { GameState } from '../game/state';
import type { LoanListing, LoanMatch } from '../industry/loan-bids';
import type { LoanLot } from '../industry/loan-market';
import type { IndustrySettlement } from '../industry/matched-book';
import { matchedBalances, serviceMatchedLoan, type MatchedLoan, type MatchedMonth } from '../industry/matched-loans';
import type { OpenIndustryMonth } from '../industry/month';
import { checkLoanLedger, type PlayerBank } from './bank';
import type { Catalog } from './catalog';
import type { MatchedCredit, MatchedPosition } from './matched-book';
import { gradePrice, type LoanAction } from './material';

type Holdings = { readonly bank: Pick<GameState['bank'], 'loans'>; readonly industry?: GameState['industry'] };

function check(ok: unknown): asserts ok {
  if (!ok) throw new RangeError('Invalid sale of a loan held by title');
}

/** What the player holds by title, by the title's id. */
export function ownTitle(s: { readonly industry?: GameState['industry'] }, id: string): { loan: MatchedLoan; face: number } | undefined {
  const loan = s.industry?.matched?.rights.find(r => r.loan.id === id)?.loan;
  if (!loan || loan.primary || loan.follows || loan.joined) return undefined;
  const balances = matchedBalances(loan);
  const face = loan.shares.reduce((n, x, i) => x.owner === 'player' ? cents(n + Number(balances[i])) : n, 0);
  return face ? { loan, face } : undefined;
}

/** The grade a buyer sees: the loan's tier while it pays, and that of any loan in default once it does not. */
export function titleGrade(c: Catalog, s: Holdings, { id, listing }: MatchedLoan) {
  return s.bank.loans.matched?.positions?.some(x => x.id === id) ? listing.lot.tier : c.tiers + 2;
}

/** The signed titles as lots of the player's own, on the prior close. The
 * coupon is what the holder is paid. The age, on the player's grid, is that
 * of a loan with as long to run. */
export function titleLots(c: Catalog, s: Holdings, actions: readonly LoanAction[]): LoanLot[] {
  return actions.flatMap(({ action, title }): LoanLot[] => {
    const held = action === 'sell' && title !== undefined && ownTitle(s, title);
    if (!held) return [];
    const { loan: { listing: { lot: { product, tier, coupon }, right }, remaining }, face } = held, { grid } = s.bank.loans;
    const bucket = Math.min(grid.buckets - 1, Math.max(0, Math.round((Number(c.credit.amortMonths[product]) - remaining) / MONTHS_PER_QUARTER)));
    const fee = right === 'part' ? c.config.sales.participations.servicingFee : 0;
    return [{ owner: 'player', product, tier, bucket, cell: (product * grid.tiers + tier) * grid.buckets + bucket, title,
      coupon: s.bank.loans.matched?.positions?.find(x => x.id === title)?.rate ?? Math.max(0, coupon - fee), remaining, principal: face, whole: true, partial: 0 }];
  });
}

/** What every bidder sees of one. The loans are known by what the bank that made them expected of them. */
export function titleListing(c: Catalog, s: Holdings, lot: LoanLot, month: number): LoanListing | undefined {
  const held = lot.title === undefined ? undefined : ownTitle(s, lot.title)?.loan;
  return held && { month, lot, right: 'whole', outside: true, monthlyLoss: held.listing.monthlyLoss, borrower: held.listing.borrower, grade: titleGrade(c, s, held) };
}

/** Under a given economy no bank bids: investors take each at the grade's price. */
export function investorSales(c: Catalog, s: Holdings, actions: readonly LoanAction[], month: number, stress: number, receipts: readonly MatchedMonth[]): TitleSale[] {
  return titleLots(c, s, actions).flatMap((lot) => {
    const listing = titleListing(c, s, lot, month), { principal } = lot;
    if (!listing) return [];
    const price = gradePrice(c, Number(listing.grade), stress);
    return deliverTitle(c, s, { listing, unfilled: 0, fills: [{ buyer: 'outside', principal, price, consideration: cents(roundHalfAway(principal * price)) }] }, receipts) ?? [];
  });
}

export type TitleSale = IndustrySettlement['deliveries'][number] & { readonly original: LoanMatch };

/** At the month's end: what the match comes to on what the borrower has left
 * owing. Null where that is nothing. The price stands, and the last payment is the seller's. */
export function deliverTitle(c: Catalog, s: Holdings, original: LoanMatch, receipts: readonly MatchedMonth[]): TitleSale | null {
  const { listing, fills: [fill] } = original, { lot } = listing;
  const held = ownTitle(s, String(lot.title)), receipt = receipts.find(r => r.id === lot.title);
  check(held && receipt && fill && original.fills.length === 1 && fill.principal === held.face && lot.principal === held.face);
  const { loan, rows } = serviceMatchedLoan(c.credit, held.loan, receipt), { remaining } = loan;
  const stock = rows.reduce((n, r) => r.owner === 'player' ? cents(n + r.principal) : n, 0), consideration = cents(roundHalfAway(stock * fill.price));
  if (!stock || !consideration) return null;
  return { original, stock, remaining, match: { listing: { ...listing, lot: { ...lot, remaining, principal: stock } },
    fills: [{ ...fill, principal: stock, consideration }], unfilled: 0 } };
}

interface Sold { product: number; id: string; face: number; basis: number; acl: number; late: boolean; cash: number; rights: number }

/** Off the bank's books: the principal, what was left of its premium or discount, and the reserve held against it. */
function postSale(c: Catalog, bank: PlayerBank, { product: at, id, face, basis, acl, late, cash, rights }: Sold) {
  const { ledger, loans } = bank, { roles, chart } = c, product = c.loans[at], old = loans.matched, held = old?.products[at];
  check(product && old && held && face > 0 && held.face >= face && held.acl >= acl);
  const month = openPeriod(ledger), dims = { product: product.id, right: id }, lines: PostingLine[] = [];
  const line = (code: string, n: number) => { if (n) lines.push(n > 0 ? debit(code, cents(n), dims) : credit(code, cents(-n), dims)); };
  const premium = Math.max(0, basis), discount = Math.max(0, -basis);
  line(roles.cash, cash);
  line(product.ledger.balance, -face);
  line(roles.deferredLoanCosts, -premium);
  line(roles.deferredLoanFees, discount);
  line(roles.loanSaleGains, face + basis - cash);
  post(chart, ledger, { period: month, phase: 'corporate', source: 'loans.matchedSale', lines });
  if (acl) post(chart, ledger, { period: month, phase: 'corporate', source: 'loans.matchedProvision',
    lines: [debit(roles.allowance, cents(acl), dims), credit(roles.provision, cents(acl), dims)] });
  loans.allowance[at] = cents(Number(loans.allowance[at]) - acl);
  loans.provision[at] = cents(Number(loans.provision[at]) - acl);
  const { month: totals } = loans.sales;
  totals.poolSold[at] = cents(Number(totals.poolSold[at]) + face);
  totals.poolProceeds[at] = cents(Number(totals.poolProceeds[at]) + cash);
  const left = { ...held, face: held.face - face, premium: held.premium - premium, discount: held.discount - discount, acl: held.acl - acl,
    pastDue: held.pastDue - (late ? face : 0), lateBasis: held.lateBasis - (late ? basis : 0) };
  check([left.premium, left.discount, left.pastDue].every(n => n >= 0));
  loans.matched = { ...old, rights: old.rights - rights, products: old.products.map((m, i) => i === at ? left : m), ...(old.positions && { positions: old.positions.filter(x => x.id !== id) }) };
}

/** After the month of every title is on the bank's books, on the same settlement as the buyer's. */
export function settleTitleSales(c: Catalog, bank: PlayerBank, result: ReturnType<OpenIndustryMonth['settle']>, reviews: readonly MatchedCredit[]) {
  for (const { loan: { id, listing: { lot } }, face, basis, cash } of result.moves ?? []) {
    const review = reviews.find(x => x.id === id);
    check(review);
    postSale(c, bank, { product: lot.product, id, face, basis, acl: review.acl, late: review.pastDue, cash, rights: 1 });
  }
  if (result.moves?.length) check(!checkLoanLedger(c, bank).length);
}

/** In a projection, with no other banks to bid: to investors, at the grade's
 * price. What is behind has no terms to be read there, and stays. */
export function projectTitleSales(c: Catalog, bank: PlayerBank, actions: readonly LoanAction[], stress: number) {
  for (const { action, title } of actions) {
    const { matched } = bank.loans, x: MatchedPosition | undefined = action === 'sell' ? matched?.positions?.find(p => p.id === title) : undefined;
    const m = x && matched?.products[x.product];
    if (!x || !m) continue;
    const all = m.face - m.pastDue === x.amount, share = (n: number, of: number) => cents(roundHalfAway(n * x.amount / of));
    const basis = m.premium - m.discount - m.lateBasis, paying = m.face - m.pastDue;
    // Only the net of a kind of loan's premiums and discounts is known here: it comes off the side it is on.
    postSale(c, bank, { product: x.product, id: x.id, face: x.amount, basis: all ? basis : share(basis, paying), acl: m.face === x.amount ? m.acl : share(m.acl, m.face),
      late: false, cash: cents(roundHalfAway(x.amount * gradePrice(c, x.tier, stress))), rights: 1 });
  }
}
