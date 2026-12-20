/**
 * Compliance programs (10_capital_and_regulation.md §12): BSA/AML, consumer compliance, IT and
 * cybersecurity, third-party risk and privacy, each run at a spending posture against what the
 * bank's size and complexity call for. A program is a cost and a standing: what is spent on it
 * moves where it stands a share of the way each month, and where it stands sets the odds of an
 * examiner's finding on it and of a civil money penalty.
 *
 * What a program costs at a posture is that share of what the bank's size and complexity call
 * for, part people and part vendors (7.P2): its staff share is people of the risk and compliance
 * function, read into what that function's work calls for (`operations.ts`, `operationsStaff`)
 * and hired as staff are; the rest, and all that partners call for, is bought, here.
 *
 * What examiners read is kept at each month end (where each program stands, a year of lending
 * through partners, the commercial real estate of each quarter end, the age of the property held).
 * Findings and penalties come of exams in the game alone: a forecast pays for the programs, and
 * for heightened risk management where the bank stands past the guidance on commercial real estate.
 */
import { COMPLIANCE_PROGRAMS, type ComplianceDriver, type ComplianceProgram } from '@denovo/config';
import { credit, debit, post } from '../accounting/ledger';
import type { Catalog } from '../bank/catalog';
import { loanBalances } from '../bank/loan-book';
import type { AddedCosts } from '../bank/opex';
import { grossLoans, totalAssets, totalDeposits } from '../bank/measures';
import { pow } from '../core/dmath';
import { cents } from '../core/money';
import { MONTHS_PER_YEAR } from '../core/time';
import type { GameState } from './state';

const CENTS = 100;

/** A civil money penalty paid. Cents. */
export interface Penalty {
  readonly month: number;
  /** Position of the program among `COMPLIANCE_PROGRAMS`. */
  readonly program: number;
  readonly amount: number;
}

export interface ComplianceState {
  /** By program (`COMPLIANCE_PROGRAMS`): where it stands against what the bank's size and complexity call for; 1 is as they call for. */
  strength: Float64Array;
  /** What partners sent in each of the last twelve months, cents; `partnerAt` is the slot the coming month takes. */
  partnerLent: Float64Array;
  partnerAt: number;
  /** Commercial real estate at the last quarter ends, cents, and how many have been kept: `propertyAt` is the slot the next quarter end takes. */
  propertyLoans: Float64Array;
  propertyAt: number;
  quarters: number;
  /** Product × month of age: what the property held in each product's pool was booked at, by the months it has been held; the last slot holds what is past the limit. */
  propertyAges: Float64Array;
  /** By program: a civil money penalty assessed and to be paid, cents. */
  penaltyDue: Float64Array;
  /** What the month paid in penalties, cents: not deductible. */
  penaltyPaid: number;
  /** The penalties paid, oldest first. */
  penalties: Penalty[];
  /** 1 where property was held past the limit at the last month end. */
  propertyFlagged: number;
}

export function createComplianceState(catalog: Catalog): ComplianceState {
  const config = catalog.config.compliance;
  return {
    strength: new Float64Array(COMPLIANCE_PROGRAMS.length).fill(config.level.standard),
    partnerLent: new Float64Array(MONTHS_PER_YEAR),
    partnerAt: 0,
    propertyLoans: new Float64Array(config.concentration.growthQuarters + 1),
    propertyAt: 0,
    quarters: 0,
    propertyAges: new Float64Array(catalog.loans.length * (config.propertyHoldingMonths + 1)),
    penaltyDue: new Float64Array(COMPLIANCE_PROGRAMS.length),
    penaltyPaid: 0,
    penalties: [],
    propertyFlagged: 0,
  };
}

