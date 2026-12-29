/** One decision lock and one accepted tick. Everything between them,
 * including origination at 5 and accrued books at 11a, is provisional. */
import { settlePlayerSales } from '../bank/matched-sales';
import type { RetainedClose } from '../bank/retained-runoff';
import { deliverTitle, type TitleSale } from '../bank/title-sales';
import { tracePlayerSales, traceWholeSales, verifyWholeSales, type WholeSales } from '../bank/sale-delivery';
import type { BankConfig, Catalog } from '../bank/catalog';
import { createTickRunner, type TickCtx, type TickReport, type TickRunner, type TickRunnerOptions } from '../core/tick';
import { cents } from '../core/money';
import { MONTHS_PER_QUARTER } from '../core/time';
import type { LoanListing, LoanMatch } from '../industry/loan-bids';
import { fundLoanTrades, type FundingRefusal } from '../industry/loan-funding';
import { marketBook, type Claims } from '../industry/loan-market';
import type { IndustrySettlement } from '../industry/matched-book';
import { removeSoldTiers } from '../industry/matched-credit';
import type { MatchedMonth } from '../industry/matched-loans';
import type { IndustryModel } from '../industry/model';
import type { IndustryMonth, IndustryMonthEnv, OpenIndustryMonth } from '../industry/month';
import type { IndustryRuns } from '../industry/runs';
import { currentBorrower } from '../industry/loan-listings';
import { copyIndustry, type IndustryState } from '../industry/state';
import type { lockLoanMandates } from './loan-mandates';
import { loanClearing, type lockLoanOrders } from './loan-orders';
import { PARTICIPATION_BUYS } from './month/parts';
import type { GameState } from './state';

type Context = TickCtx<BankConfig>;
type Party = LoanListing['lot']['owner'];
type Mandates = NonNullable<ReturnType<typeof lockLoanMandates>>;
type Clearing = ReturnType<typeof loanClearing>;
type RollSales = ReturnType<typeof tracePlayerSales>['rolled'];
type RunoffSales = ReturnType<RollSales>;
interface Sealed {
  mandates: Mandates;
  clear: Clearing;
  signed: Lock['signed'];
  claims: Claims;
  /** The tape, where the player has no part in the month's market. */
  alone: readonly LoanListing[] | null;
}

interface Lock {
  mandates: Mandates;
  signed: ReturnType<typeof lockLoanOrders>;
  listings: readonly LoanListing[];
  /** On the opening stock: what of it is not the seller's to deliver. */
  claims: Claims;
  /** The claims a bid must also leave, for what the month itself will
   * repay. Read the tape under the same ones. Defaults to the claims. */
  bidding?: Claims;
}

