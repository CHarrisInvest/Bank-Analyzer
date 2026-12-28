import { issuingDesk } from '../businesses/card-desks';
import {merchantAppeal} from '../businesses/merchant';
import {treasuryEffect} from '../businesses/treasury';
/**
 * Customer satisfaction (11_customers_satisfaction_marketing.md §2; OWNER_DECISIONS.md 7.P4): two
 * scores of the player's bank, retail and commercial, from 0 to 100. Each month end every driver
 * is measured against the bank's market (its rates and fees against its counties' banks, its
 * features, how well its customer-facing staff keep up, its offices against the average bank's,
 * its customers' relationships, incidents still fading, its standing in its community), the
 * target is the neutral 65 plus what they add, and the score closes a share of its gap to the
 * target, faster falling than rising. A shock (an enforcement action made public, a civil money
 * penalty, a run, an operational incident) lands on the score at once and on the target as an incident that fades.
 *
 * What a score does is read where the bank's customers are: how fast their money leaves and how
 * hard a rate gap speeds it, the bank's pull on new money and loans (05 §5's β_sat), the pace of
 * cross-sell, loans paid off to refinance elsewhere, a run's severity and complaints. Crossing a
 * threshold is told (11 §2.3).
 *
 * The other banks' scores are a change from where each stood at the start, moved by what can be
 * seen of them (`stepOtherBanks`): a public action and a run, fading. A county at rest keeps its
 * shares, and a replay of the banks' past moves nothing.
 */
import { CRA_RATINGS, CUSTOMER_KINDS, ENFORCEMENT_ACTIONS, SATISFACTION_DRIVERS, SATISFACTION_SCORES, STAFFED_FUNCTIONS, type FeeSchedule, type SatisfactionConfig, type SatisfactionDriver, type SatisfactionShock } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { DepositBook } from '../bank/deposit-book';
import { featureFraud, feeEffects, type FeeEffects } from '../bank/fees';
import { along } from '../core/curve';
import { surveyedDepositRate } from '../bank/demand';
import { exp, log } from '../core/dmath';
import { MONTHS_PER_YEAR } from '../core/time';
import { ACTION_UNSEEN, type IndustryState } from '../industry/state';
import { DEPOSIT_MARKET, depositOffices, DM, officeWeight, type Guest } from '../markets/guest';
import { BANK, type MarketModel } from '../markets/model';
import { craRatingsFrom } from '../bank/cra';
import { brandBeyond } from './marketing';
import { atmSites, openWorth } from './premises';
import { shutOffices } from '../shocks/offices';
import { technologyEffects, tierOf } from './technology';
import type { PlayerDecisions } from './decisions';
import type { Alert, GameState } from './state';

const R = SATISFACTION_SCORES.length;
const D = SATISFACTION_DRIVERS.length;
const RETAIL = 0;
const COMMERCIAL = 1;
const DRIVER = Object.fromEntries(SATISFACTION_DRIVERS.map((id, i) => [id, i])) as Record<SatisfactionDriver, number>;
const BRANCHES = STAFFED_FUNCTIONS.indexOf('branches');
const OPERATIONS = STAFFED_FUNCTIONS.indexOf('operations');
const CENTS = 100;
const FORMAL = ENFORCEMENT_ACTIONS.indexOf('formal');
const CONSENT = ENFORCEMENT_ACTIONS.indexOf('consent');

export interface SatisfactionState {
  /** By score (`SATISFACTION_SCORES`): the score at the last month end, and the target it moves toward. */
  score: Float64Array;
  target: Float64Array;
  /** Score × driver (`SATISFACTION_DRIVERS`): what each driver added to the target, points. */
  drivers: Float64Array;
  /** By score: what incidents still take from the target, points (below zero), fading each month. */
  incidents: Float64Array;
  /** By score: where the player was last told it stood: 0 at ease, 1 under the threshold where customers start to leave, 2 under the one where they flee. */
  band: Uint8Array;
  /** Score × month: the scores of the last twelve month ends; `at` is the slot the next takes, `months` how many are kept. */
  history: Float64Array;
  at: number;
  months: number;
}

export function createSatisfactionState(config: SatisfactionConfig): SatisfactionState {
  return { score: new Float64Array(R).fill(config.start), target: new Float64Array(R).fill(config.start), drivers: new Float64Array(R * D), incidents: new Float64Array(R), band: new Uint8Array(R), history: new Float64Array(R * MONTHS_PER_YEAR), at: 0, months: 0 };
}

