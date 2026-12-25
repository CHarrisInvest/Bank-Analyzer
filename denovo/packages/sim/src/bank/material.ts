import type {File} from '../businesses/sba';
import {leadTerms,type AgentEvent} from '../businesses/syndication-book';
/**
 * Loans kept one by one (07_lending_and_credit.md §10, §7.1). A commercial loan large enough to
 * matter to the bank has a record of its own: a made-up borrower, a size, a place in its
 * cohort, and fortunes of its own that a review shows. The record is a slice of its cohort in
 * the loan grid, which stays the only place balances are kept:
 *
 * - while it pays, it is repaid with its cohort, in the same proportion;
 * - it falls behind, catches up and is charged off as one loan, by a draw, where the rest of
 *   its cohort moves by shares. Its odds are the cohort's, times what its own fortunes make of
 *   them, so that over many loans the cohort loses what the credit model says.
 *
 * In a run that draws nothing (a forecast, or an economy made to follow a path) records are
 * left as they are and every loan moves with its cohort. The one record such a month keeps is
 * the piece the bank kept of a credit it leads (12 §3, 20), because its desk services what
 * others hold by it: it stays apart from its cohort as it does in the game, is repaid with it
 * while it pays, and where it is behind only what takes no draw happens to it.
 */
import type { MaterialConfig } from '@denovo/config';
import { exp, log } from '../core/dmath';
import { roundHalfAway } from '../core/money';
import { Rng } from '../core/rng';
import type { DelinquencyFlows, LoansApart } from '../credit/delinquency';
import type { LossRates } from '../credit/losses';
import { easeTerms, type Workout } from '../credit/workout';
import { LATE, LATE_SLOTS, lateIn, type LoanGrid } from '../kernels/loan-grid';
import type { Catalog } from './catalog';
import { committedOf, shrinkCommitment } from './commitments';
import type { ForeclosurePace, TakenLoan } from './workouts';

const CENTS = 100;
/** What rounding may leave between the loans kept one by one and the cohort they are a part of, cents. */
const SLACK = 100;
/** A loan that pays: not in any stage of `LATE`. */
export const PAYING = -1;

export interface MaterialLoan {
  readonly id: number;
  /** A made-up name. */
  readonly borrower: string;
  /** Position among the config's industries; -1 for a loan against property, whose kind is its product's. */
  readonly industry: number;
  /** County index, or -1 for a bank in no county market. */
  readonly county: number;
  readonly product: number;
  readonly tier: number;
  /** The month it closed, and the quarter (as the book counts them) of the cohort it is in: the quarter it closed, or the quarter it was last renewed. */
  readonly made: number;
  cohort: number;
  /** Cents the bank lent at closing (of a loan drawn in steps, what it agreed to lend), and cents of the same loan sold to other banks then. */
  readonly lent: number;
  readonly participated: number;
  sbaSold?:number;
  /** Individual 7(a) severity on what we kept. Grid severity remains blended for CECL. */
  sbaSeverity?:number;
  /** Cents owed to the bank now. */
  balance: number;
  /** Of a loan drawn in steps, while any of it is still to be drawn: the bank's commitment as it stands, drawn and to draw, cents (`commitments.ts`). What limits read; losses read the balance. */
  committed?: number;
  /** `PAYING`, or the stage of `LATE` it is in. */
  stage: number;
  /** While it is behind and may yet catch up: the months it has missed, and the interest it would have paid in them, in cents not yet rounded (`arrears.ts`): it pays the nearest cent, and its holders their share of the same. */
  arrears?: { readonly months: number; readonly interest: number };
  /** The borrower's own fortunes, in the logit of its default probability; never shown. */
  health: number;
  /** What multiplies the loss on its default: 1, less once more collateral or a guarantee is taken; and moved by a storm that took more, or less, of its collateral than of its cohort's. */
  cover: number;
  /** The grade its last review gave it (the tiers, then the criticized grades), and the month of that review. */
  rating: number;
  reviewed: number;
  watch: boolean;
  secured: boolean;
  modified: boolean;
  /** True where the bank will not renew it when it comes due. */
  exit: boolean;
  /** Loan to value and debt service cover as its file had them the day it was made; 0 where the product has neither. */
  readonly loanToValue: number;
  readonly debtService: number;
  /** The bank's share of the whole loan: 1 where no part of it is held by other banks, less where the bank sold part and services the rest for them (07 §11). */
  share: number;
  /** For a part of another bank's loan that the bank bought (07 §15): the name of the bank that made and services it. Empty for a loan the bank made. */
  readonly lead: string;
  /** For the piece the bank kept of a credit its syndications desk leads (12 §3, 20): that desk's business id. `lent` is the piece kept and `participated` what was placed with others. */
  agent?: number;
  /** Other banks hold parts of it by title, each following this file (`industry/followed-parts.ts`). */
  titled?: boolean;
}

/** The desk that leads credits too large to keep whole. What its panel will still take, and the credits it can still take on, are spent as the month's loans are made; `led` is what it led. */
export interface LeadDesk {
  readonly desk: number;
  readonly products: ReadonlySet<number>;
  /** The share of the legal limit the bank keeps of a credit it leads, and the least share of a credit its agent keeps. */
  readonly hold: number;
  readonly skin: number;
  room: number;
  slots: number;
  readonly led: { loan: number; asked: number; retained: number; placed: number }[];
}

/** What the month did among the loans kept one by one, for the alerts and the screen. Cents. */
export interface MaterialMonth {
  /** Sold to other banks, at closing to stay under the bank's limit or as a part of a loan sold later, and turned away because the bank sells no part of a loan. */
  participated: number;
  overLimit: number;
  /** Reviews done, and loans that fell 90 days late, were charged off, or left for another lender when asked for more collateral. */
  reviews: number;
  seriouslyLate: number;
  chargedOff: number;
  left: number;
}

export interface MaterialBook {
  loans: MaterialLoan[];
  nextId: number;
  /** The quarters the book has seen begin: a cohort's age is this less the quarter it was made in. */
  quarter: number;
  /** Per product, cents: closings not yet made into a whole loan (above zero), or lent ahead of them (below). */
  pending: Float64Array;
  /** Per product, cents: the size of the loan now being made up; 0 where none has been drawn. */
  forming: Float64Array;
  month: MaterialMonth;
  /** Within a month in which a syndications desk is open: what happened to the pieces it kept, in order. Read and removed when the desk settles; never in a saved game. */
  agentEvents?: AgentEvent[];
  /** The same of the loans of which other banks hold parts by title: read and removed as the month's titles settle. */
  titleEvents?: AgentEvent[];
  /** Within a month in which some of the bank's own loans are sold: the cohorts whose terms a restructuring eased, by cell. Read and removed as the sales are checked; never in a saved game. */
  easedCells?: number[];
}

