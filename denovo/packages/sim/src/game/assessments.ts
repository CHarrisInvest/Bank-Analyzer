import {instruments} from '@denovo/config';
/**
 * The player's bank's deposit insurance (10_capital_and_regulation.md §8; OWNER_DECISIONS 5.4.4):
 * at each quarter end the FDIC prices the bank on the quarter's figures and its last report, at the
 * schedule the fund's reserve ratio puts in force, and the next quarter's assessments accrue at
 * that rate (`bank/opex.ts`), paid as each quarter opens for the one before. A bank is newly
 * insured for its first five years, priced by its risk category; then on the established small
 * bank's scorecard; and as a large bank once its assets have stood at $10 billion or more at four
 * quarter ends running. The pricing itself is `bank/assessment.ts`'s, on the scale the other banks
 * are priced on.
 *
 * A forecast prices the bank as the game does, on the ratings it holds and the fund's reserve
 * ratio as last measured: it keeps no fund of its own.
 */
import { bookPeriod, trailingYear } from '../accounting/period';
import { ASSESSMENT_PRICINGS, type AssessmentPricing } from '@denovo/config';
import { priceAssessment, restoring, scheduleOf, type AssessmentFigures, type AssessmentResult } from '../bank/assessment';
import { ledgerBalance } from '../bank/bank';
import { pastDueByProduct } from '../bank/capital';
import { addHeldApart } from '../businesses/held-apart';
import type { Catalog } from '../bank/catalog';
import { uninsuredDeposits } from '../bank/deposit-book';
import { loanBalances } from '../bank/loan-book';
import { classTotal, netAssets, totalAssets, totalDeposits } from '../bank/measures';
import { brokeredPosition } from '../bank/wholesale';
import { MONTHS_PER_YEAR } from '../core/time';
import type { IndustryAssessments } from '../industry/assessments';
import { FUND_AT, type IndustryState } from '../industry/state';
import { bankConcentration } from './credit';
import { playerRatings } from './supervision';
import type { GameState } from './state';

const CENTS = 100;
const BPS = 10_000;
/** Quarter ends back a year, and four years. */
const YEAR_BACK = 4;
const FOUR_YEARS_BACK = 16;

export interface InsuranceState {
  /** The rate the FDIC priced the bank at for the quarter, decimal a year on its assessment base; how it was priced (its place in `ASSESSMENT_PRICINGS`) and its risk category where newly insured (1 to 4; 0 otherwise). */
  rate: number;
  pricing: number;
  riskCategory: number;
  /** The fund's reserve ratio when the bank was last priced, which chose the schedule. */
  reserveRatio: number;
  /** The month's assessment, cents: what the fund takes in from the bank. */
  monthAssessed: number;
  /** A special assessment levied on the bank (10 §10): what it pays a month, cents, and the months it has left. */
  specialMonthly: number;
  specialMonths: number;
}

/** A new bank: newly insured, well capitalized and not yet rated, at the fund's reserve ratio as the game opens. */
export function createInsuranceState(catalog: Catalog): InsuranceState {
  const config = catalog.config.assessments;
  const reserveRatio = config.fund.reserveRatioAtStart;
  const opening: AssessmentFigures = { pricing: 'newSmall', category: 'wellCapitalized', ratings: null, leverage: 0, pretaxReturn: 0, nonperforming: 0, otherRealEstate: 0, brokeredToAssets: 0, brokeredToBase: 0, domesticToBase: 0, growth: null, fourYearGrowth: null, loanMix: 0, unsecuredDebt: 0, concentration: 0, creditQuality: 0, coreDeposits: 1, liquidity: 1 };
  const priced = priceAssessment(config, opening, reserveRatio);
  return { rate: priced.rate, pricing: ASSESSMENT_PRICINGS.indexOf('newSmall'), riskCategory: priced.riskCategory, reserveRatio, monthAssessed: 0, specialMonthly: 0, specialMonths: 0 };
}

