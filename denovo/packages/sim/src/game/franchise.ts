/**
 * The player's bank in the county markets (05_markets_and_geography.md §4.5, §5): how its
 * products and pricing appear to a county's customers, and how what the markets cleared comes
 * back to its books as a month's deposits and loan applications. The market side is in
 * `markets/guest.ts`; this is the bridge to the bank's own products.
 */
import type { Catalog } from '../bank/catalog';
import { planLoans, surveyedDepositRate, type DepositPlan, type LendingDecisions, type LoanPlan } from '../bank/demand';
import { planMixShift, planMoneyFunds } from '../bank/deposit-behavior';
import { certificateRunoff, type DepositBook } from '../bank/deposit-book';
import { plainDepositTerms, tierAdd, type DepositTerms, type SegmentTerms } from '../bank/deposit-pricing';
import type { LoanBook } from '../bank/loan-book';
import type { MarketRates } from '../bank/market-rates';
import { exp } from '../core/dmath';
import { roundHalfAway } from '../core/money';
import { MONTHS_PER_YEAR } from '../core/time';
import { DEPOSIT_MARKET, DM, type Guest } from '../markets/guest';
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
  // The bank's deposits are kept by the markets' segments, which come first among the catalog's and in the same order.
  if (S !== catalog.marketSegments || segments.some((id, s) => catalog.depositSegments[s]?.id !== id)) throw new RangeError(`the market data's deposit segments (${segments.join(', ')}) are not those of customers/segments.json`);
  const types = [...new Set(catalog.deposits.map((product) => product.type as string))];
  const K = types.length;
  const segmentKinds = new Float64Array(S * K);
  // Where each segment's money is kept at the bank, which for some differs from how the markets have its holdings (`catalog.segmentLines`).
  if (segments.some((id) => !dynamics.deposits.segments[id])) throw new RangeError('markets/dynamics.json has no entry for a deposit segment of the market data');
  segments.forEach((_, s) => types.forEach((type, k) => (segmentKinds[s * K + k] = catalog.segmentLines[s * catalog.depositKinds.length + catalog.depositKinds.indexOf(type as (typeof catalog.depositKinds)[number])] ?? 0)));
  return {
    segments,
    loanMarkets: markets.loanMarkets.length,
    types,
    typeOf: catalog.deposits.map((product) => types.indexOf(product.type)),
    segmentKinds,
    // A product added to the catalog since the market data was built names its market itself. Loans a partner sends (07 §14) are not made in the bank's counties: they are of no county's market.
    marketOf: catalog.loans.map((product) => (product.offered.through === 'program' ? -1 : markets.loanMarkets.findIndex((market) => market.products.includes(product.id) || market.id === product.market))),
    turnover: markets.loanMarkets.map((market) => market.turnover),
    familyOf: markets.loanMarkets.map((market) => {
      const product = catalog.loans.findIndex((p) => market.products.includes(p.id));
      return product < 0 ? -1 : (catalog.loanFamily[product] as number);
    }),
  };
}

/** How strongly each deposit product on offer draws the money of its kind: the configured mix, tilted for certificates by how each term's rate stands against the market's for the term. Nothing for a product not on offer. */
export function productWeights(catalog: Catalog, book: DepositBook, rates: MarketRates, survey: Readonly<Record<string, number>>, offered: readonly boolean[] | undefined, out: Float64Array): Float64Array {
  const d = catalog.config.standin.deposits;
  const c = catalog.config.depositBehavior.certificates;
  catalog.deposits.forEach((product, i) => {
    out[i] = 0;
    if (product.id==='hsa'||product.source==='program'||offered && !offered[i]) return;
    let weight = d.mix[product.id] ?? 0;
    if (product.type === 'time') weight *= exp(c.priceSensitivity * certificateGap(catalog, book, rates, survey, i));
    out[i] = weight;
  });
  return out;
}

/** How far a certificate's rate stands from the market's for its term, in dispersions of banks' rates, within the bounds a gap counts for. */
function certificateGap(catalog: Catalog, book: DepositBook, rates: MarketRates, survey: Readonly<Record<string, number>>, product: number): number {
  const c = catalog.config.depositBehavior.certificates;
  const term = product === catalog.depositSpecial && book.specialTerm > 0 ? book.specialTerm : undefined;
  const gap = ((book.rate[product] as number) - surveyedDepositRate(catalog, rates, product, survey, term)) / c.rateDispersion;
  return Math.max(-c.maxGapDispersions, Math.min(c.maxGapDispersions, gap));
}

