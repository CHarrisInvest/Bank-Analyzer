/** What became of each order the player signed in the loan market (07 §§10–11,
 * 15), and what it and the other banks hold by title. An order that comes to
 * nothing says why: the month's own settlement is asked, nothing is worked
 * out again. Kept for the last month alone, and only where one was signed. */
import type { Catalog } from '../bank/catalog';
import { ownTitle, titleGrade, type TitleSale } from '../bank/title-sales';
import type { WholeSales } from '../bank/sale-delivery';
import { gradePrice } from '../bank/material';
import { cents } from '../core/money';
import { face, sameListing, type LoanListing } from '../industry/loan-bids';
import { positionBalances } from '../industry/matched-loans';
import { marketBook } from '../industry/loan-market';
import type { IndustryModel } from '../industry/model';
import type { PlayerDecisions } from './decisions';
import type { LoanAttempt } from './loan-attempt';
import { listed, type ClearedLoans } from './loan-orders';
import { marketSales, type MarketSales } from './loan-sales';
import { saleMarketOf } from './sales';
import { offeredBorrower } from './programs';
import type { ChangeEntry, GameState } from './state';

export const LOAN_RESULT_REASONS = ['filled', 'declined', 'overLimit', 'unfunded', 'outbid', 'withdrawn', 'notListed', 'noBuyer', 'partlySold'] as const;
export type LoanResultReason = (typeof LOAN_RESULT_REASONS)[number];

/** One signed order. Cents. */
export interface LoanResult {
  readonly side: 'buy' | 'sell';
  /** A borrower's name, or the tape's own for a slice of many loans. */
  readonly borrower: string;
  readonly product: number;
  /** Signed for; or of what was put up for sale, what there still was to deliver at the month's end, its payments made. */
  readonly asked: number;
  readonly filled: number;
  /** Paid by the bank for what it bought, or to it for what it sold. */
  readonly cash: number;
  /** Of what was sold, what other banks took: investors have the rest. */
  readonly banks: number;
  /** What looking into the loan cost. */
  readonly look: number;
  readonly reason: LoanResultReason;
}
export interface LoanResults { readonly month: number; readonly rows: readonly LoanResult[] }

type Sales = readonly Pick<WholeSales['deliveries'][number] | TitleSale, 'original' | 'match'>[];
export type SoldLoans = Sales;
type Attempt = Pick<LoanAttempt, 'short' | 'withdrawn'>;

/** Why an order to buy was not filled in full, by the clearing it is asked of. */
function unfilled({ look, shortfall }: ClearedLoans['orders'][number], listing: LoanListing, bids: ClearedLoans): LoanResultReason {
  if (look?.declined) return 'declined';
  if (shortfall?.unfunded) return 'unfunded';
  if (shortfall?.overLimit) return 'overLimit';
  // Others took it, where it was sold at all: a slice its seller no longer had to sell has no buyer.
  const match = bids.matches.find(m => sameListing(m.listing, listing));
  return match?.fills.length ? 'outbid' : 'withdrawn';
}

function purchase(c: Catalog, x: ClearedLoans['orders'][number], bids: ClearedLoans, offers: GameState['programs']['participations']['offers'], { short }: Attempt): LoanResult | null {
  const { order, look, purchase: won } = x, offer = offers.find(o => o.id === order.offer);
  // One with no bank behind it was the month's own lending, and is told there.
  if (!offer || !listed(offer)) return null;
  const filled = won?.fill.principal ?? 0;
  // Where the bank could not pay for all it had won it was given none of it, and what it had not won it had lost already.
  const first = short?.orders.find(o => o.order.offer === order.offer);
  const reason = filled === order.amount ? 'filled' : first?.purchase ? 'unfunded' : unfilled(first ?? x, offer.listing, short ?? bids);
  return { side: 'buy', borrower: offer.borrower, product: won?.product ?? offer.product, asked: order.amount, filled,
    cash: won?.fill.consideration ?? 0, banks: 0, look: look?.cost ?? 0, reason };
}

function sale(borrower: string, product: number, rows: Sales, matches: ClearedLoans['matches'], withdrawn: readonly LoanListing[]): LoanResult {
  // A pool goes out as one slice for each grade and quarter it was made in.
  const delivered = new Map(rows.map(x => [x.original, x.match]));
  const asked = [...matches.map(m => (delivered.get(m) ?? m).listing), ...withdrawn].reduce((n, x) => cents(n + face(x)), 0);
  let filled = 0, cash = 0, banks = 0;
  for (const { match } of rows) for (const { buyer, principal, consideration } of match.fills) {
    filled = cents(filled + principal);
    cash = cents(cash + consideration);
    if (buyer !== 'outside') banks = cents(banks + principal);
  }
  return { side: 'sell', borrower, product, asked, filled, cash, banks, look: 0,
    reason: !matches.length ? (withdrawn.length ? 'withdrawn' : 'notListed') : !filled ? 'noBuyer' : filled < asked ? 'partlySold' : 'filled' };
}

