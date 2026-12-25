/** The loan market's part of a month (07 §§10–11, 14 §4): the other banks'
 * trades with each other, the player's new syndications, and the service of
 * every title until it is discharged. All of it belongs to a single attempt.
 * Only the unspent quarter and county references to surviving titles cross
 * a close. */
import type { AllowanceBasis, BankLoanParams } from '../../bank/loan-book';
import { cashBalance } from '../../bank/bank';
import { capitalRoom } from '../../bank/capital';
import type { Catalog } from '../../bank/catalog';
import { lendingSources } from '../../bank/funding';
import { fundingMix, lendingWithinLimits } from '../../bank/liquidity';
import { projectMatched, settlePlayerPurchases } from '../../bank/matched-book';
import { lendingLimits } from '../../bank/material';
import { netAssets, totalDeposits } from '../../bank/measures';
import { collateralPosition } from '../../bank/pledging';
import { openRetainedRunoff, type RetainedClose } from '../../bank/retained-runoff';
import type { WholeSales } from '../../bank/sale-delivery';
import { investorSales, projectTitleSales, settleTitleSales, type TitleSale } from '../../bank/title-sales';
import { settleSyndications } from '../../businesses/syndications';
import { roundHalfAway } from '../../core/money';
import type { TickCtx } from '../../core/tick';
import { MONTHS_PER_QUARTER } from '../../core/time';
import type { BookConditions } from '../../credit/conditions';
import type { IndustryCreditEnv } from '../../industry/credit';
import { followedReceipts, postFollowedFees, sellFollowed, type FollowedOpening } from '../../industry/followed-parts';
import { loanListings, reserveRunoff } from '../../industry/loan-listings';
import { quarterlyLoanMarket, type BankOrders } from '../../industry/loan-market';
import type { MatchedCreditPass } from '../../industry/matched-credit';
import type { OpenIndustryMonth } from '../../industry/month';
import type { IndustryRights } from '../../industry/state';
import { pastRatesOf } from '../../macro/rates';
import { playerConditions } from '../credit';
import type { PlayerDecisions } from '../decisions';
import type { LoanAttempt } from '../loan-attempt';
import { hasLoanOffers, lockLoanOrders, postedLoans } from '../loan-orders';
import type { beginLoanPurchases } from '../loan-purchases';
import { loanResults, unmet, type SoldLoans } from '../loan-results';
import { deskActions, hasLoanSales, marketSales, saleListings, type MarketSales } from '../loan-sales';
import { primaryCounties, primaryMandates, servicePrimaryLoans, settlePrimaryLoans, settleTitles,
  type formPrimaryLoans, type primaryOpening, type Trades } from '../primary-loans';
import { offeredBorrower } from '../programs';
import { fundingStandingOf, saleMarketOf } from '../sales';
import type { GameState } from '../state';
import { industryCreditEnv } from './markets';
import { decisionsOf, type EngineParts, type MonthWork } from './parts';
import { promisedBy } from '../../businesses/community';
import type { LoanMatch } from '../../industry/loan-bids';

type Context = TickCtx<EngineParts['config']>;
export type LoanJournal = ReturnType<LoanAttempt['fund']>['journal'];

/** Where a month's journal goes, with the slices sold as they settled, investors' included, which hold no title. For a tool that asks: the game reads neither. */
export type PublishLoans = (journal: LoanJournal, sold: readonly LoanMatch[]) => void;

