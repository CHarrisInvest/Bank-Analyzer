/**
 * Phase 1 stand-in for market sizing and clearing (23_roadmap.md, Phase 1): with no competitors
 * simulated yet, the bank wins a share of its home county's flows that grows from opening and
 * responds to its own pricing. Phases 3 and 4 replace this module with the real market model.
 * Nothing here is random, so it is the same in stochastic and expectation mode.
 */
import { exp, log } from '../core/dmath';
import { roundHalfAway } from '../core/money';
import { MONTHS_PER_YEAR } from '../core/time';
import type { Catalog } from './catalog';
import type { DepositBook } from './deposit-book';
import { benchmarkRate, treasuryYield, type MarketRates } from './market-rates';

const CENTS_PER_DOLLAR = 100;

export interface HomeMarket {
  /** Deposits of every institution in the bank's home county, dollars. */
  readonly countyDeposits: number;
  /** Whole months since the bank opened; 0 in its first month. */
  readonly monthsOpen: number;
  /** What the business cycle multiplies loan applications by; 1 when left out. */
  readonly loanDemandMultiple?: number;
}

/** Share of its mature footprint a bank has reached: a straight ramp from opening. */
export function rampFactor(monthsOpen: number, rampMonths: number): number {
  return Math.min(1, (monthsOpen + 1) / rampMonths);
}

/** The median rate other banks pay on a deposit product. */
export function marketDepositRate(catalog: Catalog, rates: MarketRates, product: number): number {
  const p = catalog.deposits[product];
  if (!p) throw new RangeError(`no deposit product ${product}`);
  if (p.type === 'nib') return 0;
  const rule = catalog.config.standin.deposits.marketRates[p.type as 'ib_transaction' | 'savings' | 'mmda' | 'time'];
  if (!rule) throw new RangeError(`markets/standin.json has no market rate for deposit type ${p.type}`);
  const base = rule.benchmark === 'treasuryAtTerm' ? treasuryYield(rates, p.termMonths ?? 1) : benchmarkRate(rates, rule.benchmark);
  return base * rule.multiple;
}

/**
 * The rate a deposit product is set against: what the banks of the bank's counties offered on
 * its kind when they were last surveyed, or the stand-in's rule where there is no survey. A
 * survey has one figure for all certificates, so a term takes it with the difference the
 * stand-in's curve puts between that term and the terms taken together.
 */
export function surveyedDepositRate(catalog: Catalog, rates: MarketRates, product: number, survey: Readonly<Record<string, number>> | null | undefined): number {
  const p = catalog.deposits[product];
  if (!p) throw new RangeError(`no deposit product ${product}`);
  const local = survey ? survey[p.type] : undefined;
  if (p.type === 'nib') return 0;
  if (local === undefined) return marketDepositRate(catalog, rates, product);
  if (p.type !== 'time') return local;
  const { mix } = catalog.config.standin.deposits;
  let weight = 0;
  let average = 0;
  catalog.deposits.forEach((other, i) => {
    if (other.type !== 'time') return;
    weight += mix[other.id] as number;
    average += (mix[other.id] as number) * marketDepositRate(catalog, rates, i);
  });
  return Math.max(0, local + marketDepositRate(catalog, rates, product) - (weight > 0 ? average / weight : 0));
}

export interface DepositPlan {
  /** New money by product, cents. */
  readonly inflow: Float64Array;
  /** Withdrawals from accounts without a term, by product, cents. */
  readonly outflow: Float64Array;
  /** Share of maturing certificates that renew, by product. */
  readonly renewalShare: Float64Array;
}

export function createDepositPlan(catalog: Catalog): DepositPlan {
  const n = catalog.deposits.length;
  return { inflow: new Float64Array(n), outflow: new Float64Array(n), renewalShare: new Float64Array(n) };
}

/** The month's deposit flows given the rates in `book.rate`. Products the bank does not offer take in nothing. */
export function planDeposits(catalog: Catalog, book: DepositBook, rates: MarketRates, market: HomeMarket, plan: DepositPlan, offered?: readonly boolean[]): void {
  const d = catalog.config.standin.deposits;
  const flow = market.countyDeposits * CENTS_PER_DOLLAR * d.contestableShareMonthly * d.matureShare * rampFactor(market.monthsOpen, d.rampMonths);
  catalog.deposits.forEach((p, i) => {
    // The bank's rate against the market's, in units of how far apart banks' rates usually are.
    const gap = p.type === 'nib' ? 0 : ((book.rate[i] as number) - marketDepositRate(catalog, rates, i)) / d.rateDispersion;
    const bounded = Math.max(-d.maxRateGapDispersions, Math.min(d.maxRateGapDispersions, gap));
    plan.inflow[i] = offered && !offered[i] ? 0 : roundHalfAway(flow * (d.mix[p.id] as number) * exp(d.priceSensitivity * bounded));
    if (p.type === 'time') {
      plan.outflow[i] = 0;
      plan.renewalShare[i] = Math.min(1, d.behavior.time.rollover * exp(d.behavior.time.rateSensitivity * bounded));
    } else {
      const behavior = d.behavior[p.type as 'nib' | 'ib_transaction' | 'savings' | 'mmda'];
      // Paying below market speeds attrition; paying above it does not slow attrition below the base rate.
      const attrition = Math.min(1, behavior.attritionMonthly * exp(behavior.rateSensitivity * Math.max(0, -bounded)));
      plan.outflow[i] = roundHalfAway((book.balance[i] as number) * attrition);
      plan.renewalShare[i] = 0;
    }
  });
}

