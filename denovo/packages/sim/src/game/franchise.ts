/**
 * The player's bank in the county markets (05_markets_and_geography.md §4.5, §5): how its
 * products and pricing appear to a county's customers, and how what the markets cleared comes
 * back to its books as a month's deposits and loan applications. The market side is in
 * `markets/guest.ts`; this is the bridge to the bank's own products.
 */
import type { Catalog } from '../bank/catalog';
import { planLoans, surveyedDepositRate, type DepositPlan, type LendingDecisions, type LoanPlan } from '../bank/demand';
import type { DepositBook } from '../bank/deposit-book';
import type { LoanBook } from '../bank/loan-book';
import type { MarketRates } from '../bank/market-rates';
import { exp } from '../core/dmath';
import { roundHalfAway } from '../core/money';
import { MONTHS_PER_YEAR } from '../core/time';
import type { Guest } from '../markets/guest';
import type { MarketModel } from '../markets/model';
import type { MarketState } from '../markets/state';

const CENTS = 100;

/** How the bank's products meet the markets' segments and loan markets. Derived once per engine. */
export interface FranchiseModel {
  readonly segments: readonly string[];
  readonly loanMarkets: number;
  /** The kinds of deposit product in the catalog, and each product's kind. */
  readonly types: readonly string[];
  readonly typeOf: readonly number[];
  /** Segment × kind: the share of the segment's balances held in products of the kind. */
  readonly segmentKinds: Float64Array;
  /** Kind × segment: the share of a kind's balances that belongs to each segment; a kind no segment uses belongs to none. */
  readonly kindSegments: Float64Array;
  /** By loan product: the loan market it lends in, or -1. */
  readonly marketOf: readonly number[];
  /** By loan market: yearly turnover, for placing the bank's loans by county. */
  readonly turnover: readonly number[];
  /** By loan market: the kind of loan its products are (position in `catalog.families`), or -1 where the catalog has none of them. */
  readonly familyOf: readonly number[];
}

export function buildFranchiseModel(catalog: Catalog, markets: MarketModel): FranchiseModel {
  const { segments, dynamics } = markets;
  const S = segments.length;
  const types = [...new Set(catalog.deposits.map((product) => product.type as string))];
  const K = types.length;
  const segmentKinds = new Float64Array(S * K);
  segments.forEach((id, s) => types.forEach((type, k) => (segmentKinds[s * K + k] = dynamics.deposits.segments[id]?.lines[type] ?? 0)));
  // A kind's balances belong to the segments that use it, by how much of it each holds across the nation.
  const national = new Float64Array(S);
  for (let c = 0; c < markets.counties; c++) for (let s = 0; s < S; s++) national[s] = (national[s] as number) + (markets.startSegments[c * S + s] as number);
  const kindSegments = new Float64Array(K * S);
  for (let k = 0; k < K; k++) {
    let total = 0;
    for (let s = 0; s < S; s++) total += (segmentKinds[s * K + k] as number) * (national[s] as number);
    for (let s = 0; s < S; s++) kindSegments[k * S + s] = total > 0 ? ((segmentKinds[s * K + k] as number) * (national[s] as number)) / total : 0;
  }
  return {
    segments,
    loanMarkets: markets.loanMarkets.length,
    types,
    typeOf: catalog.deposits.map((product) => types.indexOf(product.type)),
    segmentKinds,
    kindSegments,
    // A product added to the catalog since the market data was built names its market itself. Loans a partner sends (07 §14) are not made in the bank's counties: they are of no county's market.
    marketOf: catalog.loans.map((product) => (product.offered.through === 'program' ? -1 : markets.loanMarkets.findIndex((market) => market.products.includes(product.id) || market.id === product.market))),
    turnover: markets.loanMarkets.map((market) => market.turnover),
    familyOf: markets.loanMarkets.map((market) => {
      const product = catalog.loans.findIndex((p) => market.products.includes(p.id));
      return product < 0 ? -1 : (catalog.loanFamily[product] as number);
    }),
  };
}