export interface LoanWork {
  trade?: { attempt: LoanAttempt; prior: GameState; publish?: PublishLoans };
  bids?: ReturnType<LoanAttempt['clear']>;
  formation?: ReturnType<typeof formPrimaryLoans>;
  counties?: ReturnType<typeof primaryCounties>;
  driven?: OpenIndustryMonth;
  opening?: ReturnType<typeof primaryOpening>;
  /** What each loan with parts sold off it owed as the month's payments began. */
  followed?: FollowedOpening | undefined;
  workouts?: number[];
  /** The player neither leads credits nor services one it led. Its own
   * lending then takes the ordinary route, whatever the others trade. */
  bystander?: boolean;
  /** The other banks' orders in force, already read for this month. */
  plans?: readonly BankOrders[];
  /** The month's credit on the titles that are no primary of the player's. */
  titles?: MatchedCreditPass;
  /** The player's signed purchases, looked into and still to be paid for. */
  purchases?: ReturnType<typeof beginLoanPurchases>;
  /** The month's economy as the allowance read it, for what the player holds by title. */
  own?: { readonly conditions: BookConditions; readonly basis: AllowanceBasis };
  /** Which of the player's signed sales the market has taken from its own desk. */
  sales?: MarketSales;
  /** The month of the credits led of which the bank has sold a part since,
   * or is selling one now: each step of its own book is witnessed. */
  retained?: { open: ReturnType<typeof openRetainedRunoff>; act?: ReturnType<ReturnType<typeof openRetainedRunoff>['act']>; close?: RetainedClose };
  /** Where a month with titles and no trade reports its journal. */
  publish?: PublishLoans;
}

export function hasLoanDesk(s: GameState) {
  return !!s.industry && (!!s.industry.matched?.rights.some(r => r.loan.primary) ||
    !!s.entityBooks?.syndications?.some(d => d.completed === undefined));
}

/** The orders in force this month, on the prior close: made at a quarter's
 * start, and what is left of them in the two months after. */
export function loanPlans({ catalog, industry, industryMonth }: Pick<EngineParts, 'catalog' | 'industry' | 'industryMonth'>,
  s: GameState, month: number = s.meta.monthIndex): readonly BankOrders[] {
  const { industry: banks } = s;
  if (!banks || !industry || !industryMonth?.runs) return [];
  return month % MONTHS_PER_QUARTER
    ? s.loanMandates?.plans.filter(p => p.expires > month && banks.closed[p.bank] === -1) ?? []
    : quarterlyLoanMarket(catalog, industry, banks, industryMonth.runs, month, 'game', saleMarketOf(catalog, s.macro).stress);
}

/** Whether any listing the orders allow could find a buyer: another bank
 * that wants the book, or anyone where the loans go whole. */
export function canTrade(c: Catalog, plans: readonly BankOrders[]) {
  const { smallestCents } = c.config.loanMarket;
  const wanted = new Map<number, number>();
  for (const p of plans) if (p.cash && p.principal) for (const o of p.orders) if (o.buy)
    wanted.set(o.book, (wanted.get(o.book) ?? 0) + 1);
  return plans.some(p => p.saleRoom >= smallestCents && p.orders.some(o => o.sell >= smallestCents &&
    (wanted.has(o.book) || (o.cre && !p.creRoom) || !c.config.syndications.products.includes(String(c.loans[o.product]?.id)))));
}

/** Whether a month needs the loan market on the player's account: it has
 * signed for a part another bank has on offer, or to sell loans of its own. */
export function hasLoanOrders(c: Catalog, s: GameState) {
  return hasLoanOffers(s) || hasLoanSales(c, s);
}

/** The month's tape on the prior close, and what of each slice is spoken
 * for. The offers made to the player and the lock a month's end later both
 * read it here, so an offer is of the very slice that then goes on sale. */
export function loanTape(parts: Pick<EngineParts, 'catalog' | 'industry' | 'matchedCredit'>, work: MonthWork, s: GameState,
  plans: readonly BankOrders[], month: number) {
  const { catalog, industry, matchedCredit } = parts, banks = s.industry, claims = new Map();
  if (!industry || !banks || !matchedCredit) return { claims, bidding: claims, listings: [] };
  const estimate = matchedCredit.estimate(banks, industryCreditEnv(parts, work, s));
  // A sold slice has left its owner's cells: none is claimed twice.
  const bidding = reserveRunoff(catalog, industry, banks, plans, month, claims);
  return { claims, bidding, listings: loanListings(catalog, industry, banks, plans, month, bidding, estimate) };
}