export function satisfactionStateProblem(state: SatisfactionState | undefined): string | null {
  if (!state || typeof state !== 'object') return 'this save keeps no record of customer satisfaction';
  const sized = (list: unknown, length: number) => list instanceof Float64Array && list.length === length && list.every((value) => Number.isFinite(value));
  if (!sized(state.score, R) || !sized(state.target, R) || !sized(state.drivers, R * D) || !sized(state.incidents, R) || !sized(state.history, R * MONTHS_PER_YEAR) || !(state.band instanceof Uint8Array) || state.band.length !== R) return 'this save was made with satisfaction of another shape';
  if (!Number.isInteger(state.at) || state.at < 0 || state.at >= MONTHS_PER_YEAR || !Number.isInteger(state.months) || state.months < 0 || state.months > MONTHS_PER_YEAR) return 'the bank’s record of satisfaction is not valid';
  if (!state.score.every((value) => value >= 0 && value <= 100)) return 'the bank’s record of satisfaction is not valid';
  return null;
}

/** How the catalog's segments, kinds of customer and kinds of loan meet the two scores. Derived once per catalog. */
interface ScoreMap {
  /** By kind of customer (`CUSTOMER_KINDS`), by deposit segment (-1 for wholesale money), and by kind of loan of the catalog: the score. */
  readonly ofKind: Int32Array;
  readonly ofSegment: Int32Array;
  readonly ofFamily: Int32Array;
}
const maps = new WeakMap<Catalog, ScoreMap>();

export function scoreMap(catalog: Catalog): ScoreMap {
  const known = maps.get(catalog);
  if (known) return known;
  const config = catalog.config.satisfaction;
  const ofKind = Int32Array.from(CUSTOMER_KINDS, (kind) => (config.scores.retail.includes(kind) ? RETAIL : COMMERCIAL));
  const ofSegment = new Int32Array(catalog.depositSegments.length).fill(-1);
  CUSTOMER_KINDS.forEach((kind, c) => {
    for (const id of Object.values(catalog.config.customers.kinds[kind].segments)) {
      const s = catalog.depositSegments.findIndex((segment) => segment.id === id);
      if (s >= 0) ofSegment[s] = ofKind[c] as number;
    }
  });
  const ofFamily = Int32Array.from(catalog.families, (family) => (config.loans[family] === 'retail' ? RETAIL : COMMERCIAL));
  const made = { ofKind, ofSegment, ofFamily };
  maps.set(catalog, made);
  return made;
}

// ---- What a score does ----

/** What multiplies how fast a score's customers' money leaves: 1 at the neutral score. */
export function retentionEffect(config: SatisfactionConfig, score: number): number {
  return along(config.effects.retention, score);
}

/** What multiplies the bank's pull on new money and loans: e to β for each ten points over the neutral score (05 §5). */
export function attractionEffect(config: SatisfactionConfig, score: number): number {
  return exp((config.effects.beta * (score - config.neutral)) / 10);
}

const reach = (config: SatisfactionConfig, score: number): number => Math.min(1, Math.max(-1, (score - config.neutral) / config.effects.span));

/** What multiplies the pace of selling to the score's customers: up to 40% either way. */
export function crossSellEffect(config: SatisfactionConfig, score: number): number {
  return 1 + config.effects.crossSell * reach(config, score);
}

/** What multiplies how hard a rate gap speeds the leaving of the score's customers' money: softer as they are happier. */
export function sensitivityEffect(config: SatisfactionConfig, score: number): number {
  return 1 - config.effects.sensitivity * reach(config, score);
}

/** What multiplies the pace at which the score's borrowers pay their loans off: part of what it does to deposits. */
export function loanRetentionEffect(config: SatisfactionConfig, score: number): number {
  return 1 + config.effects.loanShare * (retentionEffect(config, score) - 1);
}

/** What multiplies a run's severity on the bank, by its retail score. */
export function runEffect(config: SatisfactionConfig, score: number): number {
  return along(config.effects.run, score);
}

/** Complaints to the CFPB a year for each 1,000 checking accounts. */
export function complaintsAt(config: SatisfactionConfig, score: number): number {
  return config.effects.complaints.atNeutral * exp(config.effects.complaints.perPoint * Math.max(0, config.neutral - score));
}

