/** One decision lock and one accepted tick. Everything between them,
 * including origination at 5 and accrued books at 11a, is provisional. */
import { settlePlayerSales } from '../bank/matched-sales';
import { traceWholeSales, verifyWholeSales, type WholeSales } from '../bank/sale-delivery';
import type { BankConfig, Catalog } from '../bank/catalog';
import { createTickRunner, type TickCtx, type TickReport, type TickRunner, type TickRunnerOptions } from '../core/tick';
import { MONTHS_PER_QUARTER } from '../core/time';
import type { LoanListing, LoanMatch } from '../industry/loan-bids';
import { fundLoanTrades, type FundingRefusal } from '../industry/loan-funding';
import type { Claims } from '../industry/loan-market';
import type { IndustrySettlement } from '../industry/matched-book';
import type { IndustryModel } from '../industry/model';
import type { IndustryMonth, IndustryMonthEnv, OpenIndustryMonth } from '../industry/month';
import type { IndustryRuns } from '../industry/runs';
import type { IndustryState } from '../industry/state';
import type { lockLoanMandates } from './loan-mandates';
import { loanClearing, type lockLoanOrders } from './loan-orders';
import { PARTICIPATION_BUYS } from './month/parts';
import type { GameState } from './state';

type Context = TickCtx<BankConfig>;
type Party = LoanListing['lot']['owner'];
type Mandates = NonNullable<ReturnType<typeof lockLoanMandates>>;
type Clearing = ReturnType<typeof loanClearing>;
type RollSales = ReturnType<typeof traceWholeSales>;
type RunoffSales = ReturnType<RollSales>;
interface Sealed {
  mandates: Mandates;
  clear: Clearing;
  signed: Lock['signed'];
  claims: Claims;
}

interface Lock {
  mandates: Mandates;
  signed: ReturnType<typeof lockLoanOrders>;
  listings: readonly LoanListing[];
  claims: Claims;
}

export interface LoanAttempt {
  /** Use for formation too. Never pass the tentative industry to a bidder. */
  readonly opening: IndustryState;
  readonly failed: ReadonlySet<Party>;
  readonly refusals: readonly FundingRefusal[];
  /** After assembly and before settleSettings. Called each attempt,
   * but only the first attempt takes signatures or sets authority. */
  lock(ctx: Context, make: () => Lock): void;
  clear(ctx: Context): ReturnType<Clearing> & { mandates: Mandates };
  open(ctx: Context, panel: IndustryMonth, env: IndustryMonthEnv): void;
  accrue(ctx: Context): Pick<OpenIndustryMonth, 'balances' | 'funding'>;
  /** Observe just after beginLoanMonth, then just after runOffLoans. */
  rollSales(ctx: Context): void;
  runoffSales(ctx: Context): void;
  /** Supply only additional claims on current cells. Include the returned
   * deliveries in fund, which posts C5 on the same successful attempt. */
  deliverSales(ctx: Context, additional: ReadonlyMap<number, number>): WholeSales | null;
  /** Prepare all filled AI sales in B order using actual aged claims. */
  deliver(ctx: Context, claims: Claims): IndustrySettlement['deliveries'];
  /** Current delivery checks use the original B match, before remapping
   * its inventory after ageing. Invalid evidence must throw instead. */
  withdraw(ctx: Context, match: LoanMatch, reason: 'stock' | 'pledge' | 'authority'): never;
  fund(ctx: Context, order: IndustrySettlement): ReturnType<OpenIndustryMonth['settle']>;
  close(ctx: Context): ReturnType<OpenIndustryMonth['close']>;
  /** Route host observations and transient reports through this queue. */
  defer(publish: () => void): void;
}

interface Market {
  catalog: Catalog;
  model: IndustryModel;
  runs: IndustryRuns;
  /** buildRunner supplies its normal options with fresh MonthWork and
   * monthSteps closing over this attempt. No mutable work is shared. */
  build(attempt: LoanAttempt): TickRunnerOptions<GameState, BankConfig>;
}

function check(ok: unknown): asserts ok {
  if (!ok) throw new Error('Invalid loan month continuation');
}