// No presumed proceeds, asset sale or new borrowing. This is an additional
// ceiling for the desk. Normal pipeline, lender and growth limits still apply.
export function ownLoanFunds(c: Catalog, s: GameState, d: PlayerDecisions) {
  const { bank, rates } = s;
  const minimum = roundHalfAway(totalDeposits(c, bank.ledger.balances) * d.minimumCashShareOfDeposits);
  const bills = roundHalfAway((s.summaries.at(-1)?.noninterestExpense ?? 0) * c.config.liquidity.lendingReserveExpenseMonths);
  let own = cashBalance(c, bank) - minimum;
  if (d.limitsBind) {
    const collateral = collateralPosition(c, bank, rates, undefined, fundingStandingOf(c, s).facility === true);
    own = lendingWithinLimits(fundingMix(c, bank, rates, collateral), d.liquidityLimits, own, 0).capacity;
  }
  // What the bank has promised for the month comes first here too.
  const cash = Math.max(0, own - bills - promisedBy(c, s, s.meta.monthIndex));
  const capital = bank.capital?.totalCapital ?? Math.max(0, netAssets(c, bank.ledger.balances));
  const { house } = lendingLimits(c.config.material, capital, d.material);
  const limits = bank.capital && d.growthGate && bank.capital.riskWeightedAssets > 0
    ? capitalRoom(bank.capital, d.capitalTargets).byTarget : null;
  const principal = limits ? Math.max(0, Math.floor(Math.min(cash, limits.cet1, limits.total))) : cash;
  return { cash, principal, perBorrower: house };
}

/** Even an office opening next month must bid against this quarter's
 * actual plans. An idle month needs no transaction copy or credit pass.
 * One with titles and nothing to trade opens the tick without the copy:
 * service alone can be refused by no one. */
export function prepareLoanMonth(parts: EngineParts, work: MonthWork, s: GameState, ctx: Context) {
  const { catalog, industry, markets, industryMonth } = parts;
  const { trade, plans: read, publish } = work.loans;
  // Without the other banks the synthetic harness services its desks alone.
  const bystander = !!s.industry && !hasLoanDesk(s);
  delete s.loanResults;
  work.loans = { bystander, ...(trade && { trade }), ...(publish && !work.driven && { publish }) };
  if (!s.industry || !industry || !industryMonth?.runs || ctx.mode !== 'stochastic' || work.driven) {
    // On a given economy the banks trade with no one, and the game's record says so.
    if (s.industry && industry && industryMonth?.runs && work.driven && (ctx.month + 1) % MONTHS_PER_QUARTER) s.loanMandates = { month: ctx.month, plans: [], made: 0 };
    else delete s.loanMandates;
  } else if (!trade) {
    const prior = s.loanMandates;
    if (prior && prior.month !== ctx.month - 1) throw Error('Stale loan plans');
    keepPlans(s, ctx.month, read ?? loanPlans(parts, s));
  }
  // Every title moves with its month, and a buyer may take its first.
  if (industry && s.industry && (trade || !bystander || s.industry.matched))
    work.loans.counties = primaryCounties(catalog, industry, markets, s, s.participantPairs);
}

function keepPlans(s: GameState, month: number, plans: readonly BankOrders[], desk = false) {
  const made = month % MONTHS_PER_QUARTER ? s.loanMandates?.made ?? 0 : plans.length;
  // No buyer can use a mandate that expires with the quarter. Within one there is a record even of no orders: its absence is no game's.
  if (desk || (month + 1) % MONTHS_PER_QUARTER) s.loanMandates = { month, plans, made };
  else delete s.loanMandates;
}

/** In place of beginLoanMonth where a part of a credit led has been sold, or
 * goes this month. False where none has: the ordinary book begins alone. */