export interface LoanAttempt {
  /** Use for formation too. Never pass the tentative industry to a bidder. */
  readonly opening: IndustryState;
  readonly failed: ReadonlySet<Party>;
  /** What the player had won, and why it had not the rest, when it could not pay for what it won. */
  readonly short?: ReturnType<Clearing>;
  /** Listings taken off the market since the lock: what was sold could not be delivered. */
  readonly withdrawn: ReadonlySet<LoanListing>;
  readonly refusals: readonly FundingRefusal[];
  /** After assembly and before settleSettings. Called each attempt,
   * but only the first attempt takes signatures or sets authority. */
  lock(ctx: Context, make: () => Lock): void;
  /** With player whole fills, call bids.mandates.close after fund and
   * before close, using the original matches and final formation room. */
  clear(ctx: Context): ReturnType<Clearing> & { mandates: Mandates };
  open(ctx: Context, panel: IndustryMonth, env: IndustryMonthEnv): void;
  accrue(ctx: Context): Pick<OpenIndustryMonth, 'balances' | 'funding'>;
  /** The credits led of which the first part is sold this month. Their
   * month is witnessed from before it begins. */
  splits(ctx: Context): readonly number[];
  /** Observe just after beginLoanMonth, then just after runOffLoans. */
  rollSales(ctx: Context): void;
  runoffSales(ctx: Context): void;
  /** Supply only additional claims on current cells. Include the returned
   * deliveries in fund, which posts C5 on the same successful attempt. */
  deliverSales(ctx: Context, additional: ReadonlyMap<number, number>, close?: RetainedClose): WholeSales | null;
  /** Titles the player sells on, each on what the month's receipts leave of it. */
  deliverTitles(ctx: Context, receipts: readonly MatchedMonth[]): readonly TitleSale[];
  /** Prepare all filled AI sales in B order using actual aged claims. */
  deliver(ctx: Context, claims: Claims): IndustrySettlement['deliveries'];
  /** Current delivery checks use the original B match, before remapping
   * its inventory after ageing. Invalid evidence must throw instead. */
  withdraw(ctx: Context, match: LoanMatch, reason: 'stock' | 'pledge' | 'authority'): never;
  /** The player cannot pay for what it signed for: its purchases are
   * withdrawn and the month is played again. Looks taken stay paid for. */
  unfunded(ctx: Context): never;
  fund(ctx: Context, order: IndustrySettlement): ReturnType<OpenIndustryMonth['settle']>;
  /** In place of deliver and fund where the market is the other banks'
   * alone. A refusal clears it again on the same month's end, which is what
   * replaying the month would come to: no more of the month depends on it. */
  trade(ctx: Context, order: (deliveries: IndustrySettlement['deliveries']) => IndustrySettlement):
    { bids: ReturnType<Clearing>; deliveries: IndustrySettlement['deliveries']; result: Settlement };
  close(ctx: Context): ReturnType<OpenIndustryMonth['close']>;
  /** Route host observations and transient reports through this queue. */
  defer(publish: () => void): void;
}

interface Market {
  catalog: Catalog;
  model: IndustryModel;
  runs: IndustryRuns;
  /** The player neither sells, buys nor leads this month: nothing before
   * the month's end reads who bought what, and nothing can refuse the month
   * once it has begun. It is played on the game itself, once, as any other
   * month is, and `trade` settles it. Only the panel's prior close is kept. */
  alone?: boolean;
  /** buildRunner supplies its normal options with fresh MonthWork and
   * monthSteps closing over this attempt. No mutable work is shared. */
  build(attempt: LoanAttempt): TickRunnerOptions<GameState, BankConfig>;
}

function check(ok: unknown): asserts ok {
  if (!ok) throw new Error('Invalid loan month continuation');
}

/** Detached, acyclic receipt rows and plan balances only. */
function sealReceipt(value: object) {
  if (Object.isFrozen(value)) return;
  Object.freeze(value);
  for (const child of Object.values(value)) if (child && typeof child === 'object') sealReceipt(child);
}

type Settlement = ReturnType<LoanAttempt['fund']>;
type Approved = NonNullable<Parameters<Mandates['close']>[1]>;

/** The only substitution after B is a C22 delivery at its original
 * priority and price. Keep the first C12 check on the full reservations,
 * then prove that the released room agrees with the actual purchases.
 * All evidence here comes from this attempt, never a caller's receipt. */