export function insuranceStateProblem(state: InsuranceState | undefined): string | null {
  if (!state || ![state.rate, state.reserveRatio, state.monthAssessed, state.specialMonthly].every((value) => Number.isFinite(value)) || !Number.isInteger(state.specialMonths) || state.specialMonths < 0) return 'this save keeps no record of the bank’s deposit insurance';
  if (!Number.isInteger(state.pricing) || state.pricing < 0 || state.pricing >= ASSESSMENT_PRICINGS.length || !Number.isInteger(state.riskCategory) || state.riskCategory < 0 || state.riskCategory > 4) return 'the bank’s deposit insurance of the save is not valid';
  return null;
}

/** How the FDIC prices the bank at the end of month `month`: large on its quarter ends (and kept so until they stand under the line as many), newly insured for its first five years, established after. */
export function playerPricing(catalog: Catalog, state: GameState, month: number): AssessmentPricing {
  const { fromAssets, quarters } = catalog.config.assessments.large;
  const record = state.thresholds;
  let over = 0;
  let under = 0;
  for (let q = 0; q < Math.min(quarters, record.quarters); q++) {
    if ((record.quarterAssets[q] as number) >= fromAssets) over += 1;
    else under += 1;
  }
  const wasLarge = ASSESSMENT_PRICINGS[state.insurance.pricing] === 'large';
  if (wasLarge ? under < quarters : over >= quarters) return 'large';
  return month + 1 < catalog.config.assessments.newlyInsuredMonths ? 'newSmall' : 'establishedSmall';
}

// Annual basis points. DIDA is a separate charge on the excess, not a
// reduction of the issuing bank's own unsecured adjustment.
export function holderAdjustment(held:number,tier1:number,base:number,terms=instruments){
  return base>0?BPS*terms.dida*Math.max(0,held-terms.threshold*Math.max(0,tier1))/base:0;
}

/** What the FDIC reads of the bank as its books stand at the month end, priced `pricing`. */
export function playerAssessmentFigures(catalog: Catalog, state: GameState, pricing: AssessmentPricing): AssessmentFigures {
  const { bank } = state;
  const { roles } = catalog;
  const balances = bank.ledger.balances;
  const capital = bank.capital;
  const ratings = playerRatings(state);
  const assets = totalAssets(catalog, balances);
  const allowance = Math.max(0, -ledgerBalance(catalog, bank.ledger, roles.allowance));
  const gross = assets + allowance;
  const pastDue = pastDueByProduct(catalog, bank).reduce((total, value) => total + value, 0) + (bank.community?.late ?? 0);
  const oreo = Math.max(0, ledgerBalance(catalog, bank.ledger, roles.otherRealEstateOwned));
  const deposits = totalDeposits(catalog, balances);
  const equity = netAssets(catalog, balances);
  const base = Math.max(0, assets - equity);
  const liabilities = classTotal(catalog, balances, 'liability');
  const brokered = brokeredPosition(catalog, bank, ratings?.composite ?? 0).brokered;
  const ratio = (numerator: number, denominator: number) => (denominator > 0 ? numerator / denominator : 0);
  const period = bookPeriod(trailingYear(state.summaries));
  const record = state.thresholds;
  const back = (quarters: number) => (record.quarters > quarters && (record.quarterAssets[quarters] as number) > 0 ? (record.quarterAssets[0] as number) / (record.quarterAssets[quarters] as number) - 1 : null);
  const held = new Float64Array(catalog.loans.length);
  loanBalances(bank.loans, held);
  addHeldApart(catalog, bank, held);
  let mix = 0;
  for (let i = 0; i < catalog.loans.length; i++) mix += Math.max(0, held[i] as number) * (catalog.loanMixRate[i] as number);
  const concentration = bankConcentration(catalog, state);
  const guidance = catalog.config.credit.concentration;
  const last = state.summaries[state.summaries.length - 1];
  return {
    pricing,
    category: capital?.category ?? 'wellCapitalized',
    ratings,
    leverage: capital?.leverageRatio ?? 0,
    pretaxReturn: ratio(period.annualPretax, period.averageAssets),
    nonperforming: ratio(pastDue + oreo, gross),
    otherRealEstate: ratio(oreo, gross),
    brokeredToAssets: ratio(brokered, assets),
    brokeredToBase: ratio(brokered, base),
    domesticToBase: ratio(deposits, base),
    growth: back(YEAR_BACK),
    fourYearGrowth: back(FOUR_YEARS_BACK),
    loanMix: ratio(mix, assets),
    unsecuredDebt:ratio(bank.finance.issues.reduce((v,i)=>v+(i.terms.entity===1&&i.terms.kind!=='preferred'&&
      (i.maturity===null||i.maturity-(capital?.period??0)>=12)?i.par:0),0),base),
    dida:holderAdjustment(bank.finance.holdings.reduce((v,h)=>v+(h.due-(capital?.period??0)>=12?h.cost+h.mark:0),0),capital?.tier1??0,base,catalog.config.instruments),
    concentration: Math.max(concentration.commercialRealEstate / guidance.commercialRealEstate.ofCapital, concentration.construction / guidance.construction.ofCapital),
    creditQuality: ratio(pastDue + oreo, (capital?.tier1 ?? 0) + allowance),
    coreDeposits: ratio(deposits - brokered, liabilities),
    liquidity: last ? ratio(last.cash + last.securities, last.totalAssets) : 0,
  };
}