export interface LendingDecisions {
  /** Pricing level 1 (aggressive) to 5 (high), by loan product. */
  readonly pricingLevel: ArrayLike<number>;
  /** Credit standards level 1 (very loose) to 5 (very tight), by loan product. */
  readonly standardsLevel: ArrayLike<number>;
  /** Products the bank offers; all of them when left out. */
  readonly offered?: readonly boolean[];
}

export interface LoanPlan {
  /** Loans closed by product × tier row, cents. */
  readonly volume: Float64Array;
  /** Their coupon and spread over the product's benchmark, by row. */
  readonly coupon: Float64Array;
  readonly spread: Float64Array;
  /**
   * What the standards and the pricing the loans are made on do to their credit, by row
   * (07_lending_and_credit.md §3.2): added to the logit of the default probability, and
   * multiplying the loss on a default.
   */
  readonly risk: Float64Array;
  readonly severity: Float64Array;
}

export function createLoanPlan(catalog: Catalog): LoanPlan {
  const rows = catalog.loans.length * catalog.tiers;
  return { volume: new Float64Array(rows), coupon: new Float64Array(rows), spread: new Float64Array(rows), risk: new Float64Array(rows), severity: new Float64Array(rows).fill(1) };
}

/**
 * The month's loan originations given the bank's pricing and credit standards. With `asked`
 * (cents of applications by product, as the loan markets cleared) the stand-in's own sizing is
 * not used: applications are those, and the bank's pricing has already had its say.
 */
export function planLoans(catalog: Catalog, rates: MarketRates, market: HomeMarket, decisions: LendingDecisions, plan: LoanPlan, asked?: ArrayLike<number>): void {
  const l = catalog.config.standin.loans;
  const tiers = catalog.config.tiers;
  const ramp = rampFactor(market.monthsOpen, l.rampMonths);
  catalog.loans.forEach((p, product) => {
    const pricing = tiers.pricingLevels[(decisions.pricingLevel[product] as number) - 1];
    const standards = tiers.standards[(decisions.standardsLevel[product] as number) - 1];
    if (!pricing || !standards) throw new RangeError(`${p.id}: pricing and standards levels run from 1 to 5`);
    // The stand-in knows the products it was written for; any other draws no applications from it.
    const countyMonthly = (market.countyDeposits * CENTS_PER_DOLLAR * (l.annualDemandShareOfDeposits[p.id] ?? 0)) / MONTHS_PER_YEAR;
    const applications = asked ? (asked[product] as number) : countyMonthly * l.matureShare * ramp * exp(-l.priceSensitivity * pricing.dispersions) * (market.loanDemandMultiple ?? 1);
    const tierSet = tiers[p.credit.tiers];
    const base = benchmarkRate(rates, p.rate.benchmark);
    // Looser standards let in weaker borrowers within each tier; a rate above the market's draws those with fewer choices.
    const above = Math.max(0, pricing.dispersions * l.rateDispersion);
    const { adverseSelection } = catalog.config.credit;
    const risk = log(standards.pdMultiplier) + log(1 + Math.min(adverseSelection.cap, adverseSelection.perRate * above));
    for (let tier = 0; tier < catalog.tiers; tier++) {
      const row = product * catalog.tiers + tier;
      const spread = p.rate.spread + pricing.dispersions * l.rateDispersion + (tierSet.rateAdd[tier] as number);
      plan.volume[row] = decisions.offered && !decisions.offered[product] ? 0 : roundHalfAway(applications * (tierSet.applicantMix[tier] as number) * (standards.approval[tier] as number) * l.pullThrough);
      plan.coupon[row] = Math.max(p.rate.floor ?? 0, base + spread);
      plan.spread[row] = spread;
      plan.risk[row] = risk;
      plan.severity[row] = standards.lgdMultiplier;
    }
  });
}