export function complianceStateProblem(catalog: Catalog, state: ComplianceState | undefined): string | null {
  const fresh = createComplianceState(catalog);
  if (!state || typeof state !== 'object') return 'this save keeps no record of the bank’s compliance programs';
  const arrays = ['strength', 'partnerLent', 'propertyLoans', 'propertyAges', 'penaltyDue'] as const;
  if (arrays.some((key) => !(state[key] instanceof Float64Array) || state[key].length !== fresh[key].length) || !Array.isArray(state.penalties)) return 'this save was made with compliance programs of another shape';
  const whole = [state.partnerAt, state.propertyAt, state.quarters, state.penaltyPaid, state.propertyFlagged].every((value) => Number.isSafeInteger(value));
  if (!whole || state.partnerAt < 0 || state.partnerAt >= MONTHS_PER_YEAR || state.propertyAt < 0 || state.propertyAt >= fresh.propertyLoans.length || !state.strength.every((value) => value > 0 && Number.isFinite(value))) return 'the compliance programs of the save are not valid';
  return null;
}

/** Balances a program's cost turns on, cents. */
export function complianceDrivers(catalog: Catalog, state: GameState): Readonly<Record<ComplianceDriver, number>> {
  const { bank } = state;
  const balances = bank.ledger.balances;
  const held = new Float64Array(catalog.loans.length);
  loanBalances(bank.loans, held);
  const household = catalog.config.compliance.householdSegments as readonly string[];
  let householdLoans = 0;
  catalog.loans.forEach((product, i) => {
    if (household.includes(product.segment)) householdLoans += held[i] as number;
  });
  return { assets: totalAssets(catalog, balances), deposits: totalDeposits(catalog, balances), loans: grossLoans(catalog, balances), householdLoans };
}

/** What a program calls for, a year, dollars: what the bank's size calls for (at opening prices, and on balances), and what partners add (at opening prices). */
export interface ProgramNeed {
  readonly fixed: number;
  readonly onBalances: number;
  readonly partners: number;
}

// 6.3.8 covers funded dealer origination programs, including those in
// bank operating subsidiaries. A referral-only vendor does not underwrite.
// An outside BHC lessor does not put its production on the bank's return.
function dealerPrograms(s: GameState, month?: number) {
  let count = 0;
  for (const d of s.entityBooks?.leases ?? []) {
    const terms = s.businesses.cases.find(b => b.id === d.id)?.terms;
    if (terms?.route.mode !== 'partner' || terms.line === 'leasingCompany') continue;
    const h = d.history.at(-1);
    if (month !== undefined) count += h?.month === month ? h.vendor : 0;
    else if (d.exit === undefined) count++;
  }
  return count;
}

export function supervisedPrograms(state: GameState): number {
  return state.programs.partners.programs.length + (state.entityBooks?.leases ? dealerPrograms(state) : 0);
}

export function programNeeds(catalog: Catalog, state: GameState, drivers = complianceDrivers(catalog, state)): readonly ProgramNeed[] {
  const config = catalog.config.compliance;
  const partners = supervisedPrograms(state);
  return COMPLIANCE_PROGRAMS.map((id) => {
    const program = config.programs[id];
    let onBalances = 0;
    for (const [driver, rate] of Object.entries(program.perDollar) as [ComplianceDriver, number][]) onBalances += (rate * drivers[driver]) / CENTS;
    // Central second-line oversight is distinct from the desk's direct
    // monitoring and file review. Include its people in operating demand.
    if(state.entityBooks?.services&&(id==='bsaAml'||id==='thirdParty')){
      for(const d of state.entityBooks.services.desks){
        const x=d.history.at(-1)?.program;
        if(!x)continue;
        onBalances+=program.perPartner*x.book.programs.length;
      }
    }
    return { fixed: program.fixed, onBalances, partners: program.perPartner * partners };
  });
}

/** How far prices have risen since the bank opened, as the operating cost lines have them. */
export function priceLevel(catalog: Catalog, month: number): number {
  return pow(1 + catalog.config.opex.annualGrowth, month / MONTHS_PER_YEAR);
}

/** A cost on balances, expressed at opening prices, as the operating cost lines take added costs. */
const atOpening = (need: ProgramNeed, prices: number) => need.fixed + need.partners + need.onBalances / prices;