/** What the FDIC would price the bank at on its books today, at a reserve ratio of the fund. */
export function pricePlayer(catalog: Catalog, state: GameState, month: number, reserveRatio: number): AssessmentResult {
  return priceAssessment(catalog.config.assessments, playerAssessmentFigures(catalog, state, playerPricing(catalog, state, month)), reserveRatio);
}

/**
 * Quarter end, once its assets have joined its record (`thresholds.ts`): the bank priced for the
 * quarter to come, at the fund's reserve ratio as just measured. Returns the pricing and the rate
 * it replaced.
 */
export function repriceInsurance(catalog: Catalog, state: GameState, month: number, reserveRatio: number): { readonly priced: AssessmentResult; readonly before: { readonly rate: number; readonly pricing: number; readonly riskCategory: number } } {
  const insurance = state.insurance;
  const before = { rate: insurance.rate, pricing: insurance.pricing, riskCategory: insurance.riskCategory };
  const priced = pricePlayer(catalog, state, month, reserveRatio);
  insurance.rate = priced.rate;
  insurance.pricing = ASSESSMENT_PRICINGS.indexOf(priced.pricing);
  insurance.riskCategory = priced.riskCategory;
  insurance.reserveRatio = reserveRatio;
  return { priced, before };
}

/** True where a new pricing is worth telling the player of: another way of pricing, another risk category, or a rate a basis point or more away. */
export function insuranceMoved(after: { readonly rate: number; readonly pricing: number; readonly riskCategory: number }, before: { readonly rate: number; readonly pricing: number; readonly riskCategory: number }): boolean {
  return after.pricing !== before.pricing || after.riskCategory !== before.riskCategory || Math.abs(after.rate - before.rate) * BPS >= 1;
}

/** The bank's insured deposits, dollars: its deposits less what is over the insurance limit. */
/** The bank's deposits over the insurance limit, dollars: its base for a special assessment. */
export function playerUninsured(catalog: Catalog, state: GameState): number {
  return uninsuredDeposits(catalog, state.bank.deposits) / CENTS;
}

/** The special assessment's charge for the month, cents, counting its months down; nothing where none is levied on the bank. */
export function specialAssessmentDue(state: GameState): number {
  const { insurance } = state;
  if (!(insurance.specialMonths > 0)) return 0;
  insurance.specialMonths -= 1;
  return insurance.specialMonthly;
}