/** Within-kind weights of the deposit products on offer: the configured mix, tilted for certificates by how each term's rate stands against the market's for the term. */
function productWeights(catalog: Catalog, franchise: FranchiseModel, book: DepositBook, rates: MarketRates, survey: Readonly<Record<string, number>>, offered: readonly boolean[] | undefined, out: Float64Array): void {
  const d = catalog.config.standin.deposits;
  const totals = new Float64Array(franchise.types.length);
  catalog.deposits.forEach((product, i) => {
    out[i] = 0;
    if (offered && !offered[i]) return;
    let weight = d.mix[product.id] as number;
    if (product.type === 'time') {
      const gap = ((book.rate[i] as number) - surveyedDepositRate(catalog, rates, i, survey)) / d.rateDispersion;
      weight *= exp(d.priceSensitivity * Math.max(-d.maxRateGapDispersions, Math.min(d.maxRateGapDispersions, gap)));
    }
    out[i] = weight;
    totals[franchise.typeOf[i] as number] = (totals[franchise.typeOf[i] as number] as number) + weight;
  });
  catalog.deposits.forEach((_, i) => {
    const total = totals[franchise.typeOf[i] as number] as number;
    out[i] = total > 0 ? (out[i] as number) / total : 0;
  });
}

/** What the bank offers each segment: the rates on the kinds of product the segment's customers hold. A kind it does not offer counts as paying nothing. */
export function franchiseSegmentRates(catalog: Catalog, franchise: FranchiseModel, guest: Guest, book: DepositBook, rates: MarketRates, offered: readonly boolean[] | undefined, out: Float64Array): Float64Array {
  const K = franchise.types.length;
  const S = franchise.segments.length;
  const weights = new Float64Array(catalog.deposits.length);
  productWeights(catalog, franchise, book, rates, guest.survey, offered, weights);
  const held = new Float64Array(K);
  const weighted = new Float64Array(K);
  const plain = new Float64Array(K);
  catalog.deposits.forEach((product, i) => {
    if ((offered && !offered[i]) || product.type === 'nib') return;
    const k = franchise.typeOf[i] as number;
    held[k] = (held[k] as number) + (book.balance[i] as number);
    weighted[k] = (weighted[k] as number) + (book.balance[i] as number) * (book.rate[i] as number);
    plain[k] = (plain[k] as number) + (weights[i] as number) * (book.rate[i] as number);
  });
  for (let s = 0; s < S; s++) {
    let rate = 0;
    for (let k = 0; k < K; k++) rate += (franchise.segmentKinds[s * K + k] as number) * ((held[k] as number) > 0 ? (weighted[k] as number) / (held[k] as number) : (plain[k] as number));
    out[s] = rate;
  }
  return out;
}

/** By loan market: how many dispersions dearer than the market the bank prices, from its pricing levels; null where it offers no product. */
export function franchisePostures(catalog: Catalog, franchise: FranchiseModel, decisions: LendingDecisions): (number | null)[] {
  const sums = new Array<number>(franchise.loanMarkets).fill(0);
  const counts = new Array<number>(franchise.loanMarkets).fill(0);
  catalog.loans.forEach((_, i) => {
    const market = franchise.marketOf[i] as number;
    if (market < 0 || (decisions.offered && !decisions.offered[i])) return;
    const level = catalog.config.tiers.pricingLevels[(decisions.pricingLevel[i] as number) - 1];
    if (!level) throw new RangeError('pricing levels run from 1 to 5');
    sums[market] = (sums[market] as number) + level.dispersions;
    counts[market] = (counts[market] as number) + 1;
  });
  return sums.map((sum, market) => ((counts[market] as number) > 0 ? sum / (counts[market] as number) : null));
}

/**
 * The month's deposit flows from what the markets cleared: new money by product from what the
 * bank gained in each segment, withdrawals from the share of each segment's balances that
 * left. Certificates are not withdrawn before they come due; what share renews follows the
 * term's own benchmark, as before the markets were cleared.
 */
