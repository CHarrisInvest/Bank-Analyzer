import { ratings as agency } from '@denovo/config';
import { investmentGrade } from '../corporate/scorecard';
/**
 * Clearing of deposits (05_markets_and_geography.md §3.1, §5; 08_deposits_funding_liquidity.md
 * §3.4): each month every county's deposits grow with the county, a share of every holder's
 * balances goes looking for a home, and the money in motion is split among the county's holders
 * by what each already holds, what it pays against the market, and how hard it is growing.
 * Every holder is cleared at once, on the rates of the month before. Nothing here is random.
 *
 * Terms of the attraction model that have no system yet (features, capability) are left out, which
 * is the same as holding them equal for every holder; a holder's existing balances stand for its
 * convenience, brand and incumbency together. Satisfaction and marketing enter as a change from the
 * start (OWNER_DECISIONS.md 7.P4): a bank whose customers are less satisfied than they were loses
 * its balances faster and draws less of what moves, and one spending more on marketing than it filed
 * draws more (`industry/marketing.ts`); one where nothing has happened is as it was, so a county at
 * rest keeps its shares. The player's marketing brings it customers of its own, by county
 * (`DepositVisitor.county`).
 *
 * Price is measured as a change, not a level. Banks have long paid different rates and held
 * their customers (a large bank pays less than a small one and keeps its share), so what moves
 * money is how far a bank's rate has moved against the nation's since the start, compared with
 * the other holders of the county. A county where nobody has moved keeps its shares.
 */
import { BRANCH_KINDS } from '@denovo/config';
import type { MarketDynamicsConfig, MarketingConfig, SatisfactionConfig } from '@denovo/config';
import { along } from '../core/curve';
import { exp } from '../core/dmath';
import { MONTHS_PER_YEAR } from '../core/time';
import { marketingFactors } from '../industry/marketing';
import type { IndustryModel } from '../industry/model';
import type { IndustryState } from '../industry/state';
import { addCounty, contraction, countyBring, DEPOSIT_MARKET, depositOffices, DM, guestDepositPull, guestLoanPull, lendingOffices, LMK, LOAN_MARKET, marketLoans, officesShut, officeWeight, type Guest, type GuestPull, type GuestTerms } from './guest';
import type { LoanDemand } from './loan-demand';
import { BANK, CHANNEL, CREDIT_UNION, type MarketModel } from './model';
import type { MarketState } from './state';

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** Per segment, per deposit line of the industry's sheet: the share of the segment's balances held in lines of that line's type. */
export function segmentLineWeights(dynamics: MarketDynamicsConfig, segments: readonly string[], industry: IndustryModel): Float64Array {
  const D = industry.sheet.deposits.length;
  const weights = new Float64Array(segments.length * D);
  segments.forEach((id, s) => {
    const entry = dynamics.deposits.segments[id];
    if (!entry) throw new RangeError(`markets/dynamics.json has no entry for the deposit segment ${id}`);
    const types = new Set(industry.sheet.deposits.map((line) => line.type as string));
    const unknown = Object.keys(entry.lines).filter((type) => !types.has(type));
    if (unknown.length > 0) throw new RangeError(`markets/dynamics.json: segment ${id} names the line type ${unknown.join(', ')}, which no deposit line of industry/books.json has`);
    industry.sheet.deposits.forEach((line, d) => (weights[s * D + d] = entry.lines[line.type] ?? 0));
  });
  const extra = Object.keys(dynamics.deposits.segments).filter((id) => !segments.includes(id));
  if (extra.length > 0) throw new RangeError(`markets/dynamics.json has entries for deposit segments the market data does not have: ${extra.join(', ')}`);
  return weights;
}

/**
 * What each bank offers each segment: the rates it offers on the lines the segment's customers
 * hold, weighted by the segment's use of each kind of line. Lines of one kind (small and large
 * time deposits) count by their balances. Bank × segment. Without `withPremium`, what it would
 * offer had it added nothing to its rates, or taken nothing off, for its funding: where its own
 * following of the policy rate puts it.
 */
export function segmentRates(weights: Float64Array, segments: number, industry: IndustryModel, banks: IndustryState, out: Float64Array, withPremium = true): Float64Array {
  const { count: n, sheet } = industry;
  const D = sheet.deposits.length;
  const L = sheet.count;
  const types = [...new Set(sheet.deposits.map((line) => line.type))];
  const linesOf = types.map((type) => sheet.deposits.flatMap((line, d) => (line.type === type ? [d] : [])));
  const typeRate = new Float64Array(types.length);
  for (let b = 0; b < n; b++) {
    const premium = withPremium ? (banks.depositPremium[b] as number) : 0;
    types.forEach((type, k) => {
      if (type === 'nib') {
        typeRate[k] = 0;
        return;
      }
      let held = 0;
      let weighted = 0;
      let plain = 0;
      for (const d of linesOf[k] as number[]) {
        const offered = Math.max(0, (banks.depositOffered[b * D + d] as number) + premium);
        const balance = Math.max(0, banks.sheet[b * L + (sheet.deposits[d]?.line ?? 0)] as number);
        held += balance;
        weighted += balance * offered;
        plain += offered;
      }
      typeRate[k] = held > 0 ? weighted / held : plain / (linesOf[k] as number[]).length;
    });
    for (let s = 0; s < segments; s++) {
      let rate = 0;
      types.forEach((_, k) => {
        const d = (linesOf[k] as number[])[0] as number;
        rate += (weights[s * D + d] as number) * (typeRate[k] as number);
      });
      out[b * segments + s] = rate;
    }
  }
  return out;
}

/** What banks pay each segment across the nation, weighted by each bank's deposits. */
export function nationalSegmentRates(rates: ArrayLike<number>, segments: number, industry: IndustryModel, banks: IndustryState, out: Float64Array): Float64Array {
  const { count: n, sheet } = industry;
  const L = sheet.count;
  out.fill(0);
  let total = 0;
  for (let b = 0; b < n; b++) {
    let held = 0;
    for (const entry of sheet.deposits) held += Math.max(0, banks.sheet[b * L + entry.line] as number);
    total += held;
    for (let s = 0; s < segments; s++) out[s] = (out[s] as number) + held * (rates[b * segments + s] as number);
  }
  if (total > 0) for (let s = 0; s < segments; s++) out[s] = (out[s] as number) / total;
  return out;
}

/** What the offices of every bank and credit union in each county are worth together, by county: what a newcomer's own offices are set against. */
export function countyOfficeWeights(dynamics: MarketDynamicsConfig, model: MarketModel): Float64Array {
  const weights = new Float64Array(model.counties);
  for (let h = 0; h < model.holders; h++) {
    if (model.holderKind[h] === CHANNEL) continue;
    weights[model.holderCounty[h] as number] = (weights[model.holderCounty[h] as number] as number) + officeWeight(dynamics.entrant, model.fullService[h] as number, model.limited[h] as number);
  }
  return weights;
}

/**
 * What the banks with offices in the given counties offer on each kind of deposit: a county rate
 * survey, keyed by kind of deposit line. Within a county each bank counts by what it holds
 * there. Across counties each counts by `weights` (a bank's own branches in each, so that one
 * branch in a very large county does not set the rates it compares itself with everywhere);
 * left out, a county counts by what its banks hold. A county with no bank deposits is left out.
 */
