/**
 * Read models for Risk > Compliance programs and Risk > Concentrations (19 §3), and the findings
 * of Risk > Exams and findings. Dollars.
 */
import { COMPLIANCE_PROGRAMS, FINDING_KINDS, type ComplianceProgram, type FindingKind } from '@denovo/config';
import { incidentFindingOdds } from './incidents';
import type { Catalog } from '../bank/catalog';
import { pow } from '../core/dmath';
import { MONTHS_PER_YEAR } from '../core/time';
import { supervisedPrograms, complianceLevels, findingOdds, guidanceStanding, partnerOversight, partnerYear, programCost, programNeeds, propertyLoansHeld, propertyPastLimit, type ProgramNeed } from './compliance';
import { bookFindings, conditionHolds, FINDING, isProgramFinding, type Finding } from './findings';
import type { GameState } from './state';

const CENTS = 100;

export interface ComplianceProgramView {
  readonly id: ComplianceProgram;
  /** What is spent on it in the coming month, and what the player has set, as a share of what the bank's size and complexity call for. */
  readonly level: number;
  readonly ownLevel: number;
  /** Where it stands: it moves toward what is spent on it a share of the way each month (1: as the bank's size and complexity call for). */
  readonly strength: number;
  /** What the bank's size and complexity call for, a year, and what partners add to that; what it costs a year at its level. */
  readonly need: number;
  readonly fromPartners: number;
  readonly cost: number;
  /** The odds of a finding on it at a full-scope exam, where it stands now; and whether it stands low enough to risk a civil money penalty. */
  readonly findingOdds: number;
  readonly penaltyRisk: boolean;
  /** A civil money penalty on it, at today's size. */
  readonly penalty: number;
}

export interface ComplianceView {
  readonly programs: readonly ComplianceProgramView[];
  readonly level: { readonly lowest: number; readonly highest: number; readonly standard: number };
  /** Every program together: what the bank's size and complexity call for a year, and what is spent. */
  readonly totals: { readonly need: number; readonly cost: number };
  /** Third-party risk: partner programs taken on, what partners sent over the last year, and what the program oversees where it stands. */
  readonly partners: { readonly programs: number; readonly lentYear: number; readonly overseen: number; readonly within: boolean };
  /**
   * The supervisors' guidance on commercial real estate at the last month end: construction and
   * land, and commercial real estate, as multiples of total capital; how much commercial real
   * estate has grown over the guidance's quarters (null before the bank has a quarter end that
   * long ago); whether the bank stands past it, and what heightened risk management then costs a year.
   */
  readonly concentration: {
    readonly construction: number;
    readonly commercialRealEstate: number;
    readonly growth: number | null;
    readonly past: boolean;
    readonly lines: { readonly construction: number; readonly commercialRealEstate: number; readonly growth: number; readonly growthQuarters: number };
    readonly stepUpCost: number;
  };
  /** Property taken in foreclosure held past the limit, as booked; the most months any has been held; the limit. */
  readonly property: { readonly pastLimit: number; readonly longestMonths: number; readonly limitMonths: number };
  /** The allowance's overlay as decided, and the line under which examiners require a build; whether a build they required is in force. */
  readonly allowance: { readonly overlay: number; readonly line: number; readonly buildRequired: boolean };
  /** Tangible equity, marks and all, against assets; the line examiners find it wanting under. */
  readonly capitalAllIn: { readonly ratio: number | null; readonly line: number };
  /** Civil money penalties paid, oldest first; and those assessed and not yet paid. */
  readonly penalties: readonly { readonly month: number; readonly program: ComplianceProgram; readonly amount: number }[];
  readonly penaltiesDue: number;
}