/** By deposit segment: what a score multiplies, from the player's scores. */
export interface SegmentSatisfaction {
  readonly attrition: Float64Array;
  readonly sensitivity: Float64Array;
  readonly appeal: Float64Array;
}

export function segmentSatisfaction(catalog: Catalog, state: SatisfactionState, out?: SegmentSatisfaction): SegmentSatisfaction {
  const config = catalog.config.satisfaction;
  const S = catalog.depositSegments.length;
  const made = out ?? { attrition: new Float64Array(S), sensitivity: new Float64Array(S), appeal: new Float64Array(S) };
  const { ofSegment } = scoreMap(catalog);
  for (let s = 0; s < S; s++) {
    const r = ofSegment[s] as number;
    const score = r >= 0 ? (state.score[r] as number) : config.neutral;
    made.attrition[s] = retentionEffect(config, score);
    made.sensitivity[s] = sensitivityEffect(config, score);
    made.appeal[s] = attractionEffect(config, score);
  }
  return made;
}

/** By loan market of the franchise (`familyOf`, the kind of loan of each): what the bank's satisfaction multiplies its pull on borrowers by. */
export function loanAppeal(catalog: Catalog, state: SatisfactionState, familyOf: ArrayLike<number>): Float64Array {
  const config = catalog.config.satisfaction;
  const { ofFamily } = scoreMap(catalog);
  return Float64Array.from({ length: familyOf.length }, (_, m) => {
    const f = familyOf[m] as number;
    return f >= 0 ? attractionEffect(config, state.score[ofFamily[f] as number] as number) : 1;
  });
}

/** By loan product of the catalog: what the bank's satisfaction multiplies the pace at which its borrowers pay their loans off by; 1 for a partner's loans and parts bought, whose borrowers are not its customers. */
export function loanRetention(catalog: Catalog, state: SatisfactionState): Float64Array {
  const config = catalog.config.satisfaction;
  const { ofFamily } = scoreMap(catalog);
  return Float64Array.from(catalog.loans, (product, i) => {
    if (product.offered.through !== 'lending' && product.offered.through !== 'business') return 1;
    return loanRetentionEffect(config, state.score[ofFamily[catalog.loanFamily[i] as number] as number] as number);
  });
}

// ---- Shocks ----

/** A shock lands at once on both scores, and stays on their targets as an incident that fades. */
export function shockSatisfaction(catalog: Catalog, state: SatisfactionState, shock: SatisfactionShock): void {
  const points = catalog.config.satisfaction.drivers.incidents.shocks[shock];
  shockSatisfactionBy(catalog, state, points, points);
}

/** A shock of so many points on the retail score and on the commercial (an operational incident's, `game/incidents.ts`): at once, and on the targets as an incident that fades. */
export function shockSatisfactionBy(catalog: Catalog, state: SatisfactionState, retail: number, commercial: number): void {
  const { incidents } = catalog.config.satisfaction.drivers;
  for (let r = 0; r < R; r++) {
    const points = r === RETAIL ? retail : commercial;
    state.score[r] = Math.max(0, (state.score[r] as number) - points);
    state.incidents[r] = Math.max(incidents.least, (state.incidents[r] as number) - points);
  }
}

// ---- The drivers ----

/** What a month's targets are measured with, beyond the state. */
export interface SatisfactionInputs {
  /** By family, the fee schedule in force; by feature, true where it is bought. */
  readonly schedules: readonly FeeSchedule[];
  readonly features: readonly boolean[];
  /** The outreach and community development levels in force (1 the standard). */
  readonly reinvestment: { readonly outreach: number; readonly development: number };
  /** Months the bank has been open. */
  readonly monthsOpen: number;
}

const officeMaps = new WeakMap<MarketModel, Float64Array>();
/** By county: what the average bank's offices there are worth, as a newcomer's are measured. */
function averageOffices(catalog: Catalog, model: MarketModel): Float64Array {
  const known = officeMaps.get(model);
  if (known) return known;
  const entrant = catalog.config.marketDynamics.entrant;
  const total = new Float64Array(model.counties);
  const banks = new Float64Array(model.counties);
  for (let h = 0; h < model.holders; h++) {
    if (model.holderKind[h] !== BANK) continue;
    const weight = officeWeight(entrant, model.fullService[h] as number, model.limited[h] as number);
    if (!(weight > 0)) continue;
    const county = model.holderCounty[h] as number;
    total[county] = (total[county] as number) + weight;
    banks[county] = (banks[county] as number) + 1;
  }
  const made = Float64Array.from(total, (sum, county) => ((banks[county] as number) > 0 ? sum / (banks[county] as number) : 0));
  officeMaps.set(model, made);
  return made;
}

