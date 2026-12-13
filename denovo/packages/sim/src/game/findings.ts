/**
 * Examiners' findings (10_capital_and_regulation.md §6.2-§6.3, §12): each a condition the bank
 * must come to meet, and a deadline. An exam reads the books as the last month left them and
 * finds what they fail: the board's limits on liquidity and on interest-rate risk passed, what is
 * assumed of deposits no longer holding, the investment policy passed, capital all in wanting,
 * commercial real estate past the supervisors' guidance, property held past the limit, lending
 * through partners beyond what third-party risk oversees, and an allowance short of what the model
 * calls for; and, by chance, weaknesses in each compliance program, likelier the less is spent on
 * it and the more incidents it has met since the last exam. Findings come with the report; from then each month end says whether the condition holds.
 * One that holds is met (a program's once it has been run at the standard for the months
 * remediation takes); one still unmet at its deadline is past due.
 *
 * Findings are soft (the owner's decision 6.P2): they weigh on management's rating, a program's
 * cost remediation and can bring a civil money penalty, and one left past due raises the
 * enforcement action in force (`game/enforcement.ts`). The one thing a finding does on its own is the allowance's: examiners require a build
 * (07 §9), and the allowance is reckoned on no less than the model calls for while it stands.
 *
 * Findings come of exams in the game alone: a forecast holds them as they stand.
 */
import { COMPLIANCE_PROGRAMS, FINDING_KINDS, type ComplianceProgram, type FindingKind } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { Rng } from '../core/rng';
import { findingOdds, guidanceStanding, partnerOversight, partnerYear, penaltyAmount, propertyPastLimit } from './compliance';
import { incidentFindingOdds } from './incidents';
import type { GameState } from './state';

const CENTS = 100;

/** Where a finding stands. */
export const FINDING = { found: 0, open: 1, pastDue: 2, met: 3 } as const;

export interface Finding {
  readonly id: number;
  /** Position of its kind among `FINDING_KINDS`. */
  readonly kind: number;
  /** The month of the exam that found it; the month its report came (-1 until then), and its deadline (-1 until then). */
  readonly found: number;
  opened: number;
  deadline: number;
  /** Month ends in a row its condition has held. */
  met: number;
  /** `FINDING`. */
  status: number;
  /** The month it was met (-1 while it is not). */
  closed: number;
}

/** The kinds read from the books: every kind but the programs'. */
const BOOK_KINDS = FINDING_KINDS.filter((kind) => !(COMPLIANCE_PROGRAMS as readonly string[]).includes(kind));

export const isProgramFinding = (kind: FindingKind): kind is ComplianceProgram => (COMPLIANCE_PROGRAMS as readonly string[]).includes(kind);

/** Whether a condition read from the books holds as they stood at the last month end. */
export function conditionHolds(catalog: Catalog, state: GameState, kind: FindingKind, month: number): boolean {
  const config = catalog.config.compliance;
  const { bank } = state;
  const clear = (flags: Uint8Array) => flags.every((flag) => flag === 0);
  switch (kind) {
    case 'liquidityLimits':
      return clear(bank.borrowings.breached);
    case 'rateRiskLimits':
      return clear(bank.rateRisk.breached);
    case 'depositAssumptions':
      return clear(bank.rateRisk.flagged);
    case 'investmentPolicy':
      return clear(bank.securities.breached);
    case 'capitalAllIn':
      return !bank.capital || bank.capital.tangibleEquityAllInRatio >= config.capitalAllInBelow;
    case 'concentration':
      return !guidanceStanding(catalog, state).past;
    case 'propertyHeld':
      return propertyPastLimit(catalog, state, month).amount === 0;
    case 'partnerOversight':
      return partnerYear(state) <= partnerOversight(catalog, state);
    case 'allowance':
      return (state.decisions?.allowance ?? state.settings.allowance).overlay >= -config.allowanceShortfall;
    default: {
      // A program: run at the standard or above.
      const at = COMPLIANCE_PROGRAMS.indexOf(kind);
      return (state.compliance.strength[at] as number) >= config.level.standard - 1e-9;
    }
  }
}

const holds = (state: GameState, kind: number) => state.supervision.findings.some((finding) => finding.kind === kind);

/** The kinds read from the books that an exam today would find, beside those already found and not met. */
export function bookFindings(catalog: Catalog, state: GameState, month: number): FindingKind[] {
  return BOOK_KINDS.filter((kind) => !holds(state, FINDING_KINDS.indexOf(kind)) && !conditionHolds(catalog, state, kind, month));
}

/**
 * What management's findings metric counts at an exam: each finding it makes one, each found
 * before and still open `earlierOpen`, each past its deadline `pastDue`.
 */
export function findingsScore(catalog: Catalog, state: GameState, found: number): number {
  const { earlierOpen, pastDue } = catalog.config.compliance.findingsScore;
  let score = found;
  for (const finding of state.supervision.findings) {
    if (finding.status === FINDING.open) score += earlierOpen;
    else if (finding.status === FINDING.pastDue) score += pastDue;
  }
  return score;
}

/**
 * An exam's findings: the conditions the books fail, and a draw for each program against its
 * odds (one draw a program whatever it stands at, so that one program's odds leave the others'
 * luck alone). They wait for the report.
 */
