import { endsIn } from '../businesses/agreement';
import {equipmentOffer} from '../businesses/equipment';
/**
 * Marketing and brand (11_customers_satisfaction_marketing.md §4-§6; 05 §4.3, §5; appendix B §8;
 * OWNER_DECISIONS.md 7.P4, 7.P5). The player's budget, simple or line by line, is spent each month
 * on channels and what they are aimed at across the bank's focus: the counties it has an office in
 * and any named beside them, by who is within its reach. Each channel's working spend carries into the next month
 * (adstock) and is bought at the price of its media market, which rises with every bank's spend
 * there. What it brings is a Hill of the working spend, saturating at a share of the households or
 * businesses within reach, multiplied by the brand; the customers it wins open their accounts and
 * ask for their loans through the bank's pull in each county, at the market's price, so the markets
 * still tie. Retention channels sell to the customers the bank has and keep them.
 *
 * Brand is awareness from 0 to 1 at three levels: each county's, held up by the bank's offices, its
 * presence spend and its customers' satisfaction; each media market's, by its brand spend there;
 * the nation's, by its size. It multiplies what performance channels bring, and what is built beyond
 * what the offices alone make known draws more to the bank and pleases its customers.
 *
 * Leads bought and broad mail bring weaker borrowers; lending marketing that avoids the low- and
 * moderate-income counties of the bank's area is flagged, and teasers raise the consumer
 * compliance program's odds of a finding (11 §4.6). The bank sees its results by last touch and with
 * noise (11 §4.5); a data warehouse (`technology.ts`) narrows the noise and shows the true incremental view.
 */
import { CUSTOMER_KINDS, DEPOSIT_HOLDINGS, HOLDINGS, LOAN_FAMILIES, MARKETING_CHANNELS, MARKETING_TARGETS, type MarketingChannel, type MarketingConfig, type MarketingTarget } from '@denovo/config';
import { credit, debit, post, type PostingLine } from '../accounting/ledger';
import type { Catalog } from '../bank/catalog';
import { totalAssets } from '../bank/measures';
import { exp, pow } from '../core/dmath';
import { cents, roundHalfAway } from '../core/money';
import type { Rng } from '../core/rng';
import { MONTHS_PER_YEAR } from '../core/time';
import { marketingBudget } from '../industry/marketing';
import type { CountyMarketing } from '../markets/clearing';
import { DEPOSIT_MARKET, DM, officeWeight, type Guest } from '../markets/guest';
import { countyHouseholds, countyLowModerate, type IncomeAreas } from '../markets/income-areas';
import { mediaPrices, type MediaModel } from '../markets/media';
import type { MarketModel } from '../markets/model';
import { offeredHoldings, segmentOfHolding } from './customers';
import type { MarketingLine, PlayerDecisions } from './decisions';
import { franchisePostures, type FranchiseModel } from './franchise';
import { technologyEffects } from './technology';
import type { Alert, GameState } from './state';

import { target as cardTarget } from '../businesses/cards';
const C = MARKETING_CHANNELS.length;
const T = MARKETING_TARGETS.length;
/** Columns of a channel's spend: each target, then the bank's own customers. */
const W = T + 1;
const OWN = T;
const K = CUSTOMER_KINDS.length;
const F = LOAN_FAMILIES.length;
const CENTS = 100;

export interface MarketingState {
  /** Channel × (target, then the bank's own customers): working spend carried from the months before (adstock), dollars of the bank's opening. */
  adstock: Float64Array;
  /** By channel: months its creative has run since it was last refreshed. */
  creative: Float64Array;
  /**
   * Brand: the counties the bank has been known in, ascending, with its media market (the position of the market among the media
   * model's), its awareness there and what its offices alone would have made of it; the media markets its marketing has reached,
   * ascending, with its awareness in each; and the nation's.
   */
  brandCounties: Int32Array;
  brandMarketOf: Int32Array;
  brandCounty: Float64Array;
  brandPresence: Float64Array;
  brandMarkets: Int32Array;
  brandMarket: Float64Array;
  national: number;
  /** The counties of its focus as last priced in a game, ascending, and county × channel what each channel cost there against the nation's price. */
  priceCounties: Int32Array;
  prices: Float64Array;
  /** The month just played, dollars of the month: channel × (target, own customers) spent; channel × target customers won and as observed; by target, those who came of themselves; refreshes and disclosure reviews. */
  spend: Float64Array;
  won: Float64Array;
  observed: Float64Array;
  organic: Float64Array;
  /** By target: the customers a tenth more spent on each channel aimed at it would have won this month. */
  marginal: Float64Array;
  refreshPaid: number;
  disclosurePaid: number;
  /** Target × month: twelve months of spend, customers won and as observed, and those who came of themselves; `at` the slot the next takes, `months` how many are kept. */
  yearSpend: Float64Array;
  yearWon: Float64Array;
  yearObserved: Float64Array;
  yearOrganic: Float64Array;
  at: number;
  months: number;
  /** The compliance overlay as last measured (11 §4.6): lending marketing's share in low- and moderate-income counties over the area's (1 where it spends nothing on lending), the share of the budget on teasers, whether fair lending is flagged, and what multiplies the consumer compliance program's odds of a finding. */
  lowModerate: number;
  teaser: number;
  flagged: boolean;
  odds: number;
}

export function createMarketingState(): MarketingState {
  return {
    adstock: new Float64Array(C * W),
    creative: new Float64Array(C),
    brandCounties: new Int32Array(0),
    brandMarketOf: new Int32Array(0),
    brandCounty: new Float64Array(0),
    brandPresence: new Float64Array(0),
    brandMarkets: new Int32Array(0),
    brandMarket: new Float64Array(0),
    national: 0,
    priceCounties: new Int32Array(0),
    prices: new Float64Array(0),
    spend: new Float64Array(C * W),
    won: new Float64Array(C * T),
    observed: new Float64Array(C * T),
    organic: new Float64Array(T),
    marginal: new Float64Array(T),
    refreshPaid: 0,
    disclosurePaid: 0,
    yearSpend: new Float64Array(T * MONTHS_PER_YEAR),
    yearWon: new Float64Array(T * MONTHS_PER_YEAR),
    yearObserved: new Float64Array(T * MONTHS_PER_YEAR),
    yearOrganic: new Float64Array(T * MONTHS_PER_YEAR),
    at: 0,
    months: 0,
    lowModerate: 1,
    teaser: 0,
    flagged: false,
    odds: 1,
  };
}

export function marketingStateProblem(state: MarketingState | undefined): string | null {
  if (!state || typeof state !== 'object') return 'this save keeps no record of the bank’s marketing';
  const fresh = createMarketingState();
  const fixed = ['adstock', 'creative', 'spend', 'won', 'observed', 'organic', 'marginal', 'yearSpend', 'yearWon', 'yearObserved', 'yearOrganic'] as const;
  if (fixed.some((key) => !(state[key] instanceof Float64Array) || state[key].length !== fresh[key].length)) return 'this save was made with marketing of another shape';
  const n = state.brandCounties instanceof Int32Array ? state.brandCounties.length : -1;
  const m = state.brandMarkets instanceof Int32Array ? state.brandMarkets.length : -1;
  const p = state.priceCounties instanceof Int32Array ? state.priceCounties.length : -1;
  const sized = n >= 0 && m >= 0 && p >= 0 && state.brandMarketOf instanceof Int32Array && state.brandMarketOf.length === n && [state.brandCounty, state.brandPresence].every((list) => list instanceof Float64Array && list.length === n) && state.brandMarket instanceof Float64Array && state.brandMarket.length === m && state.prices instanceof Float64Array && state.prices.length === p * C;
  if (!sized) return 'the bank’s record of its brand is not valid';
  const numbers = [state.national, state.refreshPaid, state.disclosurePaid, state.lowModerate, state.teaser, state.odds].every((value) => typeof value === 'number' && Number.isFinite(value));
  if (!numbers || typeof state.flagged !== 'boolean' || !Number.isInteger(state.at) || state.at < 0 || state.at >= MONTHS_PER_YEAR || !Number.isInteger(state.months) || state.months < 0 || state.months > MONTHS_PER_YEAR) return 'the bank’s record of its marketing is not valid';
  return null;
}

