/**
 * Lending beyond the bank's own doors (07_lending_and_credit.md §13-§15): the approvals that
 * lending under a government guarantee needs, the partners who send the bank loans, and the
 * parts of other banks' loans it is offered and buys.
 *
 * An approval is applied for, costs money and takes months, and is decided on the bank's
 * capital alone (the owner's decision 4.P7; examinations join in Phase 6). Partners and
 * participations come as offers: partners at each quarter's end, as many as the bank's spending
 * on finding them brings, and parts of loans every month. What an offer says of itself is not
 * all there is to know of it: a partner's loans may be worse than its record claims, and a loan
 * a bank sells part of may be one it would rather not keep. Those hidden figures are part of
 * the game's state and are never shown.
 */
import { PCA_CATEGORIES, type PcaCategory } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { borrowerName, gradeOf, lendingLimits, PAYING, recordPurchase, type MaterialBook, type MaterialSettings } from '../bank/material';
import type { AddedCosts } from '../bank/opex';
import { benchmarkRate, type MarketRates } from '../bank/market-rates';
import { exp, log } from '../core/dmath';
import { roundHalfAway } from '../core/money';
import type { Rng } from '../core/rng';
import type { IndustryModel } from '../industry/model';
import type { MarketModel } from '../markets/model';
import type { ChangeEntry, GameState } from './state';

const CENTS = 100;
const QUARTERS_PER_YEAR = 4;

/** Where an approval stands. */
export const APPROVAL = { none: 0, applied: 1, held: 2 } as const;

/** What a partner offers the bank (07 §14). Money in cents. */
export interface PartnerOffer {
  readonly id: number;
  /** Position of its kind among the config's. */
  readonly type: number;
  /** A made-up name. */
  readonly name: string;
  readonly product: number;
  /** What it expects to send in a month. */
  readonly volume: number;
  /** The share of its borrowers in each credit tier, strongest first. */
  readonly mix: readonly number[];
  /** Its loans' rate against the product's own for the same borrower, and the share of each loan it is paid. */
  readonly premium: number;
  readonly fee: number;
  /** Early defaults on its loans as it reports them, against loans of the kind a bank makes itself (1). */
  readonly history: number;
  /** How far its figures can be trusted: a position among the config's grades of data. */
  readonly quality: number;
  /** True where the bank must take all it sends. */
  readonly exclusive: boolean;
  /** The last month in which it can be accepted. */
  readonly expires: number;
  /** What its loans in truth add to the logit of the default probability. Never shown. */
  readonly risk: number;
}

/** A partner the bank has taken on. */
export interface PartnerProgram extends Omit<PartnerOffer, 'expires'> {
  /** The month it was accepted, and the month its loans begin. */
  readonly started: number;
  readonly opens: number;
  /** How many of the credit tiers, strongest first, the bank takes from it; and the most it takes in a month, cents (0: no limit). */
  tiers: number;
  cap: number;
  /** Cents lent through it so far, and last month. */
  lent: number;
  lastMonth: number;
  /** Early defaults on its loans as the bank has seen them, against its own loans (1); 0 before any have been seen. */
  seen: number;
}

/** A part of another bank's loan offered to the bank (07 §15). Money in cents. */
export interface ParticipationOffer {
  readonly id: number;
  /** Position of its kind among the config's. */
  readonly kind: number;
  /** The bank that made the loan and sells part of it: which of the selling banks it is (`leadName` gives its name). */
  readonly lead: string;
  /** A made-up borrower, and its line of business (-1 for a loan against property). */
  readonly borrower: string;
  readonly industry: number;
  readonly product: number;
  /** The grade the selling bank gives it. */
  readonly tier: number;
  /** What is offered, the share of the whole loan that is, and the loan's rate over its product's benchmark. */
  readonly amount: number;
  readonly share: number;
  readonly spread: number;
  /** The last month in which it can be bought. */
  readonly expires: number;
  /** The chance it was a loan the seller would rather not keep, as things stood when it was offered; and whether it is one. Never shown. */
  readonly odds: number;
  readonly lemon: boolean;
}