/** What each program costs a year at a level, dollars at today's prices. */
export function programCost(need: ProgramNeed, level: number, prices: number): number {
  return level * (need.fixed * prices + need.partners * prices + need.onBalances);
}

/** Commercial real estate, and construction and land, held, cents: the loans the supervisors' guidance counts. */
export function propertyLoansHeld(catalog: Catalog, state: GameState): { readonly commercialRealEstate: number; readonly construction: number } {
  const model = catalog.credit;
  const held = new Float64Array(catalog.loans.length);
  loanBalances(state.bank.loans, held);
  let commercialRealEstate = 0;
  let construction = 0;
  for (let p = 0; p < held.length; p++) {
    if (model.inCommercialRealEstate[p] === 1) commercialRealEstate += held[p] as number;
    if (model.inConstruction[p] === 1) construction += held[p] as number;
  }
  return { commercialRealEstate, construction };
}

/**
 * Where the bank stands against the supervisors' guidance on commercial real estate (07 §7.4) at
 * the last month end: construction and land against total capital, commercial real estate against
 * it and how much it has grown over the guidance's quarters (null before the bank has a quarter
 * end that long ago: a new bank's book has grown from nothing).
 */
export interface GuidanceStanding {
  readonly construction: number;
  readonly commercialRealEstate: number;
  readonly growth: number | null;
  readonly past: boolean;
}

export function guidanceStanding(catalog: Catalog, state: GameState): GuidanceStanding {
  const guidance = catalog.config.credit.concentration;
  const { concentration } = catalog.config.compliance;
  const capital = state.bank.capital?.totalCapital ?? 0;
  const held = propertyLoansHeld(catalog, state);
  const kept = state.compliance.propertyLoans;
  const then = state.compliance.quarters > concentration.growthQuarters ? (kept[state.compliance.propertyAt] as number) : 0;
  const growth = then > 0 ? held.commercialRealEstate / then - 1 : null;
  const construction = capital > 0 ? held.construction / capital : 0;
  const commercialRealEstate = capital > 0 ? held.commercialRealEstate / capital : 0;
  const past = capital > 0 && (construction >= guidance.construction.ofCapital || (commercialRealEstate >= guidance.commercialRealEstate.ofCapital && (growth === null || growth >= concentration.growth)));
  return { construction, commercialRealEstate, growth, past };
}

/** Property held past the limit at the last month end, cents as booked: the pools' and the properties held one by one; and the most months any property has been held. */
export function propertyPastLimit(catalog: Catalog, state: GameState, month: number): { readonly amount: number; readonly longest: number } {
  const limit = catalog.config.compliance.propertyHoldingMonths;
  const slots = limit + 1;
  const ages = state.compliance.propertyAges;
  let amount = 0;
  let longest = 0;
  for (let p = 0; p < catalog.loans.length; p++) {
    amount += ages[p * slots + limit] as number;
    for (let age = limit; age > longest; age--) {
      if ((ages[p * slots + age] as number) > 0) {
        longest = age;
        break;
      }
    }
  }
  for (const property of state.bank.loans.workouts.properties) {
    const held = month - property.taken;
    longest = Math.max(longest, held);
    if (held >= limit) amount += property.cost;
  }
  return { amount: Math.round(amount), longest };
}

/** What partners sent over the last year, cents. */
export function partnerYear(state: GameState): number {
  return state.compliance.partnerLent.reduce((total, value) => total + value, 0);
}

/** What third-party risk oversees at where the program stands: a year's lending through partners, cents. */
export function partnerOversight(catalog: Catalog, state: GameState): number {
  const tier1 = state.bank.capital?.tier1 ?? 0;
  const at = COMPLIANCE_PROGRAMS.indexOf('thirdParty');
  return Math.max(0, tier1) * catalog.config.compliance.partnerOversight.ofTier1 * (state.compliance.strength[at] as number);
}