/** How the targets meet the customers: each one's kind and holding, its kind of loan (-1 for an account), its deposit segment (-1 for a loan), and whether it reaches businesses. Derived once per catalog. */
interface TargetMap {
  readonly kind: Int32Array;
  readonly holding: Int32Array;
  readonly family: Int32Array;
  readonly segment: Int32Array;
  readonly business: Uint8Array;
}
const maps = new WeakMap<Catalog, TargetMap>();

function targetMap(catalog: Catalog): TargetMap {
  const known = maps.get(catalog);
  if (known) return known;
  const config = catalog.config.marketing;
  const kind = new Int32Array(T);
  const holding = new Int32Array(T);
  const family = new Int32Array(T).fill(-1);
  const segment = new Int32Array(T).fill(-1);
  const business = new Uint8Array(T);
  MARKETING_TARGETS.forEach((id, t) => {
    const entry = config.targets[id];
    kind[t] = CUSTOMER_KINDS.indexOf(entry.kind);
    holding[t] = HOLDINGS.indexOf(entry.holding);
    const deposit = (DEPOSIT_HOLDINGS as readonly string[]).indexOf(entry.holding);
    if (deposit >= 0) segment[t] = segmentOfHolding(catalog, kind[t] as number, deposit);
    else family[t] = (LOAN_FAMILIES as readonly string[]).indexOf(entry.holding);
    business[t] = entry.reach === 'businesses' ? 1 : 0;
  });
  const made = { kind, holding, family, segment, business };
  maps.set(catalog, made);
  return made;
}

/** By target (`MARKETING_TARGETS`): the kind of customer it wins (`CUSTOMER_KINDS`). */
export function targetKinds(catalog: Catalog): Int32Array {
  return targetMap(catalog).kind;
}

/** The fixed parts the marketing of a month reads: the media markets, the bank's place in the county markets, and the counties' incomes. */
export interface MarketingParts {
  readonly catalog: Catalog;
  readonly media: MediaModel | null;
  readonly markets: MarketModel | null;
  readonly franchise: FranchiseModel | null;
  readonly incomeAreas: IncomeAreas | null;
}

/** The month's marketing: set as the markets are sized, read as they clear, paid with the month's costs and closed at its end. Never part of the state. */
export interface MarketingMonth {
  cardLeads?: Map<number,{channel:number; applications:number; more:number}[]>;
  agency?:MarketingMonth['wealth'];
  wealth?:{id:number;media:number;disclosure:number;leads:Map<number,number>}[];
  trust?:{id:number;media:number;disclosure:number;leads:Map<number,number>};
  campaigns?:{id:number;budget:number;disclosure?:number;counties:number[]}[];
  programPrices?:Map<number,number>;
  cardCosts?: {id:number; media:number; disclosure:number; level:number};
  /** Channel × (target, own customers): what is spent, dollars of the month. */
  readonly spend: Float64Array;
  /** Channel × target: the customers it wins this month; by target, the customers a tenth more spent on each channel aimed at it would win besides. */
  readonly won: Float64Array;
  readonly more: Float64Array;
  /** The counties of the focus, ascending, and focus county × channel × (target, own customers) the dollars spent in each. */
  focus: number[];
  split: Float64Array;
  /** What the bank's marketing does in each of its counties, for the clearing; null outside the county markets. */
  county: CountyMarketing | null;
  /** What retention multiplies cross-sell and how fast customers leave by. */
  crossSell: number;
  attrition: number;
  /** By kind of loan, how much weaker than walk-ins the borrowers marketing brought are; by loan market, the loans they asked for, dollars. */
  readonly leadQuality: Float64Array;
  leadLoans: Float64Array;
  /** Refreshes and disclosure reviews this month, dollars of the month. */
  refresh: number;
  disclosure: number;
}

export function createMarketingMonth(): MarketingMonth {
  return { spend: new Float64Array(C * W), won: new Float64Array(C * T), more: new Float64Array(T), focus: [], split: new Float64Array(0), county: null, crossSell: 1, attrition: 1, leadQuality: new Float64Array(F), leadLoans: new Float64Array(0), refresh: 0, disclosure: 0 };
}

/** The config as the month reads it, in arrays: each channel's carryover and whether it sells to the bank's own customers, the fit of each channel to each target, and each emphasis's shares. Derived once per config. */
interface Compiled {
  readonly carry: Float64Array;
  readonly retention: Uint8Array;
  readonly fit: Float64Array;
  readonly emphases: ReadonlyMap<string, { readonly channels: Float64Array; readonly targets: Float64Array }>;
}
const compiledConfigs = new WeakMap<MarketingConfig, Compiled>();

function compiled(config: MarketingConfig): Compiled {
  const known = compiledConfigs.get(config);
  if (known) return known;
  const fit = new Float64Array(C * T);
  MARKETING_CHANNELS.forEach((id, c) => MARKETING_TARGETS.forEach((t, j) => (fit[c * T + j] = config.channels[id].fit[t])));
  const made: Compiled = {
    carry: Float64Array.from(MARKETING_CHANNELS, (id) => config.channels[id].carryover),
    retention: Uint8Array.from(MARKETING_CHANNELS, (id) => (config.channels[id].role === 'retention' ? 1 : 0)),
    fit,
    emphases: new Map(Object.entries(config.emphases).map(([id, entry]) => [id, { channels: Float64Array.from(MARKETING_CHANNELS, (c) => entry.channels[c] ?? 0), targets: Float64Array.from(MARKETING_TARGETS, (t) => entry.targets[t] ?? 0) }])),
  };
  compiledConfigs.set(config, made);
  return made;
}

/** What a dollar of the config's buys in month `month`: costs rise as operating costs do. */
export function costLevel(catalog: Catalog, month: number): number {
  return pow(1 + catalog.config.opex.annualGrowth, month / MONTHS_PER_YEAR);
}

const weightOf = new Float64Array(C);
const tiltedTargets = new Float64Array(T);

/** The emphasis's weights by target, each times a department head's weight on it. */
function tilted(targets: Float64Array, tilt: readonly number[]): Float64Array {
  for (let t = 0; t < T; t++) tiltedTargets[t] = (targets[t] as number) * (tilt[t] ?? 1);
  return tiltedTargets;
}

const hill = (x: number, half: number, shape: number): number => {
  if (!(x > 0) || !(half > 0)) return 0;
  if (shape === 1) return x / (half + x);
  const a = pow(x, shape);
  return a / (pow(half, shape) + a);
};

/**
 * Channel × (target, own customers): what the month's decisions spend, dollars of the month, with
 * the lines pinned to a county. The simple settings spend a year's budget over assets (dollars, at
 * the month's opening) by the emphasis: each channel's share over the targets it aims at, by their
 * weight times the channel's fit, leaving out a target the bank does not offer (`offered`, by
 * target); a channel that reaches none it offers spends its share on the rest. A department head's
 * weights by target (`marketingTilt`) multiply the emphasis's.
 */
export function plannedSpend(config: MarketingConfig, decided: Pick<PlayerDecisions, 'marketing'> & Partial<Pick<PlayerDecisions, 'marketingTilt'>>, assets: number, month: number, out: Float64Array, pinned: { cell: number; county: number; amount: number }[], offered?: ArrayLike<boolean>): Float64Array {
  out.fill(0);
  pinned.length = 0;
  const settings = decided.marketing;
  if (settings.mode === 'simple') {
    const monthly = (Math.max(0, assets) * settings.budget) / MONTHS_PER_YEAR;
    const { fit, retention, emphases } = compiled(config);
    const found = emphases.get(settings.emphasis);
    if (!found) return out;
    const tilt = decided.marketingTilt;
    const emphasis = tilt && tilt.length === T ? { channels: found.channels, targets: tilted(found.targets, tilt) } : found;
    // The channels that reach something the bank offers, each by its weight over the targets it reaches.
    let reaching = 0;
    for (let c = 0; c < C; c++) {
      let weights = 0;
      if (retention[c]) weights = 1;
      else for (let t = 0; t < T; t++) if (!offered || offered[t] === true) weights += (emphasis.targets[t] as number) * (fit[c * T + t] as number);
      weightOf[c] = weights;
      if (weights > 0) reaching += emphasis.channels[c] as number;
    }
    if (!(reaching > 0)) return out;
    for (let c = 0; c < C; c++) {
      const share = (emphasis.channels[c] as number) / reaching;
      const weights = weightOf[c] as number;
      if (!(share > 0) || !(weights > 0)) continue;
      if (retention[c]) {
        out[c * W + OWN] = monthly * share;
        continue;
      }
      for (let t = 0; t < T; t++) if (!offered || offered[t] === true) out[c * W + t] = (monthly * share * (emphasis.targets[t] as number) * (fit[c * T + t] as number)) / weights;
    }
    return out;
  }
  for (const line of settings.lines) {
    if ((line.from >= 0 && month < line.from) || (line.to >= 0 && month > line.to) || !(line.monthly > 0)) continue;
    const c = MARKETING_CHANNELS.indexOf(line.channel);
    const cell = c * W + (line.target === null ? OWN : MARKETING_TARGETS.indexOf(line.target));
    out[cell] = (out[cell] as number) + line.monthly;
    if (line.county >= 0) pinned.push({ cell, county: line.county, amount: line.monthly });
  }
  return out;
}

