/** Primary-market work belongs to a single attempt. Only the unspent
 * quarter and county references to surviving titles cross a close. */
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
import { quarterlyLoanMarket } from '../../industry/loan-market';
import type { OpenIndustryMonth } from '../../industry/month';
import type { PlayerDecisions } from '../decisions';
import type { LoanAttempt } from '../loan-attempt';
import { lockLoanOrders } from '../loan-orders';
import { primaryCounties, primaryMandates, servicePrimaryLoans, settlePrimaryLoans,
  type formPrimaryLoans, type primaryOpening } from '../primary-loans';
import { fundingStandingOf, saleMarketOf } from '../sales';
import type { GameState } from '../state';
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
}

export function hasLoanDesk(s: GameState) {
  return !!s.industry && (!!s.industry.matched || !!s.entityBooks?.syndications?.some(d => d.completed === undefined));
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
 * actual plans. An idle month needs no transaction copy or credit pass. */
export function prepareLoanMonth(parts: EngineParts, work: MonthWork, s: GameState, ctx: Context) {
  const { catalog, industry, markets, industryMonth } = parts;
  const trade = work.loans.trade;
  work.loans = trade ? { trade } : {};
  if (!s.industry || !industry || !industryMonth?.runs || ctx.mode !== 'stochastic' || work.driven) {
    delete s.loanMandates;
  } else if (!trade) {
    const prior = s.loanMandates;
    if (prior && prior.month !== ctx.month - 1) throw Error('Stale loan plans');
    const plans = ctx.month % MONTHS_PER_QUARTER
      ? prior?.plans.filter(p => p.expires > ctx.month && s.industry?.closed[p.bank] === -1) ?? []
      : quarterlyLoanMarket(catalog, industry, s.industry, industryMonth.runs, ctx.month, 'game', saleMarketOf(catalog, s.macro).stress);
    // No buyer can use an idle quarter's expired mandate.
    if (plans.length && (ctx.month + 1) % MONTHS_PER_QUARTER) s.loanMandates = { month: ctx.month, plans };
    else delete s.loanMandates;
  }
  if (industry && hasLoanDesk(s))
    work.loans.counties = primaryCounties(catalog, industry, markets, s, s.participantPairs);
}

/** Called before industry decisions, with the assembled queues still intact.
 * Retries see the same original game and the same lock. */
export function lockPrimary(parts: EngineParts, work: MonthWork, s: GameState, ctx: Context) {
  const { trade } = work.loans;
  if (!trade) return;
  const { prior, attempt } = trade;
  const { catalog, industry, industryMonth } = parts;
  const runs = industryMonth?.runs;
  if (!industry || !runs || prior.industry !== attempt.opening) throw Error('Missing prior loan panel');
  attempt.lock(ctx, () => ({
    mandates: primaryMandates(catalog, industry, runs, prior, ownLoanFunds(catalog, prior, decisionsOf(s)),
      parts, work.conditionsWork, prior.loanMandates),
    // Existing orders retain their ordinary route. No secondary listing
    // can execute a second time through the primary subscription batch.
    signed: lockLoanOrders(catalog, s, [], new Map()), listings: [], claims: new Map(),
  }));
}

export function settleLoanMonth(c: Catalog, work: MonthWork, s: GameState, ctx: Context) {
  const loans = work.loans;
  const { trade, bids, opening, workouts, formation, counties } = loans;
  if (!opening) {
    if (trade || loans.driven || s.industry?.matched) throw Error('Missing primary opening');
    if (s.entityBooks?.syndications) settleSyndications(c, s);
    return;
  }
  if (!workouts) throw Error('Missing retained loan actions');
  const service = { opening, workouts };
  if (trade) {
    if (!bids || !formation) throw Error('Missing primary commitments');
    const { attempt, publish } = trade;
    const paid = settlePrimaryLoans(c, s, ctx, attempt, bids, formation, service, counties ?? null);
    attempt.close(ctx);
    s.loanMandates = paid.mandates;
    if (paid.pairs.length) s.participantPairs = paid.pairs;
    else delete s.participantPairs;
    if (publish) attempt.defer(() => publish(paid.result.journal));
  } else {
    const paid = servicePrimaryLoans(c, s, service, loans.driven ?? null, counties ?? null);
    if (loans.driven && s.industry) {
      const tick = loans.driven;
      delete loans.driven;
      tick.close(s.industry);
    }
    if (paid.pairs.length) s.participantPairs = paid.pairs;
    else delete s.participantPairs;
  }
}
