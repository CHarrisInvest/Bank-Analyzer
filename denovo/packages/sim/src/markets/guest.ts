/**
 * A bank that is not one of the market model's own holders: the player's. It competes in the
 * counties where it has offices by the same rules as everyone else (05_markets_and_geography.md
 * §4.5, §5), with two differences. It starts with no customers, so its standing in a county is
 * at least what its offices are worth there: a share of the branch-gathered balances equal to
 * its share of the county's offices, with diminishing returns to density (§4.2). And its price
 * is a level, set against what the county's banks pay, since it has no history to move from.
 *
 * What the bank faces in each county (every other holder taken together) is kept from the last
 * month that was cleared, so that a projection, which carries no other banks, can be played
 * against the same market held still.
 */
import type { MarketDynamicsConfig, OfficeKind, Tenure } from '@denovo/config';
import type { CountyMarketing } from './clearing';
import { exp, log, pow } from '../core/dmath';
import { MONTHS_PER_YEAR } from '../core/time';

/** What the bank faces in one county and deposit segment, in the order the state keeps them. */
export const DEPOSIT_MARKET = ['moving', 'pulls', 'total', 'branchHeld', 'presence', 'localRate', 'dispersion', 'growth'] as const;
export const DM = Object.fromEntries(DEPOSIT_MARKET.map((id, i) => [id, i])) as Readonly<Record<(typeof DEPOSIT_MARKET)[number], number>>;
/** What the bank faces in one county and loan market. */
export const LOAN_MARKET = ['demand', 'pulls', 'stock', 'localStock', 'presence', 'growth', 'turnover'] as const;
export const LMK = Object.fromEntries(LOAN_MARKET.map((id, i) => [id, i])) as Readonly<Record<(typeof LOAN_MARKET)[number], number>>;

export interface Guest {
  /** Counties where the bank has an office, ascending. */
  counties: number[];
  /** By county: full-service branches, and loan production offices. */
  branches: number[];
  loanOffices: number[];
  /** By county: in-store and limited-service offices, which take deposits at a counter with less room (`limitedOfficeWeight`). */
  limited: number[];
  /** By county: what its offices that take deposits are worth to customers as they age, against new (1), weighed by their weight (`game/premises.ts`). */
  condition: number[];
  /**
   * Offices the bank has decided to open and that are not open yet, in the order decided: where,
   * which kind, the month it was decided and the month it opens. A county it is entering is among
   * `counties` from the day it decides, with no office there until one opens. A branch's
   * `approved` is the month the regulator approved it, -1 while its application is pending; a loan
   * production office needs no approval and has it from the month it is started. `id` is the
   * office's own once open (`game/premises.ts`); `tenure` how its space is had; `replaces` the
   * office it takes the place of as it opens (one moved, or a loan production office converted to
   * a branch), -1 where none.
   */
  opening: { id: number; county: number; kind: OfficeKind; tenure: Tenure; started: number; opens: number; approved: number; replaces: number }[];
  /** County × deposit segment: deposits held, dollars. Derived from the bank's books at each month end. */
  deposits: number[];
  /** County × loan market: loans held, dollars. Derived from the bank's books at each month end. */
  loans: number[];
  /** By deposit segment: the rate customers take the bank to be paying. */
  perceivedRate: number[];
  /**
   * What the banks of the bank's counties offered on each kind of deposit when the markets last
   * cleared, by kind (`savings`, `mmda`, `time`, ...), weighted by what each holds there: the
   * rate survey a month's pricing is set against (08_deposits_funding_liquidity.md §3.2).
   */
  survey: Record<string, number>;
  /** The same survey's spread, by kind: the rates a tenth, half and nine tenths of the banks there offer no more than. */
  surveyRange: Record<string, { p10: number; median: number; p90: number }>;
  /**
   * In a copy of the game made for a projection, which carries no markets: what the opening of each
   * branch still to open will do to the survey and its spread, by the month it opens, as the
   * markets stood when the copy was made (`surveysAhead`). Empty in the game itself, where the
   * survey is taken afresh every month.
   */
  surveyAhead: { opens: number; survey: Record<string, number>; range: Record<string, { p10: number; median: number; p90: number }> }[];
  /**
   * In a copy of the game made for a projection: how far cuts in the policy rate have left the
   * rates of the bank's counties above where its level puts them, still to unwind
   * (`followPolicyRate`): by kind of deposit for the survey and its spread, and by segment for
   * what each kind of depositor finds on offer. Empty in the game itself, where the other banks
   * unwind their own (`depositAnchors`).
   */
  followLag: { kinds: Record<string, { survey: number; p10: number; median: number; p90: number }>; segments: number[] };
  /** County × segment × `DEPOSIT_MARKET`, and county × loan market × `LOAN_MARKET`: every other holder together, as last cleared. */
  depositMarket: number[];
  loanMarket: number[];
  /** The last clearing's outcome: balances that left and arrived by county × segment, and loans asked of the bank by county × loan market. */
  depositLost: number[];
  depositGained: number[];
  /** Of what left and of what arrived, the part that was money come for the rate (08 §2): county × segment. */
  depositLostRate: number[];
  depositGainedRate: number[];
  lending: number[];
}