/** The counties of the bank's focus, ascending: those it has an office open in, those named beside them (a county it is entering among them, ahead of its office), and any a line is pinned to. */
function focusOf(guest: Guest | null, decided: Pick<PlayerDecisions, 'marketing'>, pinned: readonly { readonly county: number }[]): number[] {
  if (!guest) return [];
  const open = guest.counties.filter((_, k) => (guest.branches[k] as number) > 0 || (guest.loanOffices[k] as number) > 0 || (guest.limited[k] as number) > 0);
  return [...new Set([...open, ...decided.marketing.focus, ...pinned.map((entry) => entry.county)])].sort((a, b) => a - b);
}

/** Households within the bank's reach in a county: its offices' catchment there, or one office's in a county it has none in yet (its marketing builds its brand there); and whether it has an office there, and a branch, which alone gathers deposits. */
function reachOf(config: MarketingConfig, parts: MarketingParts, guest: Guest | null, county: number): { readonly households: number; readonly offices: boolean; readonly branches: boolean } {
  const households = parts.media ? (parts.media.households[county] as number) : 0;
  const k = guest ? guest.counties.indexOf(county) : -1;
  const entrant = parts.catalog.config.marketDynamics.entrant;
  const weight = k >= 0 && guest ? officeWeight(entrant, guest.branches[k] as number, (guest.loanOffices[k] as number) + (guest.limited[k] as number)) : 0;
  return { households: Math.min(households, config.reach.householdsPerOffice * (weight > 0 ? weight : 1)), offices: weight > 0, branches: k >= 0 && guest !== null && (guest.branches[k] as number) + (guest.limited[k] as number) > 0 };
}

/** The bank's awareness in a county (05 §4.3): its county's, its media market's at the spillover, and the nation's, as independent chances of being known; and what its offices alone would have made of it. */
export function awarenessIn(config: MarketingConfig, state: MarketingState, county: number, market: number): { readonly awareness: number; readonly presence: number } {
  const k = indexOf(state.brandCounties, county);
  const own = k >= 0 ? (state.brandCounty[k] as number) : 0;
  const presence = k >= 0 ? (state.brandPresence[k] as number) : 0;
  const j = indexOf(state.brandMarkets, market);
  const area = j >= 0 ? (state.brandMarket[j] as number) : 0;
  return { awareness: 1 - (1 - own) * (1 - config.brand.spillover * area) * (1 - state.national), presence };
}

/** How far the bank's awareness in a county stands beyond what its offices alone would have made known: what its brand adds (0 where it has never been known there). */
export function brandBeyond(config: MarketingConfig, state: MarketingState, county: number): number {
  const k = indexOf(state.brandCounties, county);
  if (k < 0) return 0;
  const known = awarenessIn(config, state, county, state.brandMarketOf[k] as number);
  return known.awareness - known.presence;
}

function indexOf(list: Int32Array, value: number): number {
  let low = 0;
  let high = list.length - 1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    const at = list[mid] as number;
    if (at === value) return mid;
    if (at < value) low = mid + 1;
    else high = mid - 1;
  }
  return -1;
}

/** The share of a channel's leads a rate table sends where the bank's rate stands `z` dispersions over the market's. */
const ranked = (config: MarketingConfig, z: number): number => 1 / (1 + exp(-config.rateRank.steepness * (z - config.rateRank.half)));

/**
 * The month's marketing, as the markets are sized: what is spent and where, what each channel costs
 * there (taken afresh from every bank's spend in a game; as last taken in a projection, which
 * carries no other banks), the working spend, and what it brings: the customers won in each of the
 * bank's counties, the money and loans they bring, what the brand does to its pull, what retention
 * does, and the quality of the borrowers it brought. Without `measure` (a forecast, which reads
 * none of it) what a tenth more would win is not taken.
 */