/** The odds of a finding on each program at a full-scope exam, from where it stands; `incidents` by program what the incidents met since the last exam multiply them by (`incidents.ts`). */
export function findingOdds(catalog: Catalog, strength: ArrayLike<number>, marketing = 1, incidents?: ArrayLike<number>): number[] {
  const config = catalog.config.compliance;
  // Teasers and lending marketing that avoids low- and moderate-income counties raise consumer compliance's odds (11 §4.6).
  return COMPLIANCE_PROGRAMS.map((id, i) => Math.min(config.odds.highest, config.programs[id].findingOdds * pow(Math.max(1e-6, strength[i] as number), -config.odds.elasticity) * (id === 'consumer' ? marketing : 1) * ((incidents?.[i] as number | undefined) ?? 1)));
}

/** A civil money penalty on a program, dollars. */
export function penaltyAmount(catalog: Catalog, program: ComplianceProgram, assets: number): number {
  const { penalty } = catalog.config.compliance.programs[program];
  return penalty.fixed + penalty.perAssets * assets;
}

/**
 * The month's spending on the programs' vendors, by line, as the lines take added costs (a year,
 * at opening prices): the part of each program that is not people, and what partners call for, at
 * its posture. With `remediation`, the one-time cost of meeting findings opened this month on
 * those programs; and the cost of heightened risk management while the bank stands past the
 * guidance on commercial real estate.
 */
export function complianceCosts(catalog: Catalog, state: GameState, levels: Readonly<Record<ComplianceProgram, number>>, month: number, remediation: readonly ComplianceProgram[] = [], pastGuidance = false): AddedCosts | undefined {
  const config = catalog.config.compliance;
  const prices = priceLevel(catalog, month);
  const needs = programNeeds(catalog, state);
  const annual: Record<string, number> = {};
  const oneTime: Record<string, number> = {};
  const add = (into: Record<string, number>, line: string, amount: number) => {
    if (amount !== 0) into[line] = (into[line] ?? 0) + amount;
  };
  COMPLIANCE_PROGRAMS.forEach((id, i) => {
    const need = needs[i] as ProgramNeed;
    const program = config.programs[id];
    // The staff share is people (`operationsStaff`); partners' part is all bought.
    add(annual, program.line, levels[id] * ((1 - program.staffShare) * (need.fixed + need.onBalances / prices) + need.partners));
  });
  for (const id of remediation) {
    const i = COMPLIANCE_PROGRAMS.indexOf(id);
    add(oneTime, config.remediation.line, config.remediation.shareOfYear * atOpening(needs[i] as ProgramNeed, prices));
  }
  if (pastGuidance) {
    const { stepUp } = config.concentration;
    add(annual, stepUp.line, stepUp.fixed + (stepUp.perPropertyLoans * propertyLoansHeld(catalog, state).commercialRealEstate) / CENTS / prices);
  }
  return Object.keys(annual).length > 0 || Object.keys(oneTime).length > 0 ? { annual, oneTime } : undefined;
}

/** Pays the penalties assessed, which are not deductible: the month's tax adds them back. */
export function payPenalties(catalog: Catalog, state: GameState, period: number): void {
  const compliance = state.compliance;
  compliance.penaltyPaid = 0;
  compliance.penaltyDue.forEach((amount, program) => {
    if (!(amount > 0)) return;
    post(catalog.chart, state.bank.ledger, { period, phase: 'opex', source: 'compliance.penalty', lines: [debit(catalog.roles.civilMoneyPenalties, cents(amount)), credit(catalog.roles.cash, cents(amount))] });
    compliance.penalties.push({ month: period, program, amount });
    compliance.penaltyPaid += amount;
    compliance.penaltyDue[program] = 0;
  });
  // The penalty that came with a consent order.
  const ordered = state.enforcement.penaltyDue;
  if (ordered > 0) {
    post(catalog.chart, state.bank.ledger, { period, phase: 'opex', source: 'enforcement.penalty', lines: [debit(catalog.roles.civilMoneyPenalties, cents(ordered)), credit(catalog.roles.cash, cents(ordered))] });
    state.enforcement.penalties.push({ month: period, amount: ordered });
    const kept = catalog.config.enforcement.historyKept;
    if (state.enforcement.penalties.length > kept) state.enforcement.penalties.splice(0, state.enforcement.penalties.length - kept);
    compliance.penaltyPaid += ordered;
    state.enforcement.penaltyDue = 0;
  }
  const kept = catalog.config.compliance.historyKept;
  if (compliance.penalties.length > kept) compliance.penalties.splice(0, compliance.penalties.length - kept);
}