export function openSelldowns(c: Catalog, work: MonthWork, s: GameState, ctx: Context, quarterStart: boolean) {
  const titles = s.entityBooks?.syndications?.flatMap(d => d.book.titles ?? []) ?? [];
  const first = work.loans.trade?.attempt.splits(ctx) ?? [];
  if (!first.length && !titles.some(t => t.loan.placements)) return false;
  work.loans.retained = { open: openRetainedRunoff(c, s, titles, quarterStart, work.params as BankLoanParams, work.loanPlan, first) };
  return true;
}

/** Just before the banks' own loans run off, on the panel and the economy
 * that pass is about to read: what the month does to each title. */
export function readTitles(parts: EngineParts, work: MonthWork, s: GameState, ctx: Context, credit: IndustryCreditEnv) {
  const { catalog, calendar, matchedCredit } = parts, { industry: banks, macro, rates } = s;
  for (const { action, loan } of deskActions(decisionsOf(s), work.loans.sales)) if (action === 'sell') sellFollowed(catalog, s, ctx.month, loan);
  const rights = banks?.matched?.rights.filter(r => !r.loan.primary && !r.loan.follows) ?? [];
  const { trade } = work.loans, signed = !!trade && hasLoanOrders(catalog, trade.prior);
  if (!banks || (!rights.length && !signed)) return;
  if (!matchedCredit) throw Error('Missing credit of traded loans');
  const mine = rights.some(r => r.loan.listing.lot.owner === 'player');
  // What the player buys this month is read at its end off the same panel
  // as the rest: the prior close, which the attempt keeps as it was.
  work.loans.titles = matchedCredit.open(signed && trade ? { ...trade.attempt.opening, ...(banks.matched && {
    // The titles as they are now: the desk may have sold the file some of them followed.
    matched: { positions: trade.attempt.opening.matched?.positions ?? {}, rights: banks.matched.rights } }) } : banks, { month: ctx.month, daysInMonth: calendar.daysInMonth(ctx.month), credit,
    past: macro ? pastRatesOf(catalog.macro, macro) : { months: 1, at: () => rates },
    // The month's credit step writes over what it is handed.
    ...(mine && { player: structuredClone(playerConditions(catalog, parts.regional, parts.franchise, s, work.conditionsWork, false)) }) });
}

/** Called before industry decisions, with the assembled queues still intact.
 * Retries see the same original game and the same lock. */
export function lockPrimary(parts: EngineParts, work: MonthWork, s: GameState, ctx: Context) {
  const { trade } = work.loans;
  if (!trade) return;
  const { prior, attempt } = trade;
  const { catalog, industry, industryMonth } = parts;
  const runs = industryMonth?.runs, banks = prior.industry;
  if (!industry || !runs || !banks || banks !== attempt.opening) throw Error('Missing prior loan panel');
  work.loans.sales = marketSales(catalog, prior);
  attempt.lock(ctx, () => {
    const mandates = primaryMandates(catalog, industry, runs, prior, ownLoanFunds(catalog, prior, decisionsOf(s)),
      parts, work.conditionsWork, prior.loanMandates);
    // The tape goes out in every month the orders are in force.
    const tape = loanTape(parts, work, prior, mandates.attempt().room.plans, ctx.month);
    const signed = lockLoanOrders(catalog, s, postedLoans(prior), new Map());
    const own = signed?.lots.length ? saleListings(catalog, prior, signed.lots, ctx.month,
      playerConditions(catalog, parts.regional, parts.franchise, prior, work.conditionsWork, false)) : [];
    return { mandates, ...tape, listings: [...tape.listings, ...own], signed };
  });
}

/** Paid for before the waterfall runs, as the month's loans are. The lock
 * held what was signed to the bank's own cash. What the month has since
 * taken of that must be covered by what the approved steps can raise. */
