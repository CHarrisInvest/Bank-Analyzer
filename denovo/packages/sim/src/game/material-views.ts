/**
 * Read model for Lending > Material loans (07_lending_and_credit.md §10; 19_ui_ux_spec.md §3):
 * the loans kept one by one as their files show them, the bank's limits on a loan, its review
 * program, and what is queued to be done about this loan or that.
 */
import { decideMaterial } from '../agents/assemble';
import { committedOf } from '../bank/commitments';
import type { LoanFamily } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { titledLoans } from '../bank/loan-book';
import { heldApart } from '../businesses/held-apart';
import { cellOf, lendingLimits, materialThreshold, PAYING, type LoanAction, type LoanActionKind, type MaterialLoan } from '../bank/material';
import { leadName, type LeadBanks } from './programs';
import { netAssets } from '../bank/measures';
import { monthIndex } from '../core/ids';
import { MONTHS_PER_QUARTER, type Calendar } from '../core/time';
import { LATE } from '../kernels/loan-grid';
import type { MarketModel } from '../markets/model';
import { countyLabel } from './network';
import type { GameState } from './state';

const CENTS = 100;

export const LOAN_STAGES = ['paying', 'missed', 'troubled', 'days60', 'days90', 'liquidation'] as const;
export type LoanStage = (typeof LOAN_STAGES)[number];

export interface MaterialLoanView {
  readonly id: number;
  readonly borrower: string;
  /** The borrower's line of business, or the kind of property the loan is against. */
  readonly kind: string;
  /** Where the borrower is; empty for a bank in no county market. */
  readonly county: string;
  readonly product: string;
  readonly productName: string;
  readonly family: LoanFamily;
  /** Dollars: what was lent at closing, what was sold to other banks then, and what is owed now. */
  readonly lent: number;
  readonly participated: number;
  readonly balance: number;
  readonly rate: number;
  readonly made: { readonly year: number; readonly monthOfYear: number };
  /** Months until it comes due; null for a loan that pays down to nothing. */
  readonly dueInMonths: number | null;
  readonly stage: LoanStage;
  /** The grade on its file, by name, its position (the tiers, then the criticized grades), and how many months ago it was last reviewed. */
  readonly rating: string;
  readonly grade: number;
  readonly reviewedMonthsAgo: number;
  /** Its grade the day it was made. */
  readonly madeAt: string;
  readonly loanToValue: number | null;
  readonly debtService: number | null;
  readonly watch: boolean;
  readonly secured: boolean;
  readonly modified: boolean;
  readonly exit: boolean;
  /** What is owed as a share of the bank's legal limit on one loan. */
  readonly ofLimit: number;
  /** What may be done about it now. */
  readonly actions: readonly LoanActionKind[];
  /** What is queued to be done about it in the coming month. */
  readonly queued: readonly LoanActionKind[];
  /** Written down and waiting for a foreclosure on its property, where `stage` is `liquidation` (07 §8.3). */
  readonly inForeclosure: boolean;
  /** The modification programs it can be restructured on, by id, and the one asked for with a restructuring that is queued (null: the standard one). */
  readonly restructureOn: readonly string[];
  readonly queuedProgram: string | null;
  /** The bank's share of the whole loan: less than 1 where other banks hold part of it, which the bank services for them, or where the bank bought a part of another bank's loan. */
  readonly share: number;
  /** For a part of another bank's loan: the bank that made the loan and services it. Null for a loan the bank made. */
  readonly lead: string | null;
  /** The share of what the bank holds that is queued to be sold to other banks in the coming month; null where none is. */
  readonly queuedShare: number | null;
}