/** Pass null for a driven path, projection or month without any possible
 * trade. Such months keep their original runner, scratch and service path.
 * No retry cap: at most two sides per AI and one withdrawal per sealed lot. */
export function advanceLoanMonth(state: GameState, runner: TickRunner<GameState>, market: Market | null) {
  if (!market) return runner.advanceMonth(state);
  const { model, runs, catalog } = market;
  const { industry: opening, meta: { monthIndex: month } } = state;
  check(opening && state.status === 'active');
  const buyers = new Set<Party>(), sellers = new Set<Party>(), withdrawn = new Set<LoanListing>();
  const refused: FundingRefusal[] = [];
  let sealed: Sealed | undefined;

  for (;;) {
    const copy = structuredClone(state);
    const industry = copy.industry;
    check(industry);
    const retry = new Error('Replace provisional loan trades');
    const effects: (() => void)[] = [];
    let tick: OpenIndustryMonth | undefined;
    let matched: Map<LoanMatch, LoanListing> | undefined;
    let sales: LoanMatch[] = [];
    let prepared: IndustrySettlement['deliveries'] | undefined;
    let rollSales: RollSales | undefined;
    let runoffSales: RunoffSales | undefined;
    let deliverSales: ReturnType<RunoffSales> | undefined;
    let player: WholeSales | undefined;
    let lock: Sealed | undefined;
    let currentContext: Context | undefined;
    let active = true, accrued = false, funded = false, closed = false;
    const progress = buyers.size + sellers.size + withdrawn.size;
    function requirePhase(ctx: Context, phase: Context['phase']) {
      check((!currentContext || currentContext === ctx) && active && !closed &&
        ctx.month === month && ctx.phase === phase && ctx.mode === 'stochastic');
    }

    const attempt: LoanAttempt = {
      opening, failed: new Set(buyers), refusals: refused.slice(),
      lock(ctx, make) {
        requirePhase(ctx, 'lockDecisions');
        check(!lock);
        currentContext = ctx;
        if (!sealed) {
          const { mandates, signed, listings, claims } = make();
          const terms = mandates.attempt();
          check(terms.month === month && (!signed || signed.month === month));
          // Sales re-read material files on every clearing. Bind that read
          // to untouched opening balances, never to the first scratch copy.
          const orders = signed && { ...signed, lots: structuredClone(signed.lots), sales: {
            state, instructions: structuredClone(signed.sales.instructions), reserved: new Map(signed.sales.reserved),
          } };
          const tape = listings.map(x => Object.freeze({ ...x, lot: Object.freeze({ ...x.lot }) }));
          const priorClaims = structuredClone(claims);
          sealed = { mandates, signed: orders, claims: priorClaims, clear: loanClearing(catalog, model, opening, runs,
            { ...terms, listings: tape, claims: priorClaims }, orders,
            ctx.rngFor('credit', PARTICIPATION_BUYS)) };
        }
        lock = sealed;
      },
      clear(ctx) {
        requirePhase(ctx, 'clearing');
        check(lock && !matched);
        const bids = lock.clear(buyers, sellers, withdrawn);
        // Pin the identity of each actual provisional trade before the
        // caller builds aged delivery records from the clearing result.
        matched = new Map(bids.matches.filter(m => m.fills.length).map(m => [m, m.listing]));
        sales = [...matched.keys()].filter(m => m.listing.lot.owner !== 'player');
        for (const match of bids.matches) {
          for (const fill of match.fills) Object.freeze(fill);
          Object.freeze(match.fills);
          if (match.look) Object.freeze(match.look);
          if (match.shortfall) Object.freeze(match.shortfall);
          Object.freeze(match);
        }
        Object.freeze(bids.matches);
        const whole = [...matched.keys()].filter(m => m.listing.lot.owner === 'player' && m.listing.right === 'whole');
        if (whole.length) {
          check(lock.signed);
          rollSales = traceWholeSales(catalog, copy, lock.signed, whole,
            (ctx.calendar.monthOfYear(ctx.month) - 1) % MONTHS_PER_QUARTER === 0);
        }
        return { ...bids, mandates: lock.mandates };
      },
      open(ctx, panel, env) {
        requirePhase(ctx, 'originations');
        check(matched && !tick && lock);
        tick = panel.open(industry, env, sales.length
          ? { catalog, opening, month, claims: lock.claims, matches: sales } : undefined);
      },
      accrue(ctx) {
        requirePhase(ctx, 'opex');
        check(tick && !accrued);
        const current = tick;
        // accrue and close release the continuation themselves on errors.
        tick = undefined;
        current.accrue(industry);
        tick = current;
        accrued = true;
        return { balances: current.balances, funding: current.funding };
      },
      rollSales(ctx) {
        requirePhase(ctx, 'originations');
        check(matched);
        if (rollSales) runoffSales = rollSales();
      },
      runoffSales(ctx) {
        requirePhase(ctx, 'runoff');
        check(matched && (!rollSales || runoffSales));
        if (runoffSales) deliverSales = runoffSales();
      },
      deliverSales(ctx, additional) {
        requirePhase(ctx, 'corporate');
        check(tick && accrued && !funded && matched && (!rollSales || deliverSales));
        if (!deliverSales) return null;
        const result = deliverSales(additional);
        if ('refused' in result) return attempt.withdraw(ctx, result.refused, result.reason);
        player = result;
        return player;
      },
      deliver(ctx, claims) {
        requirePhase(ctx, 'corporate');
        check(tick && accrued && !funded && matched);
        if (!sales.length) return [];
        const result = tick.deliver(industry, claims);
        if (result.refused) return attempt.withdraw(ctx, result.refused, result.reason);
        prepared = result.deliveries.slice();
        return result.deliveries;
      },
      withdraw(ctx, match, reason): never {
        requirePhase(ctx, 'corporate');
        check(tick && accrued && matched?.get(match) === match.listing && match.fills.length &&
          (reason === 'stock' || reason === 'pledge' || reason === 'authority'));
        withdrawn.add(match.listing);
        throw retry;
      },
      fund(ctx, order) {
        requirePhase(ctx, 'corporate');
        check(tick && accrued && !funded && lock && order.month === month && order.catalog === catalog);
        check(matched);
        const actual = order.deliveries.filter(d => d.match.listing.lot.owner !== 'player');
        check(sales.length === actual.length &&
          actual.every((d, i) => d.match === sales[i] && (!prepared || d === prepared[i])));
        if (rollSales) {
          check(player && lock.signed);
          verifyWholeSales(player, catalog, copy, lock.signed, player.reserved, order.deliveries);
        } else check(!order.deliveries.some(d => d.match.listing.lot.owner === 'player' && d.match.listing.right === 'whole'));
        const result = fundLoanTrades(model, industry, tick, order, lock.mandates.attempt().room, refused);
        if (!result.funded) {
          for (const row of result.refusals) {
            (row.side === 'buy' ? buyers : sellers).add(row.bank);
            refused.push(Object.freeze(row));
          }
          throw retry;
        }
        if (player) settlePlayerSales(catalog, copy, lock.signed, player.reserved, order.deliveries, result.settlement, player);
        funded = true;
        return result.settlement;
      },
      close(ctx) {
        requirePhase(ctx, 'corporate');
        check(tick && funded);
        const current = tick;
        tick = undefined;
        closed = true;
        return current.close(industry);
      },
      defer(publish) {
        check(active);
        effects.push(publish);
      },
    };

    let report: TickReport;
    try {
      report = createTickRunner(market.build(attempt)).advanceMonth(copy);
      check(closed && progress === buyers.size + sellers.size + withdrawn.size);
    } catch (error) {
      if (error !== retry) throw error;
      if (progress === buyers.size + sellers.size + withdrawn.size)
        throw new Error('Repeated loan funding refusal', { cause: error });
      continue;
    } finally {
      active = false;
      tick?.discard();
    }
    // The clock, invariants and all normal steps have finished. Observer
    // errors propagate outside the retry boundary. Preserve root identity.
    for (const publish of effects) publish();
    for (const key of Object.keys(state)) if (!Object.hasOwn(copy, key)) Reflect.deleteProperty(state, key);
    Object.assign(state, copy);
    return report;
  }
}