/** By segment: how far the rate the bank's customers take it to pay stands from their market's, in dispersions; the bank's balances in each, dollars. */
function ratePositions(catalog: Catalog, guest: Guest | null, book: DepositBook, state: GameState, positions: Float64Array, weights: Float64Array): void {
  const S = catalog.depositSegments.length;
  positions.fill(0);
  weights.fill(0);
  const d = catalog.config.marketDynamics.deposits;
  if (guest) {
    // The guest keeps its counties by the markets' segments.
    const G = catalog.marketSegments;
    const at = (k: number, s: number) => (k * G + s) * DEPOSIT_MARKET.length;
    guest.counties.forEach((_, k) => {
      for (let s = 0; s < G; s++) {
        const held = guest.deposits[k * G + s] as number;
        if (!(held > 0)) continue;
        const market = guest.depositMarket;
        const dispersion = Math.max(d.minDispersion, market[at(k, s) + DM.dispersion] as number);
        const gap = ((guest.perceivedRate[s] as number) - (market[at(k, s) + DM.localRate] as number)) / dispersion;
        positions[s] = (positions[s] as number) + held * Math.min(d.maxGapDispersions, Math.max(-d.maxGapDispersions, gap));
        weights[s] = (weights[s] as number) + held;
      }
    });
  } else {
    // A bank in no county market: each product's rate against the market's for its kind.
    catalog.deposits.forEach((_, i) => {
      if (catalog.depositFunding[i]) return;
      const gap = ((book.rate[i] as number) + (book.paidAdd[i] as number) - surveyedDepositRate(catalog, state.rates, i, null)) / d.minDispersion;
      for (let s = 0; s < catalog.marketSegments; s++) {
        const held = (book.segmentBalance[i * S + s] as number) / CENTS;
        if (!(held > 0) || catalog.deposits[i]?.type === 'nib') continue;
        positions[s] = (positions[s] as number) + held * Math.min(d.maxGapDispersions, Math.max(-d.maxGapDispersions, gap));
        weights[s] = (weights[s] as number) + held;
      }
    });
  }
  for (let s = 0; s < S; s++) if ((weights[s] as number) > 0) positions[s] = (positions[s] as number) / (weights[s] as number);
}

const clamp = (value: number, least: number, most: number) => Math.min(most, Math.max(least, value));

/** A score's target from what its drivers add: the neutral score plus the points, half of what is past the most counted in full, within 0 and 100 (11 §2.1). */
export function targetFrom(config: SatisfactionConfig, points: number): number {
  const counted = points > config.mostInFull ? config.mostInFull + (points - config.mostInFull) * config.keepPastMost : points;
  return clamp(config.neutral + counted, 0, 100);
}

/**
 * Measures every driver of both scores from the bank as the month ends, and sets each target:
 * the neutral score plus what the drivers add, half of what is past the most counted in full,
 * within 0 and 100. `fees` is what the month's schedules did (`feeEffects`).
 */