export function franchiseDepositPlan(catalog: Catalog, franchise: FranchiseModel, guest: Guest, book: DepositBook, rates: MarketRates, plan: DepositPlan, offered: readonly boolean[] | undefined): void {
  const d = catalog.config.standin.deposits;
  const K = franchise.types.length;
  const S = franchise.segments.length;
  const gained = new Float64Array(S);
  const leaving = new Float64Array(S);
  guest.counties.forEach((_, k) => {
    for (let s = 0; s < S; s++) gained[s] = (gained[s] as number) + (guest.depositGained[k * S + s] as number);
  });
  // The share of a segment's balances that left, across the bank's counties.
  for (let s = 0; s < S; s++) {
    let held = 0;
    let lost = 0;
    guest.counties.forEach((_, k) => {
      held += guest.deposits[k * S + s] as number;
      lost += guest.depositLost[k * S + s] as number;
    });
    leaving[s] = held > 0 ? Math.min(1, lost / held) : 0;
  }
  const weights = new Float64Array(catalog.deposits.length);
  productWeights(catalog, franchise, book, rates, guest.survey, offered, weights);
  catalog.deposits.forEach((product, i) => {
    const k = franchise.typeOf[i] as number;
    let arriving = 0;
    let share = 0;
    for (let s = 0; s < S; s++) {
      arriving += (gained[s] as number) * (franchise.segmentKinds[s * K + k] as number);
      share += (franchise.kindSegments[k * S + s] as number) * (leaving[s] as number);
    }
    plan.inflow[i] = roundHalfAway(arriving * (weights[i] as number) * CENTS);
    if (product.type === 'time') {
      const gap = ((book.rate[i] as number) - surveyedDepositRate(catalog, rates, i, guest.survey)) / d.rateDispersion;
      plan.outflow[i] = 0;
      plan.renewalShare[i] = Math.min(1, d.behavior.time.rollover * exp(d.behavior.time.rateSensitivity * Math.max(-d.maxRateGapDispersions, Math.min(d.maxRateGapDispersions, gap))));
    } else {
      plan.outflow[i] = roundHalfAway((book.balance[i] as number) * share);
      plan.renewalShare[i] = 0;
    }
  });
}

/**
 * What the bank's lenders in each of its counties can close in a month in each loan market,
 * dollars (county × loan market): its offices there, at what an office closes of the market's
 * kind of loan, shared evenly among the markets of the kind the bank lends in (`postures`, null
 * for a market it does not).
 */
export function franchiseCapacity(catalog: Catalog, franchise: FranchiseModel, guest: Guest, postures: readonly (number | null)[]): Float64Array {
  const M = franchise.loanMarkets;
  const { capacity } = catalog.config.funnel;
  const sharing = new Array<number>(catalog.families.length).fill(0);
  for (let m = 0; m < M; m++) {
    const family = franchise.familyOf[m] as number;
    if (family >= 0 && postures[m] !== null && postures[m] !== undefined) sharing[family] = (sharing[family] as number) + 1;
  }
  const out = new Float64Array(guest.counties.length * M);
  guest.counties.forEach((_, k) => {
    for (let m = 0; m < M; m++) {
      const at = franchise.familyOf[m] as number;
      const family = catalog.families[at];
      if (!family || postures[m] === null || postures[m] === undefined) continue;
      out[k * M + m] = ((guest.branches[k] as number) * capacity.branch[family] + (guest.loanOffices[k] as number) * capacity.lpo[family]) / (sharing[at] as number);
    }
  });
  return out;
}

/** The month's loan plan from what borrowers asked of the bank in each loan market: applications by product, then approval by its credit standards. */
export function franchiseLoanPlan(catalog: Catalog, franchise: FranchiseModel, guest: Guest, rates: MarketRates, decisions: LendingDecisions, plan: LoanPlan, economy: ArrayLike<number> | null = null): void {
  const M = franchise.loanMarkets;
  const asked = new Float64Array(M);
  guest.counties.forEach((_, k) => {
    for (let m = 0; m < M; m++) asked[m] = (asked[m] as number) + (guest.lending[k * M + m] as number);
  });
  // Products of one loan market share what was asked of the bank there, by how many of the market's borrowers want each.
  // A loan under a government guarantee (07 §13) is for the borrowers who want one and no others: it takes its own share
  // of the market and does not stand in for the market's other loans, which share the rest.
  const wanted = (i: number) => catalog.loans[i]?.marketShare ?? 1;
  const guaranteed = (i: number) => catalog.loans[i]?.guarantee !== undefined;
  const sharing = new Array<number>(M).fill(0);
  const apart = new Array<number>(M).fill(0);
  catalog.loans.forEach((_, i) => {
    const market = franchise.marketOf[i] as number;
    if (market < 0 || (decisions.offered && !decisions.offered[i])) return;
    if (guaranteed(i)) apart[market] = (apart[market] as number) + wanted(i);
    else sharing[market] = (sharing[market] as number) + wanted(i);
  });
  // The markets clear loans
  // made, and a lender of ordinary standards makes a known share of the loans it is asked for: the
  // applications are what such a lender would have needed, so that looser standards book more of
  // them and tighter ones fewer.
  const { tiers, funnel } = catalog.config;
  const ordinary = tiers.standards[tiers.defaultStandardsLevel - 1];
  const applications = catalog.loans.map((product, i) => {
    const market = franchise.marketOf[i] as number;
    if (market < 0 || !ordinary || (decisions.offered && !decisions.offered[i])) return 0;
    const share = guaranteed(i) ? Math.min(1, wanted(i)) : (sharing[market] as number) > 0 ? (Math.max(0, 1 - (apart[market] as number)) * wanted(i)) / (sharing[market] as number) : 0;
    const made = tiers[product.credit.tiers].applicantMix.reduce((sum, mix, t) => sum + mix * (ordinary.approval[t] as number), 0) * funnel.pullThrough;
    return made > 0 ? ((asked[market] as number) * CENTS * share) / made : 0;
  });
  planLoans(catalog, rates, { countyDeposits: 0, monthsOpen: 0 }, decisions, plan, applications, economy);
}