export function createGuest(homeCounty: number, segments: number, loanMarkets: number): Guest {
  const guest: Guest = { counties: [], branches: [], loanOffices: [], limited: [], condition: [], opening: [], deposits: [], loans: [], perceivedRate: new Array<number>(segments).fill(0), survey: {}, surveyRange: {}, surveyAhead: [], followLag: { kinds: {}, segments: [] }, depositMarket: [], loanMarket: [], depositLost: [], depositGained: [], depositLostRate: [], depositGainedRate: [], lending: [] };
  addCounty(guest, homeCounty, segments, loanMarkets);
  guest.branches[0] = 1;
  return guest;
}

/** Makes room for a county the bank is entering, keeping counties in ascending order; returns its position. */
export function addCounty(guest: Guest, county: number, segments: number, loanMarkets: number): number {
  const found = guest.counties.indexOf(county);
  if (found >= 0) return found;
  let at = guest.counties.findIndex((other) => other > county);
  if (at < 0) at = guest.counties.length;
  guest.counties.splice(at, 0, county);
  guest.branches.splice(at, 0, 0);
  guest.loanOffices.splice(at, 0, 0);
  guest.limited.splice(at, 0, 0);
  guest.condition.splice(at, 0, 1);
  const zeros = (count: number) => new Array<number>(count).fill(0);
  guest.deposits.splice(at * segments, 0, ...zeros(segments));
  guest.depositLost.splice(at * segments, 0, ...zeros(segments));
  guest.depositGained.splice(at * segments, 0, ...zeros(segments));
  guest.depositLostRate.splice(at * segments, 0, ...zeros(segments));
  guest.depositGainedRate.splice(at * segments, 0, ...zeros(segments));
  guest.depositMarket.splice(at * segments * DEPOSIT_MARKET.length, 0, ...zeros(segments * DEPOSIT_MARKET.length));
  guest.loans.splice(at * loanMarkets, 0, ...zeros(loanMarkets));
  guest.lending.splice(at * loanMarkets, 0, ...zeros(loanMarkets));
  guest.loanMarket.splice(at * loanMarkets * LOAN_MARKET.length, 0, ...zeros(loanMarkets * LOAN_MARKET.length));
  return at;
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** A county's offices that take deposits, at the weight convenience gives them and as they have aged: what the bank's standing in its deposit markets reads. */
export function depositOffices(guest: Guest, k: number, limitedWeight: number): number {
  return ((guest.branches[k] as number) + limitedWeight * (guest.limited[k] as number)) * (guest.condition[k] as number);
}

/** Whether a storm has shut every office it has in a county (`game/premises.ts`, `syncGuest`): nothing else makes them worth nothing. */
export const officesShut = (guest: Guest, k: number): boolean => guest.condition[k] === 0;

/** The same for its loan markets: a loan production office at its weight too. */
export function lendingOffices(guest: Guest, k: number, entrant: { readonly limitedOfficeWeight: number; readonly loanOfficeWeight: number }): number {
  return ((guest.branches[k] as number) + entrant.loanOfficeWeight * (guest.loanOffices[k] as number) + entrant.limitedOfficeWeight * (guest.limited[k] as number)) * (guest.condition[k] as number);
}

/** What an office network is worth against others: offices to a power below one, so that a tenth branch adds less than the first. */
export function officeWeight(entrant: MarketDynamicsConfig['entrant'], full: number, limited: number): number {
  const offices = full + entrant.limitedOfficeWeight * limited;
  return offices > 0 ? pow(offices, entrant.densityExponent) : 0;
}

export interface GuestPull {
  /** Balances leaving the bank this month, dollars; and the part of them that had come for the rate. */
  readonly lost: number;
  readonly lostRate: number;
  /** The bank's pull on the money in motion, on the scale of the other holders' pulls. */
  readonly pull: number;
  /** Of what its pull brings in, the share that comes for the rate: what it would not have drawn at the market's rate. */
  readonly drawn: number;
}

/**
 * What the bank's own pricing and customers add to a segment beyond one rate
 * (08_deposits_funding_liquidity.md §2, §3.1). Left out, all its balances are relationship money
 * on one rate.
 */
export interface GuestTerms {
  /** The share of its balances in the segment that came for the rate: they leave on the terms of `deposits.rateMoney`. */
  readonly rateShare: number;
  /** What multiplies the pace at which its relationship money leaves (a relationship rate slows it). */
  readonly attrition: number;
  /** The share of a gap below the market that its bankers close for customers who would leave (exception pricing). */
  readonly matched: number;
  /** Added to its rate for new money alone, decimal. */
  readonly newMoney: number;
  /** What multiplies its pull on the money in motion (what it charges on its accounts draws or turns away customers). */
  readonly appeal: number;
  /** What multiplies how hard a gap below the market speeds the leaving of its relationship money (its customers' relationships soften it). */
  readonly sensitivity?: number;
  /** What its customers' satisfaction multiplies its pull on the money that comes for the bank by: what comes for the rate answers to the rate alone. */
  readonly satisfied?: number;
  /** Money its own customers bring this month across its counties, dollars (what it sells them, what its borrowers keep with it), at the market's price: drawn by its pull from the money in motion, each county's part as its balances there, `bringBase` across its counties, stand, and as its price stands to the market's. */
  readonly bring?: number;
  readonly bringBase?: number;
  /** Fraction of the requested product mix this bank can actually open. */
  readonly mandateLost?: number;
  readonly eligible?: number;
  readonly available?: number;
  /** Fractions of opening principal in accounts without a term and in CDs leaving on the ladder. */
  readonly liquid?: number;
  readonly exiting?: number;
}

/** The most of a county's money in motion, or of its new lending, that what the bank's customers bring may take. */
const MOST_BROUGHT = 0.5;

/**
 * The pull that draws `wanted` dollars more than `pull` would of `inMotion`, against the other
 * holders' `others`: what a share of `gained + wanted` takes. Customers bring no more than half of
 * what moves.
 */
function pullFor(pull: number, others: number, inMotion: number, wanted: number): number {
  if (!(wanted > 0) || !(others > 0) || !(inMotion > 0)) return pull;
  const gained = (inMotion * pull) / (others + pull);
  const target = Math.min(MOST_BROUGHT * inMotion, gained + wanted);
  return target > gained ? (target * others) / (inMotion - target) : pull;
}

/** How much of a standing in a county an office network can carry: all of it, or the share that its ceiling allows. */
function carried(standing: number, ceiling: number): number {
  return standing > ceiling ? ceiling / standing : 1;
}

/** What the county's branches hold across every segment, from what the bank faces in its county at position `k`. */
export function countyBranchHeld(guest: Guest, k: number, segments: number): number {
  let held = 0;
  for (let s = 0; s < segments; s++) held += guest.depositMarket[(k * segments + s) * DEPOSIT_MARKET.length + DM.branchHeld] as number;
  return held;
}

/** What local banks hold in the loan markets the bank lends in, from what it faces in its county at position `k`. */
export function countyLocalLoans(guest: Guest, k: number, postures: readonly (number | null)[]): number {
  const M = postures.length;
  let held = 0;
  for (let m = 0; m < M; m++) if (postures[m] !== null && postures[m] !== undefined) held += guest.loanMarket[(k * M + m) * LOAN_MARKET.length + LMK.localStock] as number;
  return held;
}

/**
 * How much of its balances the bank loses in a county and segment this month and how hard it
 * pulls on the money in motion, given what it faces there (`market`, from `at`).
 * `countyHeld` is what the county's branches hold across every segment: an office's standing
 * across them all is held to what one office can carry. `county` is what the bank's marketing does
 * there: the money the customers it won bring, dollars, and what its brand multiplies its pull by.
 * `aid` is money storms bring to the county's accounts this month, or take from them, dollars: it moves
 * as the county's growth does, and no later month grows by it.
 */
export function guestDepositPull(dynamics: MarketDynamicsConfig, segment: string, market: ArrayLike<number>, at: number, balance: number, rate: number, branches: number, countyHeld: number, terms?: GuestTerms, county?: { readonly bring: number; readonly pull: number }, leaving = 0, aid = 0): GuestPull {
  const d = dynamics.deposits;
  const setting = d.segments[segment];
  if (!setting) throw new RangeError(`markets/dynamics.json has no entry for the deposit segment ${segment}`);
  const dispersion = Math.max(d.minDispersion, market[at + DM.dispersion] as number);
  const local = market[at + DM.localRate] as number;
  const z = clamp((rate - local) / dispersion, -d.maxGapDispersions, d.maxGapDispersions);
  // How far below the market its customers find it, once its bankers have matched what they may.
  const below = Math.max(0, -z) * (terms ? 1 - terms.matched : 1) * (terms?.sensitivity ?? 1);
  // Ordinary switching applies to liquid accounts only. The ladder determines CD runoff.
  const liquid = balance * (terms?.liquid ?? 1);
  const forRate = terms ? liquid * terms.rateShare : 0;
  const leftRate = forRate * Math.min(d.maxAttritionPerMonth, (d.rateMoney.churnPerYear / MONTHS_PER_YEAR) * exp(d.rateMoney.attritionSensitivity * below));
  const left = (liquid - forRate) * Math.min(d.maxAttritionPerMonth, (setting.churnPerYear / MONTHS_PER_YEAR) * (terms ? terms.attrition : 1) * exp(setting.attritionSensitivity * below)) + leftRate;
  // The customers of an office it closed leave with the month's others, the money that came for the rate among them in its share.
  const closed = leaving > 0 ? Math.min(leaving, Math.max(0, liquid - left)) : 0;
  const lostRate = closed > 0 ? leftRate + closed * (terms ? terms.rateShare : 0) : leftRate;
  const ordinary = Math.min(balance, left + closed + balance * (terms?.exiting ?? 0));
  const lost=ordinary+(balance-ordinary)*(terms?.mandateLost??0);
  if (!(branches > 0) || terms?.available === 0) return { lost, lostRate, pull: 0, drawn: 0 };
  // An office is worth its share of what the county's branches hold, however few customers the bank has yet.
  const own = officeWeight(dynamics.entrant, branches, 0);
  const others = market[at + DM.presence] as number;
  const share = own > 0 ? dynamics.entrant.standingShare * (own / (others + own)) : 0;
  const floor = share * (market[at + DM.branchHeld] as number) * carried(share * countyHeld, dynamics.entrant.maxStanding.depositsPerBranch * own);
  // New money answers to what new money is offered.
  const offered = terms && terms.newMoney !== 0 ? clamp((rate + terms.newMoney - local) / dispersion, -d.maxGapDispersions, d.maxGapDispersions) : z;
  // How satisfied its customers are draws the money that comes for the bank; the money that comes for a rate over the market's answers to the rate alone.
  const standing = Math.max(balance, floor);
  // Only incremental demand for the premium strains distribution. Allocate one office
  // allowance across the local branch mix. Beyond it marginal conversion is allowance /
  // demand, giving a continuous slope at the join and no hard limit on balances or wins.
  const capacity = countyHeld > 0 ? dynamics.entrant.maxStanding.depositsPerBranch * own * ((market[at + DM.branchHeld] as number) / countyHeld) : 0;
  let price = exp(setting.priceSensitivity * offered);
  const extra = standing * (price - 1);
  if (extra > capacity && standing > 0) price = capacity > 0 ? 1 + (capacity / standing) * (1 + log(extra / capacity)) : 1;
  const happy = terms?.satisfied ?? 1;
  const draw = offered > 0 ? happy + price - 1 : happy * price;
  const pull = standing * (terms?.eligible??1) * (terms ? terms.appeal : 1) * draw * (county ? county.pull : 1);
  const drawn = offered > 0 ? (price - 1) / draw : 0;
  // What its customers bring is drawn here as its balances in the county stand to the rest, and as what it offers them stands to the market: they answer to price as everyone does.
  // What the customers its marketing won in the county bring is drawn there in the same way.
  const bring = ((terms?.bring && terms.bringBase && terms.bringBase > 0 ? (terms.bring * balance) / terms.bringBase : 0) + (county ? county.bring : 0)) * price * (terms?.eligible??1);
  if (!(bring > 0)) return { lost, lostRate, pull, drawn };
  const inMotion = Math.max(0, (market[at + DM.moving] as number) + lost + ((market[at + DM.total] as number) + balance) * (market[at + DM.growth] as number) + aid);
  // What its customers bring answers to the bank's price as the rest does, and came for the rate in the same share.
  return { lost, lostRate, pull: pullFor(pull, market[at + DM.pulls] as number, inMotion, bring), drawn };
}

/** When contraction exceeds switching, take the residual from liquid balances
 * proportionally. An unbroken CD stays on its ladder even in a shrinking county. */
export function contraction(market: ArrayLike<number>, at: number, balance: number, lost: number, terms?: GuestTerms, aid = 0) {
  const total = (market[at + DM.total] as number) + balance;
  const moving = (market[at + DM.moving] as number) + lost;
  const net = moving + total * (market[at + DM.growth] as number) + aid;
  const locked = balance * Math.max(0, 1 - (terms?.liquid ?? 1) - (terms?.exiting ?? 0));
  const available = total - moving - locked;
  const fraction = net < 0 && available > 0 ? Math.min(1, -net / available) : 0;
  return { shrink: 1 - fraction, extra: fraction * Math.max(0, balance - lost - locked) };
}

/** The money in motion in a county and segment once the bank's own leaving balances are in it, and the bank's share of it. */
export function guestDepositGain(market: ArrayLike<number>, at: number, balance: number, own: Pick<GuestPull, 'lost' | 'pull'>, aid = 0): number {
  const growth = market[at + DM.growth] as number;
  const inMotion = Math.max(0, (market[at + DM.moving] as number) + own.lost + ((market[at + DM.total] as number) + balance) * growth + aid);
  const pulls = (market[at + DM.pulls] as number) + own.pull;
  return pulls > 0 ? (inMotion * own.pull) / pulls : 0;
}

/**
 * The bank's pull on a county's new lending in one loan market. `posture` is how many
 * dispersions of loan rates its pricing sits above the market's; `offices` its branches plus
 * its loan production offices and limited offices at their weights, as they have aged (`lendingOffices`). `countyLocal` is what local banks hold across
 * the loan markets the bank lends in, to which the ceiling on a new office's standing applies.
 * What the bank's lenders can close bounds what closes, not what borrowers ask: what they cannot
 * close waits and goes elsewhere (`bank/loan-book.ts`, `advancePipeline`), and the bank hires for
 * it (`game/staffing.ts`). `rebuilding` is what the county borrows this month to rebuild after a storm,
 * dollars, beside its growth.
 */
export function guestLoanPull(dynamics: MarketDynamicsConfig, market: ArrayLike<number>, at: number, stock: number, posture: number, offices: number, countyLocal: number, bring = 0, appeal = 1, rebuilding = 0): number {
  const d = dynamics.loans;
  const own = officeWeight(dynamics.entrant, offices, 0);
  const others = market[at + LMK.presence] as number;
  const share = own > 0 ? dynamics.entrant.standingShare * (own / (others + own)) : 0;
  const floor = share * (market[at + LMK.localStock] as number) * carried(share * countyLocal, dynamics.entrant.maxStanding.loansPerOffice * own);
  const base = Math.max(0, market[at + LMK.growth] as number) / MONTHS_PER_YEAR;
  const need = Math.max(stock, floor) * ((market[at + LMK.turnover] as number) / MONTHS_PER_YEAR + base);
  const price = exp(-d.priceSensitivity * clamp(posture, -d.maxGapDispersions, d.maxGapDispersions));
  // How satisfied its customers are draws borrowers to it or turns them away (`appeal`).
  const pull = need * price * appeal;
  if (!(bring > 0)) return pull;
  // What its customers ask of it is drawn from the county's new lending as the rest is.
  const turnover = (market[at + LMK.turnover] as number) / MONTHS_PER_YEAR;
  const lending = Math.max(0, (market[at + LMK.demand] as number) + stock * turnover + (((market[at + LMK.stock] as number) + stock) * (market[at + LMK.growth] as number)) / MONTHS_PER_YEAR) + rebuilding;
  return pullFor(pull, market[at + LMK.pulls] as number, lending, bring * price);
}

/** What borrowers ask of the bank in a county and loan market this month, dollars, given its pull. */
export function guestLending(market: ArrayLike<number>, at: number, stock: number, pull: number, rebuilding = 0): number {
  const turnover = (market[at + LMK.turnover] as number) / MONTHS_PER_YEAR;
  const lending = Math.max(0, (market[at + LMK.demand] as number) + stock * turnover + (((market[at + LMK.stock] as number) + stock) * (market[at + LMK.growth] as number)) / MONTHS_PER_YEAR) + rebuilding;
  const pulls = (market[at + LMK.pulls] as number) + pull;
  return pulls > 0 ? (lending * pull) / pulls : 0;
}

/**
 * A month of the bank's markets with no other banks to clear against: every county it is in is
 * taken as last cleared, grown by its own growth. `rates` is what the bank offers each segment
 * and `postures` its pricing by loan market (null for a market it does not lend in); `terms`
 * what its pricing and customers add, by segment; `room` the most new money it takes, dollars,
 * where its growth is held; `loanAppeal` what its customers' satisfaction multiplies its pull on
 * each loan market's borrowers by; `marketing` what its marketing does in each county; `aid` (county ×
 * segment) and `rebuilding` (county × loan market) what storms bring this month, which the other holders
 * share as they share the rest and which leaves the county's own growth alone.
 */
export function projectGuest(dynamics: MarketDynamicsConfig, segments: readonly string[], loanMarkets: number, guest: Guest, rates: ArrayLike<number>, postures: readonly (number | null)[], terms?: readonly GuestTerms[], room = Number.POSITIVE_INFINITY, loanBring?: ArrayLike<number>, loanAppeal?: ArrayLike<number>, marketing?: CountyMarketing, leaving?: ArrayLike<number>, aid?: ArrayLike<number> | null, rebuilding?: ArrayLike<number> | null): void {
  const loansHeld = loanBring ? marketLoans(guest, loanMarkets) : null;
  // What it may still take of the month's new money, dollars, where its growth is held.
  let left = room;
  const S = segments.length;
  for (let s = 0; s < S; s++) guest.perceivedRate[s] = (guest.perceivedRate[s] as number) + ((rates[s] as number) - (guest.perceivedRate[s] as number)) * dynamics.deposits.partialAdjustment;
  guest.counties.forEach((_, k) => {
    const countyHeld = countyBranchHeld(guest, k, S);
    for (let s = 0; s < S; s++) {
      const at = (k * S + s) * DEPOSIT_MARKET.length;
      const balance = guest.deposits[k * S + s] as number;
      const extraMoney = aid ? (aid[k * S + s] as number) : 0;
      const own = guestDepositPull(dynamics, segments[s] as string, guest.depositMarket, at, balance, guest.perceivedRate[s] as number, depositOffices(guest, k, dynamics.entrant.limitedOfficeWeight), countyHeld, terms?.[s], marketing ? { bring: marketing.deposits[k * S + s] as number, pull: marketing.pull[k] as number } : undefined, leaving ? (leaving[k * S + s] as number) : 0, extraMoney);
      const { extra } = contraction(guest.depositMarket, at, balance, own.lost, terms?.[s], extraMoney);
      guest.depositLost[k * S + s] = own.lost + extra;
      guest.depositLostRate[k * S + s] = own.lostRate + extra * (terms?.[s]?.rateShare ?? 0);
      const drawn = guestDepositGain(guest.depositMarket, at, balance, own, extraMoney) * (terms?.[s]?.available ?? 1);
      // A bank whose growth is held takes no more than its room.
      const gained = drawn > left ? Math.max(0, left) : drawn;
      left -= gained;
      guest.depositGained[k * S + s] = gained;
      guest.depositGainedRate[k * S + s] = (guest.depositGained[k * S + s] as number) * own.drawn;
      // The other holders carry on: their balances, and what moves among them, grow with the county.
      const grown = 1 + (guest.depositMarket[at + DM.growth] as number) + othersPart(extraMoney, guest.depositMarket[at + DM.pulls] as number, own.pull, guest.depositMarket[at + DM.total] as number);
      for (const field of [DM.moving, DM.pulls, DM.total, DM.branchHeld]) guest.depositMarket[at + field] = (guest.depositMarket[at + field] as number) * grown;
    }
    const countyLocal = countyLocalLoans(guest, k, postures);
    for (let m = 0; m < loanMarkets; m++) {
      const at = (k * loanMarkets + m) * LOAN_MARKET.length;
      const posture = postures[m];
      const stock = guest.loans[k * loanMarkets + m] as number;
      const bring = (loanBring && loansHeld ? countyBring(guest, loanMarkets, loansHeld, loanBring, k, m) : 0) + (marketing ? (marketing.loans[k * loanMarkets + m] as number) : 0);
      const appeal = (loanAppeal ? (loanAppeal[m] as number) : 1) * (marketing ? (marketing.pull[k] as number) : 1);
      const rebuilt = rebuilding ? (rebuilding[k * loanMarkets + m] as number) : 0;
      const ownPull = posture === null || posture === undefined || officesShut(guest, k) ? 0 : guestLoanPull(dynamics, guest.loanMarket, at, stock, posture, lendingOffices(guest, k, dynamics.entrant), countyLocal, bring, appeal, rebuilt);
      guest.lending[k * loanMarkets + m] = posture === null || posture === undefined ? 0 : guestLending(guest.loanMarket, at, stock, ownPull, rebuilt);
      const grown = 1 + (guest.loanMarket[at + LMK.growth] as number) / MONTHS_PER_YEAR + othersPart(rebuilt, guest.loanMarket[at + LMK.pulls] as number, ownPull, guest.loanMarket[at + LMK.stock] as number);
      for (const field of [LMK.demand, LMK.pulls, LMK.stock, LMK.localStock]) guest.loanMarket[at + field] = (guest.loanMarket[at + field] as number) * grown;
    }
  });
}

/** The share by which the other holders grow with their part of what a storm brings: by their pull, on what they hold; never by less than all of it. */
function othersPart(amount: number, others: number, own: number, held: number): number {
  return amount !== 0 && others > 0 && held > 0 ? Math.max(-1, (amount * others) / ((others + own) * held)) : 0;
}

/** By loan market: what the bank holds across its counties, dollars. */
export function marketLoans(guest: Guest, loanMarkets: number): Float64Array {
  const held = new Float64Array(loanMarkets);
  for (let k = 0; k < guest.counties.length; k++) for (let m = 0; m < loanMarkets; m++) held[m] = (held[m] as number) + (guest.loans[k * loanMarkets + m] as number);
  return held;
}

/** A county's part of what the bank's customers ask of it in a loan market (`bring` across its counties): as its loans there stand to the rest, or as its offices do where it holds none. */
export function countyBring(guest: Guest, loanMarkets: number, held: ArrayLike<number>, bring: ArrayLike<number>, k: number, m: number): number {
  const wanted = bring[m] as number;
  if (!(wanted > 0)) return 0;
  const total = held[m] as number;
  if (total > 0) return (wanted * (guest.loans[k * loanMarkets + m] as number)) / total;
  let offices = 0;
  guest.counties.forEach((_, j) => (offices += (guest.branches[j] as number) + (guest.loanOffices[j] as number) + (guest.limited[j] as number)));
  return offices > 0 ? (wanted * ((guest.branches[k] as number) + (guest.loanOffices[k] as number) + (guest.limited[k] as number))) / offices : 0;
}