export function measureSatisfaction(catalog: Catalog, markets: MarketModel | null, state: GameState, inputs: SatisfactionInputs, fees: FeeEffects): void {
  const config = catalog.config.satisfaction;
  const sat = state.satisfaction;
  const { drivers } = config;
  const map = scoreMap(catalog);
  const S = catalog.depositSegments.length;
  const guest = state.franchise;
  const book = state.bank.deposits;
  sat.drivers.fill(0);
  const put = (r: number, driver: SatisfactionDriver, value: number) => (sat.drivers[r * D + DRIVER[driver]] = value);

  // Rates and fees against the market, each score's segments weighed by the bank's money in them.
  const positions = new Float64Array(S);
  const weights = new Float64Array(S);
  ratePositions(catalog, guest, book, state, positions, weights);
  const rate = new Float64Array(R);
  const rateWeight = new Float64Array(R);
  const feePoints = new Float64Array(R);
  const feeLoad = new Float64Array(R);
  const feeWeight = new Float64Array(R);
  for (let s = 0; s < catalog.marketSegments; s++) {
    const r = map.ofSegment[s] as number;
    if (r < 0) continue;
    const held = weights[s] as number;
    rate[r] = (rate[r] as number) + held * (positions[s] as number);
    rateWeight[r] = (rateWeight[r] as number) + held;
    if ((catalog.feeFamilyOf[s] as number) < 0) continue;
    // Fees weigh by accounts: what an account of the kind pays, as many as the bank's money there is accounts.
    let money = 0;
    for (let i = 0; i < catalog.deposits.length; i++) money += book.segmentBalance[i * S + s] as number;
    const accounts = money / CENTS / (catalog.depositSegments[s]?.averageBalance ?? 1);
    const own = fees.charged[s] as number;
    const market = fees.market[s] as number;
    const load = market > 0 ? own / market : own > 0 ? 2 : 0;
    const fp = drivers.fees;
    const points = (load <= 1 ? fp.best * (1 - load) : -fp.perLoadOver * (load - 1)) - fp.perOverdraftDollar * Math.max(0, (fees.overdraftFee[s] as number) - (fees.marketOverdraftFee[s] as number));
    const weight = accounts > 0 ? accounts : 1e-9;
    feePoints[r] = (feePoints[r] as number) + weight * clamp(points, fp.least, fp.most);
    feeLoad[r] = (feeLoad[r] as number) + weight * load;
    feeWeight[r] = (feeWeight[r] as number) + weight;
  }
  // Features: digital banking's tier and what is bought.
  const tier = tierOf(state.technology, 'digital');
  const featurePoints = [drivers.features.tiers[tier], drivers.features.tiers[tier]];
  catalog.config.fees.features.forEach((feature, i) => {
    if (!inputs.features[i]) return;
    featurePoints[RETAIL] = (featurePoints[RETAIL] as number) + feature.points.retail;
    featurePoints[COMMERCIAL] = (featurePoints[COMMERCIAL] as number) + feature.points.commercial;
  });
  // Service: the customer-facing staff on hand against what their work calls for; before the opening team is hired, as it should be.
  const staff = state.staff;
  let businessLenders = 0;
  let businessNeeded = 0;
  catalog.families.forEach((family, f) => {
    if (map.ofFamily[f] !== COMMERCIAL) return;
    businessLenders += staff.lenders[f] as number;
    businessNeeded += staff.requiredLenders[f] as number;
  });
  const ratio = (have: number, need: number) => (staff.opened && need > 0 ? have / need : 1);
  const service = [
    ratio((staff.headcount[BRANCHES] as number) + (staff.headcount[OPERATIONS] as number), (staff.required[BRANCHES] as number) + (staff.required[OPERATIONS] as number)),
    ratio(businessLenders + (staff.headcount[OPERATIONS] as number), businessNeeded + (staff.required[OPERATIONS] as number)),
  ];
  for(const desk of state.entityBooks?.services?.desks??[]){
    const row=desk.history.at(-1);
    const k=desk.pool==='insurance'?RETAIL:COMMERCIAL;
    if(row?.agency?.complaints&&row.stock){
      const pressure=Math.min(1,row.agency.complaints/Math.max(1,row.agency.accounts));
      for(const segment of [RETAIL,COMMERCIAL])service[segment]=Number(service[segment])*(1-pressure);
    }
    if(row?.wealth?.broker&&row.wealth.linked){
      const fraction=row.wealth.linked/Math.max(1,row.wealth.accounts);
      service[k]=Number(service[k])+fraction*catalog.config.service.synergy*(row.wealth.delivered+row.wealth.broker.effect/100);
    }
    if(row?.wealth)continue;
    if(row?.trust&&row.stock&&(!row.staffing||!row.operational||!row.authority))service[k]=0;
    if(row?.queue)service[k]=Math.min(Number(service[k]),row.done/row.workload);
  }
  // Convenience: its branches in each county against the average bank's there, its deposits weighing the counties; ATM fees reimbursed.
  let doublings = 0;
  if (guest && markets) {
    const average = averageOffices(catalog, markets);
    const entrant = catalog.config.marketDynamics.entrant;
    const closed = shutOffices(catalog.config.shocks, state, state.meta.monthIndex);
    const shut = new Set(state.premises.offices.flatMap((office) => (closed.has(office.id) ? [office.county] : [])));
    let held = 0;
    let sum = 0;
    guest.counties.forEach((county, k) => {
      // Its offices that take deposits as they have aged, and its ATM sites at their small weight.
      // In a county where a storm has shut any, all count as when they were open: what a shut office costs is one shock, and leaving its county out would flatter a bank that has few there.
      const offices = shut.has(county) ? openWorth(catalog, state, county, state.meta.monthIndex) : depositOffices(guest, k, entrant.limitedOfficeWeight);
      const own = officeWeight(entrant, offices + catalog.config.offices.atmWeight * atmSites(state, county), 0);
      const usual = average[county] as number;
      if (!(own > 0) || !(usual > 0)) return;
      let money = 0;
      for (let s = 0; s < catalog.marketSegments; s++) money += guest.deposits[k * catalog.marketSegments + s] as number;
      const weight = money > 0 ? money : 1e-9;
      held += weight;
      sum += weight * (log(own / usual) / log(2));
    });
    doublings = held > 0 ? sum / held : 0;
  }
  const household = catalog.config.fees.families.findIndex((family) => family.controls.includes('atmReimbursement'));
  const atm = household >= 0 ? along(drivers.convenience.atm, inputs.schedules[household]?.atmReimbursement ?? 0) : 0;
  const convenience = [drivers.convenience.perDoubling * doublings + atm, drivers.convenience.commercialShare * (drivers.convenience.perDoubling * doublings + atm)];
  // Relationship: products per customer and how well the bankers cover them, each score's kinds weighed by their count.
  const products = new Float64Array(R);
  const capacity = new Float64Array(R);
  const counted = new Float64Array(R);
  const customers = state.customers;
  CUSTOMER_KINDS.forEach((_, c) => {
    const r = map.ofKind[c] as number;
    const count = customers.count[c] as number;
    if (!(count > 0)) return;
    products[r] = (products[r] as number) + count * (customers.products[c] as number);
    capacity[r] = (capacity[r] as number) + count * (customers.capacity[c] as number);
    counted[r] = (counted[r] as number) + count;
  });
  // Brand and community: years in its counties, outreach and community development over the standard, an outstanding rating under the act, its brand.
  const cra = craRatingsFrom(state.cra.ratings);
  const { community } = drivers;
  const reinvested = (inputs.reinvestment.outreach + inputs.reinvestment.development) / 2;
  // Brand built beyond what its offices alone make known (11 §4.3), its counties weighed by its deposits there.
  let known = 0;
  if (guest) {
    let held = 0;
    let sum = 0;
    guest.counties.forEach((county, k) => {
      let money = 0;
      for (let s = 0; s < catalog.marketSegments; s++) money += guest.deposits[k * catalog.marketSegments + s] as number;
      if (!(money > 0)) return;
      held += money;
      sum += money * brandBeyond(catalog.config.marketing, state.marketing, county);
    });
    known = held > 0 ? sum / held : 0;
  }
  const standing = Math.min(1, inputs.monthsOpen / community.tenureMonths) * community.tenure + community.perLevel * Math.max(0, reinvested - 1) + (cra?.rating === CRA_RATINGS[0] ? community.outstanding : 0) + catalog.config.marketing.brand.satisfactionPoints * known;

  for (let r = 0; r < R; r++) {
    const position = (rateWeight[r] as number) > 0 ? (rate[r] as number) / (rateWeight[r] as number) : 0;
    // Rates under the market displease sooner than rates over it please.
    const scaled = position >= 0 ? Math.min(1, position / drivers.rate.fullAbove) : Math.max(-1, position / drivers.rate.fullBelow);
    put(r, 'rate', scaled >= 0 ? scaled * drivers.rate.most : -scaled * drivers.rate.least);
    const weight = feeWeight[r] as number;
    put(r, "fees",(weight > 0 ? (feePoints[r] as number) / weight : 0)+(r===RETAIL?0:treasuryEffect(state)*catalog.config.treasury.points));
    const own=issuingDesk(state.entityBooks?.services?.desks)?.history.at(-1)?.issuing;
    const issued=own?.books[r];
    const impact=own&&issued?.active?catalog.config.issuing.points*Math.min(1,issued.active/Math.max(1,Number(counted[r])))*
      (Number(own.policy.reward.kind!=='none')-Number(own.disrupted)-Number(own.policy.annual>0)-Number(issued.requested>issued.purchases+catalog.tiers)):0;
    put(r, 'features', clamp(Number(featurePoints[r])+impact, drivers.features.least, drivers.features.most));
    put(r, 'service', clamp(drivers.service.perShare * ((service[r] as number) - 1), drivers.service.least, drivers.service.most));
    put(r, 'convenience', clamp(convenience[r] as number, drivers.convenience.least, drivers.convenience.most));
    const n = counted[r] as number;
    put(r, 'relationship', n > 0 ? clamp(drivers.relationship.perProduct * ((products[r] as number) / n - 1) + drivers.relationship.perCapacity * ((capacity[r] as number) / n - 1), drivers.relationship.least, drivers.relationship.most) : 0);
    put(r, 'incidents', sat.incidents[r] as number);
    put(r, 'community', clamp(standing, community.least, community.most));
    // Rates under the market and fees over it at once.
    const load = weight > 0 ? (feeLoad[r] as number) / weight : 0;
    const { combination } = drivers;
    put(r, 'combination', combination.penalty * Math.min(1, Math.max(0, -position) / combination.rateBelow) * Math.min(1, Math.max(0, load - 1) / combination.loadOver));
    let sum = 0;
    for (let k = 0; k < D; k++) sum += sat.drivers[r * D + k] as number;
    sat.target[r] = targetFrom(config, sum);
  }
}