export function planMarketing(parts: MarketingParts, state: GameState, decided: Pick<PlayerDecisions, 'marketing' | 'creativeRefresh' | 'loanPricingLevel' | 'loanStandardsLevel' | 'loanOffered' | 'loanTerms' | 'loanTierLimits' | 'depositOffered'> & Partial<Pick<PlayerDecisions, 'marketingTilt'>>, month: number, work: MarketingMonth, measure = true): MarketingMonth {
  const { catalog, media, franchise } = parts;
  const config = catalog.config.marketing;
  const mkt = state.marketing;
  const map = targetMap(catalog);
  const level = costLevel(catalog, month);
  const prices = state.staff.prices;
  const guest = state.franchise;
  // The creative refreshed this month runs fresh, at its cost.
  work.refresh = 0;
  for (const id of decided.creativeRefresh) {
    mkt.creative[MARKETING_CHANNELS.indexOf(id)] = 0;
    work.refresh += config.fatigue.refreshCost * level;
  }
  const pinned: { cell: number; county: number; amount: number }[] = [];
  // What the bank offers each target: marketing for a product it does not offer wins no one.
  const holdings = offeredHoldings(catalog, decided);
  const offered = MARKETING_TARGETS.map((_, t) => holdings[(map.kind[t] as number) * HOLDINGS.length + (map.holding[t] as number)] === true);
  delete work.trust;
  work.agency=state.entityBooks?.services?.desks.filter(d=>d.pool==='insurance'&&state.businesses.cases.some(b=>b.id===d.id&&b.terms.agency&&!b.terms.agency.loans&&b.status==='effective'&&!b.pending)).map(d=>({id:d.id,media:0,disclosure:0,leads:new Map()}))??[];
  work.wealth=state.entityBooks?.services?.desks.filter(d=>d.pool==='wealth'&&!d.fiduciary&&state.businesses.cases.some(b=>b.id===d.id&&b.status==='effective'&&!b.pending)).map(d=>({id:d.id,media:0,disclosure:0,leads:new Map()}))??[];
  const fiduciary=state.entityBooks?.services?.desks.find(d=>d.fiduciary&&state.businesses.cases.some(b=>b.id===d.id&&b.status==='effective'&&!b.pending));
  if(fiduciary)work.trust={id:fiduciary.id,media:0,disclosure:0,leads:new Map()};
  delete work.cardLeads;
  delete work.cardCosts;
  const desk = state.entityBooks?.services?.desks.findLast(d=>d.pool==='cards');
  const mandate = desk && state.businesses.cases.find(b=>b.id===desk.id);
  if (desk) {
    work.cardLeads=new Map();
    work.cardCosts={id:desk.id,media:0,disclosure:0,level};
    offered[cardTarget]=mandate?.status==='effective' && !mandate.pending && month<(endsIn(mandate)??0);
  }
  plannedSpend(config, decided, totalAssets(catalog, state.bank.ledger.balances) / CENTS, month, work.spend, pinned, offered);
  if(!offered[cardTarget]) {
    for(let c=0;c<C;c++)work.spend[c*W+cardTarget]=0;
    for(const line of pinned)if(line.cell%W===cardTarget)line.amount=0;
  }
  // Where it is spent: the focus, by who is within reach; a line pinned to a county all there.
  const focus = focusOf(guest, decided, pinned);
  work.focus = focus;
  const reach = focus.map((county) => reachOf(config, parts, guest, county));
  let reachAll = 0;
  for (const entry of reach) reachAll += entry.households;
  const width = C * W;
  if (work.split.length !== focus.length * width) work.split = new Float64Array(focus.length * width);
  else work.split.fill(0);
  for (let cell = 0; cell < width; cell++) {
    let spread = work.spend[cell] as number;
    for (const entry of pinned) {
      if (entry.cell !== cell) continue;
      const f = focus.indexOf(entry.county);
      work.split[f * width + cell] = (work.split[f * width + cell] as number) + entry.amount;
      spread -= entry.amount;
    }
    if (!(spread > 1e-9)) continue;
    focus.forEach((_, f) => (work.split[f * width + cell] = (work.split[f * width + cell] as number) + (reachAll > 0 ? (spread * (reach[f]?.households as number)) / reachAll : spread / focus.length)));
  }
  // Working spend, in dollars of the opening; and disclosure reviews, every channel spending on what has disclosures.
  const { carry } = compiled(config);
  work.disclosure = 0;
  let trustSpend=0,trustDisclosure=0;
  let cardSpend=0, cardDisclosure=0;
  for (let c = 0; c < C; c++) {
    let acquiring = 0;
    for (let w = 0; w < W; w++) {
      mkt.adstock[c * W + w] = (work.spend[c * W + w] as number) / level + (carry[c] as number) * (mkt.adstock[c * W + w] as number);
      if (w < T) acquiring += work.spend[c * W + w] as number;
    }
    if(work.agency.length&&acquiring){
      const share=Number(work.spend[c*W+MARKETING_TARGETS.indexOf('smallBusiness')])*catalog.config.agency.mediaShare/work.agency.length;
      for(const target of work.agency){
        target.media+=share;
        target.disclosure+=share*(config.compliance.disclosurePerChannel*level/acquiring+config.compliance.disclosureShare);
      }
    }
    if(work.wealth.length&&acquiring){
      const share=Number(work.spend[c*W+MARKETING_TARGETS.indexOf('wealth')])*catalog.config.wealth.mediaShare/work.wealth.length;
      for(const target of work.wealth){
        target.media+=share;
        target.disclosure+=share*(config.compliance.disclosurePerChannel*level/acquiring+config.compliance.disclosureShare);
      }
    }
    if(work.trust&&acquiring){
      const share=Number(work.spend[c*W+MARKETING_TARGETS.indexOf('wealth')])*catalog.config.trust.mediaShare;
      trustSpend+=share;
      trustDisclosure+=share*(config.compliance.disclosurePerChannel*level/acquiring+config.compliance.disclosureShare);
    }
    const cards=Number(work.spend[c*W+cardTarget]);
    if(cards>0) {
      cardSpend+=cards;
      const channel=MARKETING_CHANNELS[c];
      if(channel && decided.creativeRefresh.includes(channel))cardSpend+=config.fatigue.refreshCost*level*cards/acquiring;
      cardDisclosure+=cards*(config.compliance.disclosurePerChannel*level/acquiring+config.compliance.disclosureShare);
    }
    if(MARKETING_CHANNELS[c]==='search'&&work.campaigns?.length){
      // The ordinary campaign already pays the fixed search disclosure
      // if present. Split any incremental review inside the signed cap.
      let fixed=acquiring?0:roundHalfAway(config.compliance.disclosurePerChannel*level*CENTS);
      for(const campaign of work.campaigns){
        const spend=Math.max(0,Math.floor((campaign.budget-fixed)/(1+config.compliance.disclosureShare)));
        campaign.disclosure=campaign.budget-spend;
        fixed=Math.max(0,fixed-campaign.disclosure);
        campaign.budget=spend;
      }
    }
    if (acquiring > 0) work.disclosure += config.compliance.disclosurePerChannel * level + config.compliance.disclosureShare * acquiring;
  }
  for(const target of [...work.wealth,...work.agency]){
    target.media=roundHalfAway(target.media*CENTS);
    target.disclosure=roundHalfAway(target.disclosure*CENTS);
  }
  if(work.trust){
    work.trust.media=roundHalfAway(trustSpend*CENTS);
    work.trust.disclosure=roundHalfAway(trustDisclosure*CENTS);
  }
  if(work.cardCosts){
    work.cardCosts.media=roundHalfAway(cardSpend*CENTS);
    work.cardCosts.disclosure=roundHalfAway(cardDisclosure*CENTS);
  }
  // What each channel costs in each county of the focus: in a game, from every bank's spend in its media market.
  if (state.industry && media) {
    const banks = state.industry;
    // National search follows signed distributor footprints across state
    // lines, including metros shared with a local campaign.
    const national=new Map<number,number>(), channel=MARKETING_CHANNELS.indexOf('search');
    const campaigns=work.campaigns?.map(campaign=>{
      const total=campaign.counties.reduce((v,k)=>v+Number(media.households[k]),0);
      const weights=campaign.counties.map(county=>{
        const j=Number(media.marketOf[county]);
        const weight=total?Number(media.households[county])/total:1/campaign.counties.length;
        national.set(j,(national.get(j)??0)+weight*campaign.budget/CENTS);
        return {county,weight};
      });
      return {...campaign,weights};
    });
    const priced = new Float64Array(focus.length * C);
    const own = new Float64Array(C);
    focus.forEach((county, f) => {
      own.fill(0);
      const j = media.marketOf[county] as number;
      focus.forEach((other, g) => {
        if (media.marketOf[other] !== j) return;
        for (let c = 0; c < C; c++) for (let w = 0; w < W; w++) own[c] = (own[c] as number) + (work.split[g * width + c * W + w] as number);
      });
      if(national.has(j))own[channel]=Number(own[channel])+Number(national.get(j));
      mediaPrices(config, media, county, (b) => marketingBudget(banks, b), own, level, priced, f * C);
    });
    if(campaigns){
      work.programPrices=new Map();
      for(const campaign of campaigns){
        let leads=0;
        for(const {county,weight} of campaign.weights){
          const j=Number(media.marketOf[county]);
          const f=focus.findIndex(k=>media.marketOf[k]===j);
          if(f>=0)leads+=weight/Number(priced[f*C+channel]);
          else{
            const quote=new Float64Array(C);
            own.fill(0);own[channel]=national.get(j)??0;
            mediaPrices(config,media,county,b=>marketingBudget(banks,b),own,level,quote);
            leads+=weight/Number(quote[channel]);
          }
        }
        if(leads>0)work.programPrices.set(campaign.id,1/leads);
      }
    }
    mkt.priceCounties = Int32Array.from(focus);
    mkt.prices = priced;
  }
  // What it brings in each of the bank's counties.
  const S = catalog.marketSegments;
  const M = franchise ? franchise.loanMarkets : 0;
  const counties = guest ? guest.counties.length : 0;
  work.won.fill(0);
  work.more.fill(0);
  work.leadQuality.fill(0);
  if (work.leadLoans.length !== M) work.leadLoans = new Float64Array(M);
  else work.leadLoans.fill(0);
  const qualityWeight = new Float64Array(F);
  const county: CountyMarketing | null = guest ? { deposits: new Float64Array(counties * S), loans: new Float64Array(counties * M), pull: new Float64Array(counties).fill(1) } : null;
  const postures = franchise && guest ? franchisePostures(catalog, franchise, { pricingLevel: decided.loanPricingLevel, standardsLevel: decided.loanStandardsLevel, offered: equipmentOffer(catalog,state,decided.loanOffered), terms: decided.loanTerms, tierLimits: decided.loanTierLimits }) : [];
  const lease=state.entityBooks?.leases?.find(d=>d.history.at(-1)?.capacity);
  const leaseMarket=lease?franchise?.marketOf[catalog.loans.findIndex(p=>p.id==='equipment_lease')]??-1:-1;
  const familyPosture = new Float64Array(F);
  const familyMarkets = new Float64Array(F);
  postures.forEach((posture, m) => {
    const f = franchise ? (franchise.familyOf[m] as number) : -1;
    if (posture === null || posture === undefined || f < 0) return;
    familyPosture[f] = (familyPosture[f] as number) + posture;
    familyMarkets[f] = (familyMarkets[f] as number) + 1;
  });
  const leaseRow=lease?.history.at(-1);
  if(leaseRow&&leaseMarket>=0){
    const target=MARKETING_TARGETS.indexOf('commercial');
    let spend=0;
    for(let channel=0;channel<C;channel++)spend+=Number(work.spend[channel*W+target]);
    leaseRow.campaign=roundHalfAway(CENTS*spend/(1+Number(familyMarkets[Number(map.family[target])])));
  }
  const dynamics = catalog.config.marketDynamics.deposits;
  const customers = catalog.config.customers;
  if (guest && county && media) {
    const fatigue = Float64Array.from(MARKETING_CHANNELS, (_, c) => Math.max(config.fatigue.least, 1 - config.fatigue.perMonth * (mkt.creative[c] as number)));
    // Of each media market's households, the share the bank can serve: all a channel that buys the whole market reaches to any purpose.
    const marketReach = new Map<number, number>();
    focus.forEach((c0, f) => {
      const j = media.marketOf[c0] as number;
      if (reach[f]?.offices) marketReach.set(j, (marketReach.get(j) ?? 0) + (reach[f]?.households as number));
    });
    focus.forEach((countyId, f) => {
      const k = guest.counties.indexOf(countyId);
      const within = reach[f] as { readonly households: number; readonly offices: boolean; readonly branches: boolean };
      if (k < 0) return;
      const j = media.marketOf[countyId] as number;
      const known = awarenessIn(config, mkt, countyId, j);
      // Brand built beyond what its offices alone make known draws more to the bank here.
      (county.pull as Float64Array)[k] = exp(config.brand.beta * (known.awareness - known.presence));
      if (!within.offices) return;
      const audience = Math.min(1, (marketReach.get(j) ?? 0) / Math.max(1, media.marketHouseholds[j] as number));
      const synergy = 1 + config.brand.synergy * known.awareness;
      const p = indexOf(mkt.priceCounties, countyId);
      MARKETING_CHANNELS.forEach((id, c) => {
        const spec = config.channels[id];
        if (spec.role === 'retention') return;
        const price = p >= 0 ? (mkt.prices[p * C + c] as number) : 1;
        MARKETING_TARGETS.forEach((tid, t) => {
          const fit = spec.fit[tid];
          const cell = c * W + t;
          const stock = mkt.adstock[cell] as number;
          // A loan production office gathers no deposits: an account is won only where the bank has a branch, and only of what it offers.
          if (!(fit > 0) || !(stock > 0) || !offered[t] || ((map.segment[t] as number) >= 0 && !within.branches)) return;
          const spent = work.spend[cell] as number;
          // The working spend lands where this month's spend does, or by reach where nothing is spent this month.
          const share = spent > 0 ? (work.split[f * width + cell] as number) / spent : reachAll > 0 ? within.households / reachAll : 0;
          let rank = 1;
          if (id === 'rateTables') {
            const s = map.segment[t] as number;
            const fam = map.family[t] as number;
            if (s >= 0) {
              const at = (k * S + s) * DEPOSIT_MARKET.length;
              const dispersion = Math.max(dynamics.minDispersion, guest.depositMarket[at + DM.dispersion] as number);
              rank = ranked(config, ((guest.perceivedRate[s] as number) - (guest.depositMarket[at + DM.localRate] as number)) / dispersion);
            } else if (fam >= 0) rank = ranked(config, (familyMarkets[fam] as number) > 0 ? -(familyPosture[fam] as number) / (familyMarkets[fam] as number) : 0);
          }
          const reaching = (share * (spec.targeted ? 1 : audience) * (fatigue[c] as number) * rank) / price;
          const entry = config.targets[tid];
          const most = (entry.saturation * within.households * (map.business[t] ? config.reach.businessesPerHousehold : 1)) / 1000;
          const q=catalog.config.cards;
          const unit=tid==='cards'&&id==='search'?q.search/CENTS/q.clickResponse:
            tid==='cards'&&id==='mail'?spec.unitCost/q.mailResponse:spec.costPerAccount;
          const half = most * unit * entry.costScale;
          let won = fit * most * hill(stock * reaching, half, spec.shape) * synergy;
          if (!(won > 0)) return;
          if(tid==='smallBusiness'&&work.agency?.length){
            const portion=won*catalog.config.agency.mediaShare;
            for(const target of work.agency)target.leads.set(countyId,(target.leads.get(countyId)??0)+portion/work.agency.length);
            won-=portion;
          }
          if(tid==='wealth'&&work.wealth?.length){
            const portion=won*catalog.config.wealth.mediaShare;
            for(const target of work.wealth)target.leads.set(countyId,(target.leads.get(countyId)??0)+portion/work.wealth.length);
            won-=portion;
          }
          if(tid==='wealth'&&work.trust){
            const portion=won*catalog.config.trust.mediaShare/(work.wealth?.length?1-catalog.config.wealth.mediaShare:1);
            const leads=work.trust.leads;
            leads.set(countyId,(leads.get(countyId)??0)+portion);
            won-=portion;
          }
          if(tid==='cards'){
            const leads=work.cardLeads;
            if(!leads)throw Error('Missing card campaign');
            const row=leads.get(countyId)??[];
            row.push({channel:c,applications:won,more:fit*most*hill((stock+0.1*spent/level)*reaching,half,spec.shape)*synergy-won});
            leads.set(countyId,row);
            return;
          }
          // What a tenth more spent this month would win besides: the cost of the next customer.
          if (measure) work.more[t] = (work.more[t] as number) + (tid==='smallBusiness'&&work.agency?.length?1-catalog.config.agency.mediaShare:tid==='wealth'?1-(work.trust?catalog.config.trust.mediaShare:0)-(work.wealth?.length?catalog.config.wealth.mediaShare:0):1)*fit * most * hill((stock + (0.1 * spent) / level) * reaching, half, spec.shape) * synergy - won;
          work.won[c * T + t] = (work.won[c * T + t] as number) + won;
          // What they bring: a holder's accounts at its kind's average balance, or the loans it asks for at a typical loan of its kind.
          const holding = HOLDINGS[map.holding[t] as number] as (typeof HOLDINGS)[number];
          const accounts = won * customers.accountsPerHolder[holding];
          const s = map.segment[t] as number;
          if (s >= 0) {
            (county.deposits as Float64Array)[k * S + s] = (county.deposits[k * S + s] as number) + accounts * (catalog.depositSegments[s]?.averageBalance ?? 0) * prices;
            return;
          }
          const fam = map.family[t] as number;
          if (fam < 0 || !franchise) return;
          let amount = accounts * customers.averageLoan[LOAN_FAMILIES[fam] as (typeof LOAN_FAMILIES)[number]] * prices;
          // Commercial outreach is a single pool. Reserve an equal market
          // slice for financing and deduct it from ordinary business leads.
          if(tid==='commercial'&&leaseMarket>=0){
            const part=amount/(1+Number(familyMarkets[fam]));
            amount-=part;
            (county.loans as Float64Array)[k*M+leaseMarket]=Number(county.loans[k*M+leaseMarket])+part;
            work.leadLoans[leaseMarket]=Number(work.leadLoans[leaseMarket])+part;
          }
          // Spread over the markets of its kind the bank lends in, by what it holds in each here, or evenly.
          let held = 0;
          let open = 0;
          for (let m = 0; m < M; m++) {
            if (franchise.familyOf[m] !== fam || postures[m] === null || postures[m] === undefined) continue;
            held += guest.loans[k * M + m] as number;
            open += 1;
          }
          if (open === 0) return;
          for (let m = 0; m < M; m++) {
            if (franchise.familyOf[m] !== fam || postures[m] === null || postures[m] === undefined) continue;
            const part = held > 0 ? (amount * (guest.loans[k * M + m] as number)) / held : amount / open;
            (county.loans as Float64Array)[k * M + m] = (county.loans[k * M + m] as number) + part;
            work.leadLoans[m] = (work.leadLoans[m] as number) + part;
          }
          work.leadQuality[fam] = (work.leadQuality[fam] as number) + won * spec.leadQuality;
          qualityWeight[fam] = (qualityWeight[fam] as number) + won;
        });
      });
    });
  }
  for (let f = 0; f < F; f++) work.leadQuality[f] = (qualityWeight[f] as number) > 0 ? (work.leadQuality[f] as number) / (qualityWeight[f] as number) : 0;
  work.county = county;
  // Retention: what is spent a month on each customer the bank has, at the config's prices.
  let retained = 0;
  for (let c = 0; c < C; c++) retained += work.spend[c * W + OWN] as number;
  let held = 0;
  for (let k = 0; k < K; k++) held += state.customers.count[k] as number;
  const effect = held > 0 ? hill(retained / level / held, config.retention.half, 1) : 0;
  work.crossSell = 1 + config.retention.crossSell * effect;
  work.attrition = 1 - config.retention.attrition * effect;
  return work;
}

