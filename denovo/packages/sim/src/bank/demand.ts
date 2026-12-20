/**
 * Phase 1 stand-in for market sizing and clearing (23_roadmap.md, Phase 1): with no competitors
 * simulated yet, the bank wins a share of its home county's flows that grows from opening and
 * responds to its own pricing. Phases 3 and 4 replace this module with the real market model.
 * Nothing here is random, so it is the same in stochastic and expectation mode.
 */
import { exp, log } from '../core/dmath';
import { apportion, roundHalfAway } from '../core/money';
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

/** The median rate other banks pay on a deposit product; for a certificate, at its own term or at `termMonths`. */
export function marketDepositRate(catalog: Catalog, rates: MarketRates, product: number, termMonths?: number): number {
  const p = catalog.deposits[product];
  if (!p) throw new RangeError(`no deposit product ${product}`);
  if (p.type === 'nib') return 0;
  // Local governments are paid by their own rule, whatever kind of account their money is in.
  const rule = product === catalog.publicFunds ? catalog.config.wholesale.publicFunds.market : catalog.config.standin.deposits.marketRates[p.type];
  if (!rule) throw new RangeError(`markets/standin.json has no market rate for deposit type ${p.type}`);
  const base = rule.benchmark === 'treasuryAtTerm' ? treasuryYield(rates, termMonths ?? p.termMonths ?? 1) : benchmarkRate(rates, rule.benchmark);
  return base * rule.multiple;
}

/**
 * The rate a deposit product is set against: what the banks of the bank's counties offered on
 * its kind when they were last surveyed, or the stand-in's rule where there is no survey. A
 * survey has one figure for all certificates, so a term takes it with the difference the
 * stand-in's curve puts between that term and the terms taken together.
 */
export function surveyedDepositRate(catalog: Catalog, rates: MarketRates, product: number, survey: Readonly<Record<string, number>> | null | undefined, termMonths?: number): number {
  const p = catalog.deposits[product];
  if (!p) throw new RangeError(`no deposit product ${product}`);
  const local = survey ? survey[p.type] : undefined;
  if (p.type === 'nib') return 0;
  if (local === undefined) return marketDepositRate(catalog, rates, product, termMonths);
  if (p.type !== 'time') return local;
  const { mix } = catalog.config.standin.deposits;
  let weight = 0;
  let average = 0;
  catalog.deposits.forEach((other, i) => {
    // The terms taken together are the standing ones: a special is of no fixed term.
    if (other.type !== 'time' || other.special) return;
    weight += mix[other.id] ?? 0;
    average += (mix[other.id] ?? 0) * marketDepositRate(catalog, rates, i);
  });
  return Math.max(0, local + marketDepositRate(catalog, rates, product, termMonths) - (weight > 0 ? average / weight : 0));
}

export interface DepositPlan {
  /** New money by product × segment of `catalog.depositSegments`, cents; and the part of it that comes for the rate. */
  readonly inflow: Float64Array;
  readonly inflowRate: Float64Array;
  /** Withdrawals from accounts without a term, by product × segment, cents; and the part taken from money that came for the rate. */
  readonly outflow: Float64Array;
  readonly outflowRate: Float64Array;
  /** Share of maturing certificates that renew, by product; and of those bought for their rate. */
  readonly renewalShare: Float64Array;
  readonly rateRenewalShare: Float64Array;
  /** By product: the rate a holder of a certificate could have today; nothing where none is broken early. */
  readonly breakRate: Float64Array;
  /** Money its owners move between the bank's kinds of account, product × segment, cents; and how far each shift goes this month. */
  readonly shiftOut: Float64Array;
  readonly shiftInto: Float64Array;
  readonly shiftSteps: Float64Array;
}

export function createDepositPlan(catalog: Catalog): DepositPlan {
  const n = catalog.deposits.length;
  const cells = () => new Float64Array(n * catalog.depositSegments.length);
  return { inflow: cells(), inflowRate: cells(), outflow: cells(), outflowRate: cells(), renewalShare: new Float64Array(n), rateRenewalShare: new Float64Array(n), breakRate: new Float64Array(n), shiftOut: cells(), shiftInto: cells(), shiftSteps: new Float64Array(catalog.config.depositBehavior.mixShift.shifts.length) };
}

/**
 * Holds the new money of a month's plan to `room`, cents, each cell in proportion: what a bank
 * whose growth is held takes. Returns what it takes.
 */