export interface ProgramsState {
  /** By approval of the config: where it stands (`APPROVAL`), and for one applied for, the month it is decided. */
  approvals: { status: number[]; decides: number[] };
  partners: { offers: PartnerOffer[]; programs: PartnerProgram[]; nextId: number };
  participations: {
    offers: ParticipationOffer[];
    nextId: number;
    /** How many parts of loans the bank has bought from each selling bank. */
    bought: { lead: string; count: number }[];
    /** This month, cents: what looking into loans cost, and what the bank walked away from after looking. */
    month: { diligence: number; declined: number };
  };
}

export function createProgramsState(catalog: Catalog): ProgramsState {
  const approvals = catalog.config.programs.approvals;
  return {
    approvals: { status: approvals.map(() => APPROVAL.none), decides: approvals.map(() => -1) },
    partners: { offers: [], programs: [], nextId: 1 },
    participations: { offers: [], nextId: 1, bought: [], month: { diligence: 0, declined: 0 } },
  };
}

/** What the player asks of a partner in the coming month. Money in cents. */
export type PartnerAction =
  | { readonly kind: 'accept'; readonly offer: number; readonly tiers: number; readonly cap: number }
  | { readonly kind: 'set'; readonly program: number; readonly tiers: number; readonly cap: number }
  | { readonly kind: 'end'; readonly program: number };

/** A part of a loan to buy in the coming month: which offer, how much of it (cents), and how hard to look first (a position among the config's levels). */
export interface ParticipationOrder {
  readonly offer: number;
  readonly amount: number;
  readonly diligence: number;
}

/** The player's standing settings for partners. */
export interface PartnerSettings {
  /** Position of the level of spending on finding partners among the config's. */
  readonly development: number;
}

export function defaultPartnerSettings(catalog: Catalog): PartnerSettings {
  const { development, defaultDevelopment } = catalog.config.programs.partners;
  return { development: Math.max(0, development.findIndex((level) => level.id === defaultDevelopment)) };
}

/** True where the bank's capital, as last measured, lets it apply for an approval and be given one. A bank that has not closed a month is as it was chartered. */
export function approvalsAllowed(catalog: Catalog, state: Pick<GameState, 'summaries'>): boolean {
  const category: PcaCategory = state.summaries[state.summaries.length - 1]?.category ?? 'wellCapitalized';
  return PCA_CATEGORIES.indexOf(category) <= PCA_CATEGORIES.indexOf(catalog.config.programs.approval.lowestCategory);
}

/** True where the bank may add the loan product from Lending: it needs no approval, or the bank holds the one it needs. */
export function loanAddable(catalog: Catalog, approvals: readonly number[] | undefined, product: number): boolean {
  if (catalog.loanOfferable[product]) return true;
  const needs = catalog.loanApproval[product] as number;
  return needs >= 0 && approvals !== undefined && approvals[needs] === APPROVAL.held;
}

/**
 * Start of a month: approvals whose day has come are decided, on the bank's capital as last
 * measured, and the applications decided on for this month begin. Returns what was granted and
 * what was refused, by position among the config's approvals.
 */