export function surveyDepositRates(model: MarketModel, industry: IndustryModel, state: MarketState, banks: IndustryState, counties: readonly number[], weights?: readonly number[]): Record<string, number> {
  const S = model.segments.length;
  const D = industry.sheet.deposits.length;
  const L = industry.sheet.count;
  const kinds = [...new Set(industry.sheet.deposits.map((line) => line.type as string))];
  const survey = new Array<number>(kinds.length).fill(0);
  const weighted = new Array<number>(kinds.length).fill(0);
  let counted = 0;
  counties.forEach((county, at) => {
    weighted.fill(0);
    let total = 0;
    for (let h = model.countyStart[county] as number; h < (model.countyStart[county + 1] as number); h++) {
      if (model.holderKind[h] !== BANK) continue;
      let held = 0;
      for (let s = 0; s < S; s++) held += state.deposits[h * S + s] as number;
      const b = state.owner[model.holderOwner[h] as number] as number;
      // A closed bank's depositors are leaving it: it quotes nothing.
      if (!(held > 0) || (banks.closed[b] as number) >= 0) continue;
      const premium = banks.depositPremium[b] as number;
      total += held;
      kinds.forEach((kind, k) => {
        if (kind === 'nib') return;
        // Lines of one kind count by the bank's balances in them.
        let balance = 0;
        let paid = 0;
        let plain = 0;
        let lines = 0;
        industry.sheet.deposits.forEach((line, d) => {
          if (line.type !== kind) return;
          const offered = Math.max(0, (banks.depositOffered[b * D + d] as number) + premium);
          const own = Math.max(0, banks.sheet[b * L + line.line] as number);
          balance += own;
          paid += own * offered;
          plain += offered;
          lines += 1;
        });
        weighted[k] = (weighted[k] as number) + held * (balance > 0 ? paid / balance : lines > 0 ? plain / lines : 0);
      });
    }
    if (!(total > 0)) return;
    const weight = weights ? (weights[at] as number) : total;
    counted += weight;
    for (let k = 0; k < kinds.length; k++) survey[k] = (survey[k] as number) + (weight * (weighted[k] as number)) / total;
  });
  return Object.fromEntries(kinds.map((kind, k) => [kind, counted > 0 ? (survey[k] as number) / counted : 0]));
}

/** Survey coverage counts deposit-taking counters, independent of their age. */
function surveyWeights(model: MarketModel, guest: Guest): number[] {
  return guest.branches.map((count, k) => count + (guest.limited[k] as number) * model.dynamics.entrant.limitedOfficeWeight);
}

/**
 * How far the survey of the bank's counties, and its spread, stand above where the level of the
 * policy rate puts them, by kind of deposit: the survey taken as the game takes it, less the same
 * with every bank's rate offered at its anchor (`anchors`, from `depositAnchors`). What cuts have
 * left still to unwind, for a projection to go on unwinding (`followPolicyRate`).
 */
export function surveyLags(model: MarketModel, industry: IndustryModel, state: MarketState, banks: IndustryState, guest: Guest, anchors: Float32Array): Guest['followLag']['kinds'] {
  const weights = surveyWeights(model, guest);
  const anchored: IndustryState = { ...banks, depositOffered: anchors };
  const now = surveyDepositRates(model, industry, state, banks, guest.counties, weights);
  const then = surveyDepositRates(model, industry, state, anchored, guest.counties, weights);
  const range = surveyDepositRange(model, industry, state, banks, guest.counties, weights);
  const rangeThen = surveyDepositRange(model, industry, state, anchored, guest.counties, weights);
  const lags: Guest['followLag']['kinds'] = {};
  for (const kind of Object.keys(now).sort()) {
    if (kind === 'nib') continue;
    const spread = range[kind];
    const spreadThen = rangeThen[kind];
    const survey = (now[kind] as number) - (then[kind] ?? 0);
    lags[kind] = spread && spreadThen ? { survey, p10: spread.p10 - spreadThen.p10, median: spread.median - spreadThen.median, p90: spread.p90 - spreadThen.p90 } : { survey, p10: 0, median: 0, p90: 0 };
  }
  return lags;
}

/** Where the middle of a county survey lies and how far its ends are (08 §3.2): the rates a tenth, half and nine tenths of the providers offer no more than. */
export interface RateRange {
  readonly p10: number;
  readonly median: number;
  readonly p90: number;
}

/**
 * The spread of what the banks with offices in the given counties offer on each kind of deposit,
 * keyed by kind of deposit line, as a rate survey has it: every bank in a county counts once,
 * whatever it holds there, and the counties by `weights`, as in `surveyDepositRates`. A kind
 * nobody there offers has no entry.
 */
export function surveyDepositRange(model: MarketModel, industry: IndustryModel, state: MarketState, banks: IndustryState, counties: readonly number[], weights?: readonly number[]): Record<string, RateRange> {
  const S = model.segments.length;
  const D = industry.sheet.deposits.length;
  const L = industry.sheet.count;
  const kinds = [...new Set(industry.sheet.deposits.map((line) => line.type as string))].filter((kind) => kind !== 'nib');
  const quotes = new Map<string, { rate: number; weight: number }[]>(kinds.map((kind) => [kind, []]));
  counties.forEach((county, at) => {
    const found: { bank: number; held: number }[] = [];
    let total = 0;
    for (let h = model.countyStart[county] as number; h < (model.countyStart[county + 1] as number); h++) {
      if (model.holderKind[h] !== BANK) continue;
      let held = 0;
      for (let s = 0; s < S; s++) held += state.deposits[h * S + s] as number;
      const bank = state.owner[model.holderOwner[h] as number] as number;
      if (!(held > 0) || (banks.closed[bank] as number) >= 0) continue;
      total += held;
      // A bank that holds offices it took from a failed bank is still asked once.
      const seen = found.find((entry) => entry.bank === bank);
      if (seen) seen.held += held;
      else found.push({ bank, held });
    }
    if (!(total > 0)) return;
    const weight = weights ? (weights[at] as number) : total;
    for (const { bank: b } of found) {
      const premium = banks.depositPremium[b] as number;
      for (const kind of kinds) {
        // Lines of one kind count by the bank's balances in them, as in the survey's own figure.
        let balance = 0;
        let paid = 0;
        let plain = 0;
        let lines = 0;
        industry.sheet.deposits.forEach((line, d) => {
          if (line.type !== kind) return;
          const offered = Math.max(0, (banks.depositOffered[b * D + d] as number) + premium);
          const own = Math.max(0, banks.sheet[b * L + line.line] as number);
          balance += own;
          paid += own * offered;
          plain += offered;
          lines += 1;
        });
        // A survey asks each provider once: a bank counts as one, however much it holds there.
        if (lines > 0) quotes.get(kind)?.push({ rate: balance > 0 ? paid / balance : plain / lines, weight: weight / found.length });
      }
    }
  });
  const range: Record<string, RateRange> = {};
  for (const kind of kinds) {
    const list = (quotes.get(kind) ?? []).filter((quote) => quote.weight > 0).sort((a, b) => a.rate - b.rate);
    const all = list.reduce((sum, quote) => sum + quote.weight, 0);
    if (!(all > 0)) continue;
    const at = (share: number): number => {
      let seen = 0;
      for (const quote of list) {
        seen += quote.weight;
        if (seen >= share * all) return quote.rate;
      }
      return list[list.length - 1]?.rate ?? 0;
    };
    range[kind] = { p10: at(0.1), median: at(0.5), p90: at(0.9) };
  }
  return range;
}

/**
 * What the opening of each branch still to open will do to the rate survey of the bank's counties
 * and to its spread, as the markets stand: for each, in the order they open, what the survey with
 * that branch open stands over (or under) the survey without it, by kind of deposit. A projection,
 * which carries no markets, moves its survey by these as the branches open: a bank that prices at
 * a place in its market's range must know the range of a county it is about to enter. A loan
 * office surveys no deposits.
 */
export function surveysAhead(model: MarketModel, industry: IndustryModel, state: MarketState, banks: IndustryState, guest: Guest, coming: readonly { readonly county: number; readonly kind: string; readonly opens: number }[]): Guest['surveyAhead'] {
  const branches = coming.filter((office) => BRANCH_KINDS.some(kind => kind === office.kind)).sort((a, b) => a.opens - b.opens);
  if (branches.length === 0) return [];
  const counties = [...guest.counties];
  const weights = surveyWeights(model, guest);
  let survey = surveyDepositRates(model, industry, state, banks, counties, weights);
  let range = surveyDepositRange(model, industry, state, banks, counties, weights);
  const ahead: Guest['surveyAhead'] = [];
  for (const office of branches) {
    let k = counties.indexOf(office.county);
    if (k < 0) {
      k = counties.length;
      counties.push(office.county);
      weights.push(0);
    }
    weights[k] = (weights[k] as number) + (office.kind === 'branch' ? 1 : model.dynamics.entrant.limitedOfficeWeight);
    const next = surveyDepositRates(model, industry, state, banks, counties, weights);
    const nextRange = surveyDepositRange(model, industry, state, banks, counties, weights);
    const moved: Record<string, number> = {};
    const spread: Record<string, RateRange> = {};
    for (const kind of Object.keys(next)) {
      moved[kind] = (next[kind] as number) - (survey[kind] ?? (next[kind] as number));
      const was = range[kind];
      const now = nextRange[kind];
      if (was && now) spread[kind] = { p10: now.p10 - was.p10, median: now.median - was.median, p90: now.p90 - was.p90 };
    }
    ahead.push({ opens: office.opens, survey: moved, range: spread });
    survey = next;
    range = nextRange;
  }
  return ahead;
}