/**
 * A month end: incidents fade, the targets are measured, and each score closes its share of the
 * gap. Returns the alerts its crossing a threshold calls for (11 §2.3).
 */
export function stepSatisfaction(catalog: Catalog, markets: MarketModel | null, state: GameState, inputs: SatisfactionInputs, fees: FeeEffects, month: number): Alert[] {
  const config = catalog.config.satisfaction;
  const sat = state.satisfaction;
  for (let r = 0; r < R; r++) sat.incidents[r] = (sat.incidents[r] as number) * (1 - config.drivers.incidents.fade);
  measureSatisfaction(catalog, markets, state, inputs, fees);
  const alerts: Alert[] = [];
  const { thresholds } = config;
  for (let r = 0; r < R; r++) {
    const score = sat.score[r] as number;
    const target = sat.target[r] as number;
    const next = clamp(score + (target - score) * (target > score ? config.pace.rising : config.pace.falling), 0, 100);
    sat.score[r] = next;
    sat.history[r * MONTHS_PER_YEAR + sat.at] = next;
    const policy = SATISFACTION_SCORES[r] as string;
    const band = sat.band[r] as number;
    if (next < thresholds.flight && band < 2) {
      sat.band[r] = 2;
      alerts.push({ kind: 'satisfactionFlight', severity: 'red', month, policy, ratio: next });
    } else if (next < thresholds.low && band < 1) {
      sat.band[r] = 1;
      alerts.push({ kind: 'satisfactionLow', severity: 'amber', month, policy, ratio: next });
    } else if (next > thresholds.recovered && band > 0) {
      sat.band[r] = 0;
      alerts.push({ kind: 'satisfactionRecovered', severity: 'amber', month, policy, ratio: next });
    }
  }
  sat.at = (sat.at + 1) % MONTHS_PER_YEAR;
  sat.months = Math.min(MONTHS_PER_YEAR, sat.months + 1);
  return alerts;
}