/**
 * Month end: the bank's place in each county's markets is read back from its books. Each
 * segment's deposits are the balances of the kinds of product its customers hold; they are put
 * in the counties where the month's flows left them. Loans likewise, by loan market. Where the
 * markets are being cleared, each county's total takes the difference from what the clearing
 * counted on.
 */
export function reconcileFranchise(catalog: Catalog, franchise: FranchiseModel, guest: Guest, deposits: DepositBook, loans: LoanBook, markets: MarketState | null): void {
  const S = franchise.segments.length;
  const M = franchise.loanMarkets;
  const counties = guest.counties.length;
  const offices = guest.branches.reduce((sum, count) => sum + count, 0);
  const lenders = guest.branches.reduce((sum, count, k) => sum + count + (guest.loanOffices[k] as number), 0);

  for (let s = 0; s < S; s++) {
    let target = 0;
    catalog.deposits.forEach((_, i) => (target += ((deposits.balance[i] as number) / CENTS) * (franchise.kindSegments[(franchise.typeOf[i] as number) * S + s] as number)));
    let provisional = 0;
    for (let k = 0; k < counties; k++) provisional += Math.max(0, (guest.deposits[k * S + s] as number) - (guest.depositLost[k * S + s] as number) + (guest.depositGained[k * S + s] as number));
    for (let k = 0; k < counties; k++) {
      const counted = (guest.deposits[k * S + s] as number) - (guest.depositLost[k * S + s] as number) + (guest.depositGained[k * S + s] as number);
      // Balances with no flows to place them (opening balances, interest credited) sit where the bank's branches are.
      const now = provisional > 0 ? (Math.max(0, counted) * target) / provisional : offices > 0 ? (target * (guest.branches[k] as number)) / offices : k === 0 ? target : 0;
      if (markets) markets.segments[(guest.counties[k] as number) * S + s] = (markets.segments[(guest.counties[k] as number) * S + s] as number) + now - counted;
      guest.deposits[k * S + s] = now;
      guest.depositLost[k * S + s] = 0;
      guest.depositGained[k * S + s] = 0;
    }
  }

  // Each product's loans outstanding, from its cohorts.
  const balances = new Float64Array(catalog.loans.length);
  const perProduct = loans.grid.tiers * loans.grid.buckets;
  for (let i = 0; i < loans.grid.cells; i++) balances[Math.floor(i / perProduct)] = (balances[Math.floor(i / perProduct)] as number) + (loans.grid.balance[i] as number);
  for (let m = 0; m < M; m++) {
    let target = 0;
    catalog.loans.forEach((_, i) => {
      if (franchise.marketOf[i] === m) target += (balances[i] as number) / CENTS;
    });
    const kept = 1 - (franchise.turnover[m] as number) / MONTHS_PER_YEAR;
    let provisional = 0;
    for (let k = 0; k < counties; k++) provisional += (guest.loans[k * M + m] as number) * kept + (guest.lending[k * M + m] as number);
    for (let k = 0; k < counties; k++) {
      const placed = (guest.loans[k * M + m] as number) * kept + (guest.lending[k * M + m] as number);
      guest.loans[k * M + m] = provisional > 0 ? (placed * target) / provisional : lenders > 0 ? (target * ((guest.branches[k] as number) + (guest.loanOffices[k] as number))) / lenders : k === 0 ? target : 0;
    }
  }
}