export function stepApprovals(catalog: Catalog, programs: ProgramsState, applications: readonly number[], month: number, allowed: boolean, changes: ChangeEntry[]): { granted: number[]; refused: number[] } {
  const config = catalog.config.programs.approvals;
  const { status, decides } = programs.approvals;
  const granted: number[] = [];
  const refused: number[] = [];
  const note = (what: string, at: number, to: number | boolean, unit: 'months' | 'flag') => changes.push({ month, area: 'loanPricing', mode: 'manual', kind: 'action', control: `approval.${what}.${config[at]?.id ?? ''}`, to, unit });
  for (let i = 0; i < config.length; i++) {
    if (status[i] !== APPROVAL.applied || (decides[i] as number) > month) continue;
    decides[i] = -1;
    if (allowed) {
      status[i] = APPROVAL.held;
      granted.push(i);
      note('granted', i, true, 'flag');
    } else {
      status[i] = APPROVAL.none;
      refused.push(i);
      note('refused', i, false, 'flag');
    }
  }
  for (const i of applications) {
    const approval = config[i];
    if (!approval || status[i] !== APPROVAL.none || !allowed) continue;
    status[i] = APPROVAL.applied;
    decides[i] = month + approval.leadMonths;
    note('applied', i, approval.leadMonths, 'months');
  }
  return { granted, refused };
}

/** Start of a month: what the player asked of partners. An offer accepted becomes a program, whose loans begin once it is set up. */
export function stepPartnerActions(catalog: Catalog, programs: ProgramsState, actions: readonly PartnerAction[], month: number, changes: ChangeEntry[]): void {
  const config = catalog.config.programs.partners;
  const book = programs.partners;
  const note = (what: string, name: string) => changes.push({ month, area: 'loanPricing', mode: 'manual', kind: 'action', control: `partner.${what}`, to: name, unit: 'text' });
  const tiersOf = (wanted: number) => Math.min(catalog.tiers, Math.max(1, Math.round(wanted)));
  for (const action of actions) {
    if (action.kind === 'accept') {
      const offer = book.offers.find((entry) => entry.id === action.offer);
      if (!offer || offer.expires < month || book.programs.length >= config.mostPrograms) continue;
      const { expires: _expires, ...terms } = offer;
      void _expires;
      book.programs.push({ ...terms, started: month, opens: month + config.onboardingMonths, tiers: tiersOf(action.tiers), cap: offer.exclusive ? 0 : Math.max(0, Math.round(action.cap)), lent: 0, lastMonth: 0, seen: 0 });
      book.offers = book.offers.filter((entry) => entry.id !== offer.id);
      note('accepted', offer.name);
    } else if (action.kind === 'set') {
      const program = book.programs.find((entry) => entry.id === action.program);
      if (!program) continue;
      program.tiers = tiersOf(action.tiers);
      program.cap = program.exclusive ? 0 : Math.max(0, Math.round(action.cap));
      note('changed', program.name);
    } else {
      const program = book.programs.find((entry) => entry.id === action.program);
      if (!program) continue;
      book.programs = book.programs.filter((entry) => entry.id !== program.id);
      note('ended', program.name);
    }
  }
}

/**
 * What approvals, partners and the search for partners cost this month beyond the fixed
 * expense lines: a year's running cost of the approvals held, the programs running and the
 * search, and what is spent once on the applications and programs begun this month.
 */
export function programCosts(catalog: Catalog, programs: ProgramsState, development: number, month: number): AddedCosts | undefined {
  const config = catalog.config.programs;
  const annual: Record<string, number> = {};
  const oneTime: Record<string, number> = {};
  const add = (into: Record<string, number>, line: string, amount: number) => {
    if (amount > 0) into[line] = (into[line] ?? 0) + amount;
  };
  config.approvals.forEach((approval, i) => {
    const status = programs.approvals.status[i];
    if (status === APPROVAL.held) add(annual, config.approval.line, approval.annualCost);
    if (status === APPROVAL.applied && (programs.approvals.decides[i] as number) - approval.leadMonths === month) add(oneTime, config.approval.line, approval.applicationCost);
  });
  add(annual, config.partners.line, (config.partners.development[development]?.costPerQuarter ?? 0) * QUARTERS_PER_YEAR);
  for (const program of programs.partners.programs) {
    const type = config.partners.types[program.type];
    if (!type) continue;
    add(annual, config.partners.line, type.annualCost);
    if (program.started === month) add(oneTime, config.partners.line, type.onboardingCost);
  }
  return Object.keys(annual).length + Object.keys(oneTime).length > 0 ? { annual, oneTime } : undefined;
}

