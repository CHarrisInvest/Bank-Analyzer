/** One month's primary syndications. Keep this work local to the tentative
 * tick. A failed participant replaces the entire proposal (including the
 * material files and the desk plan) before any close is published. */
import type { Catalog } from '../bank/catalog';
import type { WholeSale } from '../bank/sale-delivery';
import type { Closings } from '../bank/loan-book';
import { formLoans } from '../bank/material';
import { netAssets } from '../bank/measures';
import { readRetainedClose } from '../bank/retained-runoff';
import { prepareLedSettlement, readLedOpening, type LedSources } from '../businesses/led-settlement';
import { clearSyndications, leadingDesk, projectSyndications, settleSyndications } from '../businesses/syndications';
import { cents } from '../core/money';
import type { LoanReservations } from '../industry/loan-bids';
import type { IndustrySettlement } from '../industry/matched-book';
import type { IndustryModel } from '../industry/model';
import type { OpenIndustryMonth } from '../industry/month';
import type { IndustryRuns } from '../industry/runs';
import { participantCounties, type ParticipantPair } from '../markets/loan-transfers';
import type { MarketModel } from '../markets/model';
import { playerConditions, type ConditionsWork } from './credit';
import type { LoanAttempt } from './loan-attempt';
import { loanFormation } from './loan-formation';
import { lockLoanMandates, type LoanMandates } from './loan-mandates';
import { decisionsOf, type EngineParts } from './month/parts';
import { saleMarketOf } from './sales';
import type { GameState } from './state';

type Bids = ReturnType<LoanAttempt['clear']>;
type Funds = NonNullable<LoanReservations['player']>;
type Service = Pick<LedSources, 'opening' | 'workouts' | 'runoff'>;
type Counties = ReturnType<typeof participantCounties> | null;
type Fund = (order: IndustrySettlement) => ReturnType<LoanAttempt['fund']>;
/** The month of every title but the player's primaries: what each came to,
 * and the sales between other parties. They settle in one batch with the
 * primaries, so that a buyer's cash and limits are tested once. */
export type Trades = Pick<IndustrySettlement, 'deliveries' | 'receipts'> & {
  /** What the player signed for, once paid and before its desk settles. */
  readonly settled?: (result: ReturnType<LoanAttempt['fund']>) => void;
};
const NO_TRADES: Trades = { deliveries: [], receipts: [] };

function check(ok: unknown): asserts ok {
  if (!ok) throw new RangeError('Invalid primary loan month');
}

/** In attempt.lock's factory, before actions or the macro step. Pass the
 * untouched game and the same monthly player ceiling used for B. */
export function primaryMandates(c: Catalog, model: IndustryModel, runs: IndustryRuns, prior: GameState,
  player: Funds, parts: Pick<EngineParts, 'regional' | 'franchise'>, work: ConditionsWork, previous?: LoanMandates) {
  const { industry, rates, bank, meta: { monthIndex: month } } = prior;
  check(industry && industry.creditMonths === month);
  const conditions = playerConditions(c, parts.regional, parts.franchise, prior, work, false);
  const mandates = lockLoanMandates(c, model, industry, runs, { mode: 'game', month, rates,
    market: saleMarketOf(c, prior.macro), material: bank.loans.material, player, conditions,
    ...(previous && { prior: previous }) });
  check(mandates);
  return mandates;
}

/** Capture before maturity. Use the returned clear in place of the ordinary
 * county clearing and supply this same handle at delivery. */
export function primaryCounties(c: Catalog, model: IndustryModel, markets: MarketModel | null, s: GameState,
  prior: readonly ParticipantPair[] = []): Counties {
  check(s.industry && !!markets === !!s.markets);
  if (markets && s.markets) return participantCounties(c, markets, model, s.markets, s.industry,
    s.bank.loans.material.loans, prior);
  check(!prior.length);
  return null;
}