export function playerInsured(catalog: Catalog, state: GameState): number {
  return Math.max(0, totalDeposits(catalog, state.bank.ledger.balances) - uninsuredDeposits(catalog, state.bank.deposits)) / CENTS;
}

/** Read model for Risk > Regulatory status (19 §3): the bank's deposit insurance and the fund. Dollars. */
export interface InsuranceView {
  /** The rate in force for the quarter, decimal a year; how it was priced and its risk category (1 to 4 where newly insured). */
  readonly rate: number;
  readonly pricing: AssessmentPricing;
  readonly riskCategory: number;
  /** The assessment base (assets less tangible equity) and a year's assessment on it at the rate in force. */
  readonly base: number;
  readonly yearly: number;
  /** What the FDIC would price the bank at on its books today: the measures, each term, the bounds and adjustments. */
  readonly today: { readonly figures: AssessmentFigures; readonly priced: AssessmentResult };
  /** Months until the bank is no longer newly insured; null once it is not. */
  readonly newlyInsuredMonthsLeft: number | null;
  /** The fund: its balance, insured deposits and reserve ratio as last measured, the schedule in force, whether it is being restored, and its record by quarter; null in a game without the other banks, where only the reserve ratio the bank was priced at is known. */
  readonly reserveRatio: number;
  readonly fund: {
    readonly balance: number;
    readonly insured: number;
    readonly restoring: boolean;
    readonly schedule: number;
    readonly history: readonly { readonly month: number; readonly balance: number; readonly insured: number; readonly reserveRatio: number; readonly assessed: number; readonly income: number; readonly costs: number; readonly losses: number }[];
    /** What every bank's assessments come to a year at the rates in force, the player's among them, and the share of them priced each way. */
    readonly assessments: number;
    readonly banksByPricing: Readonly<Record<AssessmentPricing, number>>;
  } | null;
}

export function insuranceView(catalog: Catalog, industry: { readonly state: IndustryState; readonly assessments: IndustryAssessments } | null, state: GameState): InsuranceView {
  const config = catalog.config.assessments;
  const insurance = state.insurance;
  const month = state.meta.monthIndex;
  const balances = state.bank.ledger.balances;
  const base = Math.max(0, totalAssets(catalog, balances) - netAssets(catalog, balances)) / CENTS;
  const reserveRatio = industry ? industry.assessments.reserveRatio(industry.state) : insurance.reserveRatio;
  const figures = playerAssessmentFigures(catalog, state, playerPricing(catalog, state, Math.max(0, month - 1)));
  const priced = priceAssessment(config, figures, reserveRatio);
  const yearly = insurance.rate * base;
  let fund: InsuranceView['fund'] = null;
  if (industry) {
    const banks = industry.state;
    const byPricing = Object.fromEntries(ASSESSMENT_PRICINGS.map((id) => [id, 0])) as Record<AssessmentPricing, number>;
    let assessments = yearly;
    for (let b = 0; b < banks.assessmentPricing.length; b++) {
      byPricing[ASSESSMENT_PRICINGS[banks.assessmentPricing[b] as number] as AssessmentPricing] += 1;
      assessments += (banks.assessed[b] as number) * MONTHS_PER_YEAR;
    }
    fund = { balance: banks.fund[FUND_AT.balance] as number, insured: banks.fund[FUND_AT.insured] as number, restoring: restoring(config, reserveRatio), schedule: scheduleOf(config, reserveRatio), history: banks.fundHistory.map((entry) => ({ ...entry })), assessments, banksByPricing: byPricing };
  }
  const left = config.newlyInsuredMonths - month;
  return {
    rate: insurance.rate,
    pricing: ASSESSMENT_PRICINGS[insurance.pricing] as AssessmentPricing,
    riskCategory: insurance.riskCategory,
    base,
    yearly,
    today: { figures, priced },
    newlyInsuredMonthsLeft: left > 0 ? left : null,
    reserveRatio,
    fund,
  };
}