function pick(rng: Rng, weights: ArrayLike<number>): number {
  let total = 0;
  for (let i = 0; i < weights.length; i++) total += weights[i] as number;
  if (!(total > 0)) return 0;
  let at = rng.uniform() * total;
  for (let i = 0; i < weights.length; i++) {
    at -= weights[i] as number;
    if (at < 0) return i;
  }
  return weights.length - 1;
}

/** How many offers arrive where `mean` arrive on average: the whole part, and one more with the chance of the rest. */
function arrivals(rng: Rng, mean: number): number {
  const whole = Math.floor(mean);
  return whole + (rng.chance(mean - whole) ? 1 : 0);
}

const between = (rng: Rng, range: { readonly low: number; readonly high: number }) => range.low + (range.high - range.low) * rng.uniform();
/** Rounded to a whole number of `step`. */
const stepped = (value: number, step: number) => Math.round(value / step) * step;

/**
 * A quarter's end: offers that have lapsed are dropped, and the partners the bank's search
 * turned up make theirs (07 §14). Returns how many arrived.
 */
export function offerPartners(catalog: Catalog, programs: ProgramsState, development: number, month: number, rng: Rng): number {
  const config = catalog.config.programs.partners;
  const book = programs.partners;
  book.offers = book.offers.filter((offer) => offer.expires > month);
  const count = arrivals(rng, config.development[development]?.offersPerQuarter ?? 0);
  const first = catalog.config.material.names.first;
  const middle = (catalog.tiers - 1) / 2;
  for (let n = 0; n < count; n++) {
    const type = pick(rng, config.types.map((entry) => entry.weight));
    const kind = config.types[type];
    const product = catalog.partnerProduct[type] as number;
    const loan = catalog.loans[product];
    if (!kind || !loan) continue;
    const quality = pick(rng, config.dataQuality.map((entry) => entry.weight));
    const noise = config.dataQuality[quality]?.noise ?? 0;
    const risk = kind.risk.mean + kind.risk.sd * rng.normal();
    // What the partner says of its own loans: off by more the worse its data, and leaning its own way.
    const history = exp(risk - config.flattery * noise + noise * rng.normal());
    const skew = between(rng, kind.skew);
    const weights = catalog.config.tiers[loan.credit.tiers].applicantMix.map((share, t) => share * exp(skew * (t - middle)));
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    book.offers.push({
      id: book.nextId,
      type,
      name: `${first[rng.int(first.length)] as string} ${kind.names[rng.int(kind.names.length)] as string}`,
      product,
      volume: stepped(between(rng, kind.volume), config.stated.volume) * CENTS,
      mix: weights.map((weight) => stepped(weight / total, config.stated.mix)),
      premium: stepped(between(rng, kind.premium), config.stated.rate),
      fee: stepped(between(rng, kind.fee), config.stated.rate),
      history: stepped(history, config.stated.history),
      quality,
      exclusive: rng.chance(kind.exclusive),
      expires: month + config.offerMonths,
      risk,
    });
    book.nextId += 1;
  }
  return count;
}

/**
 * A quarter's end: what the bank has seen of each program's early defaults, nearer the truth
 * the more loans it has made. Returns how many programs' loans are now seen to default so far
 * over the record their partners gave that the player is told, where they were not last quarter.
 */
export function observePrograms(catalog: Catalog, programs: ProgramsState, rngOf: (program: number) => Rng): number {
  const config = catalog.config.programs.partners;
  let worse = 0;
  for (const program of programs.partners.programs) {
    const type = config.types[program.type];
    if (!type || !(program.lent > 0)) continue;
    const loans = Math.max(1, program.lent / (type.averageLoan * CENTS));
    const told = program.history * config.recordAlert;
    const was = program.seen;
    program.seen = stepped(exp(program.risk + (config.observationSd / Math.sqrt(loans)) * rngOf(program.id).normal()), config.stated.history);
    if (program.seen > told && !(was > told)) worse += 1;
  }
  return worse;
}