/**
 * Month end: each program moves a share of the way to what is spent on it; the month's lending
 * through partners is kept; at a quarter end, commercial real estate; and the property in each
 * product's pool is aged a month, what was taken this month starting at none. A forecast keeps
 * only what it reads, the quarter ends' commercial real estate (`examined` false): the rest is
 * read by examiners, who come in the game alone.
 */
export function recordCompliance(catalog: Catalog, state: GameState, levels: Readonly<Record<ComplianceProgram, number>>, month: number, quarterEnd: boolean, examined = true): void {
  const config = catalog.config.compliance;
  const compliance = state.compliance;
  if (quarterEnd) {
    compliance.propertyLoans[compliance.propertyAt] = propertyLoansHeld(catalog, state).commercialRealEstate;
    compliance.propertyAt = (compliance.propertyAt + 1) % compliance.propertyLoans.length;
    compliance.quarters += 1;
  }
  if (!examined) return;
  COMPLIANCE_PROGRAMS.forEach((id, i) => {
    const now = compliance.strength[i] as number;
    compliance.strength[i] = now + config.buildPace * (levels[id] - now);
  });
  compliance.partnerLent[compliance.partnerAt] = state.programs.partners.programs.reduce((total, program) => total + program.lastMonth, 0)
    + (state.entityBooks?.leases ? dealerPrograms(state, month) : 0);
  compliance.partnerAt = (compliance.partnerAt + 1) % compliance.partnerLent.length;
  ageProperty(catalog, state, month);
}

/**
 * The pools' property one month older: what a pool sold this month is taken from its oldest
 * property first (a pool's share sold each month stands for properties that each sell within
 * months, not for a tail that never does), then every age moves on a month and this month's
 * foreclosures start at none. Property let out sells nothing and ages.
 */
function ageProperty(catalog: Catalog, state: GameState, month: number): void {
  const limit = catalog.config.compliance.propertyHoldingMonths;
  const slots = limit + 1;
  const ages = state.compliance.propertyAges;
  const book = state.bank.loans.workouts;
  for (let p = 0; p < catalog.loans.length; p++) {
    const at = p * slots;
    const held = book.cost[p] as number;
    let fresh = book.done.taken[p] as number;
    for (const property of book.properties) if (property.product === p && property.taken === month) fresh -= property.cost;
    fresh = Math.min(held, Math.max(0, fresh));
    let older = 0;
    for (let age = 0; age < slots; age++) older += ages[at + age] as number;
    const kept = held - fresh;
    if (kept <= 0 || older <= 0) ages.fill(0, at, at + slots);
    else if (kept > older) for (let age = 0; age < slots; age++) ages[at + age] = (ages[at + age] as number) * (kept / older);
    else {
      let sold = older - kept;
      for (let age = limit; age >= 0 && sold > 0; age--) {
        const taken = Math.min(ages[at + age] as number, sold);
        ages[at + age] = (ages[at + age] as number) - taken;
        sold -= taken;
      }
    }
    // A month older: what was past the limit stays there, joined by what reaches it.
    ages[at + limit] = (ages[at + limit] as number) + (ages[at + limit - 1] as number);
    for (let age = limit - 1; age > 0; age--) ages[at + age] = ages[at + age - 1] as number;
    ages[at] = fresh;
  }
}

/** What is spent on each program, as a share of what the bank's size and complexity call for: the month's decision, or the settings before the first. */
export function complianceLevels(state: GameState): Readonly<Record<ComplianceProgram, number>> {
  return state.decisions?.compliancePrograms ?? state.settings.compliancePrograms;
}