/** What each channel costs in the bank's home counties as it opens, before it has spent anything: a new game's projections price its marketing so. */
export function openingPrices(parts: MarketingParts, state: GameState): void {
  const { catalog, media } = parts;
  const banks = state.industry;
  const guest = state.franchise;
  if (!media || !banks || !guest) return;
  const focus = guest.counties.filter((_, k) => (guest.branches[k] as number) > 0 || (guest.loanOffices[k] as number) > 0 || (guest.limited[k] as number) > 0).sort((a, b) => a - b);
  const priced = new Float64Array(focus.length * C);
  const none = new Float64Array(C);
  focus.forEach((county, f) => mediaPrices(catalog.config.marketing, media, county, (b) => marketingBudget(banks, b), none, 1, priced, f * C));
  state.marketing.priceCounties = Int32Array.from(focus);
  state.marketing.prices = priced;
}

/** The month's marketing paid: what is spent and the creative refreshed on the marketing line, disclosure reviews on the compliance overlay's. Returns cents paid. */
export function payMarketing(catalog: Catalog, state: GameState, work: MarketingMonth, period: number): number {
  const config = catalog.config.marketing;
  let spent = 0;
  for (const value of work.spend) spent += value;
  const marketing = Math.max(0, roundHalfAway((spent + work.refresh) * CENTS));
  const disclosure = Math.max(0, roundHalfAway(work.disclosure * CENTS));
  const account = (line: string) => {
    const found = catalog.config.opex.lines.find((entry) => entry.id === line)?.account;
    if (!found) throw new RangeError(`customers/marketing.json: "${line}" is not an expense line`);
    return found;
  };
  state.marketing.refreshPaid = work.refresh;
  state.marketing.disclosurePaid = work.disclosure;
  const lines: PostingLine[] = [];
  const lease=state.entityBooks?.leases?.find(d=>d.history.at(-1)?.campaign);
  const campaign=lease?.history.at(-1)?.campaign??0;
  const cost=work.cardCosts;
  const split=(id:string,total:number,part:number)=>{
    const cardPart=part;
    if(lease&&id==='marketing'){
      lines.push(debit(account(id),cents(campaign),{line:'business.'+lease.id}));
      part+=campaign;
    }
    for(const w of [...work.wealth??[],...work.agency??[]]){
      const portion=id==='marketing'?w.media:w.disclosure;
      if(portion)lines.push(debit(account(id),cents(portion),{line:'business.'+w.id}));
      part+=portion;
    }
    const target=work.trust;
    const amount=target?(id==='marketing'?target.media:target.disclosure):0;
    if(total>part+amount)lines.push(debit(account(id),cents(total-part-amount)));
    if(target&&amount)lines.push(debit(account(id),cents(amount),{line:'business.'+target.id}));
    if(cardPart&&cost) lines.push(debit(account(id),cents(cardPart),{line:'business.'+cost.id}));
  };
  split('marketing',marketing,cost?.media??0);
  split(config.compliance.line,disclosure,cost?.disclosure??0);
  if (lines.length === 0) return 0;
  let attributable=cost?cost.media+cost.disclosure:0;
  if(cost&&attributable)lines.push(credit(catalog.roles.cash,cents(attributable),{line:'business.'+cost.id}));
  for(const w of [...work.wealth??[],...work.agency??[]]){
    const portion=w.media+w.disclosure;
    if(portion)lines.push(credit(catalog.roles.cash,cents(portion),{line:'business.'+w.id}));
    attributable+=portion;
  }
  if(lease&&campaign){
    lines.push(credit(catalog.roles.cash,cents(campaign),{line:'business.'+lease.id}));
    attributable+=campaign;
  }
  const tagged=work.trust?work.trust.media+work.trust.disclosure:0;
  if(work.trust&&tagged)lines.push(credit(catalog.roles.cash,cents(tagged),{line:'business.'+work.trust.id}));
  if(marketing+disclosure>attributable+tagged)lines.push(credit(catalog.roles.cash,cents(marketing+disclosure-attributable-tagged)));
  post(catalog.chart, state.bank.ledger, { period, phase: 'opex', source: 'marketing.paid', lines });
  return marketing + disclosure;
}