function saleClose(c: Catalog, model: IndustryModel, banks: IndustryState, lock: Mandates, bids: ReturnType<Clearing>,
  receipt: () => { sold: readonly (WholeSales['deliveries'][number] | TitleSale)[]; result: Settlement; primaries: string }) {
  const { matches, remaining } = bids;
  const looks = bids.orders.flatMap(o => o.look ? [o.look] : []);
  let done = false;
  const close: Mandates['close'] = (room, approved: Approved = {}) => {
    const { sold, result, primaries } = receipt();
    const original = approved.matches, reviews = approved.looks ?? looks;
    check(!done && original && original.length === matches.length && matches.every((m, i) => m === original[i]) &&
      reviews.length === looks.length && looks.every((x, i) => x === reviews[i]) &&
      JSON.stringify((approved.funded ?? []).map(f => f.delivery.match)) === primaries);
    const terms = { ...approved, matches, looks };
    const provisional = lock.close(room, terms);
    const { exposure, batch } = room;
    check(exposure && batch);
    // Copy only changed plan rows. B's returned room must keep showing
    // what was committed when primary and ordinary closings were approved.
    const plans = provisional.plans.slice();
    const index = new Map(plans.map((p, i) => [p.bank, i]));
    const names = new Map(exposure.map(row => [row.buyer + ':' + row.borrower, row]));
    const spent = new Map<number, number>(batch.spent.map(x => [x.bank, x.cash]));
    let row = 0, reduced = false;
    const actual = matches.map(m => {
      const { listing: { lot, borrower } } = m;
      if (!m.fills.length || lot.owner !== 'player') return m;
      const d = sold[row++];
      check(d && d.original === m && d.match.fills.length <= m.fills.length);
      const route = marketBook(c, lot.product);
      m.fills.forEach((f, i) => {
        const { buyer } = f, paid = d.match.fills[i];
        check(!paid || (paid.buyer === buyer && paid.price === f.price));
        if (buyer === 'outside') return;
        check(typeof buyer === 'number');
        // Subtract the separately rounded prices, never price the delta.
        const face = cents(f.principal - (paid?.principal ?? 0));
        const cash = cents(f.consideration - (paid?.consideration ?? 0));
        check(face >= 0 && cash >= 0);
        if (!face) return;
        reduced = true;
        const at = index.get(buyer);
        check(at !== undefined);
        const p = plans[at], order = p?.orders.find(o => model.books[o.book]?.id === route);
        const key = buyer + ':' + currentBorrower(banks, borrower), name = names.get(key), cost = spent.get(buyer);
        check(p && order && name && name.principal >= face && cost !== undefined && cost >= cash);
        plans[at] = { ...p, principal: cents(p.principal + face), cash: cents(p.cash + cash),
          creRoom: order.cre ? cents(p.creRoom + face) : p.creRoom,
          orders: p.orders.map(o => o === order ? { ...o, buy: cents(o.buy + face) } : o) };
        if (name.principal === face) names.delete(key);
        else names.set(key, { ...name, principal: name.principal - face });
        spent.set(buyer, cost - cash);
      });
      return d.match;
    });
    check(row === sold.length);
    const charges = batch.spent.map(x => ({ bank: x.bank, cash: Number(spent.get(x.bank)) })).filter(x => x.cash);
    // Journal cash also includes sales, service and receipts. Only gross
    // purchase consideration consumes the quarter's cash mandate.
    for (const entry of result.journal) if (entry.spent) {
      const left = spent.get(entry.bank);
      check(left !== undefined && left >= entry.spent);
      spent.set(entry.bank, left - entry.spent);
    }
    for (const left of spent.values()) check(!left);
    // If only outside quantities changed, the C5 receipt has already
    // verified them and there is no bank reservation to release.
    const final = reduced ? lock.close({ ...room, plans, exposure: [...names.values()], batch: { ...batch, spent: charges } },
      { ...terms, matches: actual }) : provisional;
    sealReceipt(final);
    done = true;
    return final;
  };
  return { mandates: Object.freeze({ attempt: lock.attempt, close }), finish() {
    // A pure secondary caller may have no formation to reconcile.
    if (!done) close(remaining, { matches, looks });
  } };
}

const copyClaims = (claims: IndustrySettlement['claims']) => new Map([...claims].map(([cell, row]) => [cell, new Map(row)]));

/** A working copy of the whole game. What is in the ledger is never
 * written over: an entry or a closed period is added or trimmed whole
 * (ledger.ts), so the copy takes its own lists of the same ones. */
function tentative(state: GameState): GameState {
  const { bank } = state, { ledger } = bank;
  const copy = structuredClone({ ...state, bank: { ...bank, ledger: { ...ledger, journal: [] as typeof ledger.journal, periods: [] as typeof ledger.periods } } });
  copy.bank.ledger.journal = ledger.journal.slice();
  copy.bank.ledger.periods = ledger.periods.slice();
  return copy;
}

/** Pass null for a driven path, projection or month without any possible
 * trade. Such months keep their original runner, scratch and service path.
 * No retry cap: at most two sides per AI and one withdrawal per sealed lot. */