/** The player's bank in a month's deposit clearing: where it stands, and what it offers each segment now. */
/**
 * What a newcomer would face in a county the markets have not yet cleared with it in: every
 * holder and lender there as they stand, at rest (nobody's pricing or appetite standing out, so
 * balances churn at their usual pace and each holder pulls its weight). A month's clearing with
 * the bank in the county replaces this with what it really faced. `growth` is the county's
 * yearly growth of deposits and of lending. Returns the county's position among the bank's.
 */
export function scoutCounty(dynamics: MarketDynamicsConfig, model: MarketModel, industry: IndustryModel, state: MarketState, banks: IndustryState, guest: Guest, county: number, growth: { readonly deposits: number; readonly loans: number }): number {
  const { segments } = model;
  const S = segments.length;
  const M = model.loanMarkets.length;
  const k = addCounty(guest, county, S, M);
  const from = model.countyStart[county] as number;
  const to = model.countyStart[county + 1] as number;
  const presence = countyOfficeWeights(dynamics, model)[county] as number;
  const national = nationalSegmentRates(state.perceivedRate, S, industry, banks, new Float64Array(S));
  for (let s = 0; s < S; s++) {
    let total = 0;
    let branchHeld = 0;
    let bankHeld = 0;
    let level = 0;
    for (let h = from; h < to; h++) {
      const balance = state.deposits[h * S + s] as number;
      const kind = model.holderKind[h] as number;
      total += balance;
      if (kind === CHANNEL) continue;
      branchHeld += balance;
      if (kind !== BANK) continue;
      bankHeld += balance;
      level += balance * (state.perceivedRate[(state.owner[model.holderOwner[h] as number] as number) * S + s] as number);
    }
    const at = (k * S + s) * DEPOSIT_MARKET.length;
    const faced = guest.depositMarket;
    faced[at + DM.moving] = (total * (dynamics.deposits.segments[segments[s] as string]?.churnPerYear ?? 0)) / MONTHS_PER_YEAR;
    faced[at + DM.pulls] = total;
    faced[at + DM.total] = total;
    faced[at + DM.branchHeld] = branchHeld;
    faced[at + DM.presence] = presence;
    faced[at + DM.localRate] = bankHeld > 0 ? level / bankHeld : (national[s] as number);
    faced[at + DM.dispersion] = dynamics.deposits.minDispersion;
    faced[at + DM.growth] = growth.deposits / MONTHS_PER_YEAR;
  }
  for (let m = 0; m < M; m++) {
    const market = model.loanMarkets[m] as MarketModel['loanMarkets'][number];
    let local = 0;
    for (let h = from; h < to; h++) {
      const pair = model.holderPair[h] as number;
      if (pair >= 0) local += state.loanLocal[pair * M + m] as number;
    }
    const stock = local + (state.loanRemote[county * M + m] as number) + (state.loanCreditUnions[county * M + m] as number) + (state.loanOther[county * M + m] as number);
    const turning = market.turnover / MONTHS_PER_YEAR;
    const at = (k * M + m) * LOAN_MARKET.length;
    const faced = guest.loanMarket;
    faced[at + LMK.demand] = stock * turning;
    faced[at + LMK.pulls] = stock * (turning + Math.max(0, growth.loans) / MONTHS_PER_YEAR);
    faced[at + LMK.stock] = stock;
    faced[at + LMK.localStock] = local;
    faced[at + LMK.presence] = presence;
    faced[at + LMK.growth] = growth.loans;
    faced[at + LMK.turnover] = market.turnover;
  }
  return k;
}

export interface DepositVisitor {
  readonly guest: Guest;
  readonly rates: ArrayLike<number>;
  /** By segment: what its pricing and customers add beyond one rate; all relationship money on one rate when left out. */
  readonly terms?: readonly GuestTerms[];
  /** The most new money it takes this month, dollars, where its growth is held (enforcement, prompt corrective action, its business plan): what it does not take goes to the county's other holders, by their pull. No limit when left out. */
  readonly room?: number;
  /** What its marketing does in each of its counties (`game/marketing.ts`): money its new customers bring, dollars, county × segment, and what its brand multiplies its pull by, by county. Nothing when left out. */
  readonly county?: CountyMarketing;
  /** County × segment, by its position among its counties: money that leaves it this month beyond the usual, dollars (the customers of an office it closed), to the county's other holders by their pull. */
  readonly leaving?: ArrayLike<number>;
  /** Branches it sold this month (`game/premises.ts`): the county (among all of the data's), the bank that bought it, and by segment the deposits it took over, dollars, taken from the visitor's balances already and added here to the buyer's in the county. */
  readonly sold?: readonly { readonly county: number; readonly bank: number; readonly amounts: ArrayLike<number> }[];
}

/** What the bank's marketing does in each of its counties, by position among them. */
export interface CountyMarketing {
  /** County × deposit segment: money the customers its marketing won bring this month, dollars; county × loan market: the loans they ask for. */
  readonly deposits: ArrayLike<number>;
  readonly loans: ArrayLike<number>;
  /** By county: what its brand, beyond what its offices alone make known, multiplies its pull by. */
  readonly pull: ArrayLike<number>;
}

/** What the clearing needs to take a month of the banks' runs out of the markets (08 §8). */
export interface DepositRuns {
  /** By segment: the share of its money that is over the insurance limit. */
  readonly uninsuredShare: ArrayLike<number>;
  /** Insured balances leave at this share of the rate at which uninsured ones do. */
  readonly insuredShare: number;
  /** The share of a bank's deposits that no insurance and no collateral covers. */
  runnableShare(bank: number): number;
  /** By bank: the share of its deposits that leaves this month as brokered deposits come due unrenewed (10 §10, 12 U.S.C. 1831f); none where left out. */
  readonly brokeredLeaving?: ArrayLike<number>;
}

export interface DepositClearing {
  /**
   * Clears a month of deposits: moves every holder's balances in `state`, and returns for every
   * bank and deposit line the month's balance over the last (valid until the next call).
   * `countyGrowth` is each county's deposit growth this month at a yearly rate; null where the
   * game has no regional economy. A `visitor` is cleared with everyone else: what leaves it and
   * what it gains are written to it, with what it faced in each of its counties. Its balances
   * are not moved here; they follow its own books. With `runs`, a bank being run on
   * (`banks.runRate`) first loses the month's share of its deposits in every county, from the
   * kinds of depositor whose money is over the insurance limit most of all: the money leaves the
   * county's banks altogether, and what it came to is written to `banks.runFled`. `aid` is money
   * storms bring to each county's segments this month, or take from them, dollars (county ×
   * segment): it is split among the holders as the county's growth is, and is no part of that growth.
   */
  clear(state: MarketState, banks: IndustryState, countyGrowth: ArrayLike<number> | null, visitor?: DepositVisitor, runs?: DepositRuns,programs?:(remaining:number)=>void, aid?: ArrayLike<number> | null): Float64Array;
}

/**
 * By bank, what its satisfaction's change since the start multiplies (`IndustryState.satisfaction`):
 * how fast its balances leave, and its pull on what moves. Returns false where every bank stands
 * where it started, or no satisfaction is given: nothing is multiplied.
 */