export function createMaterialBook(products: number): MaterialBook {
  return { loans: [], nextId: 1, quarter: 0, pending: new Float64Array(products), forming: new Float64Array(products), month: { participated: 0, overLimit: 0, reviews: 0, seriouslyLate: 0, chargedOff: 0, left: 0 } };
}

/** The player's settings for the loans kept one by one. */
export interface MaterialSettings {
  /** Position of the review program among the config's. */
  readonly program: number;
  /** The bank's own limit on a loan, as a share of the legal one. */
  readonly houseLimitShare: number;
  /** True where a loan over the bank's limit is made and the rest sold to other banks; false where the borrower is turned away. */
  readonly participate: boolean;
}

export const LOAN_ACTIONS = ['review', 'watch', 'unwatch', 'secure', 'restructure', 'sell', 'exitAtMaturity', 'renewAtMaturity', 'participate'] as const;
export type LoanActionKind = (typeof LOAN_ACTIONS)[number];
export interface LoanAction {
  readonly loan: number;
  readonly action: LoanActionKind;
  /** For `restructure`: the id of the modification program (07 §8.4); the config's program for a single loan when left out. */
  readonly program?: string;
  /** For `sell`, in place of a loan of the bank's own (`loan` is then 0): the title, by its id, to a loan bought of another bank. */
  readonly title?: string;
  /** For `participate`: the share of what the bank holds of the loan that it sells to other banks, above 0 and below 1. */
  readonly share?: number;
}

/** The cell of the grid a loan is in; with `rolled`, as a quarter begins, once the grid's vintages have rolled and the records have yet to. */
export function cellOf(grid: LoanGrid, book: MaterialBook, loan: MaterialLoan, rolled: 0 | 1 = 0): number {
  const age = Math.min(grid.buckets - 1, Math.max(0, book.quarter + rolled - loan.cohort));
  return (loan.product * grid.tiers + loan.tier) * grid.buckets + age;
}

/** The legal limit on one loan and the bank's own, cents. */
export function lendingLimits(config: MaterialConfig, totalCapital: number, settings: MaterialSettings): { legal: number; house: number } {
  const legal = Math.max(0, Math.floor(totalCapital * config.lendingLimit.shareOfCapital));
  return { legal, house: Math.floor(legal * Math.min(1, Math.max(config.lendingLimit.lowestHouseShare, settings.houseLimitShare))) };
}

/** The least a loan must be to be kept one by one, cents. */
export function materialThreshold(config: MaterialConfig, totalCapital: number): number {
  return Math.max(1, Math.min(config.threshold.dollars * CENTS, Math.floor(totalCapital * config.threshold.shareOfCapital)));
}

/** The grade a review gives: the loan's tier moved by its fortunes, special mention past that, and the criticized grades for a loan that is behind. */
export function gradeOf(config: MaterialConfig, tiers: number, loan: Pick<MaterialLoan, 'tier' | 'health' | 'stage'>): number {
  if (loan.stage === LATE.days90 || loan.stage === LATE.liquidation) return tiers + 2;
  if (loan.stage === LATE.troubled || loan.stage === LATE.days60) return tiers + 1;
  if (loan.health >= config.rating.specialMention) return tiers;
  return Math.min(tiers - 1, Math.max(0, loan.tier + Math.round(loan.health / config.rating.perGrade)));
}

/** What investors give for a dollar of a loan of a grade: a buyer sees it for what it is. `stress` is 1 in ordinary credit markets. */
export function gradePrice(catalog: Catalog, grade: number, stress: number): number {
  return 1 - Math.min(catalog.config.sales.market.highestDiscount, Number(catalog.config.material.actions.sale.discount[grade]) * stress);
}

/** What of each cohort, and of each stage of each cohort, is loans kept one by one. Loans made in `month` are left out of the paying part: they are among the month's new loans. */
export function loansApart(grid: LoanGrid, book: MaterialBook, month: number, out: { paying: Float64Array; late: Float64Array; arrears?: Float64Array }): LoansApart {
  out.paying.fill(0);
  out.late.fill(0);
  out.arrears?.fill(0);
  for (const loan of book.loans) {
    const cell = cellOf(grid, book, loan);
    if (loan.stage === PAYING) {
      if (loan.made !== month) out.paying[cell] = (out.paying[cell] as number) + loan.balance;
    } else {
      const slot = cell * LATE_SLOTS + loan.stage;
      out.late[slot] = (out.late[slot] as number) + loan.balance;
      if (out.arrears && loan.arrears) out.arrears[slot] = (out.arrears[slot] as number) + roundHalfAway(loan.arrears.interest);
    }
  }
  return out;
}

/** What of each cohort pays and was not made this month: what the month's payments and draws move in proportion. */
export function payingByCell(grid: LoanGrid, out: Float64Array): Float64Array {
  const { rows, buckets, balance, fresh, late } = grid;
  for (let row = 0; row < rows; row++) {
    for (let k = 0; k < buckets; k++) {
      const cell = row * buckets + k;
      out[cell] = (balance[cell] as number) - (late ? lateIn(late, cell) : 0) - (k === 0 ? (fresh[row] as number) : 0);
    }
  }
  return out;
}

/**
 * The cells whose paying part `moveWithCohorts` and the repayment of loans on modified terms read:
 * those of the loans kept one by one, and those holding loans on modified terms. Reckoning only
 * these is what keeps a month's payments quick (`payingAt`).
 */
export function payingCellsRead(grid: LoanGrid, book: MaterialBook): number[] {
  // Modified balances are already in cell order. Merge individual loans
  // into that scan, even when several share a modified cohort.
  const { modified } = grid;
  const cells: number[] = [];
  if (book.loans.length === 0) {
    if (modified) for (let cell = 0; cell < modified.length; cell++) if (modified[cell] !== 0) cells.push(cell);
    return cells;
  }
  const individual = new Uint8Array(grid.cells);
  for (const loan of book.loans) individual[cellOf(grid, book, loan)] = 1;
  for (let cell = 0; cell < grid.cells; cell++) {
    if (individual[cell] || (modified && modified[cell] !== 0)) cells.push(cell);
  }
  return cells;
}