export function holdInflow(plan: DepositPlan, room: number): number {
  let arriving = 0;
  for (let cell = 0; cell < plan.inflow.length; cell++) arriving += plan.inflow[cell] as number;
  if (!(arriving > room)) return arriving;
  const share = Math.max(0, room) / arriving;
  let taken = 0;
  for (let cell = 0; cell < plan.inflow.length; cell++) {
    plan.inflow[cell] = Math.floor((plan.inflow[cell] as number) * share);
    plan.inflowRate[cell] = Math.min(plan.inflowRate[cell] as number, plan.inflow[cell] as number);
    taken += plan.inflow[cell] as number;
  }
  return taken;
}

/**
 * The month's deposit flows given the rates in `book.rate`. Products the bank does not offer take
 * in nothing. With no market to say whose the money is, a product's new money belongs to the
 * segments it is for and what leaves comes from each by what it holds.
 */
export function planDeposits(catalog: Catalog, book: DepositBook, rates: MarketRates, market: HomeMarket, plan: DepositPlan, offered?: readonly boolean[]): void {
  const d = catalog.config.standin.deposits;
  const S = catalog.depositSegments.length;
  const flow = market.countyDeposits * CENTS_PER_DOLLAR * d.contestableShareMonthly * d.matureShare * rampFactor(market.monthsOpen, d.rampMonths);
  for (const part of [plan.inflow, plan.inflowRate, plan.outflow, plan.outflowRate, plan.breakRate, plan.shiftOut, plan.shiftInto, plan.shiftSteps]) part.fill(0);
  catalog.deposits.forEach((p, i) => {
    if(p.source==='correspondent'||p.id==='hsa'||p.source==='program')return; // Cleared once from the domestic bank roster.
    // The bank's rate against the market's, in units of how far apart banks' rates usually are.
    const gap = p.type === 'nib' ? 0 : ((book.rate[i] as number) - marketDepositRate(catalog, rates, i)) / d.rateDispersion;
    const bounded = Math.max(-d.maxRateGapDispersions, Math.min(d.maxRateGapDispersions, gap));
    const arriving = offered && !offered[i] ? 0 : roundHalfAway(flow * (d.mix[p.id] ?? 0) * exp(d.priceSensitivity * bounded));
    apportion(arriving, catalog.depositSplit, i * S, S, plan.inflow, i * S);
    if (p.type === 'time') {
      plan.renewalShare[i] = offered && !offered[i] ? 0 : Math.min(1, d.behavior.time.rollover * exp(d.behavior.time.rateSensitivity * bounded));
      plan.rateRenewalShare[i] = plan.renewalShare[i] as number;
    } else {
      const behavior = d.behavior[p.type];
      // Paying below market speeds attrition; paying above it does not slow attrition below the base rate.
      const attrition = Math.min(1, behavior.attritionMonthly * exp(behavior.rateSensitivity * Math.max(0, -bounded)));
      apportion(roundHalfAway((book.balance[i] as number) * attrition), book.segmentBalance, i * S, S, plan.outflow, i * S, 1, true);
      plan.renewalShare[i] = 0;
      plan.rateRenewalShare[i] = 0;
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
  /** The term sheet: for each product × term of the catalog, the position of the option chosen; every term at its default when left out. */
  readonly terms?: ArrayLike<number>;
  /** By product × tier: the most of the approvable applications of the tier the bank will book, 0 to 1; all of them when left out. */
  readonly tierLimits?: ArrayLike<number>;
  /** By product: what multiplies the share of approved loans that close, from the loan origination system and automated underwriting (`game/technology.ts`); 1 when left out. */
  readonly through?: ArrayLike<number>;
}

export interface LoanPlan {
  /** Loans approved and taken up by product × tier row, cents: what enters the pipeline, to close when its time comes. */
  readonly volume: Float64Array;
  /** The month's applications and approvals by row, cents. */
  readonly applications: Float64Array;
  readonly approved: Float64Array;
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
  /**
   * How the loans are written, by row (07 §3.3): the months their payments are worked out over,
   * the lowest a floating rate may fall (0: no floor of the loan's own), the share lent at a
   * floating rate on a product that comes at a fixed one, and how much of a prepayment penalty
   * they carry.
   */
  readonly amort: Float64Array;
  readonly floor: Float64Array;
  readonly floating: Float64Array;
  readonly penalty: Float64Array;
}

export function createLoanPlan(catalog: Catalog): LoanPlan {
  const rows = catalog.loans.length * catalog.tiers;
  const amort = new Float64Array(rows);
  for (let row = 0; row < rows; row++) amort[row] = catalog.loanTermMonths[(row / catalog.tiers) | 0] as number;
  return { volume: new Float64Array(rows), applications: new Float64Array(rows), approved: new Float64Array(rows), coupon: new Float64Array(rows), spread: new Float64Array(rows), risk: new Float64Array(rows), severity: new Float64Array(rows).fill(1), amort, floor: new Float64Array(rows), floating: new Float64Array(rows), penalty: new Float64Array(rows) };
}

/** What a product's term sheet multiplies, against every term at its default; and what it does to the loan itself. */
export interface TermEffects {
  demand: number;
  approval: number;
  pd: number;
  lgd: number;
  /** The months payments are worked out over, as a multiple of the product's. */
  termScale: number;
  /** A floor this far under the rate a floating loan is approved at; null for none. */
  floorUnderStart: number | null;
  /** The share lent at a floating rate, on a product that comes at a fixed one. */
  floatingShare: number;
  /** How much of a prepayment penalty the loans carry, from none to all. */
  penalty: number;
  /** The checking money a borrower keeps with the bank as a share of what it borrows (a deposit relationship the terms require). */
  depositShare: number;
}

export function noTermEffects(): TermEffects {
  return { demand: 1, approval: 1, pd: 1, lgd: 1, termScale: 1, floorUnderStart: null, floatingShare: 0, penalty: 0, depositShare: 0 };
}

/** The effects of the options chosen for one product; nothing where `terms` is left out. */
export function termEffects(catalog: Catalog, product: number, terms: ArrayLike<number> | undefined, out: TermEffects = noTermEffects()): TermEffects {
  out.demand = 1;
  out.approval = 1;
  out.pd = 1;
  out.lgd = 1;
  out.termScale = 1;
  out.floorUnderStart = null;
  out.floatingShare = 0;
  out.penalty = 0;
  out.depositShare = 0;
  if (!terms) return out;
  const count = catalog.terms.length;
  catalog.terms.forEach((term, k) => {
    if (!term.applies[product]) return;
    const option = catalog.config.funnel.terms[k]?.options[terms[product * count + k] as number];
    if (!option) throw new RangeError(`${catalog.loans[product]?.id}: no such option of the term ${term.id}`);
    out.demand *= option.demand;
    out.approval *= option.approval;
    out.pd *= option.pd;
    out.lgd *= option.lgd;
    if (option.termScale !== undefined) out.termScale *= option.termScale;
    if (option.floorUnderStart !== undefined) out.floorUnderStart = out.floorUnderStart === null ? option.floorUnderStart : Math.min(out.floorUnderStart, option.floorUnderStart);
    if (option.floatingShare !== undefined) out.floatingShare = Math.max(out.floatingShare, option.floatingShare);
    if (option.penalty !== undefined) out.penalty = Math.max(out.penalty, option.penalty);
    if (option.depositShare !== undefined) out.depositShare = Math.max(out.depositShare, option.depositShare);
  });
  return out;
}

/** The share of a kind of applicant in each tier, with the economy's applicant shift (appendix B §3.2): in a downturn applicants move from the strongest tiers to the weakest. */
export function applicantMix(catalog: Catalog, kind: 'consumer' | 'commercial', shift: number, out: number[]): number[] {
  const base = catalog.config.tiers[kind].applicantMix;
  const { from, to } = catalog.config.funnel.applicantShift;
  if (shift === 0) {
    for (let t = 0; t < base.length; t++) out[t] = base[t] as number;
    out.length = base.length;
    return out;
  }
  let total = 0;
  for (let t = 0; t < base.length; t++) {
    out[t] = Math.max(0, (base[t] as number) - shift * (from[t] as number) + shift * (to[t] as number));
    total += out[t] as number;
  }
  for (let t = 0; t < base.length; t++) out[t] = total > 0 ? (out[t] as number) / total : 0;
  return out;
}

/**
 * The month's origination funnel given the bank's pricing, credit standards, term sheet and tier
 * limits (07_lending_and_credit.md §4): applications by tier, the share approved, and the share
 * of those that take the loan. With `asked` (cents of applications by product, as the loan
 * markets cleared) the stand-in's own sizing is not used: applications are those, and the bank's
 * pricing has already had its say. `economy` is the national economy's values, for how
 * applicants weaken and lenders tighten in a downturn; an economy at rest when null. `weaker` is by
 * product how far marketing's leads shift its applicants besides, in the same measure.
 */
export function planLoans(catalog: Catalog, rates: MarketRates, market: HomeMarket, decisions: LendingDecisions, plan: LoanPlan, asked?: ArrayLike<number>, economy: ArrayLike<number> | null = null, weaker?: ArrayLike<number>): void {
  const l = catalog.config.standin.loans;
  const tiers = catalog.config.tiers;
  const funnel = catalog.config.funnel;
  const ramp = rampFactor(market.monthsOpen, l.rampMonths);
  const shift = economy ? Math.max(0, economy[catalog.macro.layout.at.applicantShift] as number) : 0;
  const mix: number[] = [];
  const effects = noTermEffects();
  const floatingIndex = benchmarkRate(rates, catalog.loanFloatingIndex);
  catalog.loans.forEach((p, product) => {
    const pricing = tiers.pricingLevels[(decisions.pricingLevel[product] as number) - 1];
    const standards = tiers.standards[(decisions.standardsLevel[product] as number) - 1];
    if (!pricing || !standards) throw new RangeError(`${p.id}: pricing and standards levels run from 1 to 5`);
    // The stand-in knows the products it was written for; any other draws no applications from it.
    const countyMonthly = (market.countyDeposits * CENTS_PER_DOLLAR * (l.annualDemandShareOfDeposits[p.id] ?? 0)) / MONTHS_PER_YEAR;
    termEffects(catalog, product, decisions.terms, effects);
    const applications = (asked ? (asked[product] as number) : countyMonthly * l.matureShare * ramp * exp(-l.priceSensitivity * pricing.dispersions) * (market.loanDemandMultiple ?? 1)) * effects.demand;
    const tierSet = tiers[p.credit.tiers];
    // Borrowers brought by bought leads and broad mail are weaker (`weaker`, by product, in the same measure); by referrals, stronger.
    applicantMix(catalog, p.credit.tiers, shift + (weaker ? (weaker[product] as number) : 0), mix);
    // When lenders everywhere tighten, the same standard approves fewer; when they ease, more.
    const tightening = economy ? (economy[catalog.loanTighteningAt[product] as number] as number) : 0;
    const approving = Math.max(0, 1 - funnel.tightening.effect * tightening) * effects.approval;
    const base = benchmarkRate(rates, p.rate.benchmark);
    // Looser standards let in weaker borrowers within each tier; a rate above the market's draws those with fewer choices.
    const above = Math.max(0, pricing.dispersions * l.rateDispersion);
    const { adverseSelection } = catalog.config.credit;
    const risk = log(standards.pdMultiplier * effects.pd) + log(1 + Math.min(adverseSelection.cap, adverseSelection.perRate * above));
    const offered = !(decisions.offered && !decisions.offered[product]);
    for (let tier = 0; tier < catalog.tiers; tier++) {
      const row = product * catalog.tiers + tier;
      // A guarantee program may cap what its loans charge over their benchmark (07 §13).
      const spread = Math.min(catalog.loanSpreadCap[product] as number, p.rate.spread + pricing.dispersions * l.rateDispersion + (tierSet.rateAdd[tier] as number));
      const applied = offered ? applications * (mix[tier] as number) : 0;
      const approved = applied * Math.min(1, (standards.approval[tier] as number) * approving) * (decisions.tierLimits ? (decisions.tierLimits[row] as number) : 1);
      plan.applications[row] = roundHalfAway(applied);
      plan.approved[row] = roundHalfAway(approved);
      plan.volume[row] = roundHalfAway(approved * Math.min(funnel.mostPullThrough, funnel.pullThrough * (decisions.through ? (decisions.through[product] as number) : 1)));
      // The share lent at a floating rate starts as far under the fixed rate as its index is under the product's benchmark.
      const quoted = Math.max(p.rate.floor ?? 0, base + spread);
      plan.coupon[row] = effects.floatingShare > 0 ? Math.max(p.rate.floor ?? 0, quoted - effects.floatingShare * (base - floatingIndex)) : quoted;
      plan.spread[row] = spread;
      plan.risk[row] = risk;
      plan.severity[row] = standards.lgdMultiplier * effects.lgd;
      plan.amort[row] = effects.termScale === 1 ? p.term.amortMonths : Math.max(1, Math.round(p.term.amortMonths * effects.termScale));
      plan.floor[row] = effects.floorUnderStart === null ? 0 : Math.max(0, quoted - effects.floorUnderStart);
      plan.floating[row] = effects.floatingShare;
      plan.penalty[row] = effects.penalty;
    }
  });
}