export function examFindings(catalog: Catalog, state: GameState, month: number, rng: Rng): FindingKind[] {
  const found = bookFindings(catalog, state, month);
  const odds = findingOdds(catalog, state.compliance.strength, state.marketing.odds, incidentFindingOdds(catalog, state));
  COMPLIANCE_PROGRAMS.forEach((id, i) => {
    const draw = rng.uniform();
    if (draw < (odds[i] as number) && !holds(state, FINDING_KINDS.indexOf(id))) found.push(id);
  });
  return found;
}

export function recordFound(state: GameState, kinds: readonly FindingKind[], month: number): void {
  const sup = state.supervision;
  for (const kind of kinds) {
    sup.findings.push({ id: sup.nextFinding, kind: FINDING_KINDS.indexOf(kind), found: month, opened: -1, deadline: -1, met: 0, status: FINDING.found, closed: -1 });
    sup.nextFinding += 1;
  }
}

/** The report: what the exam found is opened, each with its deadline. Returns the kinds opened. */
export function openFindings(catalog: Catalog, state: GameState, month: number): FindingKind[] {
  const opened: FindingKind[] = [];
  for (const finding of state.supervision.findings) {
    if (finding.status !== FINDING.found) continue;
    const kind = FINDING_KINDS[finding.kind] as FindingKind;
    finding.status = FINDING.open;
    finding.opened = month;
    finding.deadline = month + catalog.config.compliance.findings[kind].deadlineMonths;
    opened.push(kind);
  }
  return opened;
}

/** The programs whose findings were opened this month: each costs remediation once. */
export function remediatedThisMonth(state: GameState, month: number): ComplianceProgram[] {
  const programs: ComplianceProgram[] = [];
  for (const finding of state.supervision.findings) {
    const kind = FINDING_KINDS[finding.kind] as FindingKind;
    if (finding.opened === month && isProgramFinding(kind)) programs.push(kind);
  }
  return programs;
}

/**
 * The report's penalties: one draw for each program, a penalty where the program stands under
 * the line and the draw falls within the odds. Returns the programs penalized.
 */
export function assessPenalties(catalog: Catalog, state: GameState, rng: Rng): ComplianceProgram[] {
  const { penalties } = catalog.config.compliance;
  const assets = (state.summaries[state.summaries.length - 1]?.totalAssets ?? 0) / CENTS;
  const penalized: ComplianceProgram[] = [];
  COMPLIANCE_PROGRAMS.forEach((id, i) => {
    const draw = rng.uniform();
    if ((state.compliance.strength[i] as number) < penalties.below && draw < penalties.odds) {
      state.compliance.penaltyDue[i] = (state.compliance.penaltyDue[i] as number) + Math.round(penaltyAmount(catalog, id, assets) * CENTS);
      penalized.push(id);
    }
  });
  return penalized;
}

/** What the month end did to the findings. */
export interface FindingsMonth {
  readonly met: readonly FindingKind[];
  readonly pastDue: readonly FindingKind[];
  /** Programs penalized for a finding past its deadline. */
  readonly penalized: readonly ComplianceProgram[];
}

/**
 * Month end, in the game: each open finding's condition is read. A condition read from the books
 * is met at the first month end it holds; a program's once it has held for the months remediation
 * takes. One unmet at its deadline is past due, and a finding on a program then risks a penalty
 * (a draw for each finding that passes its deadline, in the order they were found).
 */
export function checkFindings(catalog: Catalog, state: GameState, month: number, rng: Rng): FindingsMonth {
  const config = catalog.config.compliance;
  const sup = state.supervision;
  const assets = (state.summaries[state.summaries.length - 1]?.totalAssets ?? 0) / CENTS;
  const met: FindingKind[] = [];
  const pastDue: FindingKind[] = [];
  const penalized: ComplianceProgram[] = [];
  for (const finding of sup.findings) {
    if (finding.status === FINDING.found) continue;
    const kind = FINDING_KINDS[finding.kind] as FindingKind;
    finding.met = conditionHolds(catalog, state, kind, month) ? finding.met + 1 : 0;
    if (finding.met >= (isProgramFinding(kind) ? config.remediation.months : 1)) {
      finding.status = FINDING.met;
      finding.closed = month;
      met.push(kind);
    } else if (finding.status === FINDING.open && month >= finding.deadline) {
      finding.status = FINDING.pastDue;
      pastDue.push(kind);
      const draw = rng.uniform();
      if (isProgramFinding(kind) && draw < config.penalties.pastDueOdds) {
        const at = COMPLIANCE_PROGRAMS.indexOf(kind);
        state.compliance.penaltyDue[at] = (state.compliance.penaltyDue[at] as number) + Math.round(penaltyAmount(catalog, kind, assets) * CENTS);
        penalized.push(kind);
      }
    }
  }
  const closed = sup.findings.filter((finding) => finding.status === FINDING.met);
  if (closed.length > 0) {
    sup.findings = sup.findings.filter((finding) => finding.status !== FINDING.met);
    sup.findingsMet.push(...closed);
    if (sup.findingsMet.length > config.historyKept) sup.findingsMet.splice(0, sup.findingsMet.length - config.historyKept);
  }
  return { met, pastDue, penalized };
}

/** Examiners require a build while their finding on the allowance stands: it is reckoned on no less than the model calls for. */
export function examinedOverlay(state: GameState, overlay: number): number {
  const at = FINDING_KINDS.indexOf('allowance');
  return overlay < 0 && state.supervision.findings.some((finding) => finding.kind === at && finding.status !== FINDING.found) ? 0 : overlay;
}