/** The month's loans from partners, by product × tier row, as `advancePipeline` leaves a month's closings; and each program's part of them. */
export interface PartnerLending {
  readonly volume: Float64Array;
  readonly coupon: Float64Array;
  readonly spread: Float64Array;
  readonly risk: Float64Array;
  /** One entry for each program that sends loans this month: cents by tier. */
  readonly sent: { readonly program: PartnerProgram; readonly byTier: number[] }[];
}

export function createPartnerLending(catalog: Catalog): PartnerLending {
  const rows = catalog.loans.length * catalog.tiers;
  return { volume: new Float64Array(rows), coupon: new Float64Array(rows), spread: new Float64Array(rows), risk: new Float64Array(rows), sent: [] };
}

/**
 * What the bank's partners send this month (07 §14). A program's volume moves with demand for
 * loans (`demand`, 1 in ordinary times) and, where `rngOf` is given, from month to month; the
 * bank takes the tiers it said it would, up to its limit. The loans carry the partner's rate
 * and its risk.
 */
export function partnerLending(catalog: Catalog, programs: ProgramsState, month: number, rates: MarketRates, demand: number, rngOf: ((program: number) => Rng) | null, out: PartnerLending): PartnerLending {
  out.volume.fill(0);
  out.coupon.fill(0);
  out.spread.fill(0);
  out.risk.fill(0);
  out.sent.length = 0;
  const config = catalog.config.programs.partners;
  const T = catalog.tiers;
  for (const program of programs.partners.programs) {
    const type = config.types[program.type];
    const product = catalog.loans[program.product];
    if (!type || !product || program.opens > month) continue;
    const sd = type.volumeSd;
    const luck = rngOf ? exp(sd * rngOf(program.id).normal() - (sd * sd) / 2) : 1;
    let taken = 0;
    for (let t = 0; t < program.tiers; t++) taken += program.mix[t] as number;
    let volume = program.volume * Math.max(0, demand) * luck * taken;
    if (program.cap > 0) volume = Math.min(volume, program.cap);
    if (!(volume > 0) || !(taken > 0)) continue;
    const base = benchmarkRate(rates, product.rate.benchmark);
    const adds = catalog.config.tiers[product.credit.tiers].rateAdd;
    const byTier = new Array<number>(T).fill(0);
    for (let t = 0; t < program.tiers; t++) {
      const amount = roundHalfAway((volume * (program.mix[t] as number)) / taken);
      if (!(amount > 0)) continue;
      byTier[t] = amount;
      const row = program.product * T + t;
      const spread = Math.min(catalog.loanSpreadCap[program.product] as number, product.rate.spread + program.premium + (adds[t] as number));
      const total = (out.volume[row] as number) + amount;
      const w = amount / total;
      out.coupon[row] = (out.coupon[row] as number) + (Math.max(product.rate.floor ?? 0, base + spread) - (out.coupon[row] as number)) * w;
      out.spread[row] = (out.spread[row] as number) + (spread - (out.spread[row] as number)) * w;
      out.risk[row] = (out.risk[row] as number) + (program.risk - (out.risk[row] as number)) * w;
      out.volume[row] = total;
    }
    out.sent.push({ program, byTier });
  }
  return out;
}

/** The banks that sell parts of their loans: the largest in the country, and the largest of the bank's home state. */
export interface LeadBanks {
  readonly largest: readonly string[];
  readonly nearby: readonly string[];
}