function satisfactionFactors(satisfaction: SatisfactionConfig | undefined, banks: IndustryState, keep: Float64Array, draw: Float64Array): boolean {
  if (!satisfaction) return false;
  let any = false;
  for (let b = 0; b < keep.length; b++) {
    const change = banks.satisfaction[b] as number;
    if (change === 0) {
      keep[b] = 1;
      draw[b] = 1;
      continue;
    }
    any = true;
    keep[b] = along(satisfaction.effects.retention, satisfaction.neutral + change);
    draw[b] = exp((satisfaction.effects.beta * change) / 10);
  }
  return any;
}

/**
 * By bank, what its satisfaction and its marketing against where it stood at the start multiply: how
 * fast its balances leave (`keep`), and its pull on what moves (`draw`; `marketed` is working room).
 * Returns false where every bank stands where it started: nothing is multiplied.
 */
function standingFactors(satisfaction: SatisfactionConfig | undefined, marketing: MarketingConfig | undefined, industry: IndustryModel, banks: IndustryState, keep: Float64Array, draw: Float64Array, marketed: Float64Array): boolean {
  const moved = satisfactionFactors(satisfaction, banks, keep, draw);
  if (!marketing || !marketingFactors(marketing, industry, banks, marketed)) return moved;
  if (!moved) {
    keep.fill(1);
    draw.fill(1);
  }
  for (let b = 0; b < draw.length; b++) draw[b] = (draw[b] as number) * (marketed[b] as number);
  return true;
}