/** `payingByCell` at the cells given alone; the rest of `out` is left as it was. */
export function payingAt(grid: LoanGrid, cells: readonly number[], out: Float64Array): Float64Array {
  const { buckets, balance, fresh, late } = grid;
  for (const cell of cells) {
    const k = cell % buckets;
    out[cell] = (balance[cell] as number) - (late ? lateIn(late, cell) : 0) - (k === 0 ? (fresh[(cell - k) / buckets] as number) : 0);
  }
  return out;
}

/** Project both runoff readings from the same original material amount.
 * Keep the exact multiplication and floor used by the ordinary book. */
export function cohortBalance(amount: number, was: number, left: number): number {
  return Math.max(0, Math.min(left, Math.floor((amount * left) / was)));
}

/** Paying loans take the same share of their cohort's payments, or draws, as the rest of it: `before` and `after` are `payingByCell` on either side. A loan
 * others hold a dated part of (`traced`) keeps its cents where its cohort has not moved: the product of two amounts can pass
 * what a double holds exactly, and its floor then falls a cent short. The cells of `own` are left: their loans drew by themselves (`ownDraws`). */
export function moveWithCohorts(grid: LoanGrid, book: MaterialBook, month: number, before: ArrayLike<number>, after: ArrayLike<number>, traced?: ReadonlySet<number>, own?: Pick<ReadonlyMap<number, unknown>, 'has'>): void {
  for (const loan of book.loans) {
    if (loan.stage !== PAYING || loan.made === month) continue;
    const cell = cellOf(grid, book, loan);
    const was = before[cell] as number;
    if (!(was > 0) || own?.has(cell) || (was === after[cell] && traced?.has(loan.id))) continue;
    const owed = loan.balance;
    loan.balance = cohortBalance(owed, was, after[cell] as number);
    shrinkCommitment(loan, owed, loan.balance);
  }
  book.loans = book.loans.filter((loan) => loan.balance > 0);
}

/**
 * A quarter begins, after the grid's vintages have rolled and its balloons come due: every
 * cohort is a quarter older, and a loan whose term is up is renewed in the share its product's
 * balloons are, or paid off where the bank will not renew it. `refinanced` is the share of a
 * balloon the bank kept this quarter, by product. Returns what was paid off beyond what the
 * grid already counted, by product, having taken it out of the grid.
 */
export function matureMaterial(catalog: Catalog, grid: LoanGrid, book: MaterialBook, refinanced: ArrayLike<number>, paidOff: Float64Array): Float64Array {
  paidOff.fill(0);
  book.quarter += 1;
  const { made } = grid;
  for (const loan of book.loans) {
    const at = catalog.loanRules.balloonQuarter[loan.product] as number;
    if (at <= 0 || loan.stage !== PAYING || book.quarter - loan.cohort < at) continue;
    const share = refinanced[loan.product] as number;
    const kept = roundHalfAway(loan.balance * share);
    if (loan.exit) {
      // The grid renewed its share with the rest; the bank lets the borrower go.
      const fresh = (loan.product * grid.tiers + loan.tier) * grid.buckets;
      const out = Math.min(kept, grid.balance[fresh] as number);
      grid.balance[fresh] = (grid.balance[fresh] as number) - out;
      if (made) made[fresh] = Math.max(0, (made[fresh] as number) - out);
      paidOff[loan.product] = (paidOff[loan.product] as number) + out;
      loan.balance = 0;
    } else {
      loan.balance = kept;
      loan.cohort = book.quarter;
    }
  }
  book.loans = book.loans.filter((loan) => loan.balance > 0);
  return paidOff;
}

/** Where a new loan's borrower is: one of the bank's counties, by the weight given, or nowhere for a bank in no county market. */
export interface BorrowerCounties {
  readonly counties: readonly number[];
  readonly weights: readonly number[];
}

function pick(rng: Rng, weights: ArrayLike<number>): number {
  let total = 0;
  for (let i = 0; i < weights.length; i++) total += weights[i] as number;
  if (!(total > 0)) return -1;
  let at = rng.uniform() * total;
  for (let i = 0; i < weights.length; i++) {
    at -= weights[i] as number;
    if (at < 0) return i;
  }
  return weights.length - 1;
}

const word = (rng: Rng, list: readonly string[]): string => list[rng.int(list.length)] as string;

/** A made-up borrower: one or two words of the lists, what its line of business or its property makes it, and a suffix. */
export function borrowerName(config: MaterialConfig, rng: Rng, industry: number): string {
  const { first, second, suffixes } = config.names;
  const kinds = industry >= 0 ? (config.industries[industry]?.kinds ?? config.property.kinds) : config.property.kinds;
  const lead = rng.chance(0.4) ? `${word(rng, first)} ${word(rng, second)}` : word(rng, first);
  return `${lead} ${word(rng, kinds)} ${word(rng, suffixes)}`;
}

/** The closings of a month, by product × tier, as `advancePipeline` leaves them. */
interface Closed {
  readonly volume: Float64Array;
  readonly risk: Float64Array;
}

/** A single tentative pass of the live funnel. Release only the current
 * product's budget. A refusal spends no money, file number or draw. */
export interface FormationFunding {
  beginProduct(closed: number): void;
  refused(product: number, asked: number, reason: string): void;
  reserve(proposal: {
    file: Readonly<MaterialLoan> | undefined;
    product: number;
    asked: number;
    lent: number;
    house: number;
    legal: number;
  }): boolean;
}

/**
 * Makes the month's closings of the products lent one loan at a time into whole loans
 * (`closing.volume` is rewritten for those products: what is lent this month is the loans made
 * this month). Each loan's size is drawn; closings that do not yet make up the next loan wait,
 * and a loan a little larger than what has closed is made ahead of them where the bank has the
 * `spare` cash. A loan over the bank's own limit is made at the limit and the rest sold to
 * other banks at closing, or turned away. Loans large enough get a record.
 */