export interface MaterialLoansView {
  readonly loans: readonly MaterialLoanView[];
  /** Dollars: the least a loan must be to be kept one by one, the most the law lets the bank lend one borrower, and the bank's own limit. */
  readonly threshold: number;
  /** Dollars: the law's limit on one borrower, and the bank's own as it is in force, whoever sets it. */
  readonly legalLimit: number;
  readonly houseLimit: number;
  readonly settings: { readonly program: string; readonly houseLimitShare: number; readonly participate: boolean };
  readonly programs: readonly { readonly id: string; readonly label: string; readonly everyMonths: number }[];
  readonly limits: { readonly lowestHouseShare: number; readonly legalShareOfCapital: number; readonly reviewCost: number; readonly watchEveryMonths: number; readonly most: number };
  /** The modification programs a single loan can be restructured on (07 §8.4), and the one used where none is asked for. */
  readonly restructuring: { readonly standard: string; readonly programs: readonly { readonly id: string; readonly label: string; readonly what: string }[] };
  /** Dollars, last month: sold to other banks at closing, turned away for the limit, charged off on these loans, and spent on reviews. */
  readonly month: { readonly participated: number; readonly overLimit: number; readonly chargedOff: number; readonly reviews: number; readonly reviewCost: number };
  /** Dollars of these loans, and their share of all the bank's loans. */
  readonly total: number;
  readonly shareOfLoans: number;
  /** Dollars by grade on file, the tiers and then the criticized grades, with each grade's name. */
  readonly byGrade: readonly { readonly rating: string; readonly balance: number; readonly loans: number }[];
  /** Dollars by borrower's line of business or kind of property, largest first. */
  readonly byKind: readonly { readonly kind: string; readonly balance: number; readonly share: number }[];
  /** Per loan product id: closings waiting to make up the next loan of the kind, dollars (below zero where a loan was made ahead of them). */
  readonly pending: Readonly<Record<string, number>>;
  /** The queued orders to sell loans bought of other banks (Lending > Participations): a change to the queue here is sent with them. */
  readonly titleSales: readonly LoanAction[];
}

export const STAGE_OF: Record<number, LoanStage> = { [PAYING]: 'paying', [LATE.missed]: 'missed', [LATE.troubled]: 'troubled', [LATE.days60]: 'days60', [LATE.days90]: 'days90', [LATE.liquidation]: 'liquidation' };

/** What may be done about a loan as it stands. */
function actionsFor(loan: MaterialLoan): LoanActionKind[] {
  const out: LoanActionKind[] = ['review', loan.watch ? 'unwatch' : 'watch'];
  // A part of another bank's loan is that bank's to manage: the buyer can only sell it.
  if(loan.sbaSold)return out;
  if (loan.lead !== '') return loan.stage !== LATE.liquidation ? [...out, 'sell'] : out;
  if (!loan.secured && loan.stage !== LATE.liquidation) out.push('secure');
  if (loan.stage !== PAYING && loan.stage !== LATE.liquidation) out.push('restructure');
  // The bank keeps its piece of a credit it leads for others.
  if (loan.stage !== LATE.liquidation && loan.agent === undefined) out.push('sell');
  return out;
}