/** The fee effects of the month's decisions, with the bank's customers' primary shares by segment. */
export function decidedFeeEffects(catalog: Catalog, state: GameState, decided: Pick<PlayerDecisions, 'feeSchedules' | 'features'>, primary: ArrayLike<number>, out?: FeeEffects): FeeEffects {
  const made = feeEffects(catalog, decided.feeSchedules, decided.features, { policyRate: state.rates.fedFunds, prices: state.staff.prices, primary }, out);
  const effect=treasuryEffect(state)*catalog.config.treasury.appeal+merchantAppeal(catalog,state);
  if(effect){const i=catalog.depositSegments.findIndex(x=>x.id==="commercial");made.appeal[i]=Number(made.appeal[i])*(1+effect);made.attrition[i]=Number(made.attrition[i])/(1+effect);}
  // Opening an account from a phone draws more of the households who look (`game/technology.ts`).
  const { retailAppeal } = technologyEffects(catalog, state.technology);
  if (retailAppeal !== 1) {
    const { ofSegment } = scoreMap(catalog);
    for (let s = 0; s < catalog.marketSegments; s++) if (ofSegment[s] === RETAIL) made.appeal[s] = (made.appeal[s] as number) * retailAppeal;
  }
  return made;
}

// ---- The other banks ----

/**
 * A month of the other banks' satisfaction, as a change from where each stood at the start: what
 * incidents take from each target fades, a public action issued or made heavier and a run begun
 * this month land as shocks, and each change closes its share of its gap as the player's does.
 * Only in a game: a replay of the banks' past moves nothing.
 */