export function formLoans(
  catalog: Catalog,
  book: MaterialBook,
  closing: Closed,
  totalCapital: number,
  settings: MaterialSettings,
  terms: ArrayLike<number> | undefined,
  where: BorrowerCounties,
  spare: number,
  month: number,
  rng: Rng,
  files?: File[],
  slots=Infinity,
  lead?: LeadDesk,
  funding?: FormationFunding,
): void {
  const config = catalog.config.material;
  const T = catalog.tiers;
  const { legal, house } = lendingLimits(config, totalCapital, settings);
  const threshold = materialThreshold(config, totalCapital);
  const weights = new Float64Array(T);
  const cdf = catalog.materialIndustryWeights;
  const ltvTerm = catalog.terms.findIndex((term) => term.id === 'loanToValue');
  let room = Math.max(0, spare);
  catalog.loans.forEach((product, p) => {
    if(product.id.startsWith('credit_card_'))return;
    const size = catalog.materialSizes[p];
    if (!size) return;
    let closed = 0;
    for (let t = 0; t < T; t++) {
      weights[t] = closing.volume[p * T + t] as number;
      closed += weights[t] as number;
    }
    // Nothing closed this month: nothing can be made, for there are no terms to make it on.
    if (!(closed > 0)) return;
    for (let t = 0; t < T; t++) closing.volume[p * T + t] = 0;
    funding?.beginProduct(closed);
    function draw(rng: Rng, asked: number, lent: number, agent: number | undefined) {
      const tier = Math.max(0, pick(rng, weights));
      if (lent < threshold && agent === undefined) return { tier, loan: undefined };
      const sold = asked - lent;
      const property = catalog.materialKind[p] === 'property';
      const industry = property ? -1 : catalog.materialKind[p] === 'farm' ? catalog.materialFarmIndustry : Math.max(0, pick(rng, cdf));
      const county = where.counties.length > 0 ? (where.counties[Math.max(0, pick(rng, where.weights))] as number) : -1;
      // Its own fortunes: spread about a mean that leaves the cohort's odds where the model puts them.
      const sd = config.health.sd;
      const health = sd * rng.normal() - (sd * sd) / 2;
      // What its file shows of its terms: the loan to value the term sheet asks for, where the product has one.
      const asksFor = ltvTerm >= 0 && catalog.terms[ltvTerm]?.applies[p] ? (terms ? catalog.config.funnel.terms[ltvTerm]?.options[terms[p * catalog.terms.length + ltvTerm] as number]?.id : 'standard') : undefined;
      const choice = asksFor === 'low' || asksFor === 'high' ? config.terms.loanToValue[asksFor] : asksFor === undefined ? 0 : config.terms.loanToValue.standard;
      const loan: MaterialLoan = {
        id: book.nextId,
        borrower: borrowerName(config, rng, industry),
        industry,
        county,
        product: p,
        tier,
        made: month,
        cohort: book.quarter,
        lent,
        participated: sold,
        balance: lent,
        stage: PAYING,
        health,
        cover: 1,
        rating: tier,
        reviewed: month,
        watch: false,
        secured: false,
        modified: false,
        exit: false,
        loanToValue: product.id==='sba_504_first'?catalog.config.sba.first:choice > 0 ? Math.max(0.2, Math.min(1, choice + config.terms.loanToValue.spread * (rng.uniform() - 0.5) * 2)) : 0,
        debtService: product.credit.tiers === 'commercial' ? Math.max(1, (config.terms.debtService[tier] as number) * (1 + config.terms.debtServiceSpread * (rng.uniform() - 0.5) * 2)) : 0,
        share: lent / asked,
        lead: '',
      };
      if (agent !== undefined) loan.agent = agent;
      // Drawn in steps: the first part goes out the day it closes.
      if ((catalog.credit.drawMonths[p] as number) > 0) {
        loan.balance = roundHalfAway(lent * (catalog.credit.useAtClosing[p] as number));
        if (loan.balance < lent) loan.committed = lent;
      }
      loan.rating = gradeOf(config, T, loan);
      return { tier, loan };
    }
    let available = closed + (book.pending[p] as number);
    /** What the product has lent this month. Beyond what closed this month it takes cash the month's closings did not count on. */
    let out = 0;
    for (let made = 0; made < 10_000; made++) {
      if(product.id==='sba_7a'&&made>=slots)break;
      if ((book.forming[p] as number) === 0) book.forming[p] = Math.max(CENTS, roundHalfAway(exp(log(size.median * CENTS) + size.sigma * rng.normal())));
      const asked = book.forming[p] as number;
      // Made when enough has closed; or ahead of it, when more than half has.
      if (available < asked / 2) break;
      const over = house > 0 && asked > house;
      // A desk that leads keeps what the bank may and will hold and places the rest, where its panel takes it all (12 §3, 20).
      const offer = lead && house > 0 && lead.products.has(p) ? leadTerms(asked, { legal, house, hold: lead.hold, skin: lead.skin, room: lead.room, slots: lead.slots }) : null;
      if (offer && !offer.led && offer.reason !== 'Within the hold') funding?.refused(p, asked, offer.reason);
      let led = offer?.led ? offer : null;
      let lent = led ? led.retained : over ? house : asked;
      const extra = (n: number) => Math.max(0, out + n - closed) - Math.max(0, out - closed);
      let refused = !led && (house === 0 || (over && !settings.participate));
      if (refused && !offer) funding?.refused(p, asked, 'Lending limit');
      if (!refused && extra(lent) > room) {
        funding?.refused(p, asked, 'Retention');
        break;
      }
      if (funding && !refused) {
        // Only the accepted path advances the caller's stream. A rejected
        // placement cannot create an invented buyer for an overline.
        const preview = draw(new Rng(rng.state()), asked, lent, led ? lead?.desk : undefined);
        if (!funding.reserve({ file: preview.loan, product: p, asked, lent, house, legal })) {
          refused = true;
          if (led && !over) {
            // A separate ordinary approval for the whole request, with
            // neither a subscription nor a fee. Never top up a partial fill.
            led = null;
            lent = asked;
            if (extra(lent) > room) break;
            const ordinary = draw(new Rng(rng.state()), asked, lent, undefined);
            refused = !funding.reserve({ file: ordinary.loan, product: p, asked, lent, house, legal });
          }
        }
      }
      available -= asked;
      book.forming[p] = 0;
      if (refused) {
        book.month.overLimit += asked;
        continue;
      }
      room -= extra(lent);
      out += lent;
      const { tier, loan } = draw(rng, asked, lent, led ? lead?.desk : undefined);
      const sold = asked - lent;
      book.month.participated += sold;
      closing.volume[p * T + tier] = (closing.volume[p * T + tier] as number) + lent;
      if(product.id==='sba_7a')files?.push({tier,asked,lent,id:lent<threshold?0:book.nextId});
      // The piece kept of a credit the bank leads always has a record: it is what the desk services the rest by.
      if (!loan) continue;
      if (led && lead) {
        lead.room -= led.placed;
        lead.slots -= 1;
        lead.led.push({ loan: loan.id, asked, retained: lent, placed: sold });
      }
      book.nextId += 1;
      book.loans.push(loan);
    }
    book.pending[p] = available;
  });
  trim(catalog, book);
}