/** The selling banks for a bank whose home is `homeState`; where the game has no other banks, the config's label and a number each. */
export function leadBanks(catalog: Catalog, industry: IndustryModel | null, markets: MarketModel | null, homeState: string): LeadBanks {
  const config = catalog.config.programs.participations;
  if (!industry) {
    const numbered = (label: string, count: number) => Array.from({ length: count }, (_, at) => `${label} ${at + 1}`);
    return { largest: numbered(config.leadLabels.largest, config.leads.largest), nearby: numbered(config.leadLabels.nearby, config.leads.nearby) };
  }
  const bySize = industry.banks.map((bank, at) => ({ bank, at })).sort((a, b) => b.bank.assets - a.bank.assets || a.at - b.at);
  const largest = bySize.slice(0, config.leads.largest).map((entry) => entry.bank.name);
  const states = markets?.assets.states?.states;
  const counties = markets?.assets.geo.counties;
  const near = states && counties ? bySize.filter((entry) => states[counties[entry.bank.hqCounty]?.state ?? -1]?.abbr === homeState).slice(0, config.leads.nearby).map((entry) => entry.bank.name) : [];
  return { largest, nearby: near.length > 0 ? near : largest };
}

/** The name of a selling bank, from how an offer or a loan bought names it. */
export function leadName(leads: LeadBanks, lead: string): string {
  const [kind = '', place = '0'] = lead.split(':');
  const banks = kind === 'largest' ? leads.largest : leads.nearby;
  return banks.length > 0 ? (banks[Number(place) % banks.length] ?? lead) : lead;
}

/** How far the bank's dealings with a selling bank cut the bad loans that bank offers it: 0 for a bank it has never bought from. */
export function relationshipWith(catalog: Catalog, programs: ProgramsState, lead: string): number {
  const { perPurchase, most } = catalog.config.programs.participations.relationship;
  const count = programs.participations.bought.find((entry) => entry.lead === lead)?.count ?? 0;
  return Math.min(most, count * perPurchase);
}

/**
 * A month's end: offers that have lapsed are dropped, and other banks offer parts of their
 * loans (07 §15). A bank the buyer has bought from before offers it fewer of the loans it
 * would rather not keep.
 */
export function offerParticipations(catalog: Catalog, programs: ProgramsState, month: number, rng: Rng): number {
  const config = catalog.config.programs.participations;
  const book = programs.participations;
  book.offers = book.offers.filter((offer) => offer.expires > month);
  const count = Math.min(arrivals(rng, config.offersPerMonth), Math.max(0, config.mostOffers - book.offers.length));
  for (let n = 0; n < count; n++) {
    const kind = pick(rng, config.kinds.map((entry) => entry.weight));
    const entry = config.kinds[kind];
    const product = catalog.participationProduct[kind] as number;
    const loan = catalog.loans[product];
    if (!entry || !loan) continue;
    // Which bank sells it is kept by its place among the banks that sell loans of the kind, so that what is offered does not turn on which banks the game holds.
    const lead = `${entry.lead}:${rng.int(config.leads[entry.lead])}`;
    const tier = pick(rng, entry.tiers);
    const industry = catalog.materialKind[product] === 'property' ? -1 : Math.max(0, pick(rng, catalog.materialIndustryWeights));
    const odds = config.lemons.share * (1 - relationshipWith(catalog, programs, lead));
    book.offers.push({
      id: book.nextId,
      kind,
      lead,
      borrower: borrowerName(catalog.config.material, rng, industry),
      industry,
      product,
      tier,
      amount: Math.max(config.least, stepped(exp(log(entry.amount.median) + entry.amount.sigma * rng.normal()), config.amountStep)) * CENTS,
      share: stepped(config.share.low + (config.share.high - config.share.low) * rng.uniform(), config.share.step),
      spread: stepped(loan.rate.spread + (catalog.config.tiers[loan.credit.tiers].rateAdd[tier] as number) + config.spreadNoise * (2 * rng.uniform() - 1), config.spreadStep),
      expires: month + config.offerMonths,
      odds,
      lemon: rng.chance(odds),
    });
    book.nextId += 1;
  }
  return count;
}