function covers(c: Catalog, work: MonthWork, s: GameState, spend: number) {
  const own = cashBalance(c, s.bank);
  if (spend <= own) return own;
  const { cash, borrowed } = lendingSources(c, s.bank, s.rates, 0, fundingStandingOf(c, s), decisionsOf(s).waterfall);
  return own + Math.min(Math.max(0, cash - own) + borrowed, work.hold.borrowRoom);
}

/** What the player holds by title, after its ordinary books are complete:
 * bought this month or before, on the same result as the other banks'. */
function settleOwnTitles(c: Catalog, work: MonthWork, s: GameState, opening: IndustryRights['rights'],
  result: ReturnType<LoanAttempt['fund']>, funds?: number) {
  const mine = ({ loan }: { readonly loan: IndustryRights['rights'][number]['loan'] }) =>
    !loan.primary && loan.shares.some(x => x.owner === 'player');
  if (!opening.some(mine) && !result.issued.some(x => x.loans.some(loan => mine({ loan })))) return;
  const { titles, own } = work.loans;
  if (!titles || !own) throw Error('Missing credit of the loans held by title');
  const reviews = titles.assess(result, own);
  settlePlayerPurchases(c, s.bank, opening, result, reviews, funds);
  settleTitleSales(c, s.bank, result, reviews);
}

/** The month's change list says what each pool came to, and which single loans went whole or in part, as for the desk's own sales. */
function noteSales(c: Catalog, s: GameState, month: number, sold: WholeSales['deliveries'], resold: readonly TitleSale[]) {
  c.loans.forEach((p, i) => {
    const amount = sold.reduce((n, d) => d.current.product === i && d.current.material === undefined ? n + d.delivered : n, 0);
    if (amount) s.changes.push({ month, area: 'loanPricing', mode: 'manual', kind: 'action', control: `sale.paying.${p.id}`, to: amount, unit: 'cents' });
  });
  for (const { current, delivered, match: { listing } } of sold) if (current.material !== undefined && delivered)
    s.changes.push({ month, area: 'materialLoans', mode: 'manual', kind: 'action', control: listing.right === 'whole' ? 'loan.sell' : 'loan.participate', to: listing.borrower, unit: 'text' });
  for (const { match: { listing } } of resold)
    s.changes.push({ month, area: 'materialLoans', mode: 'manual', kind: 'action', control: 'loan.sell', to: offeredBorrower(c, listing.borrower), unit: 'text' });
}

