/** The loan market's part of a month (07 §§10–11, 14 §4): the other banks'
 * trades with each other, the player's new syndications, and the service of
 * every title until it is discharged. All of it belongs to a single attempt.
 * Only the unspent quarter and county references to surviving titles cross
 * a close. */
import { cashBalance } from '../../bank/bank';
import { capitalRoom } from '../../bank/capital';
import type { Catalog } from '../../bank/catalog';
import { fundingMix, lendingWithinLimits } from '../../bank/liquidity';
import { lendingLimits } from '../../bank/material';
import { netAssets, totalDeposits } from '../../bank/measures';
import { collateralPosition } from '../../bank/pledging';
import { settleSyndications } from '../../businesses/syndications';
import { roundHalfAway } from '../../core/money';
import type { TickCtx } from '../../core/tick';
import { MONTHS_PER_QUARTER } from '../../core/time';
import type { IndustryCreditEnv } from '../../industry/credit';
import { loanListings, reserveRunoff } from '../../industry/loan-listings';
import { quarterlyLoanMarket, type BankOrders } from '../../industry/loan-market';
import type { MatchedCreditPass } from '../../industry/matched-credit';
import type { OpenIndustryMonth } from '../../industry/month';
import { pastRatesOf } from '../../macro/rates';
import { playerConditions } from '../credit';
import type { PlayerDecisions } from '../decisions';
import type { LoanAttempt } from '../loan-attempt';
import { lockLoanOrders } from '../loan-orders';
import { primaryCounties, primaryMandates, servicePrimaryLoans, settlePrimaryLoans, settleTitles,
  type formPrimaryLoans, type primaryOpening, type Trades } from '../primary-loans';
import { fundingStandingOf, saleMarketOf } from '../sales';
import type { GameState } from '../state';
import { industryCreditEnv } from './markets';
import { decisionsOf, type EngineParts, type MonthWork } from './parts';

type Context = TickCtx<EngineParts['config']>;
export type LoanJournal = ReturnType<LoanAttempt['fund']>['journal'];

export interface LoanWork {
  trade?: { attempt: LoanAttempt; prior: GameState; publish?: (journal: LoanJournal) => void };
  bids?: ReturnType<LoanAttempt['clear']>;
  formation?: ReturnType<typeof formPrimaryLoans>;
  counties?: ReturnType<typeof primaryCounties>;
  driven?: OpenIndustryMonth;
  opening?: ReturnType<typeof primaryOpening>;
  workouts?: number[];
  /** The player neither leads credits nor services one it led. Its own
   * lending then takes the ordinary route, whatever the others trade. */
  bystander?: boolean;
  /** The other banks' orders in force, already read for this month. */
  plans?: readonly BankOrders[];
  /** The month's credit on the titles that are no primary of the player's. */
  titles?: MatchedCreditPass;
  /** Where a month with titles and no trade reports its journal. */
  publish?: (journal: LoanJournal) => void;
}

export function hasLoanDesk(s: GameState) {
  return !!s.industry && (!!s.industry.matched?.rights.some(r => r.loan.primary) ||
    !!s.entityBooks?.syndications?.some(d => d.completed === undefined));
}

/** The orders in force this month, on the prior close: made at a quarter's
 * start, and what is left of them in the two months after. */
export function loanPlans({ catalog, industry, industryMonth }: Pick<EngineParts, 'catalog' | 'industry' | 'industryMonth'>,
  s: GameState): readonly BankOrders[] {
  const { industry: banks, meta: { monthIndex: month } } = s;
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
  const cash = Math.max(0, own - bills);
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
  work.loans = { bystander, ...(trade && { trade }), ...(publish && !work.driven && { publish }) };
  if (!s.industry || !industry || !industryMonth?.runs || ctx.mode !== 'stochastic' || work.driven) {
    delete s.loanMandates;
  } else if (!trade) {
    const prior = s.loanMandates;
    if (prior && prior.month !== ctx.month - 1) throw Error('Stale loan plans');
    keepPlans(s, ctx.month, read ?? loanPlans(parts, s));
  }
  // Every title moves with its month, and a buyer may take its first.
  if (industry && s.industry && (trade || !bystander || s.industry.matched))
    work.loans.counties = primaryCounties(catalog, industry, markets, s, s.participantPairs);
}

function keepPlans(s: GameState, month: number, plans: readonly BankOrders[]) {
  // No buyer can use an idle quarter's expired mandate.
  if (plans.length && (month + 1) % MONTHS_PER_QUARTER) s.loanMandates = { month, plans };
  else delete s.loanMandates;
}

/** Just before the banks' own loans run off, on the panel and the economy
 * that pass is about to read: what the month does to each title. */