/** After beginLoanMonth. Null selects the standalone synthetic harness.
 * Even after the last collection a real desk keeps a primary tape. */
export function primaryOpening(s: GameState) {
  if (s.industry) return readLedOpening(s, s.industry.matched?.rights ?? []);
  const desks = s.entityBooks?.syndications ?? [];
  if (!desks.some(d => d.history.at(-1)?.tape.primary)) {
    check(!desks.some(d => d.book.titles));
    return null;
  }
  return readLedOpening(s, desks.flatMap(d => d.book.titles ?? []));
}

/** At clearing in place of the ordinary clearSyndications. The plan is
 * already locked. A later fall in stress cannot enlarge its room. */
export function clearPrimaryLoans(c: Catalog, s: GameState, bids: Bids) {
  const { month, market } = bids.mandates.attempt();
  check(s.industry && month === s.meta.monthIndex);
  clearSyndications(c, s, market.stress);
}

type Formation = Parameters<typeof formLoans>;
interface Funnel {
  closing: Closings;
  where: Formation[6];
  spare: number;
  rng: Formation[9];
  files?: Formation[10];
  slots?: number;
  /** After prior cash commitments, including signed trades and completed
   * looks. Include the funnel's own approved volume and spare just once. */
  available: Pick<Funds, 'cash' | 'principal'>;
  approve?: (product: number, tier: number, lent: number) => boolean;
}

/** Replace formLoans at phase 5, before any origination or sale. Never
 * put purchased principal into these closing rows. The caller first
 * scales the ordinary pipeline within the existing monthly limits. */
export function formPrimaryLoans(c: Catalog, model: IndustryModel, runs: IndustryRuns, s: GameState,
  attempt: LoanAttempt, bids: Bids, input: Funnel) {
  const lock = bids.mandates.attempt(), { remaining } = bids;
  const { player, exposure } = remaining;
  const { closing, where, spare, rng, files, slots, available } = input;
  const capital = s.bank.capital?.totalCapital ?? Math.max(0, netAssets(c, s.bank.ledger.balances));
  check(s.industry && attempt.opening !== s.industry && lock.month === s.meta.monthIndex &&
    player && exposure && cents(available.cash) >= 0 && cents(available.principal) >= 0);
  const cash = Math.min(player.cash, available.cash), principal = Math.min(player.principal, available.principal);
  const room = { ...remaining, exposure, player: { ...player, cash, principal } };
  const chosen = decisionsOf(s), book = s.bank.loans.material;
  const lead = leadingDesk(c, s, capital);
  const plan = lead && s.entityBooks?.syndications?.find(d => d.id === lead.desk)?.plan;
  if (lead) check(plan && plan.stress === lock.market.stress && !plan.led.length);
  // Already scaled, net of all purchases. Pending files may only
  // spend the original spare. Withheld desk funds are never added.
  check(cents(spare) >= 0);
  const capacity = cents(closing.volume.reduce((n, x) => n + x, spare));
  const batch = loanFormation(c, model, attempt.opening, runs, { ...lock, book, room, capacity, failed: attempt.failed,
    ...(input.approve && { approve: input.approve }),
    ...(lead && plan && { desk: { id: lead.desk, plan } }) }, closing);
  formLoans(c, book, closing, capital, chosen.material, chosen.loanTerms, where, spare, lock.month,
    rng, files, slots, batch.lead, batch.funding);
  const { funded, ordinary, refusals, required } = batch;
  const advanced = ordinary.reduce((sum, x) => sum + x.principal, 0) + funded.reduce((sum, x) => sum + x.retained, 0);
  const left = batch.remaining.player;
  const booked = cents(closing.volume.reduce((sum, x) => sum + x, 0));
  check(left && cents(advanced) === booked && booked <= capacity &&
    left.cash === Math.max(0, cash - booked) && left.principal === Math.max(0, principal - booked));
  // C12 reconciles the original ceiling. The difference withheld at 5
  // is unused, never available for another purchase in this month.
  const final = { ...batch.remaining, player: { ...left,
    cash: Math.max(0, player.cash - booked), principal: Math.max(0, player.principal - booked) } };
  const looks = bids.orders.flatMap(o => o.look ? [o.look] : []);
  return { funded, ordinary, refusals, remaining: final,
    reconcile(current: LoanAttempt, cleared: Bids) {
      check(current === attempt && cleared === bids);
      return bids.mandates.close(final, { matches: bids.matches, looks, funded, ordinary,
        funnel: { capacity, booked, cash, principal, required } });
    } };
}