/** Keeps `list` (ascending) with `value` in it: returns its position, and whether it was added. */
function placed(list: Int32Array, value: number): { readonly at: number; readonly added: boolean } {
  const found = indexOf(list, value);
  if (found >= 0) return { at: found, added: false };
  let at = 0;
  while (at < list.length && (list[at] as number) < value) at++;
  return { at, added: true };
}

const insertInt = (list: Int32Array, at: number, value: number): Int32Array => {
  const out = new Int32Array(list.length + 1);
  out.set(list.subarray(0, at), 0);
  out[at] = value;
  out.set(list.subarray(at), at + 1);
  return out;
};
const insertFloat = (list: Float64Array, at: number, value: number): Float64Array => {
  const out = new Float64Array(list.length + 1);
  out.set(list.subarray(0, at), 0);
  out[at] = value;
  out.set(list.subarray(at), at + 1);
  return out;
};

/** What the month's end reads beyond the month's marketing: the bank's customers by kind × holding who came new to it this month. */
export interface MarketingClose {
  readonly fresh: ArrayLike<number>;
  /** A generator for the noise of what the bank observes; none in a projection, which observes what was. */
  readonly rng: Rng | null;
  /** False in a forecast, which reads none of what the bank sees nor the compliance overlay (examiners' findings come of exams in the game alone): only what later months read is kept, the brand and the creative's age. */
  readonly measure?: boolean;
}

/**
 * The month's end: what the bank saw of its results, by last touch and with noise; twelve months of
 * them by target; each brand stock moved; creative aged; and the compliance overlay measured.
 * Returns the alerts it calls for.
 */
export function closeMarketingMonth(parts: MarketingParts, state: GameState, work: MarketingMonth, month: number, close: MarketingClose): Alert[] {
  const { catalog } = parts;
  const config = catalog.config.marketing;
  const mkt = state.marketing;
  const map = targetMap(catalog);
  const H = HOLDINGS.length;
  const level = costLevel(catalog, month);
  if (close.measure === false) {
    ageCreative(work, mkt);
    stepBrand(parts, state, work, level);
    return [];
  }
  mkt.spend.set(work.spend);
  mkt.won.set(work.won);
  mkt.marginal.set(work.more);
  // Those who came of themselves: the new customers of each target's kind and holding that marketing did not win.
  for (let t = 0; t < T; t++) {
    let won = 0;
    for (let c = 0; c < C; c++) won += work.won[c * T + t] as number;
    if(t===cardTarget){
      const h=state.entityBooks?.services?.desks.findLast(d=>d.pool==='cards')?.history.at(-1);
      mkt.organic[t]=h?.issuing?.organic??h?.cards?.organic??0;
      continue;
    }
    mkt.organic[t] = Math.max(0, (close.fresh[(map.kind[t] as number) * H + (map.holding[t] as number)] as number) - won);
  }
  // Last touch: each customer credited to the channels that won them, the bottom of the funnel over-credited; the performance channels claim some who came of themselves.
  const { measurement } = config;
  let performance = 0;
  let total = 0;
  MARKETING_CHANNELS.forEach((id, c) => {
    for (let t = 0; t < T; t++) {
      total += work.spend[c * W + t] as number;
      if (config.channels[id].role === 'performance') performance += work.spend[c * W + t] as number;
    }
  });
  const performanceShare = total > 0 ? performance / total : 0;
  const sharper = technologyEffects(catalog, state.technology).measurement;
  for (let t = 0; t < T; t++) {
    let won = 0;
    let credit = 0;
    let performed = 0;
    MARKETING_CHANNELS.forEach((id, c) => {
      won += work.won[c * T + t] as number;
      credit += (work.won[c * T + t] as number) * measurement.lastTouch[config.channels[id].role];
      if (config.channels[id].role === 'performance') performed += work.spend[c * W + t] as number;
    });
    const claimed = measurement.organicClaim * performanceShare * (mkt.organic[t] as number);
    MARKETING_CHANNELS.forEach((id, c) => {
      const own = work.won[c * T + t] as number;
      const spec = config.channels[id];
      let seen = credit > 0 ? (won * own * measurement.lastTouch[spec.role]) / credit : 0;
      if (spec.role === 'performance' && performed > 0) seen += (claimed * (work.spend[c * W + t] as number)) / performed;
      // What the bank sees is drawn about it in a game, closer with a data warehouse (`technology.ts`); a projection sees what was.
      const noise = close.rng && seen > 0 ? Math.max(0, 1 + measurement.noise * sharper * close.rng.normal()) : 1;
      mkt.observed[c * T + t] = seen * noise;
    });
  }
  // Twelve months by target.
  const slot = mkt.at;
  for (let t = 0; t < T; t++) {
    let spent = 0;
    let won = 0;
    let seen = 0;
    for (let c = 0; c < C; c++) {
      spent += work.spend[c * W + t] as number;
      won += work.won[c * T + t] as number;
      seen += mkt.observed[c * T + t] as number;
    }
    mkt.yearSpend[t * MONTHS_PER_YEAR + slot] = spent;
    mkt.yearWon[t * MONTHS_PER_YEAR + slot] = won;
    mkt.yearObserved[t * MONTHS_PER_YEAR + slot] = seen;
    mkt.yearOrganic[t * MONTHS_PER_YEAR + slot] = mkt.organic[t] as number;
  }
  mkt.at = (slot + 1) % MONTHS_PER_YEAR;
  mkt.months = Math.min(MONTHS_PER_YEAR, mkt.months + 1);
  ageCreative(work, mkt);
  stepBrand(parts, state, work, level);
  return measureOverlay(parts, state, work, month);
}