/** Other banks hold parts of it by title: what happens to it happens to theirs. */
export function serviced(loan: Pick<MaterialLoan, 'agent' | 'titled'>): boolean {
  return loan.agent !== undefined || !!loan.titled;
}

/** No more records than the config allows: the smallest go back to being loans of their cohort like any other. */
function trim(catalog: Catalog, book: MaterialBook): void {
  const most = catalog.config.material.threshold.most;
  if (book.loans.length <= most) return;
  const keep = new Set(
    [...book.loans]
      // A loan others hold parts of is never dropped: they are serviced by it.
      .sort((a, b) => Number(serviced(b)) - Number(serviced(a)) || committedOf(b) - committedOf(a) || a.id - b.id)
      .slice(0, Math.max(most, book.loans.reduce((n, loan) => n + Number(serviced(loan)), 0)))
      .map((loan) => loan.id),
  );
  book.loans = book.loans.filter((loan) => keep.has(loan.id));
}

interface Missed { readonly months: number; readonly interest: number; readonly cents: number }
/** The interest a loan has missed, taken off its record and out of its cohort's: paid, given up, or carried to its next stage. */
function takeArrears(grid: LoanGrid, book: MaterialBook, loan: MaterialLoan): Missed | undefined {
  const { arrears } = loan;
  if (!arrears) return undefined;
  const slot = cellOf(grid, book, loan) * LATE_SLOTS + loan.stage, cents = roundHalfAway(arrears.interest);
  if (grid.arrears) grid.arrears[slot] = (grid.arrears[slot] as number) - cents;
  delete loan.arrears;
  return { ...arrears, cents };
}

/** A loan, or a part of it, leaves its cohort: what it owed comes out of the grid, from the stage it was in. The interest it had missed goes with the whole of it: returned, cents. */
function takeOut(grid: LoanGrid, book: MaterialBook, loan: MaterialLoan, amount: number): number {
  const gone = amount >= loan.balance ? (takeArrears(grid, book, loan)?.cents ?? 0) : 0;
  const cell = cellOf(grid, book, loan);
  grid.balance[cell] = (grid.balance[cell] as number) - amount;
  if (loan.stage !== PAYING && grid.late) grid.late[cell * LATE_SLOTS + loan.stage] = (grid.late[cell * LATE_SLOTS + loan.stage] as number) - amount;
  return gone;
}

/** What it had missed goes with it while it may yet catch up. Once it pays, or its collateral is all there is left to come, it stops being owed: returned, for the caller to say whether it was paid. */
function moveStage(grid: LoanGrid, book: MaterialBook, loan: MaterialLoan, to: number): Missed | undefined {
  const { late } = grid;
  if (!late) throw new TypeError('loans kept one by one need a grid that keeps what is behind');
  const at = cellOf(grid, book, loan) * LATE_SLOTS;
  const missed = takeArrears(grid, book, loan);
  if (loan.stage !== PAYING) late[at + loan.stage] = (late[at + loan.stage] as number) - loan.balance;
  if (to !== PAYING) late[at + to] = (late[at + to] as number) + loan.balance;
  loan.stage = to;
  // Once its collateral is all there is to come, nothing more is lent on it.
  if (to === LATE.liquidation) delete loan.committed;
  if (!missed || to === PAYING || to === LATE.liquidation) return missed;
  loan.arrears = { months: missed.months, interest: missed.interest };
  if (grid.arrears) grid.arrears[at + to] = (grid.arrears[at + to] as number) + missed.cents;
  return undefined;
}

/**
 * The month of the loans kept one by one, after `stepDelinquency` has moved the rest of each
 * cohort: each borrower's fortunes move, and each loan falls behind, catches up or is charged
 * off by a draw, at its cohort's odds times its own. Adds what it does to `flows`. With
 * `foreclosure`, a loan on real property that is written down waits for its foreclosure, which
 * is done by a draw at the pace of its county's state; its property is then taken, and the loan
 * is added to `foreclosure.taken`.
 *
 * Without `rng` nothing is drawn, and only the loans others hold parts of by title are stepped
 * (the caller held them apart from their cohorts). What takes a draw does not happen to them:
 * a piece that pays goes on paying, and one that is behind neither catches up nor is charged
 * off nor has its foreclosure completed. What takes none does: thirty days late and in trouble
 * is sixty days late a month on, and collateral awaiting sale is sold at its product's pace.
 */