/**
 * What parts of loans bought after looking into them at a level that finds `catches` of the bad
 * ones add to the logit of their default probability, where `odds` of what is offered is bad:
 * what the cohort carries for them, the bank not knowing which they are.
 */
export function purchaseRisk(catalog: Catalog, odds: number, catches: number): number {
  const { health } = catalog.config.programs.participations.lemons;
  const left = odds * (1 - catches);
  const kept = 1 - odds * catches;
  return kept > 0 ? log(1 + (left / kept) * (exp(health) - 1)) : 0;
}

/** What buying did this month, for the month's alerts and its change list. Cents. */
export interface PurchaseResults {
  /** Paid for parts of loans, in all and by product, and spent looking into them. */
  bought: number;
  readonly byProduct: Float64Array;
  diligence: number;
  /** Walked away from after looking; and not bought for the bank's limit on one borrower, or for want of cash. */
  declined: number;
  overLimit: number;
  unfunded: number;
}

/** The month's new loans by product × tier row, into which what is bought goes. */
interface Closing {
  readonly volume: Float64Array;
  readonly coupon: Float64Array;
  readonly spread: Float64Array;
  readonly risk: Float64Array;
  readonly severity: Float64Array;
}

/**
 * Buys the parts of loans ordered for the month (07 §15), into `closing`. Before each the bank
 * looks into the loan as hard as it said it would: where the loan is a bad one and the look
 * finds it (a draw, where `rng` is given), the bank walks away. It buys no more than its limit
 * on one borrower and the `spare` cash it has. A loan large enough is kept one by one, with
 * fortunes of its own; a run that draws nothing buys every loan ordered and keeps no records.
 * Returns the cash left.
 */
export function buyParticipations(
  catalog: Catalog,
  programs: ProgramsState,
  material: MaterialBook,
  orders: readonly ParticipationOrder[],
  closing: Closing,
  rates: MarketRates,
  totalCapital: number,
  settings: MaterialSettings,
  spare: number,
  month: number,
  rng: Rng | null,
  changes: ChangeEntry[],
  out: PurchaseResults,
): number {
  const config = catalog.config.programs.participations;
  const book = programs.participations;
  const { house } = lendingLimits(catalog.config.material, totalCapital, settings);
  const { sd } = catalog.config.material.health;
  const T = catalog.tiers;
  let room = Math.max(0, spare);
  const note = (what: string, offer: ParticipationOffer) => changes.push({ month, area: 'loanPricing', mode: 'manual', kind: 'action', control: `participation.${what}`, to: offer.borrower, unit: 'text' });
  for (const order of orders) {
    const offer = book.offers.find((entry) => entry.id === order.offer);
    const level = config.diligence[order.diligence];
    const product = offer ? catalog.loans[offer.product] : undefined;
    if (!offer || !level || !product || offer.expires < month) continue;
    const wanted = Math.min(offer.amount, Math.max(0, Math.floor(order.amount)));
    if (!(wanted > 0)) continue;
    out.diligence += roundHalfAway(level.cost * CENTS);
    // One draw for each loan looked into, whatever it finds.
    const found = rng !== null && rng.chance(level.catches) && offer.lemon;
    if (found) {
      out.declined += wanted;
      book.offers = book.offers.filter((entry) => entry.id !== offer.id);
      note('declined', offer);
      continue;
    }
    const amount = Math.min(wanted, house, room);
    out.overLimit += Math.max(0, wanted - Math.max(house, 0));
    out.unfunded += Math.max(0, Math.min(wanted, house) - room);
    if (!(amount > 0)) continue;
    room -= amount;
    const risk = purchaseRisk(catalog, offer.odds, level.catches);
    const row = offer.product * T + offer.tier;
    const total = (closing.volume[row] as number) + amount;
    const w = amount / total;
    const index = benchmarkRate(rates, product.rate.benchmark);
    closing.coupon[row] = (closing.coupon[row] as number) + (Math.max(product.rate.floor ?? 0, index + offer.spread) - (closing.coupon[row] as number)) * w;
    closing.spread[row] = (closing.spread[row] as number) + (offer.spread - (closing.spread[row] as number)) * w;
    closing.risk[row] = (closing.risk[row] as number) + (risk - (closing.risk[row] as number)) * w;
    closing.severity[row] = (closing.severity[row] as number) + (1 - (closing.severity[row] as number)) * w;
    closing.volume[row] = total;
    out.bought += amount;
    out.byProduct[offer.product] = (out.byProduct[offer.product] as number) + amount;
    if (rng) {
      // Its own fortunes, set against what the cohort carries for loans bought this way.
      const health = sd * rng.normal() - (sd * sd) / 2 + (offer.lemon ? config.lemons.health : 0) - risk;
      // A look into the loan grades it as the buyer sees it; without one the seller's grade is all the file has.
      const rating = level.catches > 0 ? gradeOf(catalog.config.material, T, { tier: offer.tier, health, stage: PAYING }) : offer.tier;
      recordPurchase(catalog, material, { borrower: offer.borrower, industry: offer.industry, county: -1, product: offer.product, tier: offer.tier, amount, lead: offer.lead, share: offer.share * (amount / offer.amount), health, rating }, totalCapital, month);
    }
    const dealt = book.bought.find((entry) => entry.lead === offer.lead);
    if (dealt) dealt.count += 1;
    else book.bought.push({ lead: offer.lead, count: 1 });
    book.offers = book.offers.filter((entry) => entry.id !== offer.id);
    note('bought', offer);
  }
  return room;
}