/** Creative ages where it ran. */
function ageCreative(work: MarketingMonth, mkt: MarketingState): void {
  for (let c = 0; c < C; c++) {
    let spent = 0;
    for (let w = 0; w < W; w++) spent += work.spend[c * W + w] as number;
    if (spent > 0) mkt.creative[c] = (mkt.creative[c] as number) + 1;
  }
}

/** Every brand stock moves toward what holds it up by the decay (11 §4.3): the counties', the media markets' and the nation's. */
function stepBrand(parts: MarketingParts, state: GameState, work: MarketingMonth, level: number): void {
  const { catalog, media } = parts;
  const config = catalog.config.marketing;
  const brand = config.brand;
  const mkt = state.marketing;
  const guest = state.franchise;
  const width = C * W;
  if (media && guest) {
    // The focus joins the counties and markets kept.
    for (const county of work.focus) {
      const found = placed(mkt.brandCounties, county);
      if (found.added) {
        mkt.brandCounties = insertInt(mkt.brandCounties, found.at, county);
        mkt.brandMarketOf = insertInt(mkt.brandMarketOf, found.at, media.marketOf[county] as number);
        mkt.brandCounty = insertFloat(mkt.brandCounty, found.at, 0);
        mkt.brandPresence = insertFloat(mkt.brandPresence, found.at, 0);
      }
      const market = media.marketOf[county] as number;
      const there = placed(mkt.brandMarkets, market);
      if (there.added) {
        mkt.brandMarkets = insertInt(mkt.brandMarkets, there.at, market);
        mkt.brandMarket = insertFloat(mkt.brandMarket, there.at, 0);
      }
    }
    const satisfied = Math.max(-brand.presenceMost, Math.min(brand.presenceMost, brand.perSatisfactionPoint * ((state.satisfaction.score[0] as number) - catalog.config.satisfaction.neutral)));
    const entrant = catalog.config.marketDynamics.entrant;
    mkt.brandCounties.forEach((county, i) => {
      const k = guest.counties.indexOf(county);
      const weight = k >= 0 ? officeWeight(entrant, guest.branches[k] as number, (guest.loanOffices[k] as number) + (guest.limited[k] as number)) : 0;
      const presence = Math.min(brand.presenceMost, brand.perOffice * weight);
      // Presence channels spent in the county, for each of its households.
      const f = work.focus.indexOf(county);
      let local = 0;
      if (f >= 0)
        MARKETING_CHANNELS.forEach((id, c) => {
          const spec = config.channels[id];
          if (spec.role !== 'presence') return;
          for (let w = 0; w < W; w++) local += (work.split[f * width + c * W + w] as number) * spec.brand;
        });
      const people = Math.max(1, media.households[county] as number);
      const community = brand.communityMost * hill(local / level / people, brand.communityHalf, 1);
      const held = weight > 0 ? Math.min(1, Math.max(0, presence + community + satisfied)) : Math.min(1, Math.max(0, community));
      mkt.brandCounty[i] = (mkt.brandCounty[i] as number) * (1 - brand.decay) + brand.decay * held;
      mkt.brandPresence[i] = (mkt.brandPresence[i] as number) * (1 - brand.decay) + brand.decay * presence;
    });
    mkt.brandMarkets.forEach((market, i) => {
      let spent = 0;
      work.focus.forEach((county, f) => {
        if (media.marketOf[county] !== market) return;
        MARKETING_CHANNELS.forEach((id, c) => {
          const spec = config.channels[id];
          if (spec.role === 'presence') return;
          for (let w = 0; w < W; w++) spent += (work.split[f * width + c * W + w] as number) * spec.brand;
        });
      });
      const held = brand.marketMost * hill(spent / level / Math.max(1, media.marketHouseholds[market] as number), brand.marketHalf, 1);
      mkt.brandMarket[i] = (mkt.brandMarket[i] as number) * (1 - brand.decay) + brand.decay * held;
    });
  }
  const assets = totalAssets(catalog, state.bank.ledger.balances) / CENTS / level;
  mkt.national = mkt.national * (1 - brand.decay) + brand.decay * brand.nationalMost * (assets > 0 ? assets / (assets + brand.nationalHalf) : 0);
}

/** The compliance overlay (11 §4.6): lending marketing's reach into low- and moderate-income counties against the area's, and teasers. */
function measureOverlay(parts: MarketingParts, state: GameState, work: MarketingMonth, month: number): Alert[] {
  const { catalog, incomeAreas } = parts;
  const config = catalog.config.marketing;
  const mkt = state.marketing;
  const map = targetMap(catalog);
  const guest = state.franchise;
  const areas = catalog.config.cra.areas;
  const width = C * W;
  let lending = 0;
  let reaching = 0;
  work.focus.forEach((county, f) => {
    let spent = 0;
    for (let c = 0; c < C; c++) for (let t = 0; t < T; t++) if (t===cardTarget || (map.family[t] as number) >= 0) spent += work.split[f * width + c * W + t] as number;
    lending += spent;
    reaching += spent * countyLowModerate(areas, incomeAreas, county);
  });
  // The assessment area: the counties of the bank's branches, by households.
  let households = 0;
  let lowModerate = 0;
  if (guest)
    guest.counties.forEach((county, k) => {
      if (!((guest.branches[k] as number) + (guest.limited[k] as number) > 0)) return;
      const weight = countyHouseholds(incomeAreas, county);
      households += weight;
      lowModerate += weight * countyLowModerate(areas, incomeAreas, county);
    });
  const area = households > 0 ? lowModerate / households : 0;
  mkt.lowModerate = lending > 0 && area > 0 ? reaching / lending / area : 1;
  let spent = 0;
  let teasing = 0;
  MARKETING_CHANNELS.forEach((id, c) => {
    for (let w = 0; w < W; w++) {
      spent += work.spend[c * W + w] as number;
      teasing += (work.spend[c * W + w] as number) * config.channels[id].udaap;
    }
  });
  mkt.teaser = spent > 0 ? teasing / spent : 0;
  const flagged = lending > 0 && mkt.lowModerate < config.compliance.lowModerateShare;
  const alerts: Alert[] = [];
  if (flagged && !mkt.flagged) alerts.push({ kind: 'marketingFairLending', severity: 'amber', month, ratio: mkt.lowModerate });
  mkt.flagged = flagged;
  mkt.odds = 1 + config.compliance.udaapOdds * mkt.teaser + (flagged ? config.compliance.fairLendingOdds : 0);
  return alerts;
}

// ---- Read model ----