export function stepMaterial(catalog: Catalog, grid: LoanGrid, book: MaterialBook, rates: LossRates, flows: DelinquencyFlows, month: number, rng: Rng | null, foreclosure?: { readonly workout: Workout; readonly pace: ForeclosurePace; readonly taken: TakenLoan[] }): void {
  const model = catalog.credit;
  const config = catalog.config.material;
  const { carryOver, sd } = config.health;
  const shock = sd * Math.sqrt(Math.max(0, 1 - carryOver * carryOver));
  const mean = -(sd * sd) / 2;
  const { lost } = grid;
  for (const loan of book.loans) {
    if (!rng && !serviced(loan)) continue;
    const p = loan.product;
    if (rng) loan.health = mean + carryOver * (loan.health - mean) + shock * rng.normal();
    const cell = cellOf(grid, book, loan);
    // With nothing drawn, no odds are met: every comparison with a draw below fails, and a foreclosure waits.
    const draw = rng ? rng.uniform() : Infinity;
    const add = (list: Float64Array, amount: number) => (list[p] = (list[p] as number) + amount);
    const forecloses = foreclosure !== undefined && foreclosure.workout.forecloses[p] === 1;
    // Two draws for each loan in a month a storm struck, whatever becomes of it, so that one loan's course leaves the others' luck alone.
    const storm = foreclosure?.workout.struck;
    const [struck, deep] = storm?.draws ? [storm.draws.uniform(), storm.draws.uniform()] : [1, 1];
    // What happens to a piece kept of a led credit is told to its desk, which shares it with the participants. The holders of a part of another loan are told too, and what of a charge is still to be collected.
    const tell = (kind: AgentEvent['kind'], before: number, amount: number, back = 0, cured?: { readonly months: number; readonly interest: number }) => {
      if (loan.titled) book.titleEvents?.push({ loan: loan.id, kind, before, amount, ...cured, ...(back > 0 ? { back } : {}) });
      if (loan.agent !== undefined) book.agentEvents?.push({ loan: loan.id, kind, before, amount, ...cured });
    };
    // Caught up: it pays all the interest it missed, and its holders are paid their share of the same.
    const back = () => {
      const { months, interest, cents } = moveStage(grid, book, loan, PAYING) ?? { months: 0, interest: 0, cents: 0 };
      tell('cured', loan.balance, 0, 0, { months, interest });
      add(flows.cured, loan.balance);
      add(flows.curedInterest, cents);
      add(flows.arrearsPaid, cents);
    };
    const giveUp = (interest: number) => add(flows.forgone, interest);
    switch (loan.stage) {
      case PAYING: {
        // A loan made this month has had no time to miss a payment.
        if (loan.made === month) break;
        const trouble = Math.min(1, ((rates.hazard[cell] as number) * exp(loan.health)) / (model.reaches[p] as number));
        if (draw < trouble) {
          moveStage(grid, book, loan, LATE.troubled);
          add(flows.entered, loan.balance);
        } else if (draw < trouble + (1 - trouble) * (model.late[p] as number)) {
          moveStage(grid, book, loan, LATE.missed);
          add(flows.entered, loan.balance);
        } else if (storm && struck < storm.single(loan)) {
          moveStage(grid, book, loan, deep < storm.troubled ? LATE.troubled : LATE.missed);
          add(flows.entered, loan.balance);
        }
        break;
      }
      case LATE.missed:
        if (draw < (model.lateCure[p] as number)) back();
        break;
      case LATE.troubled:
        moveStage(grid, book, loan, LATE.days60);
        break;
      case LATE.days60:
        if (draw < (model.roll60[p] as number)) {
          moveStage(grid, book, loan, LATE.days90);
          book.month.seriouslyLate += loan.balance;
        } else if (draw < (model.roll60[p] as number) + (model.cure60[p] as number)) back();
        break;
      case LATE.days90:
        if (draw < (model.roll90[p] as number)) {
          const loss = Math.min(loan.balance, roundHalfAway(loan.balance * Math.min(1, (loan.sbaSeverity??rates.loss[cell] as number) * loan.cover)));
          const rest = loan.balance - loss;
          const sellRate = model.liquidationRate[p] as number;
          book.month.chargedOff += loss;
          if (lost) lost[cell] = (lost[cell] as number) + loss;
          if (model.collections[p] === 1) {
            // Charged off whole; what is expected back comes in over the months after, with the cohort's.
            tell('charged', loan.balance, loan.balance, rest);
            add(flows.chargedOff, loan.balance);
            add(flows.recoverable, rest);
            giveUp(takeOut(grid, book, loan, loan.balance));
            loan.balance = 0;
          } else {
            tell('charged', loan.balance, loss);
            add(flows.chargedOff, loss);
            giveUp(takeOut(grid, book, loan, loss));
            loan.balance = rest;
            if (forecloses && rest > 0) {
              // What the property will bring stays on the books until the foreclosure is done.
              giveUp(moveStage(grid, book, loan, LATE.liquidation)?.cents ?? 0);
              add(foreclosure.workout.done.entered, rest);
            } else if (sellRate >= 1 || rest === 0) {
              if (rest > 0) tell('sold', rest, rest);
              add(flows.liquidated, rest);
              giveUp(takeOut(grid, book, loan, rest));
              loan.balance = 0;
            } else giveUp(moveStage(grid, book, loan, LATE.liquidation)?.cents ?? 0);
          }
        } else if (draw < (model.roll90[p] as number) + (model.cure90[p] as number)) back();
        break;
      case LATE.liquidation: {
        if (forecloses) {
          // The foreclosure is done or it is not: when it is, the property is taken at what it will bring, and the rest of what was owed is charged off.
          if (draw >= foreclosure.pace.completesIn(loan.county)) break;
          const { done, worth } = foreclosure.workout;
          const booked = Math.min(loan.balance, roundHalfAway(loan.balance * Math.min(1, Math.max(0, worth[p] as number))));
          const short = loan.balance - booked;
          if (short > 0) tell('charged', loan.balance, short);
          if (booked > 0) tell('taken', booked, booked);
          if (short > 0) {
            add(flows.chargedOff, short);
            book.month.chargedOff += short;
            if (lost) lost[cell] = (lost[cell] as number) + short;
          }
          add(done.completed, loan.balance);
          add(done.taken, booked);
          foreclosure.taken.push({ name: loan.borrower, product: p, county: loan.county, owed: loan.balance, booked });
          takeOut(grid, book, loan, loan.balance);
          loan.balance = 0;
          break;
        }
        // Its collateral is sold a part at a time, as the rest of the cohort's is; the last of it in one piece.
        const rate = model.liquidationRate[p] as number;
        const sold = loan.balance * rate < CENTS * 1000 ? loan.balance : roundHalfAway(loan.balance * rate);
        tell('sold', loan.balance, sold);
        add(flows.liquidated, sold);
        takeOut(grid, book, loan, sold);
        loan.balance -= sold;
        break;
      }
    }
  }
  book.loans = book.loans.filter((loan) => loan.balance > 0);
}

/** Evidence at execution, before a later action, payoff or the credit
 * draw can change the file again. A silent modification has no event. */
export interface AppliedWorkout {
  readonly month: number;
  readonly loan: number;
  readonly product: number;
  readonly program: string;
  readonly stage: number;
  readonly before: number;
  readonly written: number;
  readonly back: number;
  readonly event?: AgentEvent;
}

/** What the queue of actions did, for the ledger: reviews done; cents of loans sold, what they brought; cents paid off by borrowers who left; and cents written off loans that were restructured, with what of that is expected back. */
export interface ActionResults {
  readonly applied: AppliedWorkout[];
  /** When tracing later placements, record the actual collateral call payoff. */
  readonly departures?: Map<number, number>;
  reviews: number;
  sold: Float64Array;
  proceeds: Float64Array;
  left: Float64Array;
  forgiven: Float64Array;
  recoverable: Float64Array;
  /** Interest that loans behind had missed and will never pay, for they were restructured or sold. */
  forgone: Float64Array;
  /** Owed on loans a review of the month graded special mention or worse, and worse than their files had them. */
  downgraded: number;
}

export function createActionResults(products: number): ActionResults {
  return { applied: [], reviews: 0, sold: new Float64Array(products), proceeds: new Float64Array(products), left: new Float64Array(products), forgiven: new Float64Array(products), recoverable: new Float64Array(products), forgone: new Float64Array(products), downgraded: 0 };
}

/** A review: the loan's file shows the grade its fortunes now put it at. True where that is special mention or worse, and worse than the file had it. */
function review(catalog: Catalog, loan: MaterialLoan, month: number): boolean {
  const before = loan.rating;
  loan.rating = gradeOf(catalog.config.material, catalog.tiers, loan);
  loan.reviewed = month;
  return loan.rating >= catalog.tiers && loan.rating > before;
}