/** Why the state of approvals, partners and participations cannot be, or null. */
export function programsProblem(catalog: Catalog, programs: ProgramsState): string | null {
  const approvals = catalog.config.programs.approvals.length;
  const { status, decides } = programs.approvals;
  if (!Array.isArray(status) || !Array.isArray(decides) || status.length !== approvals || decides.length !== approvals) return 'the game does not say where each approval stands';
  for (let i = 0; i < approvals; i++) {
    if (status[i] !== APPROVAL.none && status[i] !== APPROVAL.applied && status[i] !== APPROVAL.held) return `an approval stands at ${String(status[i])}`;
    if ((status[i] === APPROVAL.applied) !== ((decides[i] as number) >= 0)) return 'an approval applied for has no month of decision, or one not applied for has';
  }
  const types = catalog.config.programs.partners.types.length;
  const seen = new Set<number>();
  for (const entry of [...programs.partners.offers, ...programs.partners.programs]) {
    if (seen.has(entry.id) || entry.id >= programs.partners.nextId) return `two partners are numbered ${entry.id}`;
    seen.add(entry.id);
    if (!(entry.type >= 0 && entry.type < types) || entry.product !== catalog.partnerProduct[entry.type] || entry.mix.length !== catalog.tiers || !(entry.volume > 0)) return `the partner ${entry.name} is of no kind the game has`;
  }
  for (const program of programs.partners.programs) {
    if (!Number.isSafeInteger(program.lent) || program.lent < 0 || !(program.tiers >= 1 && program.tiers <= catalog.tiers) || !(program.cap >= 0)) return `the program with ${program.name} holds figures that cannot be`;
  }
  const kinds = catalog.config.programs.participations.kinds.length;
  const offered = new Set<number>();
  for (const offer of programs.participations.offers) {
    if (offered.has(offer.id) || offer.id >= programs.participations.nextId) return `two parts of loans on offer are numbered ${offer.id}`;
    offered.add(offer.id);
    if (!(offer.kind >= 0 && offer.kind < kinds) || offer.product !== catalog.participationProduct[offer.kind] || !(offer.tier >= 0 && offer.tier < catalog.tiers) || !Number.isSafeInteger(offer.amount) || offer.amount <= 0) return `the part of the loan to ${offer.borrower} on offer is of no kind the game has`;
  }
  return null;
}
