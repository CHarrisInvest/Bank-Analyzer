/**
 * The regulatory calendar (03_time_and_turn_loop.md §2, phase 2; 10_capital_and_regulation.md
 * §4.1, §5, §6.2-§6.3, §12): the player's first-day letters, exams and reports with their findings,
 * penalties and the enforcement action a report calls for, and the other banks' exams; then what
 * holds the bank's growth this month (prompt corrective action, an action, its business plan). At
 * the month's end, whether the bank stood outside a limit the board set, the quarter's average
 * assets and its plan's quarter, whether it fell to undercapitalized, where its compliance programs
 * stand, and what has come of its findings, a finding past due raising the action in force; and
 * the Community Reinvestment Act's evaluations on their own cycle, with the month's record.
 */
import { ASSESSMENT_PRICINGS, CAMELS_COMPONENTS, COMPLIANCE_PROGRAMS, CRA_SIZES, ENFORCEMENT_ACTIONS, type ComplianceProgram } from '@denovo/config';
import { complianceLevels, propertyPastLimit, recordCompliance } from '../compliance';
import { actOnPastDue, actOnReport, holdBinds, monthHold, recordQuarterAssets, recordRestoration, restrictionsOf, type EnforcementMove } from '../enforcement';
import { assessPenalties, checkFindings } from '../findings';
import { recordPlanQuarter } from '../plan';
import { recordBreaches, stepPlayerExams } from '../supervision';
import { recordCraMonth, stepPlayerCra } from '../cra';
import { reviewApplications } from '../applications';
import { recordWindowUse } from '../../bank/borrowing';
import { insuranceMoved, playerInsured, repriceInsurance } from '../assessments';
import { priceLevel } from '../compliance';
import { recordThresholds } from '../thresholds';
import { stepCost } from '../../bank/thresholds';
import { shockSatisfaction } from '../satisfaction';
import { clearIncidentHits } from '../incidents';
import type { Catalog } from '../../bank/catalog';
import type { Alert, GameState } from '../state';
import type { EngineParts, MonthSteps, MonthWork } from './parts';

/** Entities of the regulation stream: the player's examiners, and each other bank's after it; the player's penalties, with a report and as a finding passes its deadline (its applications take the one after, `APPLICATION_DRAWS`). */
const PLAYER_EXAMINERS = 0;
const BANK_EXAMINERS = 1;
const PLAYER_PENALTIES = 1 << 30;
const PLAYER_PAST_DUE = PLAYER_PENALTIES + 1;
const CENTS = 100;

/** The penalties assessed: one alert for each program; made public, they shock the bank's customers (11 §2.2). */
function penaltyAlerts(catalog: Catalog, state: GameState, month: number, programs: readonly ComplianceProgram[]): void {
  if (programs.length > 0) shockSatisfaction(catalog, state.satisfaction, 'civilMoneyPenalty');
  for (const program of programs) {
    const at = COMPLIANCE_PROGRAMS.indexOf(program);
    state.alerts.push({ kind: 'civilMoneyPenalty', severity: 'red', month, policy: program, amount: state.compliance.penaltyDue[at] ?? 0 });
  }
}

/** An action issued, raised, lowered or lifted: told to the player, with the consent order's penalty. A formal agreement or a consent order is made public, and shocks the bank's customers (11 §2.2). */
function moveAlerts(catalog: Catalog, state: GameState, month: number, move: EnforcementMove | null, composite?: number): void {
  if (!move) return;
  const to = ENFORCEMENT_ACTIONS.indexOf(move.to);
  const from = ENFORCEMENT_ACTIONS.indexOf(move.from);
  if (to > from && move.to === 'formal') shockSatisfaction(catalog, state.satisfaction, 'formalAgreement');
  if (to > from && move.to === 'consent') shockSatisfaction(catalog, state.satisfaction, 'consentOrder');
  state.alerts.push({ kind: to > from ? 'enforcementAction' : 'enforcementLifted', severity: to > from ? 'red' : 'amber', month, policy: move.to, assumed: from, ...(composite !== undefined ? { ratio: composite } : {}) });
  if (move.penalty > 0) state.alerts.push({ kind: 'civilMoneyPenalty', severity: 'red', month, policy: 'consentOrder', amount: move.penalty });
}