export function advanceLoanMonth(state: GameState, runner: TickRunner<GameState>, market: Market | null) {
  if (!market) return runner.advanceMonth(state);
  const { model, runs, catalog } = market;
  const { industry: prior, meta: { monthIndex: month } } = state;
  check(prior && state.status === 'active');
  const opening = market.alone ? copyIndustry(prior) : prior;
  const buyers = new Set<Party>(), sellers = new Set<Party>(), withdrawn = new Set<LoanListing>();
  const refused: FundingRefusal[] = [];
  let sealed: Sealed | undefined;
  let short: ReturnType<Clearing> | undefined;

  for (;;) {
    const copy = market.alone ? state : tentative(state);
    const industry = copy.industry;
    check(industry);
    const retry = new Error('Replace provisional loan trades');
    const effects: (() => void)[] = [];
    let tick: OpenIndustryMonth | undefined;
    let matched: Map<LoanMatch, LoanListing> | undefined;
    let sales: LoanMatch[] = [];
    let cleared: ReturnType<Clearing> | undefined;
    let prepared: IndustrySettlement['deliveries'] | undefined;
    let rollSales: RollSales | undefined;
    let splits: readonly number[] = [];
    let runoffSales: RunoffSales | undefined;
    let deliverSales: ReturnType<RunoffSales> | undefined;
    let player: WholeSales | undefined;
    /** Titles sold on, as cleared and then as delivered. */
    let titles: LoanMatch[] = [];
    let resold: TitleSale[] | undefined;
    let closing: ReturnType<typeof saleClose> | undefined;
    let settled: { sold: readonly (WholeSales['deliveries'][number] | TitleSale)[]; result: Settlement; primaries: string } | undefined;
    let lock: Sealed | undefined;
    let currentContext: Context | undefined;
    let active = true, accrued = false, funded = false, closed = false;
    const progress = buyers.size + sellers.size + withdrawn.size;
    function requirePhase(ctx: Context, phase: Context['phase']) {
      check((!currentContext || currentContext === ctx) && active && !closed &&
        ctx.month === month && ctx.phase === phase && ctx.mode === 'stochastic');
    }

    function clearMarket(current: Sealed) {
      const bids = current.clear(buyers, sellers, withdrawn);
      // Pin the identity of each actual provisional trade before the
      // caller builds aged delivery records from the clearing result.
      const filled = new Map(bids.matches.filter(m => m.fills.length).map(m => [m, m.listing]));
      matched = filled;
      sales = [...filled.keys()].filter(m => m.listing.lot.owner !== 'player');
      check(!current.alone || sales.length === filled.size);
      for (const match of bids.matches) {
        for (const fill of match.fills) Object.freeze(fill);
        Object.freeze(match.fills);
        if (match.look) Object.freeze(match.look);
        if (match.shortfall) Object.freeze(match.shortfall);
        Object.freeze(match);
      }
      Object.freeze(bids.matches);
      cleared = bids;
      return { bids, filled };
    }

    function refuse(rows: readonly FundingRefusal[]) {
      for (const row of rows) {
        (row.side === 'buy' ? buyers : sellers).add(row.bank);
        refused.push(Object.freeze(row));
      }
    }

    const attempt: LoanAttempt = {
      opening, failed: new Set(buyers), refusals: refused.slice(), withdrawn: new Set(withdrawn), ...(short && { short }),
      lock(ctx, make) {
        requirePhase(ctx, 'lockDecisions');
        check(!lock);
        currentContext = ctx;
        if (!sealed) {
          const { mandates, signed, listings, claims, bidding = claims } = make();
          const terms = mandates.attempt();
          check(terms.month === month && (!signed || signed.month === month));
          // Sales re-read material files on every clearing. Bind that read
          // to untouched opening balances, never to the first scratch copy.
          // Where the market is the other banks' alone nothing signed is for it,
          // and the month is played on the game itself: there is no such copy
          // to read once the market is cleared again at the month's end.
          const orders = market.alone ? null : signed && { ...signed, lots: structuredClone(signed.lots), sales: {
            state, instructions: structuredClone(signed.sales.instructions), reserved: new Map(signed.sales.reserved),
          } };
          const tape = listings.map(x => Object.freeze({ ...x, lot: Object.freeze({ ...x.lot }) }));
          const priorClaims = copyClaims(claims);
          sealed = { mandates, signed: orders, claims: priorClaims, alone: market.alone ? tape : null, clear: loanClearing(catalog, model, opening, runs,
            { ...terms, listings: tape, claims: copyClaims(bidding) }, orders,
            ctx.rngFor('credit', PARTICIPATION_BUYS)) };
        }
        lock = sealed;
      },
      clear(ctx) {
        requirePhase(ctx, 'clearing');
        check(lock && !matched);
        const { bids, filled } = clearMarket(lock);
        const mine = [...filled.keys()].filter(m => m.listing.lot.owner === 'player'), own = mine.filter(m => m.listing.lot.title === undefined);
        titles = mine.filter(m => m.listing.lot.title !== undefined);
        if (own.length) {
          check(lock.signed);
          const roll = (ctx.calendar.monthOfYear(ctx.month) - 1) % MONTHS_PER_QUARTER === 0;
          if (own.some(m => m.listing.right === 'part')) {
            const trace = tracePlayerSales(catalog, copy, lock.signed, own, roll);
            splits = trace.firstSales;
            rollSales = trace.rolled;
          } else rollSales = traceWholeSales(catalog, copy, lock.signed, own, roll);
        }
        if (mine.length) {
          closing = saleClose(catalog, model, opening, lock.mandates, bids, () => {
            check(currentContext && funded && settled);
            requirePhase(currentContext, 'corporate');
            return settled;
          });
        }
        return { ...bids, mandates: closing?.mandates ?? lock.mandates };
      },
      open(ctx, panel, env) {
        requirePhase(ctx, 'originations');
        check(matched && !tick && lock);
        const { claims, alone: listings } = lock;
        tick = panel.open(industry, env, sales.length
          ? { catalog, opening, month, claims, matches: sales, ...(listings && { listings }) } : undefined);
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
      splits(ctx) {
        requirePhase(ctx, 'originations');
        check(matched);
        return splits;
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
      deliverSales(ctx, additional, close) {
        requirePhase(ctx, 'corporate');
        check(tick && accrued && !funded && matched && (!rollSales || deliverSales));
        if (!deliverSales) return null;
        const result = deliverSales(additional, close);
        if ('refused' in result) return attempt.withdraw(ctx, result.refused, result.reason);
        player = result;
        return player;
      },
      deliverTitles(ctx, receipts) {
        requirePhase(ctx, 'corporate');
        check(tick && accrued && !funded && matched && !resold);
        return resold = titles.map(match => deliverTitle(catalog, copy, match, receipts) ?? attempt.withdraw(ctx, match, 'stock'));
      },
      deliver(ctx, claims) {
        requirePhase(ctx, 'corporate');
        check(tick && accrued && !funded && matched);
        if (!sales.length) return [];
        const result = tick.deliver(industry, claims);
        if (result.refused) {
          for (const match of result.others) withdrawn.add(match.listing);
          return attempt.withdraw(ctx, result.refused, result.reason);
        }
        prepared = result.deliveries.slice();
        return result.deliveries;
      },
      withdraw(ctx, match, reason): never {
        requirePhase(ctx, 'corporate');
        check(tick && accrued && !settled && matched?.get(match) === match.listing && match.fills.length &&
          (reason === 'stock' || reason === 'pledge' || reason === 'authority'));
        withdrawn.add(match.listing);
        throw retry;
      },
      unfunded(ctx): never {
        requirePhase(ctx, 'corporate');
        check(tick && accrued && !settled && !funded && cleared && !lock?.alone &&
          cleared.matches.some(m => m.fills.some(f => f.buyer === 'player')));
        buyers.add('player');
        short = cleared;
        throw retry;
      },
      fund(ctx, order) {
        requirePhase(ctx, 'corporate');
        check(tick && accrued && !funded && lock && order.month === month && order.catalog === catalog);
        check(matched);
        const actual = order.deliveries.filter(d => d.match.listing.lot.owner !== 'player');
        check(sales.length === actual.length &&
          actual.every((d, i) => d.match === sales[i] && (!prepared || d === prepared[i])));
        const moved = order.deliveries.filter(d => d.match.listing.lot.title !== undefined);
        check(moved.length === titles.length && moved.every((d, i) => d === resold?.[i]));
        if (rollSales) {
          check(player && lock.signed);
          verifyWholeSales(player, catalog, copy, lock.signed, player.reserved, order.deliveries);
        } else check(!order.deliveries.some(d => d.match.listing.lot.owner === 'player' && !d.primary && d.match.listing.lot.title === undefined));
        const result = fundLoanTrades(model, industry, tick, order, lock.mandates.attempt().room, refused);
        if (!result.funded) {
          refuse(result.refusals);
          throw retry;
        }
        // Before the next lock reads the pools these slices came out of.
        removeSoldTiers(catalog, model, industry, actual);
        if (player) settlePlayerSales(catalog, copy, lock.signed, player.reserved, order.deliveries, result.settlement, player);
        if (player || moved.length) {
          const sold = new Map([...player?.deliveries ?? [], ...resold ?? []].map(d => [d.original, d]));
          const primaries = JSON.stringify(order.deliveries.filter(d => d.primary).map(d => d.match));
          // C3 receipts are detached from persistent title. No observer
          // may amend a verified issue or its journal before close.
          sealReceipt(result.settlement.issued);
          sealReceipt(result.settlement.journal);
          settled = { sold: [...matched.keys()].flatMap(m => sold.get(m) ?? []), result: Object.freeze(result.settlement), primaries };
        }
        funded = true;
        return result.settlement;
      },
      trade(ctx, order) {
        requirePhase(ctx, 'corporate');
        check(tick && accrued && !funded && matched && lock?.alone);
        const { mandates } = lock, { plans = [], exposure = [] } = mandates.attempt().room;
        // The slices were followed from the first clearing, if it sold any.
        const followed = sales.length > 0;
        for (;;) {
          const count = buyers.size + sellers.size + withdrawn.size;
          // A refusal leaves nothing cleared: the market is made again.
          const bids = cleared ?? clearMarket(lock).bids;
          let deliveries: IndustrySettlement['deliveries'] = [];
          if (followed) {
            tick.rebid(industry, sales);
            const result = tick.deliver(industry, new Map());
            if (result.refused) {
              for (const match of [result.refused, ...result.others]) withdrawn.add(match.listing);
              cleared = undefined;
              check(count < buyers.size + sellers.size + withdrawn.size);
              continue;
            }
            deliveries = result.deliveries;
          }
          const batch = order(deliveries);
          check(batch.month === month && batch.catalog === catalog &&
            batch.deliveries.length === sales.length && batch.deliveries.every((d, i) => d === deliveries[i] && d.match === sales[i]));
          const result = fundLoanTrades(model, industry, tick, batch, { plans, exposure }, refused);
          if (result.funded) {
            // Before the next lock reads the pools these slices came out of.
            removeSoldTiers(catalog, model, industry, deliveries);
            funded = true;
            return { bids, deliveries, result: result.settlement };
          }
          if (result.refusals.every(row => row.stage === 'funded')) tick.unsettle(industry);
          refuse(result.refusals);
          cleared = undefined;
          check(count < buyers.size + sellers.size + withdrawn.size);
        }
      },
      close(ctx) {
        requirePhase(ctx, 'corporate');
        check(tick && funded);
        closing?.finish();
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
      check(closed && (market.alone || progress === buyers.size + sellers.size + withdrawn.size));
    } catch (error) {
      if (error !== retry || market.alone) throw error;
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
    if (market.alone) return report;
    for (const key of Object.keys(state)) if (!Object.hasOwn(copy, key)) Reflect.deleteProperty(state, key);
    Object.assign(state, copy);
    return report;
  }
}