/**
 * What the bank offers each segment: the rates on the kinds of product the segment's customers
 * hold, on the products of each kind that are for them, each as the segment's balances are paid
 * it (the tiers they fall in). A kind it offers them nothing of counts as paying nothing.
 * `lines` is the share of the segment's money in each kind of account, segment × kind; the
 * segments' own where it is left out.
 */
export function franchiseSegmentRates(catalog: Catalog, franchise: FranchiseModel, guest: Guest, book: DepositBook, rates: MarketRates, offered: readonly boolean[] | undefined, out: Float64Array, terms?: DepositTerms, lines?: ArrayLike<number>): Float64Array {
  const K = franchise.types.length;
  const S = franchise.segments.length;
  const all = catalog.depositSegments.length;
  const kinds = catalog.depositKinds.length;
  const weights = productWeights(catalog, book, rates, guest.survey, offered, new Float64Array(catalog.deposits.length));
  const held = new Float64Array(K);
  const weighted = new Float64Array(K);
  const drawn = new Float64Array(K);
  const plain = new Float64Array(K);
  for (let s = 0; s < S; s++) {
    held.fill(0);
    weighted.fill(0);
    drawn.fill(0);
    plain.fill(0);
    catalog.deposits.forEach((product, i) => {
      if (product.id==='hsa'||(offered && !offered[i]) || product.type === 'nib' || !catalog.depositServes[i * all + s]) return;
      const k = franchise.typeOf[i] as number;
      const balance = book.segmentBalance[i * all + s] as number;
      const rate = (book.rate[i] as number) + (terms ? tierAdd(catalog, book, terms, i, s) : 0);
      held[k] = (held[k] as number) + balance;
      weighted[k] = (weighted[k] as number) + balance * rate;
      drawn[k] = (drawn[k] as number) + (weights[i] as number);
      plain[k] = (plain[k] as number) + (weights[i] as number) * rate;
    });
    let rate = 0;
    // What the segment's own balances are paid; where it holds none of a kind yet, what the products for it offer.
    for (let k = 0; k < K; k++) {
      const line = lines ? (lines[s * kinds + catalog.depositKinds.indexOf(franchise.types[k] as (typeof catalog.depositKinds)[number])] as number) : (franchise.segmentKinds[s * K + k] as number);
      rate += line * ((held[k] as number) > 0 ? (weighted[k] as number) / (held[k] as number) : (drawn[k] as number) > 0 ? (plain[k] as number) / (drawn[k] as number) : 0);
    }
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

/** Fix renewal and early-break terms at the survey used to quote the offer, before
 * the new clearing changes the survey weights. Treasury sets its own terms later. */
function certificateTerms(catalog: Catalog, book: DepositBook, rates: MarketRates, guest: Guest, offered: readonly boolean[] | undefined, plan: DepositPlan): void {
  const c = catalog.config.depositBehavior.certificates;
  plan.breakRate.fill(0);
  catalog.deposits.forEach((product, i) => {
    if (product.type === 'time') {
      const answer = offered && !offered[i] ? 0 : exp(c.rateSensitivity * certificateGap(catalog, book, rates, guest.survey, i));
      plan.renewalShare[i] = Math.min(1, c.rollover * answer);
      // A special is not renewed as one: its holders take what the bank then offers, or leave.
      plan.rateRenewalShare[i] = i === catalog.depositSpecial ? 0 : Math.min(1, c.rateMoneyRollover * answer);
      if (i === catalog.depositSpecial) plan.renewalShare[i] = 0;
      // A holder could have what the bank now offers on the term, or what its markets pay.
      const term = i === catalog.depositSpecial && book.specialTerm > 0 ? book.specialTerm : undefined;
      plan.breakRate[i] = Math.max(offered && !offered[i] ? 0 : (book.rate[i] as number), surveyedDepositRate(catalog, rates, i, guest.survey, term));
    } else {
      plan.renewalShare[i] = 0;
      plan.rateRenewalShare[i] = 0;
    }
  });
}

/** The liquid part of each segment can switch banks. A certificate moves only when
 * paid out. Missing products leave their part of the requested mix with rivals. */
export function prepareDepositContest(catalog: Catalog, guest: Guest, book: DepositBook, rates: MarketRates, plan: DepositPlan, offered: readonly boolean[], weights: Float64Array, lines: ArrayLike<number>, terms: SegmentTerms[]): void {
  certificateTerms(catalog, book, rates, guest, offered, plan);
  const runoff = certificateRunoff(catalog, book, plan.renewalShare, { rateRenewalShare: plan.rateRenewalShare, breakRate: plan.breakRate, breakStays: plan.renewalShare });
  const S = catalog.depositSegments.length;
  const kinds = catalog.depositKinds.length;
  const available = new Uint8Array(kinds);
  terms.forEach((entry, s) => {
    available.fill(0);
    let held = 0;
    let liquid = 0;
    let hot = 0;
    catalog.deposits.forEach((product, i) => {
      const cell = i * S + s;
      if(book.programs?.[product.id])return;
      const balance = book.segmentBalance[cell] as number;
      held += balance;
      if (product.type !== 'time') {
        liquid += balance;
        hot += book.rateBalance[cell] as number;
      }
      if (catalog.depositServes[cell] && weights[i]) available[catalog.depositKindOf[i] as number] = 1;
    });
    let share = 0;
    for (let k = 0; k < kinds; k++) if (available[k]) share += lines[s * kinds + k] as number;
    entry.available = Math.min(1, share);
    entry.liquid = held > 0 ? liquid / held : 1;
    entry.exiting = held > 0 ? (runoff[s] as number) / held : 0;
    entry.rateShare = liquid > 0 ? hot / liquid : 0;
  });
}

/**
 * The month's deposit flows from what the markets cleared: each segment's new money goes to the
 * kinds of account its customers hold (as rates have moved them, `lines`) and, within a kind, to
 * the products on offer that are for them; a kind the bank offers them nothing of brings none of
 * it. Each segment's withdrawals are the share of its balances that left, the money that came
 * for the rate at its own pace. Certificates are not withdrawn before they come due; what share
 * renews follows the term's own benchmark, and those bought for their rate renew less. Then the
 * money that leaves for money market funds, and what moves between the bank's own accounts.
 */
export function franchiseDepositPlan(catalog: Catalog, franchise: FranchiseModel, guest: Guest, book: DepositBook, rates: MarketRates, plan: DepositPlan, offered: readonly boolean[] | undefined, terms: DepositTerms = plainDepositTerms(catalog), lines: ArrayLike<number> = catalog.segmentLines, contest?: readonly SegmentTerms[]): void {
  if (!contest) certificateTerms(catalog, book, rates, guest, offered, plan);
  const S = franchise.segments.length;
  const all = catalog.depositSegments.length;
  const kinds = catalog.depositKinds.length;
  const gained = new Float64Array(S);
  const forRate = new Float64Array(S);
  const leaving = new Float64Array(S);
  const leavingRate = new Float64Array(S);
  for (let s = 0; s < S; s++) {
    let held = 0;
    let heldRate = 0;
    let lost = 0;
    let lostRate = 0;
    const entry = contest?.[s];
    let rateShare = entry?.rateShare ?? 0;
    if (!entry) {
      // Standalone callers supply gross wins and losses without a prepared contest.
      let own = 0;
      let hot = 0;
      catalog.deposits.forEach((_, i) => {
        own += book.segmentBalance[i * all + s] as number;
        hot += book.rateBalance[i * all + s] as number;
      });
      rateShare = own > 0 ? Math.min(1, hot / own) : 0;
    }
    guest.counties.forEach((_, k) => {
      const balance = guest.deposits[k * S + s] as number;
      gained[s] = (gained[s] as number) + (guest.depositGained[k * S + s] as number);
      forRate[s] = (forRate[s] as number) + (guest.depositGainedRate[k * S + s] as number);
      const liquid = balance * (entry?.liquid ?? 1);
      held += liquid * (1 - rateShare);
      heldRate += liquid * rateShare;
      lost -= balance * (entry?.exiting ?? 0);
      lostRate += guest.depositLostRate[k * S + s] as number;
      lost += (guest.depositLost[k * S + s] as number) - (guest.depositLostRate[k * S + s] as number);
    });
    // The share of a segment's balances that left, across the bank's counties: of its relationship money, and of what came for the rate.
    leaving[s] = held > 0 ? Math.min(1, Math.max(0, lost) / held) : 0;
    leavingRate[s] = heldRate > 0 ? Math.min(1, lostRate / heldRate) : 0;
  }
  const weights = productWeights(catalog, book, rates, guest.survey, offered, new Float64Array(catalog.deposits.length));
  // Segment × kind: what the products on offer for the segment draw together.
  const drawn = new Float64Array(S * kinds);
  catalog.deposits.forEach((_, i) => {
    const k = catalog.depositKindOf[i] as number;
    for (let s = 0; s < S; s++) if (catalog.depositServes[i * all + s]) drawn[s * kinds + k] = (drawn[s * kinds + k] as number) + (weights[i] as number);
  });
  for (const part of [plan.inflow, plan.inflowRate, plan.outflow, plan.outflowRate]) part.fill(0);
  // Allocate cumulative cents so product rounding cannot overrun the growth room.
  const allocated = new Float64Array(S);
  // Carry the fractional cent across segments as well as across products.
  let cumulative = 0;
  for (let s = 0; s < S; s++) {
    allocated[s] = cumulative;
    cumulative += (gained[s] as number) * CENTS;
  }
  catalog.deposits.forEach((product, i) => {
    const k = catalog.depositKindOf[i] as number;
    const time = product.type === 'time';
    for (let s = 0; s < S; s++) {
      const cell = i * all + s;
      const among = drawn[s * kinds + k] as number;
      const available = contest?.[s]?.available ?? 1;
      if (catalog.depositServes[cell] && among > 0 && available > 0) {
        const before = allocated[s] as number;
        const next = before + ((gained[s] as number) * (lines[s * kinds + k] as number) * (weights[i] as number) * CENTS) / (among * available);
        const arriving = roundHalfAway(next) - roundHalfAway(before);
        allocated[s] = next;
        plan.inflow[cell] = arriving;
        // A special is bought for its rate; other money by how far the bank's rate drew it.
        plan.inflowRate[cell] = i === catalog.depositSpecial ? arriving : (gained[s] as number) > 0 ? Math.min(arriving, roundHalfAway(arriving * ((forRate[s] as number) / (gained[s] as number)))) : 0;
      }
      if (!time&&!book.programs?.[product.id]) {
        const rate = book.rateBalance[cell] as number;
        const ofRate = roundHalfAway(rate * (leavingRate[s] as number));
        plan.outflowRate[cell] = ofRate;
        plan.outflow[cell] = roundHalfAway(((book.segmentBalance[cell] as number) - rate) * (leaving[s] as number)) + ofRate;
      }
    }
  });
  planMoneyFunds(catalog, book, rates, terms, plan);
  planMixShift(catalog, book, rates.fedFunds, weights, plan);
}

/** The month's loan plan from what borrowers asked of the bank in each loan market: applications by product, then approval by its credit standards. */
export function franchiseLoanPlan(catalog: Catalog, franchise: FranchiseModel, guest: Guest, rates: MarketRates, decisions: LendingDecisions, plan: LoanPlan, economy: ArrayLike<number> | null = null, leads?: { readonly loans: ArrayLike<number>; readonly quality: ArrayLike<number> }): void {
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
  // Of what is asked in each market, the share its marketing brought, as weak as the channels that brought it (11 §4.2).
  const weaker = leads
    ? catalog.loans.map((_, i) => {
        const market = franchise.marketOf[i] as number;
        if (market < 0 || !((asked[market] as number) > 0)) return 0;
        return Math.min(1, (leads.loans[market] as number) / (asked[market] as number)) * (leads.quality[catalog.loanFamily[i] as number] as number);
      })
    : undefined;
  planLoans(catalog, rates, { countyDeposits: 0, monthsOpen: 0 }, decisions, plan, applications, economy, weaker);
}

/**
 * Month end: the bank's place in each county's markets is read back from its books. Each
 * segment's deposits are what its customers hold in the bank's books; they are put
 * in the counties where the month's flows left them. Loans likewise, by loan market. Where the
 * markets are being cleared, each county's total takes the difference from what the clearing
 * counted on.
 */
export function reconcileFranchise(catalog: Catalog, franchise: FranchiseModel, guest: Guest, deposits: DepositBook, loans: LoanBook, markets: MarketState | null, affiliatedLeases = 0): void {
  const S = franchise.segments.length;
  const M = franchise.loanMarkets;
  const counties = guest.counties.length;
  const offices = guest.branches.reduce((sum, count) => sum + count, 0);
  const lenders = guest.branches.reduce((sum, count, k) => sum + count + (guest.loanOffices[k] as number), 0);

  for (let s = 0; s < S; s++) {
    let target = 0;
    catalog.deposits.forEach((p, i) => !deposits.programs?.[p.id]&&(target += (deposits.segmentBalance[i * catalog.depositSegments.length + s] as number) / CENTS));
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
  if(loans.grid.ndfi)balances[loans.grid.ndfi.product]=loans.grid.ndfi.balance;
  if(loans.grid.abl)balances[loans.grid.abl.product]=loans.grid.abl.balance;
  if(loans.equipment){
    const p=catalog.loans.findIndex(x=>x.id==='equipment_lease');
    balances[p]=Number(balances[p])+loans.equipment.investment+affiliatedLeases;
  }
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

/**
 * A month of a projection, which carries no other banks: the banks of the bank's counties are
 * taken to follow the policy rate, which moved by `move` this month, as each kind of depositor
 * comes to be paid of it (`customers/segments.json`). What they were last surveyed offering, and
 * what each kind of depositor finds on offer in each county, move so; no rate below nothing. A
 * cut moves them by the betas for a fall and leaves the rest of what a rise would have moved
 * them to unwind, as the other banks' own rates do in the game: every month a share of what is
 * left (`behavior.deposits.lagUnwindPerMonth`), with what the game's banks had still to unwind
 * when the copy was made (`guest.followLag`).
 */
export function followPolicyRate(catalog: Catalog, franchise: FranchiseModel, guest: Guest, move: number): void {
  const S = franchise.segments.length;
  const lag = guest.followLag;
  while (lag.segments.length < S) lag.segments.push(0);
  const { rising, falling } = catalog.depositKindBeta;
  if (move !== 0) {
    const beta = move > 0 ? rising : falling;
    catalog.depositKinds.forEach((kind, k) => {
      const by = (beta[k] as number) * move;
      const surveyed = guest.survey[kind];
      if (surveyed !== undefined) guest.survey[kind] = Math.max(0, surveyed + by);
      const range = guest.surveyRange[kind];
      if (range) guest.surveyRange[kind] = { p10: Math.max(0, range.p10 + by), median: Math.max(0, range.median + by), p90: Math.max(0, range.p90 + by) };
      if (move < 0 && (surveyed !== undefined || range)) {
        const left = ((rising[k] as number) - (falling[k] as number)) * -move;
        const entry = (lag.kinds[kind] ??= { survey: 0, p10: 0, median: 0, p90: 0 });
        entry.survey += left;
        entry.p10 += left;
        entry.median += left;
        entry.p90 += left;
      }
    });
    for (let s = 0; s < S; s++) {
      const segment = catalog.depositSegments[s];
      if (!segment) continue;
      guest.counties.forEach((_, county) => {
        const at = (county * S + s) * DEPOSIT_MARKET.length + DM.localRate;
        guest.depositMarket[at] = Math.max(0, (guest.depositMarket[at] as number) + (move > 0 ? segment.betaRising : segment.betaFalling) * move);
      });
      if (move < 0) lag.segments[s] = (lag.segments[s] as number) + (segment.betaRising - segment.betaFalling) * -move;
    }
  }
  // What is left to unwind comes off, a share a month: from the survey and its spread, and from what each kind of depositor finds on offer.
  const unwind = catalog.config.industry.behavior.deposits.lagUnwindPerMonth;
  if (!(unwind > 0)) return;
  for (const kind of catalog.depositKinds) {
    const entry = lag.kinds[kind];
    if (!entry) continue;
    const take = { survey: unwind * entry.survey, p10: unwind * entry.p10, median: unwind * entry.median, p90: unwind * entry.p90 };
    const surveyed = guest.survey[kind];
    if (surveyed !== undefined) guest.survey[kind] = Math.max(0, surveyed - take.survey);
    const range = guest.surveyRange[kind];
    if (range) guest.surveyRange[kind] = { p10: Math.max(0, range.p10 - take.p10), median: Math.max(0, range.median - take.median), p90: Math.max(0, range.p90 - take.p90) };
    entry.survey -= take.survey;
    entry.p10 -= take.p10;
    entry.median -= take.median;
    entry.p90 -= take.p90;
  }
  for (let s = 0; s < S; s++) {
    const take = unwind * (lag.segments[s] as number);
    if (take === 0) continue;
    guest.counties.forEach((_, county) => {
      const at = (county * S + s) * DEPOSIT_MARKET.length + DM.localRate;
      guest.depositMarket[at] = Math.max(0, (guest.depositMarket[at] as number) - take);
    });
    lag.segments[s] = (lag.segments[s] as number) - take;
  }
}

/**
 * What each kind of depositor finds on offer has still to unwind, by segment of the county
 * markets, from what the survey has by kind (`surveyLags`): each kind weighted as the segment's
 * money is spread over the kinds of account (`marketDynamics.deposits.segments`).
 */
export function segmentLags(catalog: Catalog, franchise: FranchiseModel, kinds: Guest['followLag']['kinds']): number[] {
  return franchise.segments.map((id) => {
    const lines = catalog.config.marketDynamics.deposits.segments[id]?.lines ?? {};
    let lagged = 0;
    for (const kind of Object.keys(lines).sort()) lagged += (lines[kind] ?? 0) * (kinds[kind]?.survey ?? 0);
    return lagged;
  });
}
