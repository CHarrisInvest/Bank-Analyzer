import { measureIndustry, publishIndustry } from '../../industry/ratings';
import { environment, information, bankConfidence } from '../../corporate/ratings';
/**
 * Deposit runs through the month (08_deposits_funding_liquidity.md §8): as it opens every bank's
 * run moves on a month and new ones may begin, the alarm among depositors fades or rises and the
 * emergency facility may open; once the month's deposits are planned, a run on the player's bank
 * takes its share of them; and when the month is closed the bank's run score is measured again.
 */
import { planRun, playerRunTraits, runScore, stepRun } from '../../bank/runs';
import { runEffect, shockSatisfaction } from '../satisfaction';
import { monthIndex } from '../../core/ids';
import { alarm, noteMarketStress, stepAlarm, yearIncome } from '../runs';
import type { EngineParts, MonthSteps, MonthWork } from './parts';

const CENTS = 100;
/** Entities of the deposits stream: the player's depositors, then each other bank's by its position. */
export const PLAYER_DEPOSITORS = 0;
export const BANK_DEPOSITORS = 1;
/** The events stream's draw for whether the emergency facility opens. */
export const EMERGENCY_FACILITY = 0;

export function runSteps(parts: EngineParts, work: MonthWork): MonthSteps {
  const { catalog, config, calendar, industryMonth } = parts;
  const rules = config.runs;
  const stressAt = catalog.macro.layout.index.bankStress;
  return {
    lockDecisions: [
      (state, ctx) => {
        const { runs } = state;
        const own = runs.player;
        // Nothing is drawn in a forecast, nor in a month made to follow a given economy unless a stress test asks for it: no run begins there, and those under way go on.
        const drawn = ctx.mode === 'stochastic' && (!work.driven || work.drivenRuns);
        const feared = alarm(runs);
        let begunShare = 0;
        runs.begun = 0;
        runs.begunDeposits = 0;
        runs.running = 0;
        if (state.industry && industryMonth?.runs) {
          // The banks' capital is read as they last reported it: the quarter that ended last month, or the filings the game starts from.
          const reported = ctx.month === 0 || calendar.isQuarterEnd(monthIndex(ctx.month - 1));
          const month = industryMonth.runs.step(state.industry, feared, drawn ? (bank) => ctx.rngFor('deposits', BANK_DEPOSITORS + bank) : null, reported);
          runs.begun = month.begun;
          runs.begunDeposits = month.begunDeposits;
          runs.running = month.running;
          begunShare = month.deposits > 0 ? month.begunDeposits / month.deposits : 0;
          // Runs at small banks are no news: the player is told when those beginning this month are large enough to alarm depositors elsewhere.
          if (month.begun > 0 && begunShare >= rules.contagion.toldAtAlarm * rules.contagion.systemicShareOfDeposits) state.alerts.push({ kind: 'banksRunOn', severity: 'amber', month: ctx.month, ratio: month.begun, amount: Math.round(month.begunDeposits * CENTS) });
        }
        // The player's bank, on its score as the last month end left it.
        const next = stepRun(rules, own.score, own.months, own.severity, drawn && own.months === 0 ? ctx.rngFor('deposits', PLAYER_DEPOSITORS) : null);
        if (next.ended) state.alerts.push({ kind: 'depositRunEnded', severity: 'amber', month: ctx.month, amount: own.fledInRun });
        own.months = next.months;
        own.severity = next.severity;
        own.rate = next.rate;
        if (next.began) {
          own.fledInRun = 0;
          // Customers less satisfied than usual run harder, happier ones less hard (11 §2.3); a run is itself a shock to every customer.
          const harder = runEffect(catalog.config.satisfaction, state.satisfaction.score[0] as number);
          own.severity = Math.min(1, next.severity * harder);
          own.rate = Math.min(1, next.rate * harder);
          shockSatisfaction(catalog, state.satisfaction, 'run');
        }
        own.fled = 0;
        if (stepAlarm(rules, runs, begunShare, drawn ? ctx.rngFor('events', EMERGENCY_FACILITY) : null)) state.alerts.push({ kind: 'emergencyFacilityOpened', severity: 'amber', month: ctx.month, ratio: rules.facility.months });
      },
    ],
    clearing: [
      // A run on the player's bank takes its share of the month's deposits, once everything else that moves them is planned.
      (state, ctx) => {
        const own = state.runs.player;
        if (!(own.rate > 0)) return;
        const fled = planRun(catalog, rules, state.bank.deposits, work.depositPlan, own.rate);
        own.fled = fled;
        own.fledInRun += fled;
        state.alerts.push({ kind: 'depositRun', severity: 'red', month: ctx.month, amount: fled, ratio: own.rate });
      },
    ],
    reports: [
      // Month end: the economy's own stress among banks becomes alarm, and the bank's depositors look at it again.
      (state, ctx) => {
        const { runs } = state;
        const own = runs.player;
        if (state.macro && stressAt !== undefined) noteMarketStress(rules, runs, state.macro.values[stressAt] as number);
        const seen = playerRunTraits(catalog, state.bank, yearIncome(state.summaries));
        // Its capital is what it last reported: at each quarter's end, and when it opened.
        if (calendar.isQuarterEnd(ctx.month) || ctx.month === 0) {
          own.reported[0] = seen.equityToAssets;
          own.reported[1] = seen.equityAllInToAssets;
        }
        const banks=state.industry;
        if(banks?.agency && parts.industry && industryMonth?.runs){
          const files=banks.agency;
          files.lost.fill(0);
          for(let i=0;i<files.age.length;i++) files.age[i]=Math.min(255,(files.age[i] as number)+1);
          if(calendar.isQuarterEnd(ctx.month)) measureIndustry(parts.industry,banks,industryMonth.runs.capital,environment(catalog,state));
          else if(ctx.month>0 && calendar.isQuarterEnd(monthIndex(ctx.month-1))) publishIndustry(banks,ctx.month);
        }
        information(catalog,state,ctx.month,calendar.isQuarterEnd(ctx.month));
        own.score = runScore(rules, { ...seen, confidence:bankConfidence(state,ctx.month), equityToAssets: own.reported[0] as number, equityAllInToAssets: own.reported[1] as number }, alarm(runs), own.terms);
        const uneasy = own.score >= rules.score.watch;
        // A forecast reads no alert; and a bank already being run on has been told more than that.
        if (ctx.mode === 'stochastic' && uneasy && !own.uneasy && own.months === 0) state.alerts.push({ kind: 'runRiskElevated', severity: 'amber', month: ctx.month, ratio: own.score });
        own.uneasy = uneasy ? 1 : 0;
      },
    ],
  };
}