export function complianceView(catalog: Catalog, state: GameState): ComplianceView {
  const config = catalog.config.compliance;
  const compliance = state.compliance;
  const month = state.meta.monthIndex;
  const prices = pow(1 + catalog.config.opex.annualGrowth, month / MONTHS_PER_YEAR);
  const needs = programNeeds(catalog, state);
  const levels = complianceLevels(state);
  const odds = findingOdds(catalog, compliance.strength, state.marketing.odds, incidentFindingOdds(catalog, state));
  const assets = (state.summaries[state.summaries.length - 1]?.totalAssets ?? 0) / CENTS;
  const programs = COMPLIANCE_PROGRAMS.map((id, i): ComplianceProgramView => {
    const need = needs[i] as ProgramNeed;
    const strength = compliance.strength[i] as number;
    const { penalty } = config.programs[id];
    return {
      id,
      level: levels[id],
      ownLevel: state.settings.compliancePrograms[id],
      strength,
      need: programCost(need, config.level.standard, prices),
      fromPartners: need.partners * prices * config.level.standard,
      cost: programCost(need, levels[id], prices),
      findingOdds: odds[i] as number,
      penaltyRisk: strength < config.penalties.below,
      penalty: penalty.fixed + penalty.perAssets * assets,
    };
  });
  const guidance = guidanceStanding(catalog, state);
  const lines = catalog.config.credit.concentration;
  const past = propertyPastLimit(catalog, state, month);
  const allowanceKind = FINDING_KINDS.indexOf('allowance');
  const capital = state.bank.capital;
  return {
    programs,
    level: { ...config.level },
    totals: { need: programs.reduce((total, p) => total + p.need, 0), cost: programs.reduce((total, p) => total + p.cost, 0) },
    partners: { programs: supervisedPrograms(state), lentYear: partnerYear(state) / CENTS, overseen: partnerOversight(catalog, state) / CENTS, within: partnerYear(state) <= partnerOversight(catalog, state) },
    concentration: {
      construction: guidance.construction,
      commercialRealEstate: guidance.commercialRealEstate,
      growth: guidance.growth,
      past: guidance.past,
      lines: { construction: lines.construction.ofCapital, commercialRealEstate: lines.commercialRealEstate.ofCapital, growth: config.concentration.growth, growthQuarters: config.concentration.growthQuarters },
      stepUpCost: guidance.past ? config.concentration.stepUp.fixed * prices + (config.concentration.stepUp.perPropertyLoans * propertyLoansHeld(catalog, state).commercialRealEstate) / CENTS : 0,
    },
    property: { pastLimit: past.amount / CENTS, longestMonths: past.longest, limitMonths: config.propertyHoldingMonths },
    allowance: { overlay: (state.decisions?.allowance ?? state.settings.allowance).overlay, line: -config.allowanceShortfall, buildRequired: state.supervision.findings.some((finding) => finding.kind === allowanceKind && finding.status !== FINDING.found) },
    capitalAllIn: { ratio: capital ? capital.tangibleEquityAllInRatio : null, line: config.capitalAllInBelow },
    penalties: compliance.penalties.map((entry) => ({ month: entry.month, program: COMPLIANCE_PROGRAMS[entry.program] as ComplianceProgram, amount: entry.amount / CENTS })),
    penaltiesDue: compliance.penaltyDue.reduce((total, value) => total + value, 0) / CENTS,
  };
}

/** A finding as Risk > Exams and findings shows it. */
export interface FindingView {
  readonly id: number;
  readonly kind: FindingKind;
  readonly status: 'found' | 'open' | 'pastDue' | 'met';
  /** Months of the game: the exam that found it, its report and its deadline (null until the report), and when it was met. */
  readonly found: number;
  readonly opened: number | null;
  readonly deadline: number | null;
  readonly closed: number | null;
  /** Whether its condition holds as the books stood at the last month end; the month ends in a row it has held, and how many it must. */
  readonly holdsNow: boolean;
  readonly heldMonths: number;
  readonly needsMonths: number;
}

const STATUS = ['found', 'open', 'pastDue', 'met'] as const;

export function findingView(catalog: Catalog, state: GameState, finding: Finding): FindingView {
  const kind = FINDING_KINDS[finding.kind] as FindingKind;
  return {
    id: finding.id,
    kind,
    status: STATUS[finding.status] ?? 'open',
    found: finding.found,
    opened: finding.opened >= 0 ? finding.opened : null,
    deadline: finding.deadline >= 0 ? finding.deadline : null,
    closed: finding.closed >= 0 ? finding.closed : null,
    holdsNow: conditionHolds(catalog, state, kind, state.meta.monthIndex),
    heldMonths: finding.met,
    needsMonths: isProgramFinding(kind) ? catalog.config.compliance.remediation.months : 1,
  };
}

/** The findings beside the exams: those not yet met, those met, and what an exam today would read from the books. */
export interface FindingsView {
  readonly standing: readonly FindingView[];
  readonly met: readonly FindingView[];
  readonly wouldFind: readonly FindingKind[];
}

export function findingsView(catalog: Catalog, state: GameState): FindingsView {
  return {
    standing: state.supervision.findings.map((finding) => findingView(catalog, state, finding)),
    met: state.supervision.findingsMet.map((finding) => findingView(catalog, state, finding)),
    wouldFind: bookFindings(catalog, state, state.meta.monthIndex),
  };
}