export function stepOtherBanks(config: SatisfactionConfig, banks: IndustryState): void {
  const { incidents } = config.drivers;
  const n = banks.satisfaction.length;
  for (let b = 0; b < n; b++) {
    if ((banks.closed[b] as number) >= 0) {
      banks.satisfaction[b] = 0;
      banks.satisfactionIncidents[b] = 0;
      continue;
    }
    let target = (banks.satisfactionIncidents[b] as number) * (1 - incidents.fade);
    let live = banks.satisfaction[b] as number;
    const action = banks.enforcement[b] as number;
    // Actions are public from a formal agreement on; the one a bank opens the game under is where it stands.
    const seen = banks.satisfactionSeen[b] as number;
    if (seen !== ACTION_UNSEEN && action > seen && action >= FORMAL) {
      const points = action >= CONSENT ? incidents.shocks.consentOrder : incidents.shocks.formalAgreement;
      target -= points;
      live -= points;
    }
    banks.satisfactionSeen[b] = action;
    if ((banks.runMonths[b] as number) === 1) {
      target -= incidents.shocks.run;
      live -= incidents.shocks.run;
    }
    target = Math.max(incidents.least, target);
    live = Math.max(-config.neutral, live + (target - live) * (target > live ? config.pace.rising : config.pace.falling));
    banks.satisfactionIncidents[b] = target;
    banks.satisfaction[b] = Math.abs(live) < 1e-6 && target === 0 ? 0 : live;
  }
}

// ---- Read model ----

/** Read model for Customers > Satisfaction (19 §3). */
export interface SatisfactionView {
  readonly scores: readonly {
    readonly id: (typeof SATISFACTION_SCORES)[number];
    readonly score: number;
    readonly target: number;
    /** What each driver adds to the target, points. */
    readonly drivers: readonly { readonly id: SatisfactionDriver; readonly points: number; readonly least: number; readonly most: number }[];
    /** The last twelve month ends, the oldest first. */
    readonly history: readonly number[];
    /** What the score does: to how fast its customers' money leaves, to the bank's pull on new money and loans, to cross-sell, to what a rate gap does, to loans paid off to refinance elsewhere. */
    readonly effects: { readonly attrition: number; readonly attraction: number; readonly crossSell: number; readonly sensitivity: number; readonly loans: number };
    /** Where the player was last told it stood: 'atEase', 'low' or 'flight'. */
    readonly band: 'atEase' | 'low' | 'flight';
  }[];
  readonly neutral: number;
  readonly thresholds: SatisfactionConfig['thresholds'];
  /** What a run on the bank would be multiplied by, and complaints to the CFPB a year for each 1,000 checking accounts. */
  readonly runSeverity: number;
  readonly complaints: number;
  /** What fraud on its cards is multiplied by, from the features bought. */
  readonly fraud: number;
}

export function satisfactionView(catalog: Catalog, state: GameState): SatisfactionView {
  const config = catalog.config.satisfaction;
  const sat = state.satisfaction;
  const decided = state.decisions ?? state.settings;
  const bands = ['atEase', 'low', 'flight'] as const;
  return {
    scores: SATISFACTION_SCORES.map((id, r) => {
      const score = sat.score[r] as number;
      const history: number[] = [];
      for (let k = 0; k < sat.months; k++) history.push(sat.history[r * MONTHS_PER_YEAR + ((sat.at - sat.months + k + MONTHS_PER_YEAR) % MONTHS_PER_YEAR)] as number);
      return {
        id,
        score,
        target: sat.target[r] as number,
        drivers: SATISFACTION_DRIVERS.map((driver, k) => ({ id: driver, points: sat.drivers[r * D + k] as number, least: config.drivers[driver].least, most: config.drivers[driver].most })),
        history,
        effects: { attrition: retentionEffect(config, score), attraction: attractionEffect(config, score), crossSell: crossSellEffect(config, score), sensitivity: sensitivityEffect(config, score), loans: loanRetentionEffect(config, score) },
        band: bands[sat.band[r] as number] ?? 'atEase',
      };
    }),
    neutral: config.neutral,
    thresholds: config.thresholds,
    runSeverity: runEffect(config, sat.score[RETAIL] as number),
    complaints: complaintsAt(config, sat.score[RETAIL] as number),
    fraud: featureFraud(catalog, decided.features),
  };
}