/** The program a restructuring of one loan is on: the one named, or the house's. */
function programOf(catalog: Catalog, named: string | undefined) {
  const { programs, singleLoanProgram } = catalog.config.workouts;
  return programs.find((entry) => entry.id === (named ?? singleLoanProgram));
}

/** Whether the action restructures the loan as it stands: only one that is behind and not yet written down, on a program that is for loans of its kind. */
export function canRestructure(catalog: Catalog, loan: Pick<MaterialLoan, 'stage' | 'product'>, { action, program: named }: { readonly action: LoanAction['action']; readonly program?: string | undefined }): boolean {
  const program = programOf(catalog, named);
  return action === 'restructure' && loan.stage !== PAYING && loan.stage !== LATE.liquidation && !!program && program.takeUp > 0 &&
    !!catalog.programApplies[catalog.config.workouts.programs.indexOf(program)]?.[loan.product];
}

/**
 * What the bank does about its loans this month: the reviews its program and its watch list
 * call for, and the actions the player queued. A loan sold or paid off leaves the grid here;
 * the caller posts what `out` says. Actions on a loan that is gone, or that do not fit the
 * state it is in, do nothing. `stress` multiplies what a buyer takes off a loan: 1 in ordinary
 * credit markets. A part of another bank's loan is that bank's to manage: the bank that
 * bought it may review it, watch it and sell it, and nothing else.
 */
export function actOnLoans(catalog: Catalog, grid: LoanGrid, book: MaterialBook, settings: MaterialSettings, actions: readonly LoanAction[], month: number, rng: Rng | null, out: ActionResults, stress = 1, reviewing = true): ActionResults {
  const config = catalog.config.material;
  out.applied.length = 0;
  out.departures?.clear();
  out.reviews = 0;
  out.sold.fill(0);
  out.proceeds.fill(0);
  out.left.fill(0);
  out.forgiven.fill(0);
  out.recoverable.fill(0);
  out.forgone.fill(0);
  out.downgraded = 0;
  const giveUp = (loan: MaterialLoan, interest: number) => (out.forgone[loan.product] = (out.forgone[loan.product] as number) + interest);
  const every = config.review.programs[settings.program]?.everyMonths ?? 0;
  // Once a month: a second list of actions in it comes after the reviews.
  for (const loan of reviewing ? book.loans : []) {
    const due = loan.watch ? Math.min(every > 0 ? every : config.review.watchEveryMonths, config.review.watchEveryMonths) : every;
    if (due > 0 && month - loan.reviewed >= due) {
      if (review(catalog, loan, month)) out.downgraded += loan.balance;
      out.reviews += 1;
    }
  }
  const byId = new Map(book.loans.map((loan) => [loan.id, loan]));
  /** What a buyer pays for a loan or a part of one: he sees it for what it is, whatever the bank's file says. */
  const priceOf = (loan: MaterialLoan) => Math.max(0, gradePrice(catalog, gradeOf(config, catalog.tiers, loan), stress));
  for (const { loan: id, action, program: named, share } of actions) {
    const loan = byId.get(id);
    if (!loan || loan.balance <= 0) continue;
    if(loan.sbaSold&&(action==='sell'||action==='participate'||action==='restructure'))continue;
    if (loan.lead !== '' && (action === 'secure' || action === 'restructure' || action === 'exitAtMaturity' || action === 'renewAtMaturity' || action === 'participate')) continue;
    // The bank keeps its piece of a credit it leads. What is left of a loan it sold parts of may go whole; another part goes through the market.
    if (loan.agent !== undefined ? action === 'sell' || action === 'participate' : loan.titled && action === 'participate') continue;
    switch (action) {
      case 'review':
        if (review(catalog, loan, month)) out.downgraded += loan.balance;
        out.reviews += 1;
        break;
      case 'watch':
        loan.watch = true;
        break;
      case 'unwatch':
        loan.watch = false;
        break;
      case 'exitAtMaturity':
        loan.exit = true;
        break;
      case 'renewAtMaturity':
        loan.exit = false;
        break;
      case 'secure': {
        if (loan.secured || loan.stage === LATE.liquidation) break;
        // Asked for more collateral or a guarantee, some borrowers take the loan to another lender, if they can pay it off.
        if (loan.stage === PAYING && rng && rng.chance(config.actions.secure.leaves)) {
          out.left[loan.product] = (out.left[loan.product] as number) + loan.balance;
          book.month.left += loan.balance;
          if (loan.agent !== undefined) out.departures?.set(id, loan.balance);
          takeOut(grid, book, loan, loan.balance);
          loan.balance = 0;
          break;
        }
        loan.secured = true;
        loan.health += config.actions.secure.health;
        loan.cover *= config.actions.secure.loss;
        break;
      }
      case 'restructure': {
        // Only a loan that is behind and not yet written down, on a program that is for loans of its kind.
        const program = programOf(catalog, named);
        if (!program || !canRestructure(catalog, loan, { action, program: named })) break;
        const cell = cellOf(grid, book, loan);
        const written = Math.min(loan.balance, roundHalfAway(loan.balance * program.forgiven));
        const back = catalog.credit.collections[loan.product] === 1 ? 0 : roundHalfAway(written * program.recovered);
        const event: AgentEvent | undefined = written > 0 && serviced(loan)
          ? { loan: id, kind: 'forgiven', before: loan.balance, amount: written, ...(back > 0 ? { back } : {}) }
          : undefined;
        out.applied.push({ month, loan: id, product: loan.product, program: program.id, stage: loan.stage,
          before: loan.balance, written, back, ...(event && { event }) });
        if (written > 0) {
          out.forgiven[loan.product] = (out.forgiven[loan.product] as number) + written;
          out.recoverable[loan.product] = (out.recoverable[loan.product] as number) + back;
          if (grid.lost) grid.lost[cell] = (grid.lost[cell] as number) + (written - back);
          // The desk of a led credit is told what was written off its piece and what of that is still to be collected: both are shared with the participants.
          if (event) (loan.titled ? book.titleEvents : book.agentEvents)?.push({ ...event });
          giveUp(loan, takeOut(grid, book, loan, written));
          const owed = loan.balance;
          loan.balance -= written;
          shrinkCommitment(loan, owed, loan.balance);
          if (loan.balance === 0) break;
        }
        giveUp(loan, moveStage(grid, book, loan, PAYING)?.cents ?? 0);
        loan.modified = true;
        loan.health += program.health;
        // The cohort takes the loan's easier terms for the part of it the loan is.
        easeTerms(grid, cell, loan.balance / (grid.balance[cell] as number), program.rateCut, program.extendMonths);
        book.easedCells?.push(cell);
        review(catalog, loan, month);
        break;
      }
      case 'sell': {
        const price = roundHalfAway(loan.balance * priceOf(loan));
        out.sold[loan.product] = (out.sold[loan.product] as number) + loan.balance;
        out.proceeds[loan.product] = (out.proceeds[loan.product] as number) + price;
        giveUp(loan, takeOut(grid, book, loan, loan.balance));
        loan.balance = 0;
        break;
      }
      case 'participate': {
        // Other banks buy a part of a loan that pays, and the bank goes on servicing all of it (07 §11).
        if (loan.stage !== PAYING || loan.made === month || share === undefined || !(share > 0 && share < 1)) break;
        const amount = Math.min(loan.balance - 1, roundHalfAway(loan.balance * share));
        if (!(amount > 0)) break;
        out.sold[loan.product] = (out.sold[loan.product] as number) + amount;
        out.proceeds[loan.product] = (out.proceeds[loan.product] as number) + roundHalfAway(amount * priceOf(loan));
        book.month.participated += amount;
        takeOut(grid, book, loan, amount);
        // Its buyers lend their share of what is still to be drawn.
        const owed = loan.balance;
        loan.share *= (owed - amount) / owed;
        loan.balance -= amount;
        shrinkCommitment(loan, owed, loan.balance);
        break;
      }
    }
  }
  book.loans = book.loans.filter((loan) => loan.balance > 0);
  book.month.reviews = out.reviews;
  return out;
}

