/** One month's primary syndications. Keep this work local to the tentative
 * tick. A failed participant replaces the entire proposal (including the
 * material files and the desk plan) before any close is published. */
import type { Catalog } from '../bank/catalog';
import type { Closings } from '../bank/loan-book';
import { formLoans } from '../bank/material';
import { netAssets } from '../bank/measures';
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
type Service = Pick<LedSources, 'opening' | 'workouts'>;
type Counties = ReturnType<typeof participantCounties> | null;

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

function deliver(c: Catalog, s: GameState, source: LedSources, counties: Counties,
  fund: (order: IndustrySettlement) => ReturnType<LoanAttempt['fund']>) {
  check(s.industry && !!counties === !!s.markets);
  const { deliveries, receipts, evidence } = prepareLedSettlement(c, s, source);
  const result = fund({ catalog: c, month: s.meta.monthIndex, deliveries, receipts, claims: new Map() });
  settleSyndications(c, s, { source, evidence, result });
  const pairs = counties?.settle(result, s.bank.loans.material.loans) ?? [];
  return { result, pairs };
}

/** Corporate, both books still open. Only C15 catches a refusal. The
 * caller closes the panel after success and keeps only the final limits. */
export function settlePrimaryLoans(c: Catalog, s: GameState, ctx: Parameters<LoanAttempt['fund']>[0],
  attempt: LoanAttempt, bids: Bids, formation: ReturnType<typeof formPrimaryLoans>, service: Service, counties: Counties) {
  check(!bids.matches.some(m => m.fills.length));
  const paid = deliver(c, s, { ...service, funded: formation.funded }, counties, order => attempt.fund(ctx, order));
  return { ...paid, mandates: formation.reconcile(attempt, bids) };
}

/** A driven month with an industry must open and accrue a real tick.
 * A detached forecast has no panel and replays the same desk evidence.
 * Neither path has orders or carries buying room into another month. */
export function servicePrimaryLoans(c: Catalog, s: GameState, service: Service,
  tick: OpenIndustryMonth | null, counties: Counties) {
  const banks = s.industry;
  if (!banks) {
    check(!tick && !counties);
    projectSyndications(c, s, service);
    return { result: null, pairs: [], mandates: null };
  }
  check(tick);
  const paid = deliver(c, s, { ...service, funded: [] }, counties, order => tick.settle(banks, order));
  return { ...paid, mandates: null };
}