export function settleLoanMonth(c: Catalog, work: MonthWork, s: GameState, ctx: Context) {
  const loans = work.loans;
  const { trade, bids, opening, workouts, formation, counties } = loans;
  if (!s.industry) {
    projectMatched(c, s.bank, s.rates, ctx.calendar.daysInMonth(ctx.month));
    projectTitleSales(c, s.bank, decisionsOf(s).loanActions, saleMarketOf(c, s.macro).stress);
  }
  if (!opening) {
    if (trade || loans.driven || s.industry?.matched) throw Error('Missing primary opening');
    if (s.entityBooks?.syndications) settleSyndications(c, s);
    return;
  }
  if (!loans.bystander && !workouts) throw Error('Missing retained loan actions');
  const runoff = loans.retained?.close;
  if (loans.retained && (!runoff || !workouts)) throw Error('Missing month of a credit sold down');
  const service = workouts ? { opening, workouts, ...(runoff && { runoff }) } : null;
  // The parts the bank services move with its own files, all else by the banks' credit.
  const parts = followedReceipts(c, s, ctx.month, loans.followed);
  const products = new Map<string, number>(s.industry?.matched?.rights.flatMap(r => r.loan.follows ? [[r.loan.id, r.loan.listing.lot.product]] : []));
  const receipts = parts.concat(loans.titles?.receipts ?? []);
  if (trade) {
    if (!bids || (service && !formation)) throw Error('Missing primary commitments');
    const { attempt, publish, prior } = trade, { purchases } = loans;
    const spend = purchases?.realSpend ?? 0, funds = spend ? covers(c, work, s, spend) : undefined;
    if (funds !== undefined && spend > funds) attempt.unfunded(ctx);
    const settled = purchases?.settle;
    // The other banks' slices first: each side looks at its own stock.
    let mine: SoldLoans = [], delivered: readonly { readonly match: LoanMatch }[] = [];
    const deliveries = () => {
      const bought = attempt.deliver(ctx, new Map());
      const sold = attempt.deliverSales(ctx, new Map(), runoff)?.deliveries ?? [];
      const resold = attempt.deliverTitles(ctx, receipts);
      noteSales(c, s, ctx.month, sold, resold);
      mine = [...sold, ...resold];
      const all = [...bought, ...sold, ...resold];
      delivered = all;
      return all;
    };
    let paid;
    if (service && formation) paid = settlePrimaryLoans(c, s, ctx, attempt, bids, formation, service, counties ?? null,
      { receipts, deliveries: deliveries(), ...(settled && { settled }) });
    else if (hasLoanOrders(c, prior)) {
      const looks = bids.orders.flatMap(o => o.look ? [o.look] : []);
      paid = { ...settleTitles(c, s, { receipts, deliveries: deliveries(), ...(settled && { settled }) },
        counties ?? null, order => attempt.fund(ctx, order)),
        mandates: bids.mandates.close(bids.remaining, { matches: bids.matches, looks }) };
    } else {
      const { month } = ctx;
      const { bids: { matches, remaining }, deliveries, result } = attempt.trade(ctx, rows =>
        ({ catalog: c, month, deliveries: rows, receipts, claims: new Map() }));
      delivered = deliveries;
      paid = { ...settleTitles(c, s, { receipts, deliveries }, counties ?? null, () => result),
        mandates: bids.mandates.close(remaining, { matches }) };
    }
    settleOwnTitles(c, work, s, attempt.opening.matched?.rights ?? [], paid.result, funds);
    if (hasLoanOrders(c, prior) && loans.sales) {
      const rows = loanResults(c, prior, decisionsOf(s), loans.sales, bids, mine, attempt);
      if (rows.length) s.loanResults = { month: ctx.month, rows };
      const kept = new Set(s.bank.loans.material.loans.map(x => x.id));
      s.changes.push(...unmet(c, ctx.month, rows, new Set(prior.bank.loans.material.loans.flatMap(x => kept.has(x.id) ? [] : [x.borrower]))));
    }
    attempt.close(ctx);
    if (service) keepPlans(s, ctx.month, paid.mandates.plans, true);
    else {
      if (s.entityBooks?.syndications) settleSyndications(c, s);
      keepPlans(s, ctx.month, paid.mandates.plans);
    }
    if (paid.pairs.length) s.participantPairs = paid.pairs;
    else delete s.participantPairs;
    if (publish) attempt.defer(() => publish(paid.result.journal, structuredClone(delivered.map((d) => d.match))));
  } else {
    const { driven, publish } = loans, banks = s.industry;
    const trades: Trades = { receipts, deliveries: driven ? investorSales(c, s, decisionsOf(s).loanActions, ctx.month, saleMarketOf(c, s.macro).stress, receipts) : [] };
    const rights = banks?.matched?.rights ?? [];
    const paid = service ? servicePrimaryLoans(c, s, service, driven ?? null, counties ?? null, trades)
      : settleTitles(c, s, trades, counties ?? null, order => {
        if (!driven || !banks) throw Error('Missing industry tick');
        return driven.settle(banks, order);
      });
    if (!service && s.entityBooks?.syndications) settleSyndications(c, s);
    if (paid.result) settleOwnTitles(c, work, s, rights, paid.result);
    if (driven && banks) {
      delete loans.driven;
      driven.close(banks);
    }
    if (paid.pairs.length) s.participantPairs = paid.pairs;
    else delete s.participantPairs;
    if (publish && paid.result) publish(paid.result.journal, []);
  }
  if (parts.length) postFollowedFees(c, s, ctx.month, parts, products);
}