/** At the settlement, on the orders as they were locked. The attempt says
 * what was taken off the market when the month was played again, and why. */
export function loanResults(c: Catalog, prior: GameState, d: PlayerDecisions, on: MarketSales, bids: ClearedLoans, sold: Sales, attempt: Attempt): LoanResult[] {
  const mine = bids.matches.filter(m => m.listing.lot.owner === 'player');
  const gone = [...attempt.withdrawn].filter(x => x.lot.owner === 'player');
  const bought = bids.orders.flatMap(x => purchase(c, x, bids, prior.programs.participations.offers, attempt) ?? []);
  const pool = ({ lot }: LoanListing) => lot.material === undefined && lot.title === undefined;
  const pools = d.poolSales.filter(on.pool).map(({ product }) =>
    sale(`pool:player:${marketBook(c, product)}`, product, sold.filter(x => pool(x.original.listing) && x.original.listing.lot.product === product),
      mine.filter(m => pool(m.listing) && m.listing.lot.product === product), gone.filter(x => pool(x) && x.lot.product === product)));
  const files = new Map(prior.bank.loans.material.loans.map(x => [x.id, x]));
  const named = d.loanActions.slice(0, prior.settings.loanActions.length).filter(on.file).flatMap(({ loan, title }) => {
    const held = title === undefined ? undefined : ownTitle(prior, title)?.loan.listing;
    const file = held ? { borrower: held.borrower, product: held.lot.product } : files.get(loan);
    const its = ({ lot }: LoanListing) => title === undefined ? lot.material === loan : lot.title === title;
    return file ? [sale(file.borrower, file.product, sold.filter(x => its(x.original.listing)), mine.filter(m => its(m.listing)), gone.filter(its))] : [];
  });
  return [...bought, ...pools, ...named];
}

/** The lines of the change list for what came to nothing: what was bought,
 * declined or sold has a line of its own where it is posted. `gone` are the
 * borrowers who paid their loan off in the month, before any of it was sold. */
export function unmet(c: Catalog, month: number, rows: readonly LoanResult[], gone: ReadonlySet<string>): ChangeEntry[] {
  return rows.flatMap((x): ChangeEntry[] => {
    if (x.filled || x.reason === 'declined') return [];
    const entry = { month, mode: 'manual', kind: 'action' } as const, id = String(c.loans[x.product]?.id);
    if (x.side === 'buy') return [{ ...entry, area: 'loanPricing', control: `participation.${x.reason}`, to: offeredBorrower(c, x.borrower), unit: 'text' }];
    // Every slice of it, by grade and quarter, was too small to go out.
    if (x.reason === 'notListed' && x.borrower.startsWith('pool:')) return [{ ...entry, area: 'loanPricing', control: `sale.tooSmall.${id}`, to: c.config.loanMarket.smallestPlayerCents, unit: 'cents' }];
    if (x.borrower.startsWith('pool:')) return [{ ...entry, area: 'loanPricing', control: `sale.unsold.${id}`, to: x.asked, unit: 'cents' }];
    return [{ ...entry, area: 'materialLoans', control: gone.has(x.borrower) ? 'loan.lapsed' : 'loan.unsold', to: offeredBorrower(c, x.borrower), unit: 'text' }];
  });
}

const CENTS = 100;
const dollars = (n: number) => n / CENTS;

/** A loan held by title. Dollars. */
export interface TitleView {
  readonly id: string;
  readonly borrower: string;
  readonly productName: string;
  /** Who sold it, by name; the bank's own where it did. */
  readonly seller: string;
  readonly since: number;
  readonly balance: number;
  /** What the bank holds of it, what other banks do, and what is a receiver's. */
  readonly own: number;
  readonly banks: number;
  readonly receiver: number;
  /** The bank's premium (or, below zero, discount) still to be spread over the loan's life. */
  readonly basis: number;
  readonly rate: number;
  readonly monthsLeft: number;
  readonly behind: boolean;
  /** Written off, and still being collected for its holders. */
  readonly toCollect: number;
  /** Whether the bank collects for the others. */
  readonly serviced: boolean;
  /** Whether an order stands to sell what the bank holds of it. */
  readonly selling: boolean;
  /** What investors pay for each dollar of what the bank holds of it, going by its grade, where the bank can sell it: another bank may bid more. Null where no one buys it. */
  readonly price: number | null;
}