export function readTitles(parts: EngineParts, work: MonthWork, s: GameState, ctx: Context, credit: IndustryCreditEnv) {
  const { catalog, calendar, matchedCredit } = parts, { industry: banks, macro, rates } = s;
  const rights = banks?.matched?.rights.filter(r => !r.loan.primary) ?? [];
  if (!banks || !rights.length) return;
  if (!matchedCredit) throw Error('Missing credit of traded loans');
  const mine = rights.some(r => r.loan.listing.lot.owner === 'player');
  work.loans.titles = matchedCredit.open(banks, { month: ctx.month, daysInMonth: calendar.daysInMonth(ctx.month), credit,
    past: macro ? pastRatesOf(catalog.macro, macro) : { months: 1, at: () => rates },
    ...(mine && { player: playerConditions(catalog, parts.regional, parts.franchise, s, work.conditionsWork, false) }) });
}

/** Called before industry decisions, with the assembled queues still intact.
 * Retries see the same original game and the same lock. */
export function lockPrimary(parts: EngineParts, work: MonthWork, s: GameState, ctx: Context) {
  const { trade } = work.loans;
  if (!trade) return;
  const { prior, attempt } = trade;
  const { catalog, industry, industryMonth, matchedCredit } = parts;
  const runs = industryMonth?.runs, banks = prior.industry;
  if (!industry || !runs || !banks || banks !== attempt.opening) throw Error('Missing prior loan panel');
  attempt.lock(ctx, () => {
    const mandates = primaryMandates(catalog, industry, runs, prior, ownLoanFunds(catalog, prior, decisionsOf(s)),
      parts, work.conditionsWork, prior.loanMandates);
    // A sold slice has left its owner's cells: none is claimed twice.
    const claims = new Map(), { plans } = mandates.attempt().room;
    const estimate = matchedCredit?.estimate(banks, industryCreditEnv(parts, work, prior));
    const bidding = estimate ? reserveRunoff(catalog, industry, banks, plans, ctx.month, claims) : claims;
    return { mandates, claims, bidding,
      // The tape goes out in every month the orders are in force. The
      // player's own orders keep their ordinary route for now, so none of
      // its loans is listed and nothing here can execute them twice.
      listings: estimate ? loanListings(catalog, industry, banks, plans, ctx.month, bidding, estimate) : [],
      signed: lockLoanOrders(catalog, s, [], new Map()) };
  });
}

export function settleLoanMonth(c: Catalog, work: MonthWork, s: GameState, ctx: Context) {
  const loans = work.loans;
  const { trade, bids, opening, workouts, formation, counties } = loans;
  if (!opening) {
    if (trade || loans.driven || s.industry?.matched) throw Error('Missing primary opening');
    if (s.entityBooks?.syndications) settleSyndications(c, s);
    return;
  }
  if (!loans.bystander && !workouts) throw Error('Missing retained loan actions');
  const service = workouts ? { opening, workouts } : null;
  const receipts = loans.titles?.receipts ?? [];
  if (trade) {
    if (!bids || (service && !formation)) throw Error('Missing primary commitments');
    const { attempt, publish } = trade;
    let paid;
    if (service && formation) paid = settlePrimaryLoans(c, s, ctx, attempt, bids, formation, service, counties ?? null,
      { receipts, deliveries: attempt.deliver(ctx, new Map()) });
    else {
      const { month } = ctx;
      const { bids: { matches, remaining }, deliveries, result } = attempt.trade(ctx, rows =>
        ({ catalog: c, month, deliveries: rows, receipts, claims: new Map() }));
      paid = { ...settleTitles(c, s, { receipts, deliveries }, counties ?? null, () => result),
        mandates: bids.mandates.close(remaining, { matches }) };
    }
    attempt.close(ctx);
    if (service) s.loanMandates = paid.mandates;
    else {
      if (s.entityBooks?.syndications) settleSyndications(c, s);
      keepPlans(s, ctx.month, paid.mandates.plans);
    }
    if (paid.pairs.length) s.participantPairs = paid.pairs;
    else delete s.participantPairs;
    if (publish) attempt.defer(() => publish(paid.result.journal));
  } else {
    const trades: Trades = { receipts, deliveries: [] }, { driven, publish } = loans, banks = s.industry;
    const paid = service ? servicePrimaryLoans(c, s, service, driven ?? null, counties ?? null, trades)
      : settleTitles(c, s, trades, counties ?? null, order => {
        if (!driven || !banks) throw Error('Missing industry tick');
        return driven.settle(banks, order);
      });
    if (!service && s.entityBooks?.syndications) settleSyndications(c, s);
    if (driven && banks) {
      delete loans.driven;
      driven.close(banks);
    }
    if (paid.pairs.length) s.participantPairs = paid.pairs;
    else delete s.participantPairs;
    if (publish && paid.result) publish(paid.result.journal);
  }
}