export function materialLoansView(catalog: Catalog, calendar: Calendar, markets: MarketModel | null, state: GameState, leads?: LeadBanks): MaterialLoansView {
  const config = catalog.config.material;
  const { workouts } = catalog.config;
  const book = state.bank.loans.material;
  const { grid } = state.bank.loans;
  const capital = state.bank.capital?.totalCapital ?? Math.max(0, netAssets(catalog, state.bank.ledger.balances));
  const { legal, house } = lendingLimits(config, capital, decideMaterial(catalog, state.settings.modes.materialLoans, state.settings));
  const tierNames = catalog.config.tiers.commercial.names;
  const consumerNames = catalog.config.tiers.consumer.names;
  const gradeName = (loan: MaterialLoan, grade: number) => (grade < catalog.tiers ? ((catalog.loans[loan.product]?.credit.tiers === 'consumer' ? consumerNames : tierNames)[grade] ?? '') : (config.rating.criticized[grade - catalog.tiers] ?? ''));
  const month = state.meta.monthIndex;
  let total = 0;
  const grades = Array.from({ length: catalog.tiers + config.rating.criticized.length }, (_, grade) => ({ rating: grade < catalog.tiers ? (tierNames[grade] ?? '') : (config.rating.criticized[grade - catalog.tiers] ?? ''), balance: 0, loans: 0 }));
  const kinds = new Map<string, number>();
  const loans = book.loans.map((loan): MaterialLoanView => {
    const product = catalog.loans[loan.product];
    const kind = loan.industry >= 0 ? (config.industries[loan.industry]?.label ?? '') : (product?.name ?? '');
    const at = catalog.loanRules.balloonQuarter[loan.product] as number;
    const balance = loan.balance / CENTS;
    total += balance;
    const grade = grades[loan.rating];
    if (grade) {
      grade.balance += balance;
      grade.loans += 1;
    }
    kinds.set(kind, (kinds.get(kind) ?? 0) + balance);
    const queued = state.settings.loanActions.filter((entry) => entry.loan === loan.id).map((entry) => entry.action);
    const actions = actionsFor(loan);
    // A loan that comes due can be let go then, or kept.
    if (at > 0 && loan.stage === PAYING && loan.lead === '') actions.push(loan.exit ? 'renewAtMaturity' : 'exitAtMaturity');
    return {
      id: loan.id,
      borrower: loan.borrower,
      kind,
      county: loan.county >= 0 && markets ? countyLabel(markets, loan.county) : loan.county >= 0 ? state.setup.countyName : '',
      product: product?.id ?? '',
      productName: product?.name ?? '',
      family: product?.family ?? 'commercial',
      lent: loan.lent / CENTS,
      participated: loan.participated / CENTS,
      balance,
      rate: grid.coupon[cellOf(grid, book, loan)] as number,
      made: { year: calendar.year(monthIndex(loan.made)), monthOfYear: calendar.monthOfYear(monthIndex(loan.made)) },
      dueInMonths: at > 0 ? Math.max(0, (at - (book.quarter - loan.cohort)) * MONTHS_PER_QUARTER - ((calendar.monthOfYear(monthIndex(month)) - 1) % MONTHS_PER_QUARTER)) : null,
      stage: STAGE_OF[loan.stage] ?? 'paying',
      rating: gradeName(loan, loan.rating),
      grade: loan.rating,
      reviewedMonthsAgo: Math.max(0, month - loan.reviewed),
      madeAt: gradeName(loan, loan.tier),
      loanToValue: loan.loanToValue > 0 ? loan.loanToValue : null,
      debtService: loan.debtService > 0 ? loan.debtService : null,
      watch: loan.watch,
      secured: loan.secured,
      modified: loan.modified,
      exit: loan.exit,
      ofLimit: legal > 0 ? committedOf(loan) / legal : 0,
      actions,
      queued,
      inForeclosure: loan.stage === LATE.liquidation && Boolean(catalog.loanProperty[loan.product]),
      restructureOn: actions.includes('restructure') ? workouts.programs.flatMap((program, k) => (program.takeUp > 0 && catalog.programApplies[k]?.[loan.product] ? [program.id] : [])) : [],
      queuedProgram: state.settings.loanActions.findLast((entry) => entry.loan === loan.id && entry.action === 'restructure')?.program ?? null,
      share: loan.sbaSold?1-loan.sbaSold/loan.lent:loan.share,
      lead: loan.lead === '' ? null : leads ? leadName(leads, loan.lead) : loan.lead,
      queuedShare: state.settings.loanActions.findLast((entry) => entry.loan === loan.id && entry.action === 'participate')?.share ?? null,
    };
  });
  let allLoans = 0;
  for (let cell = 0; cell < grid.cells; cell++) allLoans += grid.balance[cell] as number;
  for (let p = 0; p < catalog.loans.length; p++) allLoans += titledLoans(state.bank.loans, p).owed;
  for (const desk of [grid.ndfi, grid.abl, grid.warehouse, grid.interbank]) allLoans += desk?.balance ?? 0;
  for (const row of heldApart(catalog, state, state.meta.monthIndex - 1)) allLoans += row.balance;
  allLoans += state.bank.community?.loans ?? 0;
  const programs = config.review.programs;
  return {
    loans,
    threshold: materialThreshold(config, capital) / CENTS,
    legalLimit: legal / CENTS,
    houseLimit: house / CENTS,
    settings: { program: programs[state.settings.material.program]?.id ?? config.review.defaultProgram, houseLimitShare: state.settings.material.houseLimitShare, participate: state.settings.material.participate },
    programs: programs.map((program) => ({ ...program })),
    restructuring: { standard: workouts.singleLoanProgram, programs: workouts.programs.filter((program) => program.takeUp > 0).map(({ id, label, what }) => ({ id, label, what })) },
    limits: { lowestHouseShare: config.lendingLimit.lowestHouseShare, legalShareOfCapital: config.lendingLimit.shareOfCapital, reviewCost: config.review.cost, watchEveryMonths: config.review.watchEveryMonths, most: config.threshold.most },
    month: { participated: book.month.participated / CENTS, overLimit: book.month.overLimit / CENTS, chargedOff: book.month.chargedOff / CENTS, reviews: book.month.reviews, reviewCost: book.month.reviews * config.review.cost },
    total,
    shareOfLoans: allLoans > 0 ? (total * CENTS) / allLoans : 0,
    byGrade: grades,
    byKind: [...kinds].map(([kind, balance]) => ({ kind, balance, share: total > 0 ? balance / total : 0 })).sort((a, b) => b.balance - a.balance || (a.kind < b.kind ? -1 : 1)),
    pending: Object.fromEntries(catalog.loans.flatMap((product, p) => (catalog.materialSizes[p] && (book.pending[p] as number) !== 0 ? [[product.id, (book.pending[p] as number) / CENTS]] : []))),
    titleSales: state.settings.loanActions.filter((entry) => entry.title !== undefined).map((entry) => ({ ...entry })),
  };
}