/** The month's own witness of the pieces kept, where any has been sold down. */
function sourceOf(c: Catalog, s: GameState, service: Service, funded: LedSources['funded'], trades: Trades): LedSources {
  const { runoff } = service, sales = trades.deliveries.filter(d => d.retained !== undefined);
  check(runoff || !sales.length);
  return { ...service, funded, ...(runoff && { observed: readRetainedClose(runoff, c, s.meta.monthIndex, s) }), ...(sales.length && { sales }) };
}

function deliver(c: Catalog, s: GameState, trades: Trades, source: LedSources | null, counties: Counties, fund: Fund) {
  check(s.industry && !!counties === !!s.markets);
  const led = source && prepareLedSettlement(c, s, source);
  const result = fund({ catalog: c, month: s.meta.monthIndex, claims: new Map(),
    deliveries: [...trades.deliveries, ...led?.deliveries ?? []], receipts: [...trades.receipts, ...led?.receipts ?? []],
    ...(source?.runoff && { runoff: source.runoff }) });
  trades.settled?.(result);
  if (source && led) settleSyndications(c, s, { source, evidence: led.evidence, result });
  const pairs = counties?.settle(result, s.bank.loans.material.loans) ?? [];
  return { result, pairs };
}

/** Corporate, both books still open. Only C15 catches a refusal. The
 * caller closes the panel after success and keeps only the final limits. */
export function settlePrimaryLoans(c: Catalog, s: GameState, ctx: Parameters<LoanAttempt['fund']>[0],
  attempt: LoanAttempt, bids: Bids, formation: ReturnType<typeof formPrimaryLoans>, service: Service, counties: Counties,
  trades = NO_TRADES) {
  // Every approved fill arrives in this batch, or the month is replayed.
  const filled = bids.matches.filter(m => m.fills.length);
  check(filled.length === trades.deliveries.length && trades.deliveries.every(d => filled.includes('original' in d ? (d as WholeSale).original : d.match)));
  const paid = deliver(c, s, trades, sourceOf(c, s, service, formation.funded, trades), counties, order => attempt.fund(ctx, order));
  return { ...paid, mandates: formation.reconcile(attempt, bids) };
}

/** The same month for a player that leads nothing. Its own books hold no
 * part of these titles, so only the banks' and the counties' move. */
export function settleTitles(c: Catalog, s: GameState, trades: Trades, counties: Counties, fund: Fund) {
  return deliver(c, s, trades, null, counties, fund);
}

/** A driven month with an industry must open and accrue a real tick.
 * A detached forecast has no panel and replays the same desk evidence.
 * Neither path has orders or carries buying room into another month. */
export function servicePrimaryLoans(c: Catalog, s: GameState, service: Service,
  tick: OpenIndustryMonth | null, counties: Counties, trades = NO_TRADES) {
  const banks = s.industry;
  if (!banks) {
    check(!tick && !counties && !trades.receipts.length);
    projectSyndications(c, s, sourceOf(c, s, service, [], trades));
    return { result: null, pairs: [], mandates: null };
  }
  check(tick);
  const paid = deliver(c, s, trades, sourceOf(c, s, service, [], trades), counties, order => tick.settle(banks, order));
  return { ...paid, mandates: null };
}