export function createDepositClearing(dynamics: MarketDynamicsConfig, model: MarketModel, industry: IndustryModel, satisfaction?: SatisfactionConfig, marketing?: MarketingConfig): DepositClearing {
  const { counties: C, holders: H, segments } = model;
  const S = segments.length;
  const n = industry.count;
  const D = industry.sheet.deposits.length;
  const L = industry.sheet.count;
  const K = model.channels.length;
  const pools = model.poolStart.length;
  const d = dynamics.deposits;
  const weights = model.segmentLines;
  const settings = segments.map((id) => d.segments[id] as MarketDynamicsConfig['deposits']['segments'][string]);
  const churn = settings.map((entry) => entry.churnPerYear / MONTHS_PER_YEAR);
  const paceBounds = industry.config.behavior.growth;
  // Credit unions keep the pace of their last year, inside the bounds a bank's pace is held to.
  const unionPace = Float64Array.from(model.creditUnions, (union) => clamp(union.sharesGrowth1y ?? d.fallbackGrowth, paceBounds.lowest, paceBounds.highest));
  const isDomestic = industry.sheet.deposits.map((line) => line.type !== 'foreign');

  // ---- Working values, reused every month ----
  const target = new Float64Array(n * S);
  const national = new Float64Array(S);
  /** Bank × segment: how far the bank's rate has moved against the nation's since the start. */
  const moved = new Float64Array(n * S);
  const before = new Float64Array(n * S);
  const after = new Float64Array(n * S);
  const channelRate = new Float64Array(K * S);
  const channelPace = new Float64Array(K);
  const channelBefore = new Float64Array(K * S);
  const channelAfter = new Float64Array(K * S);
  const lineFactor = new Float64Array(n * D);
  const provisional = new Float64Array(D);
  const poolPull = new Float64Array(pools);
  const offices = countyOfficeWeights(dynamics, model);
  /** Position of each county among the visitor's counties; -1 where it has no office. */
  const visitorAt = new Int32Array(C).fill(-1);
  let room = 64;
  let rate = new Float64Array(room);
  let pull = new Float64Array(room);
  let leaving = new Float64Array(room);

  /** Bank × segment: the share of a bank's deposits that its run takes this month; read only for a bank being run on. */
  const runLeaving = new Float64Array(n * S);
  const runBanks: number[] = [];
  const runWhole = new Uint8Array(S);
  const channelLeaving = new Float64Array(K * S);
  const channelKept = new Float64Array(K);
  const poolKeep = new Float64Array(pools);
  /** By bank: what its satisfaction's change multiplies its leaving and its pull by (`satisfactionFactors`). */
  const satisfiedKeep = new Float64Array(n);
  const satisfiedDraw = new Float64Array(n);
  const marketed = new Float64Array(n);

  /**
   * Takes the month of every run out of the markets, and the brokered deposits a bank short of
   * capital may not renew. A bank's own share of uninsured money is spread over the kinds of
   * depositor it has by how much of each kind's money is over the limit; brokered money leaves every
   * kind alike; what it holds through a channel leaves the channel, and its share of the channel
   * falls. A bank's offices taken by a buyer are the buyer's (`state.owner`).
   */
  function takeRuns(state: MarketState, banks: IndustryState, runs: DepositRuns): void {
    runBanks.length = 0;
    const brokered = runs.brokeredLeaving;
    for (let b = 0; b < n; b++) if ((banks.runRate[b] as number) > 0 || (brokered !== undefined && (brokered[b] as number) > 0)) runBanks.push(b);
    if (runBanks.length === 0) return;
    for (const b of runBanks) {
      const rate = banks.runRate[b] as number;
      const due = brokered ? Math.max(0, brokered[b] as number) : 0;
      let held = 0;
      let over = 0;
      for (let s = 0; s < S; s++) {
        held += before[b * S + s] as number;
        over += (before[b * S + s] as number) * (runs.uninsuredShare[s] as number);
      }
      // Each kind's uninsured share is scaled so that together they come to the bank's own; a kind that would be uninsured more than wholly is taken as wholly so, and the rest make up for it.
      let left = rate > 0 ? runs.runnableShare(b) * held : 0;
      let scale = held > 0 && over > 0 ? left / over : 0;
      runWhole.fill(0);
      for (let pass = 0; pass < S && rate > 0; pass++) {
        let more = false;
        let base = 0;
        for (let s = 0; s < S; s++) {
          if (runWhole[s]) continue;
          if ((runs.uninsuredShare[s] as number) * scale >= 1) {
            runWhole[s] = 1;
            left -= before[b * S + s] as number;
            more = true;
          } else base += (before[b * S + s] as number) * (runs.uninsuredShare[s] as number);
        }
        if (!more) break;
        scale = base > 0 ? Math.max(0, left) / base : 0;
      }
      let fled = 0;
      for (let s = 0; s < S; s++) {
        const exposed = runWhole[s] ? 1 : Math.min(1, (runs.uninsuredShare[s] as number) * scale);
        const run = held > 0 && rate > 0 ? Math.min(1, rate * (exposed + runs.insuredShare * (1 - exposed))) : 0;
        runLeaving[b * S + s] = Math.min(1, run + due);
        fled += (before[b * S + s] as number) * run;
      }
      if (rate > 0) banks.runFled[b] = fled * (state.scale[b] as number);
    }
    for (let h = 0; h < H; h++) {
      if (model.holderKind[h] !== BANK) continue;
      const owner = state.owner[model.holderOwner[h] as number] as number;
      if (!((banks.runRate[owner] as number) > 0) && !(brokered !== undefined && (brokered[owner] as number) > 0)) continue;
      for (let s = 0; s < S; s++) state.deposits[h * S + s] = (state.deposits[h * S + s] as number) * (1 - (runLeaving[owner * S + s] as number));
    }
    // What a bank holds through a channel: the channel loses it in every county, and the bank's share of the channel falls by as much.
    channelLeaving.fill(0);
    let any = false;
    for (let k = 0; k < pools; k++) {
      poolKeep[k] = 1;
      const bank = state.owner[model.poolBank[k] as number] as number;
      if (!((banks.runRate[bank] as number) > 0) && !(brokered !== undefined && (brokered[bank] as number) > 0)) continue;
      const channel = model.poolChannel[k] as number;
      const share = state.poolShare[k] as number;
      let total = 0;
      let lost = 0;
      for (let s = 0; s < S; s++) {
        const amount = channelBefore[channel * S + s] as number;
        total += amount;
        lost += amount * (runLeaving[bank * S + s] as number);
        channelLeaving[channel * S + s] = (channelLeaving[channel * S + s] as number) + share * (runLeaving[bank * S + s] as number);
      }
      if (total > 0 && share > 0) {
        poolKeep[k] = 1 - lost / total;
        any = true;
      }
    }
    if (!any) return;
    for (let h = 0; h < H; h++) {
      if (model.holderKind[h] !== CHANNEL) continue;
      const owner = model.holderOwner[h] as number;
      for (let s = 0; s < S; s++) state.deposits[h * S + s] = (state.deposits[h * S + s] as number) * (1 - (channelLeaving[owner * S + s] as number));
    }
    channelKept.fill(0);
    for (let k = 0; k < pools; k++) {
      state.poolShare[k] = (state.poolShare[k] as number) * (poolKeep[k] as number);
      channelKept[model.poolChannel[k] as number] = (channelKept[model.poolChannel[k] as number] as number) + (state.poolShare[k] as number);
    }
    for (let k = 0; k < pools; k++) {
      const kept = channelKept[model.poolChannel[k] as number] as number;
      if (kept > 0) state.poolShare[k] = (state.poolShare[k] as number) / kept;
    }
  }

  /** Each bank's deposits in the markets by segment: its branches', and its share of each channel it reaches counties through. */
  function bankSegments(state: MarketState, channelTotals: Float64Array, out: Float64Array): void {
    out.fill(0);
    channelTotals.fill(0);
    for (let h = 0; h < H; h++) {
      const kind = model.holderKind[h] as number;
      if (kind === CREDIT_UNION) continue;
      const owner = kind === BANK ? (state.owner[model.holderOwner[h] as number] as number) : (model.holderOwner[h] as number);
      const into = kind === BANK ? out : channelTotals;
      for (let s = 0; s < S; s++) into[owner * S + s] = (into[owner * S + s] as number) + (state.deposits[h * S + s] as number);
    }
    for (let k = 0; k < pools; k++) {
      const bank = state.owner[model.poolBank[k] as number] as number;
      const channel = model.poolChannel[k] as number;
      for (let s = 0; s < S; s++) out[bank * S + s] = (out[bank * S + s] as number) + (state.poolShare[k] as number) * (channelTotals[channel * S + s] as number);
    }
  }

  function clear(state: MarketState, banks: IndustryState, countyGrowth: ArrayLike<number> | null, visitor?: DepositVisitor, runs?: DepositRuns,programs?:(remaining:number)=>void, aid?: ArrayLike<number> | null): Float64Array {
    const guest = visitor?.guest;
    /** What the visitor may still take of the month's new money, dollars, where its growth is held. */
    let roomLeft = visitor?.room ?? Number.POSITIVE_INFINITY;
    if (visitor && guest) {
      guest.counties.forEach((county, k) => (visitorAt[county] = k));
      for (let s = 0; s < S; s++) guest.perceivedRate[s] = (guest.perceivedRate[s] as number) + ((visitor.rates[s] as number) - (guest.perceivedRate[s] as number)) * d.partialAdjustment;
    }
    // Customers answer to a rate with a lag: what they act on moves part of the way each month to what a bank now offers.
    segmentRates(weights, S, industry, banks, target);
    for (let i = 0; i < n * S; i++) state.perceivedRate[i] = (state.perceivedRate[i] as number) + ((target[i] as number) - (state.perceivedRate[i] as number)) * d.partialAdjustment;
    const perceived = state.perceivedRate;
    // What a bank's own following of the policy rate does to its rates is what its customers are used to, seen with the same lag.
    segmentRates(weights, S, industry, banks, target, false);
    for (let i = 0; i < n * S; i++) state.habitRate[i] = (state.habitRate[i] as number) + ((target[i] as number) - (state.habitRate[i] as number)) * d.partialAdjustment;
    // Only what it pays beyond that moves anyone, set against what the nation's banks pay beyond theirs.
    for (let i = 0; i < n * S; i++) moved[i] = (perceived[i] as number) - (state.habitRate[i] as number);
    nationalSegmentRates(moved, S, industry, banks, national);
    for (let b = 0; b < n; b++) for (let s = 0; s < S; s++) moved[b * S + s] = (moved[b * S + s] as number) - (national[s] as number);
    // What the nation's banks pay, for a newcomer to be set against.
    nationalSegmentRates(perceived, S, industry, banks, national);
    bankSegments(state, channelBefore, before);
    // Runs come out first: what each bank's deposit lines moved by is measured from before them.
    if (runs) takeRuns(state, banks, runs);
    // A branch the visitor sold: its deposits are the buyer's now, in its holding in the county, so that its lines hear of them.
    for (const sale of visitor?.sold ?? []) {
      for (let h = model.countyStart[sale.county] as number; h < (model.countyStart[sale.county + 1] as number); h++) {
        if ((model.holderKind[h] as number) !== BANK || (state.owner[model.holderOwner[h] as number] as number) !== sale.bank) continue;
        for (let s = 0; s < S; s++) state.deposits[h * S + s] = (state.deposits[h * S + s] as number) + Math.max(0, sale.amounts[s] as number);
        break;
      }
    }
    const satisfied = standingFactors(satisfaction, marketing, industry, banks, satisfiedKeep, satisfiedDraw, marketed);

    // A channel has moved as the banks behind it have, and grows as they mean to, by their shares of it.
    channelRate.fill(0);
    channelPace.fill(0);
    for (let k = 0; k < pools; k++) {
      const bank = state.owner[model.poolBank[k] as number] as number;
      const channel = model.poolChannel[k] as number;
      const share = state.poolShare[k] as number;
      channelPace[channel] = (channelPace[channel] as number) + share * (banks.depositGrowth[bank] as number);
      for (let s = 0; s < S; s++) channelRate[channel * S + s] = (channelRate[channel * S + s] as number) + share * (moved[bank * S + s] as number);
    }

    // ---- County by county, segment by segment ----
    for (let c = 0; c < C; c++) {
      const from = model.countyStart[c] as number;
      const to = model.countyStart[c + 1] as number;
      const count = to - from;
      if (count > room) {
        room = count * 2;
        rate = new Float64Array(room);
        pull = new Float64Array(room);
        leaving = new Float64Array(room);
      }
      const growth = (countyGrowth ? (countyGrowth[c] as number) : d.fallbackGrowth) / MONTHS_PER_YEAR;
      // For a visitor: what the county's branches hold across every segment, before any of it moves.
      let countyHeld = 0;
      if (guest && (visitorAt[c] as number) >= 0) {
        for (let h = from; h < to; h++) {
          if ((model.holderKind[h] as number) === CHANNEL) continue;
          for (let s = 0; s < S; s++) countyHeld += state.deposits[h * S + s] as number;
        }
      }
      for (let s = 0; s < S; s++) {
        // How far each holder's rate has moved, against the county's holders together, weighted by what they hold. Credit unions keep their standing.
        // A failed bank paid off by the FDIC is no holder any more: all it held is money in motion, and it pulls none (10 §10).
        let weighted = 0;
        let squares = 0;
        let total = 0;
        let live = 0;
        for (let i = 0; i < count; i++) {
          const h = from + i;
          const balance = state.deposits[h * S + s] as number;
          const kind = model.holderKind[h] as number;
          const owner = kind === BANK ? (state.owner[model.holderOwner[h] as number] as number) : (model.holderOwner[h] as number);
          const closed = kind === BANK && (banks.closed[owner] as number) >= 0;
          const move = closed ? 0 : kind === BANK ? (moved[owner * S + s] as number) : kind === CHANNEL ? (channelRate[owner * S + s] as number) : 0;
          rate[i] = move;
          total += balance;
          if (closed) continue;
          live += balance;
          weighted += balance * move;
          squares += balance * move * move;
        }
        if (!(total > 0)) continue;
        const mean = live > 0 ? weighted / live : 0;
        const dispersion = Math.max(d.minDispersion, Math.sqrt(Math.max(0, live > 0 ? squares / live - mean * mean : 0)));
        const setting = settings[s] as (typeof settings)[number];
        const monthly = churn[s] as number;
        const yearly = setting.churnPerYear + Math.max(0, growth * MONTHS_PER_YEAR);
        let moving = 0;
        let pulls = 0;
        let staying = 0;
        for (let i = 0; i < count; i++) {
          const h = from + i;
          const balance = state.deposits[h * S + s] as number;
          const kind = model.holderKind[h] as number;
          const owner = kind === BANK ? (state.owner[model.holderOwner[h] as number] as number) : (model.holderOwner[h] as number);
          if (kind === BANK && (banks.closed[owner] as number) >= 0) {
            leaving[i] = balance;
            pull[i] = 0;
            moving += balance;
            continue;
          }
          const z = clamp(((rate[i] as number) - mean) / dispersion, -d.maxGapDispersions, d.maxGapDispersions);
          // A bank whose customers are less satisfied than they were loses them faster and draws fewer.
          const keep = satisfied && kind === BANK ? (satisfiedKeep[owner] as number) : 1;
          const draw = satisfied && kind === BANK ? (satisfiedDraw[owner] as number) : 1;
          // Paying below the market loses balances faster; paying above it does not hold them better than usual.
          let lost = balance * Math.min(d.maxAttritionPerMonth, monthly * keep * exp(setting.attritionSensitivity * Math.max(0, -z)));
          // A holder growing faster than its county draws more than its share of the money in motion, by as much as its pace takes.
          const pace = kind === BANK ? (banks.depositGrowth[owner] as number) : kind === CREDIT_UNION ? (unionPace[owner] as number) : (channelPace[owner] as number);
          const appetite = clamp(1 + (pace - growth * MONTHS_PER_YEAR) / (yearly > 0 ? yearly : 1), d.appetite.lowest, d.appetite.highest);
          const municipal=segments[s]==='publicFunds' && kind===BANK ? banks.agency : null;
          const eligible=!municipal || investmentGrade(municipal.grade[owner] as number);
          if(municipal?.lost[owner]) lost+=(balance-lost)*agency.municipalShare;
          leaving[i] = lost;
          pull[i] = balance * appetite * draw * exp(setting.priceSensitivity * z) * (eligible?1:1-agency.municipalShare);
          moving += lost;
          pulls += pull[i] as number;
          staying += balance - lost;
        }
        // The visitor: what it faces here is every other holder together; it loses and pulls by the same rules, and is cleared with them.
        const extraMoney = aid ? (aid[c * S + s] as number) : 0;
        const k = guest ? (visitorAt[c] as number) : -1;
        let own: GuestPull | null = null;
        let ownBalance = 0;
        if (guest && k >= 0) {
          let branchHeld = 0;
          let bankHeld = 0;
          let level = 0;
          for (let i = 0; i < count; i++) {
            const h = from + i;
            const kind = model.holderKind[h] as number;
            if (kind === CHANNEL) continue;
            const balance = state.deposits[h * S + s] as number;
            branchHeld += balance;
            if (kind !== BANK) continue;
            bankHeld += balance;
            level += balance * (perceived[(state.owner[model.holderOwner[h] as number] as number) * S + s] as number);
          }
          const at = (k * S + s) * DEPOSIT_MARKET.length;
          const faced = guest.depositMarket;
          faced[at + DM.moving] = moving;
          faced[at + DM.pulls] = pulls;
          faced[at + DM.total] = total;
          faced[at + DM.branchHeld] = branchHeld;
          faced[at + DM.presence] = offices[c] as number;
          faced[at + DM.localRate] = bankHeld > 0 ? level / bankHeld : (national[s] as number);
          faced[at + DM.dispersion] = dispersion;
          faced[at + DM.growth] = growth;
          ownBalance = guest.deposits[k * S + s] as number;
          const marketed = visitor?.county;
          own = guestDepositPull(dynamics, segments[s] as string, faced, at, ownBalance, guest.perceivedRate[s] as number, depositOffices(guest, k, dynamics.entrant.limitedOfficeWeight), countyHeld, visitor?.terms?.[s], marketed ? { bring: marketed.deposits[k * S + s] as number, pull: marketed.pull[k] as number } : undefined, visitor?.leaving ? (visitor.leaving[k * S + s] as number) : 0, extraMoney);
          moving += own.lost;
          pulls += own.pull;
          staying += ownBalance - own.lost;
          total += ownBalance;
        }
        // The money in motion: what left its holder, and the county's growth. A county shrinking faster than balances churn takes the rest from everyone alike.
        const grown = total * (1 + growth) + extraMoney;
        const inMotion = Math.max(0, moving + total * growth + extraMoney);
        let shrink = inMotion > 0 || !(staying > 0) ? 1 : Math.max(0, grown / staying);
        let sum = 0;
        // What a visitor whose growth is held refuses of what its pull draws, which the county's other holders take by theirs.
        let refused = 0;
        let otherPulls = 0;
        if (guest && own) {
          const at = (k * S + s) * DEPOSIT_MARKET.length;
          const terms = visitor?.terms?.[s];
          const residual = contraction(guest.depositMarket, at, ownBalance, own.lost, terms, extraMoney);
          shrink = residual.shrink;
          const kept = ownBalance - own.lost - residual.extra;
          const drawn = pulls > 0 ? (inMotion * own.pull) / pulls : 0;
          otherPulls = guest.depositMarket[at + DM.pulls] as number;
          // A missing product cannot consume room or remove money from its competitors.
          const eligible = drawn * (terms?.available ?? 1);
          const gained = otherPulls > 0 ? Math.min(eligible, Math.max(0, roomLeft)) : drawn;
          refused = drawn - gained;
          roomLeft -= gained;
          guest.depositLost[k * S + s] = own.lost + residual.extra;
          guest.depositGained[k * S + s] = gained;
          // A county that shrinks takes from the money that came for the rate as from the rest.
          guest.depositLostRate[k * S + s] = own.lostRate + (terms?.rateShare ?? 0) * residual.extra;
          guest.depositGainedRate[k * S + s] = gained * own.drawn;
          sum = kept + gained;
        }
        for (let i = 0; i < count; i++) {
          const h = from + i;
          let balance = ((state.deposits[h * S + s] as number) - (leaving[i] as number)) * shrink + (pulls > 0 ? (inMotion * (pull[i] as number)) / pulls : 0);
          if (refused > 0) balance += (refused * (pull[i] as number)) / otherPulls;
          state.deposits[h * S + s] = balance;
          sum += balance;
        }
        state.segments[c * S + s] = sum;
      }
    }

    if (guest) {
      for (const county of guest.counties) visitorAt[county] = -1;
      // The rates it prices against are those of the counties it gathers deposits in.
      const weights = surveyWeights(model, guest);
      guest.survey = surveyDepositRates(model, industry, state, banks, guest.counties, weights);
      guest.surveyRange = surveyDepositRange(model, industry, state, banks, guest.counties, weights);
    }

    programs?.(Math.floor(roomLeft*100));
    // ---- Within each channel, the banks behind it compete for one another's share the same way ----
    bankSegments(state, channelAfter, after);
    for (let channel = 0; channel < K; channel++) {
      let total = 0;
      let monthly = 0;
      let sensitivity = 0;
      for (let s = 0; s < S; s++) {
        const amount = channelAfter[channel * S + s] as number;
        total += amount;
        monthly += amount * (churn[s] as number);
        sensitivity += amount * (settings[s]?.priceSensitivity ?? 0);
      }
      if (!(total > 0)) continue;
      monthly /= total;
      sensitivity /= total;
      // What each bank of the channel offers the channel's customers, by the channel's mix of segments.
      let mean = 0;
      let squares = 0;
      const offered = (bank: number): number => {
        let own = 0;
        for (let s = 0; s < S; s++) own += ((channelAfter[channel * S + s] as number) / total) * (moved[bank * S + s] as number);
        return own;
      };
      // A failed bank's share of the channel goes to the channel's other banks, by their pulls: its depositors were paid off (10 §10).
      let liveShare = 0;
      let closedShare = 0;
      for (let k = 0; k < pools; k++) {
        if (model.poolChannel[k] !== channel) continue;
        const bank = state.owner[model.poolBank[k] as number] as number;
        if ((banks.closed[bank] as number) >= 0) {
          closedShare += state.poolShare[k] as number;
          continue;
        }
        const own = offered(bank);
        liveShare += state.poolShare[k] as number;
        mean += (state.poolShare[k] as number) * own;
        squares += (state.poolShare[k] as number) * own * own;
      }
      if (liveShare > 0) {
        mean /= liveShare;
        squares /= liveShare;
      }
      const dispersion = Math.max(d.minDispersion, Math.sqrt(Math.max(0, squares - mean * mean)));
      const pace = channelPace[channel] as number;
      const yearly = monthly * MONTHS_PER_YEAR + Math.max(0, pace);
      let pulls = 0;
      for (let k = 0; k < pools; k++) {
        if (model.poolChannel[k] !== channel) continue;
        const bank = state.owner[model.poolBank[k] as number] as number;
        if ((banks.closed[bank] as number) >= 0) {
          poolPull[k] = 0;
          continue;
        }
        const z = clamp((offered(bank) - mean) / dispersion, -d.maxGapDispersions, d.maxGapDispersions);
        const appetite = clamp(1 + ((banks.depositGrowth[bank] as number) - pace) / (yearly > 0 ? yearly : 1), d.appetite.lowest, d.appetite.highest);
        poolPull[k] = (state.poolShare[k] as number) * appetite * exp(sensitivity * z);
        pulls += poolPull[k] as number;
      }
      if (!(pulls > 0)) continue;
      const moving = monthly * liveShare + closedShare;
      let shares = 0;
      for (let k = 0; k < pools; k++) {
        if (model.poolChannel[k] !== channel) continue;
        const share = (poolPull[k] as number) > 0 ? (state.poolShare[k] as number) * (1 - monthly) + (moving * (poolPull[k] as number)) / pulls : 0;
        state.poolShare[k] = share;
        shares += share;
      }
      for (let k = 0; k < pools; k++) if (model.poolChannel[k] === channel) state.poolShare[k] = (state.poolShare[k] as number) / shares;
    }
    bankSegments(state, channelAfter, after);

    // ---- What that does to each bank's deposit lines ----
    for (let b = 0; b < n; b++) {
      let was = 0;
      let now = 0;
      for (let s = 0; s < S; s++) {
        was += before[b * S + s] as number;
        now += after[b * S + s] as number;
      }
      const own = 1 + (banks.depositGrowth[b] as number) / MONTHS_PER_YEAR;
      let onSheet = 0;
      for (let line = 0; line < D; line++) if (isDomestic[line]) onSheet += banks.sheet[b * L + (industry.sheet.deposits[line]?.line ?? 0)] as number;
      // A bank with no deposits in the markets, or none on its balance sheet, grows at its own pace.
      if (!(was > 0) || !(onSheet > 0)) {
        for (let line = 0; line < D; line++) lineFactor[b * D + line] = own;
        continue;
      }
      // A line moves with the segments whose customers hold it, and the lines together with the bank's deposits in the markets.
      let lines = 0;
      for (let line = 0; line < D; line++) {
        provisional[line] = 0;
        if (!isDomestic[line]) continue;
        let held = 0;
        let holds = 0;
        for (let s = 0; s < S; s++) {
          held += (weights[s * D + line] as number) * (before[b * S + s] as number);
          holds += (weights[s * D + line] as number) * (after[b * S + s] as number);
        }
        provisional[line] = (banks.sheet[b * L + (industry.sheet.deposits[line]?.line ?? 0)] as number) * (held > 0 ? holds / held : now / was);
        lines += provisional[line] as number;
      }
      const scale = lines > 0 ? ((state.scale[b] as number) * now) / lines : 1;
      for (let line = 0; line < D; line++) {
        const balance = banks.sheet[b * L + (industry.sheet.deposits[line]?.line ?? 0)] as number;
        lineFactor[b * D + line] = !isDomestic[line] ? own : balance > 0 ? ((provisional[line] as number) * scale) / balance : 1;
      }
    }
    return lineFactor;
  }

  return { clear };
}