export interface LoanMarketView {
  /** The last month closed. */
  readonly month: number;
  /** On offer to the bank for the month to come. */
  readonly listed: { readonly count: number; readonly amount: number };
  /** Each order the bank signed for the last month. Dollars. */
  readonly results: readonly (Omit<LoanResult, 'product'> & { readonly productName: string; readonly price: number | null })[];
  /** Bought from other banks; and sold to them, whole or in part. */
  readonly held: readonly TitleView[];
  readonly sold: readonly TitleView[];
  /** What banks bought of each other's and the player's loans in the last month, by book, and what is outstanding. */
  readonly trades: readonly { readonly book: string; readonly count: number; readonly face: number; readonly price: number }[];
  readonly outstanding: { readonly titles: number; readonly balance: number };
}

/** Null in a game with no other banks. */
export function loanMarketView(c: Catalog, model: IndustryModel | null, s: GameState): LoanMarketView | null {
  const { industry, programs } = s, month = s.meta.monthIndex - 1;
  if (!industry || !model) return null;
  const paying = new Set(s.bank.loans.matched?.positions?.map(x => x.id));
  const held: TitleView[] = [], sold: TitleView[] = [], books = new Map<number, { count: number; face: number; cash: number }>();
  const market = marketSales(c, s), { stress } = saleMarketOf(c, s.macro);
  let titles = 0, outstanding = 0;
  for (const { book, loan } of industry.matched?.rights ?? []) {
    const { shares, listing: { lot, borrower }, primary, follows } = loan, parts = positionBalances(loan);
    let own = 0, banks = 0, receiver = 0, basis = 0;
    shares.forEach(({ owner, basis: b }, i) => {
      const n = Number(parts[i]);
      if (owner === 'player') { own += n; basis += b; }
      else if (owner === 'outside') receiver += n;
      else banks += n;
    });
    titles++;
    outstanding += loan.balance;
    // What the servicer kept is no trade: only what another bank paid for.
    for (const x of shares) if (loan.listing.month === month && x.original !== lot.owner && !primary) {
      const row = books.get(book) ?? { count: 0, face: 0, cash: 0 };
      books.set(book, { count: row.count + 1, face: row.face + x.face, cash: row.cash + x.cost });
    }
    const mine = lot.owner === 'player';
    if (!mine && !shares.some(x => x.owner === 'player')) continue;
    const file = follows && s.bank.loans.material.loans.find(f => f.id === follows.loan);
    const row: TitleView = { id: loan.id, borrower: offeredBorrower(c, borrower), productName: c.loans[lot.product]?.name ?? '',
      seller: lot.owner === 'player' ? s.setup.bankName : model.banks[lot.owner]?.name ?? '', since: loan.listing.month,
      balance: dollars(loan.balance), own: dollars(own + (file?.balance ?? 0)), banks: dollars(banks), receiver: dollars(receiver), basis: dollars(basis),
      rate: primary?.rate ?? lot.coupon, monthsLeft: loan.remaining, serviced: !!primary || !!follows, selling: s.settings.loanActions.some(x => x.title === loan.id),
      price: !mine && market.file({ loan: 0, action: 'sell', title: loan.id }) ? gradePrice(c, titleGrade(c, s, loan), stress) : null,
      behind: loan.balance > 0 && (primary ? !primary.paying : file ? file.stage >= 0 : !mine && !paying.has(loan.id)),
      toCollect: dollars(loan.claims.reduce((n, x) => n + x.parts.reduce((a, p) => a + p.face, 0) - x.collected, 0)) };
    (mine ? sold : held).push(row);
  }
  const standing = programs.participations.offers.filter(x => 'listing' in x && x.expires > month);
  const { rows } = s.loanResults ?? { rows: [] };
  return {
    month,
    listed: { count: standing.length, amount: dollars(standing.reduce((n, x) => n + x.amount, 0)) },
    results: rows.map(({ product, ...x }) => ({ ...x, borrower: offeredBorrower(c, x.borrower), productName: c.loans[product]?.name ?? '', asked: dollars(x.asked), filled: dollars(x.filled),
      cash: dollars(x.cash), banks: dollars(x.banks), look: dollars(x.look), price: x.filled ? x.cash / x.filled : null })),
    held, sold,
    trades: [...books].sort(([a], [b]) => a - b).map(([b, x]) => ({ book: model.books[b]?.label ?? '', count: x.count, face: dollars(x.face), price: x.cash / x.face })),
    outstanding: { titles, balance: dollars(outstanding) },
  };
}