export function regulationSteps(parts: EngineParts, work: MonthWork): MonthSteps {
  const { catalog, supervision, calendar, industryCra, industryAssessments } = parts;
  const craParts = { franchise: parts.franchise, markets: parts.markets, areas: parts.incomeAreas };
  return {
    regulatoryCalendar: [
      (state, ctx) => {
        const drawn = ctx.mode === 'stochastic';
        const examined = state.supervision.nextExam === ctx.month && drawn;
        const peer = examined && state.industry && supervision ? supervision.peerLosses(state.industry) : 1;
        const month = stepPlayerExams(catalog, state, ctx.month, drawn ? ctx.rngFor('regulation', PLAYER_EXAMINERS) : null, !drawn, peer);
        // The exam has read the incidents met since the last.
        if (drawn && month.examined) clearIncidentHits(state);
        if (drawn) {
          const { exams } = catalog.config;
          if (month.letter) state.alerts.push({ kind: 'examScheduled', severity: 'amber', month: ctx.month, amount: Math.round((exams.cost.fixed + exams.cost.perAssets * ((state.summaries[state.summaries.length - 1]?.totalAssets ?? 0) / 100)) * 100) });
          const rated = month.reported;
          if (rated) {
            state.alerts.push({ kind: 'examReport', severity: rated.composite >= 3 ? 'red' : 'amber', month: ctx.month, ratio: rated.composite, policy: CAMELS_COMPONENTS.map((id) => String(rated[id])).join('') });
            if (month.opened.length > 0) state.alerts.push({ kind: 'examFindings', severity: 'amber', month: ctx.month, ratio: month.opened.length, policy: month.opened.join(',') });
            // A program weak enough when the report comes may be penalized.
            penaltyAlerts(catalog, state, ctx.month, assessPenalties(catalog, state, ctx.rngFor('regulation', PLAYER_PENALTIES)));
            // The action the report calls for, and the problem bank list (10 §6.3).
            const acted = actOnReport(catalog, state, ctx.month, rated);
            moveAlerts(catalog, state, ctx.month, acted.move, rated.composite);
            if (acted.listed) state.alerts.push({ kind: 'problemBankListed', severity: 'red', month: ctx.month, ratio: rated.composite });
            if (acted.delisted) state.alerts.push({ kind: 'problemBankDelisted', severity: 'amber', month: ctx.month, ratio: rated.composite });
          }
        }
        // The other banks: rated from their filings as the game opens, then each examined in its month.
        if (state.industry && supervision) supervision.step(state.industry, ctx.month, drawn ? (bank) => ctx.rngFor('regulation', BANK_EXAMINERS + bank) : null);
        // The Community Reinvestment Act (10 §13), on its own cycle: the player's evaluations in the game alone; the other banks', which read their ratings of management, after their exams.
        if (drawn) {
          const cra = stepPlayerCra(catalog, craParts, state, ctx.month);
          if (cra.reported) {
            const tests = Object.entries(cra.reported.tests).map(([test, rating]) => `${test}:${rating}`);
            state.alerts.push({ kind: 'craReport', severity: cra.reported.rating === 'outstanding' || cra.reported.rating === 'satisfactory' ? 'amber' : 'red', month: ctx.month, policy: `${cra.reported.rating};${CRA_SIZES[state.cra.size] ?? 'small'};${tests.join(',')}` });
          }
        }
        if (state.industry && industryCra) industryCra.step(state.industry, state.markets, ctx.month);
        // Deposit insurance (10 §8): as the game opens, once the other banks are rated, each is priced from its filings and the fund opened on every bank's insured deposits.
        if (state.industry && industryAssessments) industryAssessments.open(state.industry, ctx.month, playerInsured(catalog, state));
        // What holds the bank's growth this month: its capital category, the action in force and its business plan, against the new money it drew last month.
        const limits = restrictionsOf(catalog, state, ctx.month);
        let expected = 0;
        catalog.deposits.forEach((p, i) => {
          if (p.source === 'customers') expected += state.bank.deposits.inflow[i] as number;
        });
        monthHold(catalog, state, limits, expected, work.hold);
        if (drawn) {
          // Told the first month the hold binds; not again while something goes on holding the bank's growth, whether or not it binds that month.
          const binds = work.hold.by !== null && holdBinds(work.hold);
          if (binds && !state.enforcement.held) state.alerts.push({ kind: 'growthHeld', severity: 'amber', month: ctx.month, policy: work.hold.by as string, ...(limits.growthCap !== null ? { amount: limits.growthCap } : {}) });
          state.enforcement.held = binds || (state.enforcement.held === 1 && work.hold.by !== null) ? 1 : 0;
        }
      },
    ],
    reports: [
      (state, ctx) => {
        recordBreaches(state);
        // Prompt corrective action: the quarter's average assets, which the next quarter's growth is held to; a fall to undercapitalized calls for a capital restoration plan.
        const quarterEnd = calendar.isQuarterEnd(ctx.month);
        if (quarterEnd) recordQuarterAssets(state);
        const restoring = recordRestoration(catalog, state, ctx.month);
        // The de novo plan: each quarter end of the period, the bank's figures beside the plan's.
        const departed = quarterEnd ? recordPlanQuarter(catalog, state) : null;
        // The size thresholds the bank stands over (10 §9), and deposit insurance (10 §8): each quarter end the bank's assets join its record, the fund takes in the quarter and measures its reserve ratio, and every bank is priced for the quarter to come. In forecasts too, on the fund's ratio as last measured.
        // A replay of the banks' past leaves their costs as they filed them, as it draws nothing for their credit: what they paid and what their size cost them is in what they reported (6.7.3).
        const crossed = quarterEnd ? recordThresholds(catalog, state) : [];
        const prices = priceLevel(catalog, ctx.month);
        if (state.industry && industryAssessments && work.driven === null) industryAssessments.close(state.industry, ctx.month, { rates: state.rates, quarterEnd, yearEnd: calendar.isYearEnd(ctx.month), prices, playerAssessed: state.insurance.monthAssessed / CENTS, playerInsured: quarterEnd ? playerInsured(catalog, state) : 0 });
        const repriced = quarterEnd ? repriceInsurance(catalog, state, ctx.month, state.industry && industryAssessments ? industryAssessments.reserveRatio(state.industry) : state.insurance.reserveRatio) : null;
        // Approvals withdrawn from a bank short of capital or under a consent order, the waiver's lapse, and the months the bank owed at the discount window while short of capital: in forecasts too.
        const withdrawn = reviewApplications(catalog, state, ctx.month, state.changes);
        recordWindowUse(catalog, state.bank);
        // Findings come of exams in the game alone: a forecast holds them as they stand, and keeps only what it reads.
        const examined = ctx.mode === 'stochastic';
        recordCompliance(catalog, state, complianceLevels(state), ctx.month, calendar.isQuarterEnd(ctx.month), examined);
        if (!examined) return;
        // What the month adds to the record the next evaluation under the act reads.
        recordCraMonth(catalog, craParts, state, work.closing, parts.craProducts);
        const alert = (a: Omit<Alert, 'month'>) => state.alerts.push({ ...a, month: ctx.month });
        if (restoring) alert({ kind: 'capitalRestoration', severity: 'red', ratio: state.bank.capital?.leverageRatio ?? 0 });
        const lost = [...withdrawn.approvals, ...(withdrawn.waiver ? ['brokeredWaiver'] : [])];
        if (lost.length > 0) alert({ kind: 'approvalLost', severity: 'red', ratio: lost.length, policy: lost.join(',') });
        if (departed) alert({ kind: 'planDeparture', severity: 'amber', ratio: departed.assets, assumed: departed.wholesale });
        if (crossed.length > 0) {
          const assets = (state.summaries[state.summaries.length - 1]?.totalAssets ?? 0) / CENTS;
          const cost = (range: 'oneTime' | 'yearly') => crossed.reduce((total, line) => total + stepCost(line[range], line, assets), 0) * prices;
          alert({ kind: 'thresholdCrossed', severity: 'amber', policy: crossed.map((line) => line.id).join(','), amount: Math.round(cost('oneTime') * CENTS), assumed: Math.round(cost('yearly')) });
        }
        if (repriced && insuranceMoved(state.insurance, repriced.before)) alert({ kind: 'insuranceRate', severity: 'amber', policy: `${ASSESSMENT_PRICINGS[state.insurance.pricing] ?? 'newSmall'};${state.insurance.riskCategory}`, ratio: state.insurance.rate, assumed: repriced.before.rate });
        const result = checkFindings(catalog, state, ctx.month, ctx.rngFor('regulation', PLAYER_PAST_DUE));
        if (result.met.length > 0) alert({ kind: 'findingsMet', severity: 'amber', ratio: result.met.length, policy: result.met.join(',') });
        if (result.pastDue.length > 0) alert({ kind: 'findingsPastDue', severity: 'red', ratio: result.pastDue.length, policy: result.pastDue.join(',') });
        penaltyAlerts(catalog, state, ctx.month, result.penalized);
        // A finding left past its deadline raises the action in force (10 §6.3).
        moveAlerts(catalog, state, ctx.month, actOnPastDue(catalog, state, ctx.month, result.pastDue));
        // Property held past the limit (12 U.S.C. 29): told once, when it first is.
        const past = propertyPastLimit(catalog, state, ctx.month);
        if (past.amount > 0 && !state.compliance.propertyFlagged) alert({ kind: 'propertyPastLimit', severity: 'amber', amount: past.amount, ratio: past.longest });
        state.compliance.propertyFlagged = past.amount > 0 ? 1 : 0;
      },
    ],
  };
}