export interface LoanClearing {
  /**
   * Clears a month of lending in every county loan market: moves every lender's loans in
   * `state`, and returns what each bank lends in each of its books (bank × book; below zero for a
   * book that is no county market, which the bank decides itself). `repaid` and `chargedOff` are
   * what left each bank's books this month; the banks' balance sheets must still show the books
   * as they were before that. `countyGrowth` is each county's growth of lending this month at a
   * yearly rate, or null; `shift` is added to it everywhere, or the month's demand in each loan
   * market (see `loanDemand`): its own shift, its season and how hard other lenders pull. Valid until the next call. A
   * `visitor` is cleared with everyone else: what borrowers ask of it in each of its counties is
   * written to it, with what it faced there. `rebuilding` (county × loan market) is what each county
   * borrows this month to rebuild after a storm, dollars, on top of the rest; a market with no
   * lender in the county lends none of it.
   */
  clear(state: MarketState, banks: IndustryState, repaid: ArrayLike<number>, chargedOff: ArrayLike<number>, countyGrowth: ArrayLike<number> | null, shift: number | LoanDemand, visitor?: LoanVisitor, rebuilding?: ArrayLike<number> | null): Float64Array;
}

/** The player's bank in a month's loan clearing: where it stands, and for each loan market how many dispersions dearer than the market it prices (null where it does not lend). */
export interface LoanVisitor {
  readonly guest: Guest;
  readonly postures: readonly (number | null)[];
  /** By loan market: what its own customers ask of it this month across its counties, dollars (`game/customers.ts`); nothing when left out. */
  readonly bring?: ArrayLike<number>;
  /** By loan market: what its customers' satisfaction multiplies its pull on borrowers by (`game/satisfaction.ts`); 1 when left out. */
  readonly appeal?: ArrayLike<number>;
  /** What its marketing does in each of its counties; nothing when left out. */
  readonly county?: CountyMarketing;
}