/** Read model for Marketing > Overview, Budget planner, Campaigns, Brand and Results (19 §3). Dollars of today; a month's figures as they were. */
export interface MarketingView {
  readonly mode: PlayerDecisions['marketing']['mode'];
  readonly budget: number;
  readonly emphasis: PlayerDecisions['marketing']['emphasis'];
  readonly focus: readonly number[];
  readonly lines: readonly MarketingLine[];
  /** Last month's spend a year, dollars, and as a share of assets; the peers' marketing over assets (median and quartiles) where the other banks are in the game. */
  readonly spentYear: number;
  readonly spentShare: number;
  readonly peers: { readonly p25: number; readonly median: number; readonly p75: number } | null;
  /** By channel: last month's spend, its role, its fatigue and the price of a unit in each county of the focus. */
  readonly channels: readonly { readonly id: MarketingChannel; readonly role: string; readonly spent: number; readonly working: number; readonly fatigue: number; readonly monthsRunning: number; readonly prices: readonly { readonly county: number; readonly index: number; readonly unitCost: number }[] }[];
  /**
   * By target: last month's spend and customers won; over the last twelve months the cost to win a customer, true and as observed
   * (last touch, with noise), at the margin, those who came of themselves and marketing's lift over them; what a customer of its kind
   * is worth and the months its margin takes to pay back what it cost to win.
   */
  readonly targets: readonly {
    readonly id: MarketingTarget;
    readonly spent: number;
    readonly won: number;
    readonly observed: number;
    readonly yearSpent: number;
    readonly yearWon: number;
    readonly yearObserved: number;
    readonly yearOrganic: number;
    readonly cac: number | null;
    readonly observedCac: number | null;
    readonly marginalCac: number | null;
    readonly lift: number | null;
    readonly value: number | null;
    readonly paybackMonths: number | null;
    /** The months its margin takes to pay back what a customer cost to win, as measured by last touch: what the bank sees without the true incremental view. */
    readonly observedPaybackMonths: number | null;
  }[];
  /** Cell by cell: channel × target, last month's spend, customers won and observed. */
  readonly cells: readonly { readonly channel: MarketingChannel; readonly target: MarketingTarget; readonly spent: number; readonly won: number; readonly observed: number }[];
  /** Brand: each county's awareness, what the offices alone make known, its media market's and the nation's. */
  readonly brand: { readonly counties: readonly { readonly county: number; readonly awareness: number; readonly presence: number; readonly local: number; readonly market: number }[]; readonly national: number };
  /** Retention: last month's spend for each customer, and what it multiplies cross-sell and how fast customers leave by. */
  readonly retention: { readonly perCustomer: number; readonly crossSell: number; readonly attrition: number };
  /** The compliance overlay: disclosure reviews last month, lending marketing's reach into low- and moderate-income counties against the area's, the share on teasers, whether fair lending is flagged and what multiplies the consumer program's odds of a finding. */
  readonly compliance: { readonly disclosure: number; readonly lowModerate: number; readonly teaser: number; readonly flagged: boolean; readonly odds: number };
  readonly refresh: number;
  /**
   * The true incremental view (11 §4.5): by target, the customers marketing truly won and those who came of themselves, over the last
   * twelve months, the cost to win one, at the margin and marketing's lift; null until the bank's data warehouse is live (`technology.ts`).
   */
  readonly incremental: { readonly targets: readonly { readonly id: MarketingTarget; readonly won: number; readonly yearWon: number; readonly yearOrganic: number; readonly cac: number | null; readonly marginalCac: number | null; readonly lift: number | null }[] } | null;
}

/** What a customer of each kind is worth over the years it stays, and its margin a month, from the customers' read model; null where the bank has none. */
export interface KindValues {
  readonly value: readonly (number | null)[];
  readonly margin: readonly (number | null)[];
}

export function marketingView(parts: MarketingParts, state: GameState, values: KindValues, peers: MarketingView['peers']): MarketingView {
  const { catalog } = parts;
  const config = catalog.config.marketing;
  const mkt = state.marketing;
  const decided = state.decisions ?? state.settings;
  const map = targetMap(catalog);
  const month = state.meta.monthIndex;
  const level = costLevel(catalog, Math.max(0, month - 1));
  const sum = (list: Float64Array, t: number) => {
    let total = 0;
    for (let m = 0; m < MONTHS_PER_YEAR; m++) total += list[t * MONTHS_PER_YEAR + m] as number;
    return total;
  };
  let spent = 0;
  for (const value of mkt.spend) spent += value;
  const assets = totalAssets(catalog, state.bank.ledger.balances) / CENTS;
  let customers = 0;
  for (let k = 0; k < K; k++) customers += state.customers.count[k] as number;
  let retained = 0;
  for (let c = 0; c < C; c++) retained += mkt.spend[c * W + OWN] as number;
  const perCustomer = customers > 0 ? retained / customers : 0;
  const effect = customers > 0 ? hill(perCustomer / level, config.retention.half, 1) : 0;
  const targets = MARKETING_TARGETS.map((id, t) => {
    let won = 0;
    let observed = 0;
    let monthSpent = 0;
    for (let c = 0; c < C; c++) {
      won += mkt.won[c * T + t] as number;
      observed += mkt.observed[c * T + t] as number;
      monthSpent += mkt.spend[c * W + t] as number;
    }
    const yearSpent = sum(mkt.yearSpend, t);
    const yearWon = sum(mkt.yearWon, t);
    const yearObserved = sum(mkt.yearObserved, t);
    const yearOrganic = sum(mkt.yearOrganic, t);
    const cac = yearWon > 0 ? yearSpent / yearWon : null;
    const kind = map.kind[t] as number;
    const value = values.value[kind] ?? null;
    const margin = values.margin[kind] ?? null;
    return {
      id,
      spent: monthSpent,
      won,
      observed,
      yearSpent,
      yearWon,
      yearObserved,
      yearOrganic,
      cac,
      observedCac: yearObserved > 0 ? yearSpent / yearObserved : null,
      marginalCac: (mkt.marginal[t] as number) > 0 ? (0.1 * monthSpent) / (mkt.marginal[t] as number) : null,
      lift: yearOrganic > 0 ? yearWon / yearOrganic : null,
      value,
      paybackMonths: cac !== null && margin !== null && margin > 0 ? cac / (margin / MONTHS_PER_YEAR) : null,
      observedPaybackMonths: yearObserved > 0 && margin !== null && margin > 0 ? yearSpent / yearObserved / (margin / MONTHS_PER_YEAR) : null,
    };
  });
  return {
    mode: decided.marketing.mode,
    budget: decided.marketing.budget,
    emphasis: decided.marketing.emphasis,
    focus: [...decided.marketing.focus],
    lines: decided.marketing.lines.map((line) => ({ ...line })),
    spentYear: spent * MONTHS_PER_YEAR,
    spentShare: assets > 0 ? (spent * MONTHS_PER_YEAR) / assets : 0,
    peers,
    channels: MARKETING_CHANNELS.map((id, c) => {
      const spec = config.channels[id];
      let own = 0;
      let working = 0;
      for (let w = 0; w < W; w++) {
        own += mkt.spend[c * W + w] as number;
        working += mkt.adstock[c * W + w] as number;
      }
      return {
        id,
        role: spec.role,
        spent: own,
        working: working * level,
        fatigue: Math.max(config.fatigue.least, 1 - config.fatigue.perMonth * (mkt.creative[c] as number)),
        monthsRunning: mkt.creative[c] as number,
        prices: Array.from(mkt.priceCounties, (county, p) => ({ county, index: mkt.prices[p * C + c] as number, unitCost: spec.unitCost * level * (mkt.prices[p * C + c] as number) })),
      };
    }),
    targets,
    cells: MARKETING_CHANNELS.flatMap((channel, c) => MARKETING_TARGETS.flatMap((target, t) => ((mkt.spend[c * W + t] as number) > 0 || (mkt.won[c * T + t] as number) > 0 ? [{ channel, target, spent: mkt.spend[c * W + t] as number, won: mkt.won[c * T + t] as number, observed: mkt.observed[c * T + t] as number }] : []))),
    brand: {
      counties: Array.from(mkt.brandCounties, (county, i) => {
        const market = mkt.brandMarketOf[i] as number;
        const j = indexOf(mkt.brandMarkets, market);
        return { county, awareness: awarenessIn(config, mkt, county, market).awareness, presence: mkt.brandPresence[i] as number, local: mkt.brandCounty[i] as number, market: j >= 0 ? (mkt.brandMarket[j] as number) : 0 };
      }),
      national: mkt.national,
    },
    retention: { perCustomer, crossSell: 1 + config.retention.crossSell * effect, attrition: 1 - config.retention.attrition * effect },
    compliance: { disclosure: mkt.disclosurePaid, lowModerate: mkt.lowModerate, teaser: mkt.teaser, flagged: mkt.flagged, odds: mkt.odds },
    refresh: mkt.refreshPaid,
    incremental: technologyEffects(catalog, state.technology).incremental ? { targets: targets.map(({ id, won, yearWon, yearOrganic, cac, marginalCac, lift }) => ({ id, won, yearWon, yearOrganic, cac, marginalCac, lift })) } : null,
  };
}

