/**
 * The regulatory calendar (03_time_and_turn_loop.md §2, phase 2; 10_capital_and_regulation.md
 * §6.2-§6.3, §12): the player's first-day letters, exams and reports with their findings and
 * penalties, and the other banks' exams. At the month's end, whether the bank stood outside a
 * limit the board set, where its compliance programs stand, and what has come of its findings.
 */
import { CAMELS_COMPONENTS, COMPLIANCE_PROGRAMS, type ComplianceProgram } from '@denovo/config';
import { complianceLevels, propertyPastLimit, recordCompliance } from '../compliance';
import { assessPenalties, checkFindings } from '../findings';
import { recordBreaches, stepPlayerExams } from '../supervision';
import type { Alert, GameState } from '../state';
import type { EngineParts, MonthSteps, MonthWork } from './parts';

/** Entities of the regulation stream: the player's examiners, and each other bank's after it; the player's penalties, with a report and as a finding passes its deadline. */
const PLAYER_EXAMINERS = 0;
const BANK_EXAMINERS = 1;
const PLAYER_PENALTIES = 1 << 30;
const PLAYER_PAST_DUE = PLAYER_PENALTIES + 1;

/** The penalties assessed: one alert for each program. */
function penaltyAlerts(state: GameState, month: number, programs: readonly ComplianceProgram[]): void {
  for (const program of programs) {
    const at = COMPLIANCE_PROGRAMS.indexOf(program);
    state.alerts.push({ kind: 'civilMoneyPenalty', severity: 'red', month, policy: program, amount: state.compliance.penaltyDue[at] ?? 0 });
  }
}

export function regulationSteps(parts: EngineParts, work: MonthWork): MonthSteps {
  const { catalog, supervision, calendar } = parts;
  void work;
  return {
    regulatoryCalendar: [
      (state, ctx) => {
        const drawn = ctx.mode === 'stochastic';
        const examined = state.supervision.nextExam === ctx.month && drawn;
        const peer = examined && state.industry && supervision ? supervision.peerLosses(state.industry) : 1;
        const month = stepPlayerExams(catalog, state, ctx.month, drawn ? ctx.rngFor('regulation', PLAYER_EXAMINERS) : null, !drawn, peer);
        if (drawn) {
          const { exams } = catalog.config;
          if (month.letter) state.alerts.push({ kind: 'examScheduled', severity: 'amber', month: ctx.month, amount: Math.round((exams.cost.fixed + exams.cost.perAssets * ((state.summaries[state.summaries.length - 1]?.totalAssets ?? 0) / 100)) * 100) });
          const rated = month.reported;
          if (rated) {
            state.alerts.push({ kind: 'examReport', severity: rated.composite >= 3 ? 'red' : 'amber', month: ctx.month, ratio: rated.composite, policy: CAMELS_COMPONENTS.map((id) => String(rated[id])).join('') });
            if (month.opened.length > 0) state.alerts.push({ kind: 'examFindings', severity: 'amber', month: ctx.month, ratio: month.opened.length, policy: month.opened.join(',') });
            // A program weak enough when the report comes may be penalized.
            penaltyAlerts(state, ctx.month, assessPenalties(catalog, state, ctx.rngFor('regulation', PLAYER_PENALTIES)));
          }
        }
        // The other banks: rated from their filings as the game opens, then each examined in its month.
        if (state.industry && supervision) supervision.step(state.industry, ctx.month, drawn ? (bank) => ctx.rngFor('regulation', BANK_EXAMINERS + bank) : null);
      },
    ],
    reports: [
      (state, ctx) => {
        recordBreaches(state);
        // Findings come of exams in the game alone: a forecast holds them as they stand, and keeps only what it reads.
        const examined = ctx.mode === 'stochastic';
        recordCompliance(catalog, state, complianceLevels(state), ctx.month, calendar.isQuarterEnd(ctx.month), examined);
        if (!examined) return;
        const alert = (a: Omit<Alert, 'month'>) => state.alerts.push({ ...a, month: ctx.month });
        const result = checkFindings(catalog, state, ctx.month, ctx.rngFor('regulation', PLAYER_PAST_DUE));
        if (result.met.length > 0) alert({ kind: 'findingsMet', severity: 'amber', ratio: result.met.length, policy: result.met.join(',') });
        if (result.pastDue.length > 0) alert({ kind: 'findingsPastDue', severity: 'red', ratio: result.pastDue.length, policy: result.pastDue.join(',') });
        penaltyAlerts(state, ctx.month, result.penalized);
        // Property held past the limit (12 U.S.C. 29): told once, when it first is.
        const past = propertyPastLimit(catalog, state, ctx.month);
        if (past.amount > 0 && !state.compliance.propertyFlagged) alert({ kind: 'propertyPastLimit', severity: 'amber', amount: past.amount, ratio: past.longest });
        state.compliance.propertyFlagged = past.amount > 0 ? 1 : 0;
      },
    ],
  };
}