/**
 * Clearing of loans (05_markets_and_geography.md §3.2, §5). What borrowers of a county want in a
 * month is what its lenders were repaid, since most of what is repaid is borrowed again, plus
 * the county's growth. That is split among the banks with offices there, banks lending from
 * elsewhere, credit unions and other lenders. A lender's standing is what it needs to lend to
 * keep its place: what it was repaid, and its share of the county's growth. So a county where
 * nobody's pricing or appetite stands out keeps its shares, whether a lender's loans are repaid
 * in one year or in ten. Appetite and how far each has moved its pricing against the county
 * shift the split from there. Loans are an asset the lender chooses to make, so a bank that
 * prices up lends less; nothing here is random.
 */
export function createLoanClearing(dynamics: MarketDynamicsConfig, model: MarketModel, industry: IndustryModel, satisfaction?: SatisfactionConfig, marketing?: MarketingConfig): LoanClearing {
  const { counties: C } = model;
  const M = model.loanMarkets.length;
  const n = industry.count;
  const B = industry.books.length;
  const L = industry.sheet.count;
  const d = dynamics.loans;
  const originations = new Float64Array(n * B);
  const left = new Float64Array(n);
  const pull = new Float64Array(n);
  const awayPull = new Float64Array(n);
  const awayNew = new Float64Array(n);
  const offices = countyOfficeWeights(dynamics, model);
  const visitorAt = new Int32Array(C).fill(-1);
  const satisfiedKeep = new Float64Array(n);
  const satisfiedDraw = new Float64Array(n);
  const marketed = new Float64Array(n);

  function clear(state: MarketState, banks: IndustryState, repaid: ArrayLike<number>, chargedOff: ArrayLike<number>, countyGrowth: ArrayLike<number> | null, demandOf: number | LoanDemand, visitor?: LoanVisitor, rebuilding?: ArrayLike<number> | null): Float64Array {
    // Borrowers too turn from a bank whose customers are less satisfied than they were, and come to one that markets more than it did.
    const satisfied = standingFactors(satisfaction, marketing, industry, banks, satisfiedKeep, satisfiedDraw, marketed);
    const guest = visitor?.guest;
    const guestLocal = new Float64Array(guest ? guest.counties.length : 0);
    const guestHeld = guest && visitor?.bring ? marketLoans(guest, M) : null;
    if (visitor && guest) {
      guest.counties.forEach((county, k) => {
        visitorAt[county] = k;
        // What local banks hold in the loan markets the visitor lends in, before the month's lending.
        for (let h = model.countyStart[county] as number, end = model.countyStart[county + 1] as number; h < end; h++) {
          const pair = model.holderPair[h] as number;
          if (pair < 0) continue;
          for (let m = 0; m < M; m++) if (visitor.postures[m] !== null && visitor.postures[m] !== undefined) guestLocal[k] = (guestLocal[k] as number) + (state.loanLocal[pair * M + m] as number);
        }
      });
    }
    originations.fill(-1);
    for (let m = 0; m < M; m++) {
      const market = model.loanMarkets[m] as MarketModel['loanMarkets'][number];
      const book = market.book;
      const line = industry.books[book]?.line ?? 0;
      const others = market.turnover / MONTHS_PER_YEAR;
      // The market's own month: how far the economy moves its growth, its season, and how hard lenders that are neither banks nor credit unions compete.
      const shift = typeof demandOf === 'number' ? demandOf : (demandOf.shift[m] as number);
      const season = typeof demandOf === 'number' ? 1 : (demandOf.season[m] as number);
      const nonbank = typeof demandOf === 'number' ? 1 : (demandOf.nonbank[m] as number);
      // The share of each bank's book that left this month, and how hard each pulls on new lending wherever it lends.
      let away = 0;
      let awayGrowth = 0;
      for (let c = 0; c < C; c++) {
        const remote = state.loanRemote[c * M + m] as number;
        away += remote;
        awayGrowth += remote * (countyGrowth ? (countyGrowth[c] as number) : d.fallbackGrowth);
      }
      // Lending away from offices follows the growth of the counties it is in, taken together.
      awayGrowth = (away > 0 ? awayGrowth / away : d.fallbackGrowth) + shift;
      const awayYearly = market.turnover + Math.max(0, awayGrowth);
      const awayBase = Math.max(0, awayGrowth) / MONTHS_PER_YEAR;
      let leftAway = 0;
      let pullAway = 0;
      for (let b = 0; b < n; b++) {
        const held = banks.sheet[b * L + line] as number;
        originations[b * B + book] = 0;
        left[b] = held > 0 ? Math.min(1, ((repaid[b * B + book] as number) + (chargedOff[b * B + book] as number)) / held) : 0;
        const posture = clamp(banks.loanPosture[b] as number, -d.maxGapDispersions, d.maxGapDispersions);
        // Appetite is set against each county's growth below; what does not depend on the county is kept here.
        // A bank that has tightened its standards approves fewer of those who come to it.
        pull[b] = exp(-d.priceSensitivity * posture) * (banks.appetite[b] as number) * (satisfied ? (satisfiedDraw[b] as number) : 1);
        const share = state.remoteShare[b * M + m] as number;
        leftAway += share * (left[b] as number);
        awayPull[b] = share * ((left[b] as number) + awayBase) * (pull[b] as number) * clamp(1 + ((banks.loanGrowth[b] as number) - awayGrowth) / (awayYearly > 0 ? awayYearly : 1), d.appetite.lowest, d.appetite.highest);
        pullAway += awayPull[b] as number;
      }

      // County by county: demand, and its split.
      let lentAway = 0;
      for (let c = 0; c < C; c++) {
        const growth = (countyGrowth ? (countyGrowth[c] as number) : d.fallbackGrowth) + shift;
        const from = model.countyStart[c] as number;
        const to = model.countyStart[c + 1] as number;
        const remote = state.loanRemote[c * M + m] as number;
        const unions = state.loanCreditUnions[c * M + m] as number;
        const other = state.loanOther[c * M + m] as number;
        let stock = remote + unions + other;
        let demand = remote * leftAway + (unions + other) * others;
        const base = Math.max(0, growth) / MONTHS_PER_YEAR;
        let pulls = remote * pullAway + (unions + other * nonbank) * (others + base);
        const yearly = market.turnover + Math.max(0, growth);
        for (let h = from; h < to; h++) {
          const pair = model.holderPair[h] as number;
          if (pair < 0) continue;
          const held = state.loanLocal[pair * M + m] as number;
          if (!(held > 0)) continue;
          const bank = state.owner[model.pairBank[pair] as number] as number;
          stock += held;
          demand += held * (left[bank] as number);
          pulls += held * ((left[bank] as number) + base) * (pull[bank] as number) * clamp(1 + ((banks.loanGrowth[bank] as number) - growth) / (yearly > 0 ? yearly : 1), d.appetite.lowest, d.appetite.highest);
        }
        // The visitor: what it faces here is every other lender together.
        const rebuilt = rebuilding ? (rebuilding[c * M + m] as number) : 0;
        const k = guest ? (visitorAt[c] as number) : -1;
        let ownPull = 0;
        if (visitor && guest && k >= 0) {
          const at = (k * M + m) * LOAN_MARKET.length;
          const faced = guest.loanMarket;
          faced[at + LMK.demand] = demand;
          faced[at + LMK.pulls] = pulls;
          faced[at + LMK.stock] = stock;
          faced[at + LMK.localStock] = stock - remote - unions - other;
          faced[at + LMK.presence] = offices[c] as number;
          faced[at + LMK.growth] = growth;
          faced[at + LMK.turnover] = market.turnover;
          const posture = visitor.postures[m];
          guest.lending[k * M + m] = 0;
          if (posture !== null && posture !== undefined) {
            const ownStock = guest.loans[k * M + m] as number;
            const marketed = visitor.county;
            const brought = (guestHeld && visitor.bring ? countyBring(guest, M, guestHeld, visitor.bring, k, m) : 0) + (marketed ? (marketed.loans[k * M + m] as number) : 0);
            // Its borrowers there look elsewhere while a storm has all its offices shut.
            ownPull = officesShut(guest, k) ? 0 : guestLoanPull(dynamics, faced, at, ownStock, posture, lendingOffices(guest, k, dynamics.entrant), guestLocal[k] as number, brought, (visitor.appeal ? (visitor.appeal[m] as number) : 1) * (marketed ? (marketed.pull[k] as number) : 1), rebuilt);
            demand += ownStock * others;
            stock += ownStock;
            pulls += ownPull;
          }
        }
        if (!(stock > 0)) continue;
        // What was repaid is borrowed again, and the county's growth is added; loans cannot shrink faster than they are repaid.
        const lending = Math.max(0, demand + (stock * growth) / MONTHS_PER_YEAR) * season + rebuilt;
        const each = pulls > 0 ? lending / pulls : 0;
        if (guest && ownPull > 0) guest.lending[k * M + m] = each * ownPull;
        for (let h = from; h < to; h++) {
          const pair = model.holderPair[h] as number;
          if (pair < 0) continue;
          const held = state.loanLocal[pair * M + m] as number;
          if (!(held > 0)) continue;
          const bank = state.owner[model.pairBank[pair] as number] as number;
          const lent = each * held * ((left[bank] as number) + base) * (pull[bank] as number) * clamp(1 + ((banks.loanGrowth[bank] as number) - growth) / (yearly > 0 ? yearly : 1), d.appetite.lowest, d.appetite.highest);
          state.loanLocal[pair * M + m] = held * (1 - (left[bank] as number)) + lent;
          originations[bank * B + book] = (originations[bank * B + book] as number) + lent;
        }
        const lentRemote = each * remote * pullAway;
        state.loanRemote[c * M + m] = remote * (1 - leftAway) + lentRemote;
        state.loanCreditUnions[c * M + m] = unions * (1 - others) + each * unions * (others + base);
        state.loanOther[c * M + m] = other * (1 - others) + each * other * nonbank * (others + base);
        lentAway += lentRemote;
      }

      // Lending away from offices is shared among the banks that do it, by the same pulls.
      let total = 0;
      for (let b = 0; b < n; b++) {
        const lent = pullAway > 0 ? (lentAway * (awayPull[b] as number)) / pullAway : 0;
        awayNew[b] = (state.remoteShare[b * M + m] as number) * away * (1 - (left[b] as number)) + lent;
        originations[b * B + book] = (originations[b * B + book] as number) + lent;
        total += awayNew[b] as number;
      }
      if (total > 0) for (let b = 0; b < n; b++) state.remoteShare[b * M + m] = (awayNew[b] as number) / total;
    }
    if (guest) for (const county of guest.counties) visitorAt[county] = -1;
    return originations;
  }

  return { clear };
}