/** What other banks hold of the loans the bank services for them, by product, cents: the parts of its paying loans that it sold. */
export function participatedOut(book: MaterialBook, out: Float64Array): Float64Array {
  out.fill(0);
  for (const loan of book.loans) {
    // Where others hold parts by title the fee is taken once, from the interest collected for them.
    if (loan.lead !== '' || serviced(loan) || loan.stage !== PAYING || !(loan.share > 0 && loan.share < 1)) continue;
    out[loan.product] = (out[loan.product] as number) + (loan.balance * (1 - loan.share)) / loan.share;
  }
  return out;
}

/** A part of another bank's loan, as it is offered for sale. Cents. */
export interface Purchase {
  readonly borrower: string;
  readonly industry: number;
  readonly county: number;
  readonly product: number;
  readonly tier: number;
  readonly amount: number;
  /** The selling bank, and the share of the whole loan the part bought is. */
  readonly lead: string;
  readonly share: number;
  /** The borrower's own fortunes against the cohort's, in the logit, and the grade the buyer's file starts with. */
  readonly health: number;
  readonly rating: number;
}

/**
 * Keeps a part of another bank's loan one by one, where it is large enough (07 §10, §15): the
 * caller puts what was paid for it into the month's new loans of its product and tier. Returns
 * true where a record was made.
 */
export function recordPurchase(catalog: Catalog, book: MaterialBook, bought: Purchase, totalCapital: number, month: number): boolean {
  if (bought.amount < materialThreshold(catalog.config.material, totalCapital)) return false;
  book.loans.push({
    id: book.nextId,
    borrower: bought.borrower,
    industry: bought.industry,
    county: bought.county,
    product: bought.product,
    tier: bought.tier,
    made: month,
    cohort: book.quarter,
    lent: bought.amount,
    participated: 0,
    balance: bought.amount,
    stage: PAYING,
    health: bought.health,
    cover: 1,
    rating: bought.rating,
    reviewed: month,
    watch: false,
    secured: false,
    modified: false,
    exit: false,
    loanToValue: 0,
    debtService: 0,
    share: bought.share,
    lead: bought.lead,
  });
  book.nextId += 1;
  trim(catalog, book);
  return true;
}

/** Why a book of loans kept one by one does not agree with the grid it is a part of, or null. */
export function materialProblem(catalog: Catalog, grid: LoanGrid, book: MaterialBook, checkedGrid=false): string | null {
  if (book.loans.length === 0) return null;
  const cells=new Map<number,Float64Array>();
  for (const loan of book.loans) {
    if (!Number.isSafeInteger(loan.balance) || loan.balance <= 0) return `the loan to ${loan.borrower} owes ${loan.balance} cents`;
    if (loan.committed !== undefined && (!Number.isSafeInteger(loan.committed) || loan.committed <= loan.balance || !((catalog.credit.drawMonths[loan.product] as number) > 0))) return `the loan to ${loan.borrower} owes ${loan.balance} cents of a commitment of ${loan.committed}`;
    if (loan.product < 0 || loan.product >= catalog.loans.length || loan.tier < 0 || loan.tier >= grid.tiers) return `the loan to ${loan.borrower} is of no product or tier`;
    if (!(loan.share > 0 && loan.share <= 1)) return `the bank holds ${loan.share} of the loan to ${loan.borrower}`;
    const cell = cellOf(grid, book, loan);
    let totals=cells.get(cell);
    if(!totals){totals=new Float64Array(LATE_SLOTS+1);cells.set(cell,totals);}
    const at=loan.stage===PAYING?LATE_SLOTS:loan.stage;
    totals[at]=Number(totals[at])+loan.balance;
  }
  // checkBank independently checked every cell and delinquency slot for
  // nonnegative available balances. Zero claims there necessarily fit.
  const indices=checkedGrid?[...cells.keys()].sort((a,b)=>a-b):null;
  for(let i=0;i<(indices?.length??grid.cells);i++){
    const cell=indices?.[i]??i;
    const totals=cells.get(cell);
    const paying=totals?.[LATE_SLOTS]??0;
    const behind = grid.late ? lateIn(grid.late, cell) : 0;
    if (paying > (grid.balance[cell] as number) - behind + SLACK) return `loans kept one by one are ${paying} cents of a ${catalog.loans[Math.floor(cell / (grid.tiers * grid.buckets))]?.id} cohort that has ${(grid.balance[cell] as number) - behind} paying`;
    for (let s = 0; s < LATE_SLOTS; s++) {
      if ((totals?.[s]??0) > (grid.late ? (grid.late[cell * LATE_SLOTS + s] as number) : 0) + SLACK) return `loans kept one by one are more of a stage of a ${catalog.loans[Math.floor(cell / (grid.tiers * grid.buckets))]?.id} cohort than the cohort has there`;
    }
  }
  return null;
}
